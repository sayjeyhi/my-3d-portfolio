/**
 * Makes the files of the city from open data: the real buildings (3DBAG, CC BY 4.0), and the real streets, canals,
 * trams, trees and shops (OpenStreetMap, ODbL). Writes `public/city/amsterdam.dat` and `ride/cityPlan.js`.
 * Run: node scripts/bake-city.mjs <folder for the downloads>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { format, resolveConfig } from 'prettier'
import { Color, ShapeUtils, Vector2, Vector3 } from 'three'
import { BRICKS, GABLES, PLASTER } from '../src/components/3D/city/looks.js'
import { createFrame } from '../src/components/3D/ride/grid.js'
import { buildLandmarks, MONUMENT, STATION_SIGN } from './city-landmarks.mjs'
import { planCity } from './city-plan.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const cache = process.argv[2]
if (!cache) throw new Error('Give a folder for the downloads')
mkdirSync(cache, { recursive: true })

/** Middle of the downloads in RD metres (EPSG:28992), and half of their size. */
const CENTER = [121550, 487675]
const HALF = [600, 525]
/** The front of the office on the Nieuwendijk, just north of the Dam, in metres from CENTER: x to the east, z to the south, and its direction. */
const HOUSE = { x: -219.32, z: 236.4, turn: 0.9692, out: 0.3 }
/** The axes of the plan: metres from its middle, to the right and down with the station at the top. */
const PLAN = createFrame({ center: [11.5, 47.5], turn: Math.PI / 6, half: [348, 446], margin: 0 })
/** The part of the city for the ride on these axes, from Singel to the Oudezijds Voorburgwal and from the station to
 * the Dam. */
const CROP = { center: [-43, 27.5], half: [305, 418.5], margin: 70 }
/** Half of the sides of the large map: a wide part of the city around the ride. */
const AROUND = [880, CROP.half[1] + CROP.margin]
/** The water and the open square before the station are this many metres shorter than the real ones. */
const SHORTER = 55
/** Where the city goes from its real place to the moved one, for places on the plan from left to right: [a, b]. */
const BAND_FROM = [
  ...[
    [-348, -318],
    [-200, -312],
    [-144, -304],
    [-130, -282],
    [-66, -262],
    [-50, -242],
    [20, -236]
  ],
  ...[
    [100, -236],
    [150, -246],
    [195, -300],
    [215, -318],
    [348, -322]
  ]
]
const BAND_TO = [
  [-348, -405],
  [-40, -405],
  [0, -345],
  [140, -345],
  [180, -385],
  [348, -385]
]
const TILE = 150
/** Metres for each step of a position in the file. */
const STEP = 0.04
/** Value of `windows` that marks a roof. */
const ROOF = -1000

const [cos, sin] = [Math.cos(HOUSE.turn), Math.sin(HOUSE.turn)]
const door = [HOUSE.x + sin * HOUSE.out, HOUSE.z + cos * HOUSE.out]
/** The world of the ride has the front of the house at 0, 0, and the house looks to +z. */
const toWorld = (x, z) => {
  const [dx, dz] = [x - door[0], z - door[1]]
  return [dx * cos - dz * sin, dx * sin + dz * cos]
}
const frame = createFrame({
  ...CROP,
  center: toWorld(...PLAN.fromFrame(...CROP.center)),
  turn: PLAN.turn + HOUSE.turn
})
const isNear = (x, z) => frame.isInside(x, z, -CROP.margin)

