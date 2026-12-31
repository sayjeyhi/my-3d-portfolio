import { BufferAttribute, BufferGeometry, Matrix4 } from 'three'
import { getCity, STOPS } from '../ride/map'
import { placeLight } from './fixtures'
import { addHouse, addWall, addWindow } from './houses'
import { readLook } from './looks'
import { createMesher } from './mesher'
import { createRandom } from './random'
import { isPlainHouse, realShopAt } from './realShops'

/** Signs for the kinds of shops in OpenStreetMap. The names are not real, see `realShops.js` for those. */
const SIGNS = {
  bakery: 'Bakkerij Jansen',
  pastry: 'Bakkerij Jansen',
  cheese: 'De Kaaskamer',
  bicycle: 'Fietsenmaker',
  florist: 'Bloemen',
  pub: 'Café De Brug',
  bar: 'Café De Brug',
  books: 'Boekhandel',
  cafe: 'Koffie & Taart',
  coffee: 'Koffie & Taart',
  antiques: 'Antiek',
  gift: 'Antiek',
  confectionery: 'Stroopwafels',
  ice_cream: 'Stroopwafels',
  chocolate: 'Stroopwafels',
  art: 'Galerie Noord',
  alcohol: 'De Wijnkelder',
  wine: 'De Wijnkelder',
  hairdresser: 'Kapper',
  beauty: 'Kapper',
  seafood: 'Haring & Zo',
  fast_food: 'Haring & Zo'
}
/** Name of the stop with this front, or undefined. The front stands a little before the wall. */
const stopOf = (x, z) =>
  Object.keys(STOPS).find(name => {
    const [fx, fz] = STOPS[name].front
    return Math.hypot(fx - x, fz - z) < 0.5
  })

/** Metres between the wall of a block and the front of its houses. */
const OUT = 0.3

/** The ground floor of a house that stands in a canal: windows, and no door. */
function addWaterFront(tools, random, { half, height, tint }) {
  const count = half > 2.4 ? 3 : 2
  const windows = Array.from({ length: count }, (_, i) =>
    addWindow(tools, random, -half + (half * 2 * (i + 0.5)) / count, 1, 1, 1.75, { color: tint })
  )
  addWall(tools, 'brick', tint, [-half, half, 0, height], windows)
  tools.box('brick', [-half, -2.2, -0.3], [half, 0, 0], tint, 'tb')
}

/** Parts of one house for each material, and its lamps. */
function buildHouse([x, z, turn, width, depth, number, kind], seed) {
  const real = realShopAt(x, z)
  const shop = real || (!isPlainHouse(x, z) && kind)
  const base = createRandom(seed)
  const stop = stopOf(x, z)
  const sign = !stop && !real && SIGNS[kind]
  const random = {
    ...base,
    pick: list => (sign && list.includes('De Kaaskamer') ? sign : base.pick(list))
  }
  const { isCorner, isAtWater, ...look } = readLook(number)
  const mesher = createMesher()
  const lamps = []
  addHouse(mesher.world, random, {
    lamps,
    ...{ width, corner: isCorner, real, ...look },
    // The front stands before the wall
    depth: depth + OUT,
    ground: isAtWater
      ? (tools, front) => addWaterFront(tools, random, front)
      : stop || shop
      ? 'shop'
      : 'house',
    ...(stop && { sign: STOPS[stop].label.toUpperCase(), brand: STOPS[stop].color })
  })
  const [frontX, frontZ] = [x + Math.sin(turn) * OUT, z + Math.cos(turn) * OUT]
  const matrix = new Matrix4().makeRotationY(turn).setPosition(frontX, 0, frontZ)
  const parts = mesher.build()
  for (const geometry of Object.values(parts)) geometry.applyMatrix4(matrix)
  return [parts, lamps.map(lamp => placeLight(lamp, frontX, frontZ, turn))]
}

/** Size of the squares in which the fronts are built, in metres. */
const SQUARE = 40

/** Squares of the map with houses: { x, z, bays, parts, lamps }. `x` and `z` are the middle. */
export function createSquares() {
  const squares = new Map()
  getCity().bays.forEach((bay, i) => {
    const [a, b] = bay.slice(0, 2).map(value => Math.floor(value / SQUARE))
    const key = `${a},${b}`
    if (!squares.has(key))
      squares.set(key, {
        ...{ key, x: (a + 0.5) * SQUARE, z: (b + 0.5) * SQUARE },
        ...{ bays: [], parts: [], lamps: [] }
      })
    squares.get(key).bays.push([bay, i * 37 + 11])
  })
  return [...squares.values()]
}

/** Values of one attribute of all geometries in one list. Small numbers take less memory. */
function join(geometries, name, Type, size, factor) {
  const total = geometries.reduce((sum, { attributes }) => sum + attributes.position.count, 0)
  const array = new Type(total * size)
  let at = 0
  for (const { attributes } of geometries) {
    const { array: values, itemSize, count } = attributes[name]
    for (let i = 0; i < count; i++)
      for (let k = 0; k < itemSize; k++)
        array[(at + i) * size + k] = values[i * itemSize + k] * factor
    at += count
  }
  return new BufferAttribute(array, size, factor > 1)
}

/**
 * Builds the next house of a square. Returns [material, geometry] of the whole square after the last one, and then
 * `square.lamps` has all its lights.
 */
export function buildNext(square) {
  if (!square.parts.length) square.lamps = []
  const [parts, lamps] = buildHouse(...square.bays[square.parts.length])
  square.parts.push(parts)
  square.lamps.push(...lamps)
  if (square.parts.length < square.bays.length) return null
  const names = new Set(square.parts.flatMap(parts => Object.keys(parts)))
  const done = [...names].map(name => {
    const list = square.parts.map(parts => parts[name]).filter(Boolean)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', join(list, 'position', Float32Array, 3, 1))
    geometry.setAttribute('uv', join(list, 'uv', Float32Array, 2, 1))
    geometry.setAttribute('normal', join(list, 'normal', Int8Array, 4, 127))
    geometry.setAttribute('color', join(list, 'color', Uint16Array, 4, 65535))
    geometry.computeBoundingSphere()
    return [name, geometry]
  })
  square.parts = []
  return done
}