/** The value of a line of [a, b] points at `a`. */
function valueAt(line, a) {
  const i = Math.max(
    1,
    line.findIndex(point => point[0] >= a)
  )
  const [[a0, b0], [a1, b1]] = [line[i - 1], line[i]]
  return b0 + (b1 - b0) * Math.min(1, Math.max(0, (a - a0) / (a1 - a0)))
}
/** Metres that a place on the plan moves down, so the station is closer. */
function shiftAt(a, b) {
  const near = Math.min(348, Math.max(-348, a))
  const [from, to] = [valueAt(BAND_FROM, near), valueAt(BAND_TO, near)]
  return SHORTER * Math.min(1, Math.max(0, (from - b) / (from - to)))
}
/** From the plan to the world. */
const fromPlan = (a, b) => toWorld(...PLAN.fromFrame(a, b + shiftAt(a, b)))
/** From metres from CENTER to the world. */
const toMoved = (x, z) => fromPlan(...PLAN.toFrame(x, z))

async function cached(name, load) {
  const file = join(cache, name)
  if (!existsSync(file)) writeFileSync(file, JSON.stringify(await load()))
  return JSON.parse(readFileSync(file, 'utf8'))
}
async function getJson(url, options) {
  const headers = { 'User-Agent': 'map-data-check/1.0' }
  const response = await fetch(url, { headers, ...options })
  if (!response.ok) throw new Error(`${response.status} for ${url}`)
  return response.json()
}

/** WGS84 to RD, with the usual polynomial. The error is less than a metre. */
function toRd(lat, lon) {
  const p = 0.36 * (lat - 52.1551744)
  const l = 0.36 * (lon - 5.38720621)
  return [
    155000 +
      190094.945 * l -
      11832.228 * p * l -
      114.221 * p * p * l -
      32.391 * l ** 3 -
      0.705 * p -
      2.34 * p ** 3 * l -
      0.608 * p * l ** 3 -
      0.008 * l * l +
      0.148 * p * p * l ** 3,
    463000 +
      309056.544 * p +
      3638.893 * l * l +
      73.077 * p * p -
      157.984 * p * l * l +
      59.788 * p ** 3 +
      0.433 * l -
      6.439 * p * p * l * l -
      0.032 * p * l +
      0.092 * l ** 4 -
      0.054 * p * l ** 4
  ]
}
const round = (value, digits = 1) => Number(value.toFixed(digits))
const toOffset = ({ lat, lon }) => {
  const [x, y] = toRd(lat, lon)
  return [x - CENTER[0], CENTER[1] - y]
}
const place = point => toMoved(...toOffset(point)).map(value => round(value))
/** A line of places. A long piece gets more points where the city is moved, so it stays on its street. */
function placeLine(geometry) {
  const between = (a, b) => {
    const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const [from, to, real] = [a, b, middle].map(point => toMoved(...point))
    const error = Math.hypot(real[0] - (from[0] + to[0]) / 2, real[1] - (from[1] + to[1]) / 2)
    return error > 0.3 ? [...between(a, middle), middle, ...between(middle, b)] : []
  }
  const points = geometry.map(toOffset)
  return points
    .flatMap((point, i) => (i ? [...between(points[i - 1], point), point] : [point]))
    .map(point => toMoved(...point).map(value => round(value)))
}

// --- Buildings
const loadBuildings = box => async () => {
  const found = new Map()
  let url = `https://api.3dbag.nl/collections/pand/items?limit=100&bbox=${box}`
  while (url) {
    const page = await getJson(url)
    const { scale, translate } = page.metadata.transform
    for (const feature of page.features)
      found.set(feature.id, {
        id: feature.id,
        points: feature.vertices.map(v => v.map((n, i) => n * scale[i] + translate[i])),
        objects: Object.values(feature.CityObjects)
      })
    url = page.links.find(link => link.rel === 'next')?.href
  }
  return [...found.values()]
}
const [west, south, east, north] = [
  CENTER[0] - HALF[0],
  CENTER[1] - HALF[1],
  CENTER[0] + HALF[0],
  CENTER[1] + HALF[1]
]
const downloads = await Promise.all([
  cached('buildings.json', loadBuildings([west, south, east, north])),
  // The lowest corner of the turned rectangle
  cached('buildings-south.json', loadBuildings([west + 380, south - 170, west + 930, south]))
])
const buildings = [...new Map(downloads.flat().map(b => [b.id, b])).values()]
  .map(({ id, points, objects }) => {
    const attributes = objects.find(o => o.type === 'Building')?.attributes ?? {}
    // Every building stands on height 0, because the streets are flat
    const floor = attributes.b3_h_maaiveld ?? Math.min(...points.map(p => p[2]))
    // A building moves as a whole
    const offsets = points.map(([x, y]) => PLAN.toFrame(x - CENTER[0], CENTER[1] - y))
    const shift = shiftAt(
      ...[0, 1].map(i => {
        const values = offsets.map(point => point[i])
        return (Math.min(...values) + Math.max(...values)) / 2
      })
    )
    const world = points.map(([, , h], i) => {
      const [a, b] = offsets[i]
      const [wx, wz] = toWorld(...PLAN.fromFrame(a, b + shift))
      return [wx, h - floor, wz]
    })
    // The laser saw the tree above a kiosk as its roof
    const [x, , z] = world[0]
    const isKiosk = world.every(point => Math.hypot(point[0] - x, point[2] - z) < 7.5)
    const share = isKiosk ? Math.min(1, 3.4 / Math.max(...world.map(point => point[1]))) : 1
    return {
      id,
      offsets,
      objects,
      world: world.map(point => [point[0], point[1] * share, point[2]])
    }
  })
  .filter(({ world }) => world.some(([x, , z]) => isNear(x, z)))

/** The outlines of each building, and of the National Monument. */
const footprints = buildings.map(({ objects, world }) =>
  objects
    .flatMap(({ geometry = [] }) => geometry)
    .filter(({ lod }) => lod === '0')
    .flatMap(({ boundaries }) =>
      boundaries.map(rings =>
        rings.map(ring => ring.flatMap(i => [world[i][0], world[i][2]]).map(value => round(value)))
      )
    )
)

footprints.push([
  [
    Array.from({ length: 24 }, (_, i) => {
      const angle = (i / 24) * Math.PI * 2
      const { a, b, radius } = MONUMENT
      return fromPlan(a + Math.cos(angle) * radius, b + Math.sin(angle) * radius)
    })
      .flat()
      .map(value => round(value))
  ]
])

// --- Streets and water. The box is in degrees, a little too big.
const osm = await cached('streets-shops.json', () =>
  getJson('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: new URLSearchParams({
      data: `[out:json][timeout:90][bbox:52.3692,4.8855,52.3812,4.905];(
        way[highway];way[railway=tram];way[natural=water];relation[natural=water];
        way[man_made=bridge];relation[man_made=bridge];node[natural=tree];
      );out geom;(nwr[shop];nwr[amenity~"^(cafe|restaurant|bar|pub|fast_food|ice_cream)$"];);out center;`
    })
  })
)

/** Joins the open ways of a multipolygon into closed rings. */
function joinWays(ways) {
  const rest = ways.map(way => [...way])
  const same = (a, b) => a[0] === b[0] && a[1] === b[1]
  const rings = []
  while (rest.length) {
    const ring = rest.pop()
    while (!same(ring[0], ring[ring.length - 1])) {
      const end = ring[ring.length - 1]
      const next = rest.findIndex(way => same(way[0], end) || same(way[way.length - 1], end))
      if (next < 0) break
      const [way] = rest.splice(next, 1)
      ring.push(...(same(way[0], end) ? way : way.reverse()).slice(1))
    }
    rings.push(ring)
  }
  return rings
}
const ringsOf = element =>
  (element.geometry
    ? [placeLine(element.geometry)]
    : joinWays(element.members.filter(m => m.geometry).map(m => placeLine(m.geometry)))
  ).map(ring => ring.flat())

const NOT_A_STREET = ['steps', 'elevator', 'platform', 'corridor', 'construction', 'proposed']
const source = { ways: [], water: [], bridges: [], trees: [], shops: [] }
for (const element of osm.elements) {
  const { tags = {} } = element
  const shop = tags.shop ?? tags.amenity
  if (shop && !tags.highway) {
    // The names of the shops stay out of the game
    const [x, z] = place(element.center ?? element)
    if (isNear(x, z) && shop !== 'vacant') source.shops.push([x, z, shop])
  } else if (tags.natural === 'tree') {
    if (isNear(...place(element))) source.trees.push(place(element))
  } else if (tags.natural === 'water') {
    if (!tags.tunnel && !(Number(tags.layer) < -1)) source.water.push(ringsOf(element))
  } else if (tags.man_made === 'bridge') source.bridges.push(ringsOf(element))
  else if (element.type === 'way') {
    // The road tunnel, the metro halls and the passages under the station are not on the street
    if (tags.tunnel || tags.indoor === 'yes' || Number(tags.layer) < 0) continue
    if (NOT_A_STREET.includes(tags.highway)) continue
    const points = placeLine(element.geometry)
    if (!points.some(point => isNear(...point))) continue
    source.ways.push({
      kind: tags.railway === 'tram' ? 'tram' : tags.highway,
      name: tags.name,
      bridge: tags.bridge && tags.bridge !== 'no' ? 1 : undefined,
      area: tags.area === 'yes' ? 1 : undefined,
      points: points.flat()
    })
  }
}

// --- The city around the ride, only for the large map: main streets, tracks, water and parks, in whole metres
const osmAround = await cached('streets-around.json', () =>
  getJson('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: new URLSearchParams({
      data: `[out:json][timeout:90][bbox:52.3655,4.879,52.387,4.9145];(
        way[highway~"^(primary|secondary|tertiary|tertiary_link|residential|living_street|pedestrian|unclassified|busway)$"];
        way[railway~"^(tram|rail)$"];way[natural=water];relation[natural=water];way[leisure~"^(park|garden)$"];
      );out geom;`
    })
  })
)
/** Metres that a line of the wide map may be away from the real one. */
const ROUGH = 1
/** The line with less points (Douglas-Peucker). */
function simplify(points) {
  const [first, last] = [points[0], points[points.length - 1]]
  const [dx, dz] = [last[0] - first[0], last[1] - first[1]]
  const length = Math.hypot(dx, dz)
  let [far, away] = [0, ROUGH]
  points.slice(1, -1).forEach(([x, z], i) => {
    const [px, pz] = [x - first[0], z - first[1]]
    const distance = length ? Math.abs(px * dz - pz * dx) / length : Math.hypot(px, pz)
    if (distance > away) [far, away] = [i + 1, distance]
  })
  return far
    ? [...simplify(points.slice(0, far + 1)).slice(0, -1), ...simplify(points.slice(far))]
    : [first, last]
}
const pairs = ring =>
  Array.from({ length: ring.length / 2 }, (_, i) => ring.slice(i * 2, i * 2 + 2))
const roughly = ring => simplify(pairs(ring)).flatMap(point => point.map(Math.round))
/** The shape reaches into the wide map, and not only into the part of the ride that covers it. */
function isAround(rings) {
  const places = rings.flatMap(pairs).map(point => frame.toFrame(...point))
  const [a, b] = [0, 1].map(i => places.map(point => point[i]))
  const isOutside = [a, b].some(
    (values, i) => Math.min(...values) > AROUND[i] || Math.max(...values) < -AROUND[i]
  )
  return (
    !isOutside &&
    !places.every(([x, y]) => Math.abs(x) < frame.half[0] && Math.abs(y) < frame.half[1])
  )
}
const around = { half: AROUND, streets: [], tracks: [], water: [], parks: [] }
for (const element of osmAround.elements) {
  const { tags } = element
  if (tags.tunnel || tags.indoor === 'yes' || Number(tags.layer) < 0) continue
  const rings = ringsOf(element)
  if (!isAround(rings)) continue
  if (tags.natural) around.water.push(rings.map(roughly))
  else if (tags.leisure) around.parks.push(rings.map(roughly))
  else around[tags.railway ? 'tracks' : 'streets'].push(roughly(rings[0]))
}

const { plan, constants, seeds, blocks, layers, report } = planCity({
  frame,
  fromPlan,
  footprints,
  ...source
})

// --- Shapes of the buildings
const tiles = new Map()
let triangles = 0
let walls = 0
const tileAt = (x, z) => {
  const key = [x, z].map(n => Math.floor(n / TILE)).join()
  if (!tiles.has(key)) tiles.set(key, { positions: [], seeds: [], windows: [], indices: [] })
  return tiles.get(key)
}
/** These have a complete model in `city-landmarks.mjs`: the station with its hall, and the palace. */
const MODELLED = ['0363100012185598', '0363100012240311', '0363100012167579']
const isModelled = number =>
  !buildings[number] || MODELLED.some(id => buildings[number].id.endsWith(id))
for (const [number, seed] of seeds) {
  if (isModelled(number)) continue
  const { objects, world } = buildings[number]
  const parts = objects.flatMap(({ geometry = [] }) => geometry)
  const tile = tileAt(...[0, 2].map(i => world.reduce((sum, p) => sum + p[i], 0) / world.length))
  const used = new Map()
  const vertex = (i, wall, windowAt) => {
    const id = `${i},${wall}`
    if (!used.has(id)) {
      used.set(id, tile.positions.length / 3)
      tile.windows.push(windowAt)
      tile.positions.push(...world[i].map(n => Math.round(n / STEP)))
      tile.seeds.push(seed)
    }
    return used.get(id)
  }
  const addFace = rings => {
    // Newell normal, then the face goes flat to cut it in triangles
    const normal = new Vector3()
    rings[0].forEach((i, n) => {
      const [a, b] = [world[i], world[rings[0][(n + 1) % rings[0].length]]]
      normal.x += (a[1] - b[1]) * (a[2] + b[2])
      normal.y += (a[2] - b[2]) * (a[0] + b[0])
      normal.z += (a[0] - b[0]) * (a[1] + b[1])
    })
    if (normal.lengthSq() < 1e-8) return
    normal.normalize()
    const side = new Vector3(...(Math.abs(normal.y) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
      .cross(normal)
      .normalize()
    const up = normal.clone().cross(side)
    const flat = rings.map(ring =>
      ring.map(i => {
        const p = new Vector3(...world[i])
        return new Vector2(p.dot(side), p.dot(up))
      })
    )
    const all = rings.flat()
    // Along a wall: the number of the window, times 128. Each wall gets a whole number of windows.
    const isWall = Math.abs(normal.y) < 0.35
    const level = Math.hypot(normal.x, normal.z)
    const along = i => (world[i][2] * normal.x - world[i][0] * normal.z) / level
    const places = isWall ? rings[0].map(along) : [0]
    const start = Math.min(...places)
    const width = Math.max(...places) - start
    const count = Math.min(250, Math.round(width / 1.9))
    const windowAt = i =>
      isWall ? Math.round(((along(i) - start) / (width || 1)) * count * 128) : ROOF
    const wall = isWall ? ++walls : 0
    for (const face of ShapeUtils.triangulateShape(flat[0], flat.slice(1))) {
      const [a, b, c] = face.map(i => new Vector3(...world[all[i]]))
      const isFront = b.clone().sub(a).cross(c.clone().sub(a)).dot(normal) >= 0
      const order = isFront ? face : [face[0], face[2], face[1]]
      tile.indices.push(...order.map(i => vertex(all[i], wall, windowAt(all[i]))))
      triangles++
    }
  }
  for (const { lod, type, boundaries, semantics } of parts) {
    if (lod !== '2.2') continue
    const shells = type === 'Solid' ? boundaries : [boundaries]
    const kinds = type === 'Solid' ? semantics?.values : [semantics?.values]
    shells.forEach((faces, s) =>
      faces.forEach((rings, f) => {
        if (semantics?.surfaces[kinds?.[s]?.[f]]?.type !== 'GroundSurface') addFace(rings)
      })
    )
  }
}
/** Adds a flat shape with its corners [x, y, z]. `windows` has a value for each corner. */
function addShape(
  tile,
  corners,
  windows,
  seed,
  faces = [
    [0, 1, 2],
    [0, 2, 3]
  ]
) {
  const first = tile.positions.length / 3
  corners.forEach((corner, i) => {
    tile.positions.push(...corner.map(n => Math.round(n / STEP)))
    tile.windows.push(windows[i])
    tile.seeds.push(seed)
  })
  for (const face of faces) tile.indices.push(...face.map(i => first + i))
  triangles += faces.length
}
/** A wall from one place to another. `count` is the number of windows in a row. */
const addWall = (tile, [ax, az], [bx, bz], [low, high], count, seed) =>
  addShape(
    tile,
    [
      [ax, low, az],
      [bx, low, bz],
      [bx, high, bz],
      [ax, high, az]
    ],
    [0, count * 128, count * 128, 0],
    seed
  )
/** Seeds of the houses: the number of the color, and luck for the lights in the windows. */
const seedOf = (color, i) => color + COLORS * (i % Math.floor(250 / COLORS))
const COLORS = BRICKS.length + PLASTER.length

// Simple houses for the distance. Close to the bike, `Fronts` builds the real ones around them.
blocks.houses.forEach(({ x, z, nx, nz, width, depth, floors, gable, color, isAtWater }, i) => {
  const tile = tileAt(x, z)
  const seed = seedOf(color, i)
  const at = (side, out) => [x + nz * side + nx * out, z - nx * side + nz * out]
  const half = width / 2 - 0.12
  const [front, back] = [0.1, 0.15 - depth]
  const eaves = 3.35 + [3.15, 2.87, 2.59, 2.31].slice(0, floors).reduce((a, b) => a + b, 0)
  const isFlat = GABLES[gable] === 'cornice'
  const top = eaves + (isFlat ? 1.8 : Math.min(width * 0.62, 4) * 0.9)
  const low = isAtWater ? -2 : 0
  const columns = width > 6.4 ? 4 : width > 4.6 ? 3 : 2
  addWall(tile, at(-half, front), at(half, front), [low, eaves], columns, seed)
  addWall(tile, at(half, front), at(half, back), [low, eaves], 0, seed)
  addWall(tile, at(half, back), at(-half, back), [low, eaves], columns, seed)
  addWall(tile, at(-half, back), at(-half, front), [low, eaves], 0, seed)
  const high = ([px, pz], y) => [px, y, pz]
  for (const side of [-half, half])
    addShape(
      tile,
      [
        high(at(side, front), eaves),
        high(at(side, back), eaves),
        high(at(0, back), top),
        high(at(0, front), top)
      ],
      [ROOF, ROOF, ROOF, ROOF],
      seed
    )
  for (const out of [front, back])
    addShape(
      tile,
      [high(at(-half, out), eaves), high(at(half, out), eaves), high(at(0, out), top)],
      isFlat ? [ROOF, ROOF, ROOF] : [0, 0, 0],
      seed,
      [[0, 1, 2]]
    )
})
// The inside of the blocks, so nobody sees a gap between two houses
const CORE = 8.5
const areaOf = ring => ShapeUtils.area(ring.map(p => new Vector2(...p)))
const isIn = ([x, z], ring) => {
  let isInside = false
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length]
    if (az <= z !== bz <= z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) isInside = !isInside
  })
  return isInside
}
const outers = blocks.rings.filter(ring => areaOf(ring) > 0)
const holes = blocks.rings.filter(ring => areaOf(ring) <= 0)
outers.forEach((outer, i) => {
  const rings = [outer, ...holes.filter(hole => isIn(hole[0], outer))]
  const seed = seedOf(i % BRICKS.length, i)
  for (const ring of rings)
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % ring.length]
      const count = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)
      addWall(tileAt(...a), a, b, [-2, CORE], count, seed)
    })
  const flat = rings.map(ring => ring.map(p => new Vector2(...p)))
  const all = rings.flat()
  addShape(
    tileAt(...outer[0]),
    all.map(([x, z]) => [x, CORE, z]),
    all.map(() => ROOF),
    seed,
    ShapeUtils.triangulateShape(flat[0], flat.slice(1))
  )
})

// --- The famous buildings
/** The measured walls of the Nieuwe Kerk on the plan, seen from the outside. */
const church = buildings.find(({ id }) => id.endsWith('0363100012169079'))
const churchWalls = church.objects
  .flatMap(({ geometry = [] }) => geometry)
  .filter(({ lod }) => lod === '2.2')
  .flatMap(({ type, boundaries }) => (type === 'Solid' ? boundaries.flat() : boundaries))
  .flatMap(([ring]) => {
    const corners = ring.map(i => [...church.offsets[i], church.world[i][1]])
    let [nx, nz] = [0, 0]
    corners.forEach(([ax, az, ay], i) => {
      const [bx, bz, by] = corners[(i + 1) % corners.length]
      nx += (ay - by) * (az + bz)
      nz += (ax - bx) * (ay + by)
    })
    const size = Math.hypot(nx, nz)
    if (size < 20) return []
    const along = ([x, z]) => (x * nz - z * nx) / size
    const sorted = [...corners].sort((a, b) => along(a) - along(b))
    const heights = corners.map(corner => corner[2]).sort((a, b) => a - b)
    // The part of the wall below its gable
    const [from, to] = [sorted[0], sorted[sorted.length - 1]]
    const high = heights[Math.ceil(heights.length / 2)]
    return [{ from: from.slice(0, 2), to: to.slice(0, 2), low: Math.max(0, heights[0]), high }]
  })
const stationSign = () => {
  const [from, to] = [STATION_SIGN, [STATION_SIGN[0], STATION_SIGN[1] + 1]].map(([a, b]) =>
    toWorld(...PLAN.fromFrame(a, b + SHORTER))
  )
  return [...from, Math.atan2(to[0] - from[0], to[1] - from[1])].map(value => round(value, 2))
}
const palette = []
let modelTriangles = 0
const models = Object.entries(buildLandmarks(churchWalls)).map(([name, materials]) => {
  // The station moves as a whole, as its measured shape does
  const shift = name === 'Central Station' ? SHORTER : 0
  const place = (a, b) => toWorld(...PLAN.fromFrame(a, b + shift))
  const [first] = Object.values(materials)
  const { center } = first.boundingSphere
  const origin = place(center.x, center.z).map(value => Math.round(value))
  const parts = Object.entries(materials).map(([material, { attributes }]) => {
    const { position, normal, color } = attributes
    const [positions, normals, colors, indices] = [[], [], [], []]
    const used = new Map()
    for (let i = 0; i < position.count; i++) {
      const [a, y, b] = position.array.slice(i * 3, i * 3 + 3)
      const [na, ny, nb] = normal.array.slice(i * 3, i * 3 + 3)
      const [x, z] = place(a, b)
      const [ex, ez] = place(a + na, b + nb)
      const spot = [x - origin[0], y, z - origin[1]].map(value => Math.round(value * 100))
      const way = [ex - x, ny, ez - z].map(value => Math.round(value * 127))
      if (spot.some(n => Math.abs(n) > 32767)) throw new Error(`${name} is too large`)
      const tint = new Color()
        .fromArray(color.array, i * 3)
        .convertSRGBToLinear()
        .toArray()
        .map(value => round(value, 3))
      let number = palette.findIndex(known => known.every((value, k) => value === tint[k]))
      if (number < 0) number = palette.push(tint) - 1
      const id = [...spot, ...way, number].join()
      if (!used.has(id)) {
        used.set(id, positions.length / 3)
        positions.push(...spot)
        normals.push(...way)
        colors.push(number)
      }
      indices.push(used.get(id))
    }
    modelTriangles += position.count / 3
    return { material, positions, normals, colors, indices }
  })
  return { name, origin, parts }
})
if (palette.length > 256) throw new Error(`${palette.length} colours are too many`)

// --- The file: the length of the text, the text, and then all lists of numbers
const parts = []
let offset = 0
const add = array => {
  const start = offset
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
  const padding = (4 - (bytes.length % 4)) % 4
  parts.push(bytes, Buffer.alloc(padding))
  offset += bytes.length + padding
  return [start, array.length]
}
/** The difference to the number before gets small when packed. `size` is how many numbers belong together. */
const differences = (values, size, Type) =>
  Type.from(values, (value, i) => value - (i < size ? 0 : values[i - size]))
const tileList = [...tiles.values()].map(({ positions, seeds, windows, indices }) => {
  if (positions.some(n => Math.abs(n) > 32767)) throw new Error('A building is out of range')
  return {
    positions: add(differences(positions, 3, Int16Array)),
    windows: add(differences(windows, 1, Int16Array)),
    seeds: add(Uint8Array.from(seeds)),
    indices: add(differences(indices, 1, Int32Array))
  }
})
const modelList = models.map(({ name, origin, parts }) => ({
  name,
  origin,
  parts: parts.map(({ material, positions, normals, colors, indices }) => ({
    material,
    positions: add(differences(positions, 3, Int16Array)),
    normals: add(Int8Array.from(normals)),
    colors: add(Uint8Array.from(colors)),
    indices: add(differences(indices, 1, Int32Array))
  }))
}))
const { center, turn, half, margin } = frame
const text = Buffer.from(
  JSON.stringify({
    frame: { center, turn, half, margin },
    step: STEP,
    tiles: tileList,
    palette,
    models: modelList,
    // Above the entrance of the station: x, z and the direction of its front
    stationSign: stationSign(),
    layers: Object.fromEntries(Object.entries(layers).map(([name, cells]) => [name, add(cells)])),
    footprints: [
      ...[...seeds.keys()].flatMap(number => footprints[number]),
      blocks.rings.map(ring => ring.flat().map(value => round(value)))
    ],
    around,
    ...plan
  })
)
const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')])
const length = Buffer.alloc(4)
length.writeUInt32LE(padded.length)
const file = gzipSync(Buffer.concat([length, padded, ...parts]), { level: 9 })
mkdirSync(join(root, 'public/city'), { recursive: true })
writeFileSync(join(root, 'public/city/amsterdam.dat'), file)

const target = join(root, 'src/components/3D/ride/cityPlan.js')
const code = Object.entries(constants)
  .map(
    ([name, { text, value }]) => `/** ${text} */\nexport const ${name} = ${JSON.stringify(value)}`
  )
  .join('\n\n')
writeFileSync(
  target,
  await format(`// Made by scripts/bake-city.mjs. Do not change it by hand.\n\n${code}\n`, {
    ...(await resolveConfig(target)),
    parser: 'babel'
  })
)
console.log({
  buildings: seeds.size,
  houses: blocks.houses.length,
  triangles,
  modelTriangles,
  file: `${Math.round(file.length / 1000)} kB`,
  around: `${Math.round(gzipSync(JSON.stringify(around)).length / 1000)} kB`,
  text: `${Math.round(gzipSync(text).length / 1000)} kB`,
  layers: Object.values(layers).map(cells => Math.round(gzipSync(cells).length / 1000)),
  ...report
})
