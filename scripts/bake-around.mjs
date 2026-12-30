/**
 * Makes the city around the ride from open data (OpenStreetMap, ODbL): the real canals, the IJ, the parks, the streets
 * and the blocks of houses. Only the flight from space shows it. Writes `public/city/around.dat`.
 * Run: node scripts/bake-around.mjs <folder for the downloads>
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { AROUND_STEP, townEnd } from '../src/components/3D/city/around.js'
import { createRandom } from '../src/components/3D/city/random.js'
import { cached, frame, getJson, ringsOf, simplify } from './city-geo.mjs'

const cache = process.argv[2]
if (!cache) throw new Error('Give a folder for the downloads')
mkdirSync(cache, { recursive: true })

const BOX = '52.352,4.858,52.394,4.928'
const ask = data =>
  getJson('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: new URLSearchParams({ data })
  })
const land = await cached(cache, 'around-land.json', () =>
  ask(`[out:json][timeout:90][bbox:${BOX}];(
    way[highway~"^(motorway|trunk|primary|secondary|tertiary|residential|living_street|pedestrian|unclassified)(_link)?$"];
    way[railway=rail];way[natural=water];relation[natural=water];
    way[leisure~"^(park|garden|pitch)$"];relation[leisure=park];way[landuse~"^(grass|forest|cemetery)$"];
  );out geom;`)
)
const buildings = await cached(cache, 'around-buildings.json', () =>
  ask(`[out:json][timeout:110][maxsize:1073741824][bbox:${BOX}];(
    way[building];relation[building];
  );out geom qt;`)
)

/** Metres of the picture on each side of the door of the office, and metres of its pixels. */
const HALF = 2500
const PIXEL = 1.25
const SIZE = (2 * HALF) / PIXEL
const toPixel = value => (value + HALF) / PIXEL
const indexAt = (x, z) => {
  const [i, j] = [Math.floor(toPixel(x)), Math.floor(toPixel(z))]
  return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? -1 : j * SIZE + i
}

/** Fills the pixels inside of the rings. A ring in another ring is a hole. */
function fill(picture, rings) {
  const lines = rings.flatMap(ring => {
    const points = []
    for (let i = 0; i < ring.length; i += 2) points.push([toPixel(ring[i]), toPixel(ring[i + 1])])
    return points.map((point, i) => [point, points[(i + 1) % points.length]])
  })
  const rows = lines.flat().map(point => point[1])
  const first = Math.max(0, Math.floor(rows.reduce((a, b) => Math.min(a, b))))
  const last = Math.min(SIZE - 1, Math.ceil(rows.reduce((a, b) => Math.max(a, b))))
  for (let j = first; j <= last; j++) {
    const y = j + 0.5
    const cuts = lines
      .filter(([a, b]) => a[1] <= y !== b[1] <= y)
      .map(([a, b]) => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]))
      .sort((a, b) => a - b)
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const from = Math.max(0, Math.round(cuts[k]))
      const to = Math.min(SIZE, Math.round(cuts[k + 1]))
      if (to > from) picture.fill(1, j * SIZE + from, j * SIZE + to)
    }
  }
}

const areaOf = ring => {
  let area = 0
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]]
    area += (a[0] * b[1] - b[0] * a[1]) / 2
  }
  return area
}
const pairs = ring =>
  Array.from({ length: ring.length / 2 }, (_, i) => ring.slice(i * 2, i * 2 + 2))
/** A closed ring with less points: both halves of it as a line. */
function simplifyRing(points, rough) {
  const [x, z] = points[0]
  const away = points.map(point => Math.hypot(point[0] - x, point[1] - z))
  const far = away.indexOf(away.reduce((a, b) => Math.max(a, b)))
  return [
    ...simplify(points.slice(0, far + 1), rough).slice(0, -1),
    ...simplify([...points.slice(far), points[0]], rough).slice(0, -1)
  ]
}
/** Whole steps, each as the difference to the point before it. That makes the file small. */
function pack(points) {
  let before = [0, 0]
  return points.flatMap(point => {
    const now = point.map(value => Math.round(value / AROUND_STEP))
    const step = [now[0] - before[0], now[1] - before[1]]
    before = now
    return step
  })
}
const isHidden = ({ tags = {} }) =>
  (tags.tunnel && tags.tunnel !== 'no') ||
  tags.indoor === 'yes' ||
  tags.location === 'underground' ||
  Number(tags.layer) < 0
const isInPicture = ring => pairs(ring).some(([x, z]) => Math.hypot(x, z) < HALF)

// --- Water, parks and streets
const city = { water: [], parks: [], streets: [], rails: [], blocks: [], trees: [] }
const water = new Uint8Array(SIZE * SIZE)
const parks = new Uint8Array(SIZE * SIZE)
const WIDTHS = { motorway: 18, trunk: 16, primary: 13, secondary: 11, tertiary: 9 }
for (const element of land.elements) {
  if (isHidden(element)) continue
  const { tags } = element
  const rings = ringsOf(element).filter(ring => ring.length >= 4)
  if (!rings.some(isInPicture)) continue
  if (tags.highway || tags.railway) {
    if (tags.area === 'yes') continue
    const width = WIDTHS[tags.highway?.replace('_link', '')]
    const points = simplify(pairs(rings[0]), 1)
    // Small streets end with the town, and the large ones go on through the fields
    if (!width && !tags.railway && !points.every(([x, z]) => Math.hypot(x, z) < townEnd(x, z)))
      continue
    if (tags.railway) city.rails.push(pack(points))
    else city.streets.push([width ?? 6, ...pack(points)])
  } else {
    fill(tags.natural ? water : parks, rings)
    city[tags.natural ? 'water' : 'parks'].push(
      rings.map(ring => pack(simplifyRing(pairs(ring), 0.8)))
    )
  }
}

// --- Blocks: the buildings that touch each other are one shape
const built = new Uint8Array(SIZE * SIZE)
for (const element of buildings.elements) {
  if (isHidden(element) || /boat/.test(element.tags.building)) continue
  const rings = ringsOf(element).filter(ring => ring.length >= 6)
  if (rings.some(isInPicture)) fill(built, rings)
}
for (let j = 0; j < SIZE; j++)
  for (let i = 0; i < SIZE; i++) {
    const [x, z] = [(i + 0.5) * PIXEL - HALF, (j + 0.5) * PIXEL - HALF]
    // The ride has its own houses, and the town ends in the fields
    if (frame.isInside(x, z, -frame.margin) || Math.hypot(x, z) > townEnd(x, z) + 60)
      built[j * SIZE + i] = 0
  }

/** The number of the block of each pixel. */
const blockOf = new Int32Array(SIZE * SIZE)
let count = 0
for (let start = 0; start < built.length; start++) {
  if (!built[start] || blockOf[start]) continue
  const open = [start]
  blockOf[start] = ++count
  while (open.length) {
    const at = open.pop()
    for (const next of [at - 1, at + 1, at - SIZE, at + SIZE])
      if (built[next] && !blockOf[next]) {
        blockOf[next] = count
        open.push(next)
      }
  }
}

// The sides of the pixels at the edge of a block, with the block at the right of the way
const ways = new Map()
const corner = (i, j) => j * (SIZE + 1) + i
const addWay = (from, to, block) => ways.set(from, [...(ways.get(from) ?? []), { to, block }])
for (let j = 1; j < SIZE - 1; j++)
  for (let i = 1; i < SIZE - 1; i++) {
    const at = j * SIZE + i
    const block = blockOf[at]
    if (!block) continue
    if (!built[at - SIZE]) addWay(corner(i, j), corner(i + 1, j), block)
    if (!built[at + 1]) addWay(corner(i + 1, j), corner(i + 1, j + 1), block)
    if (!built[at + SIZE]) addWay(corner(i + 1, j + 1), corner(i, j + 1), block)
    if (!built[at - 1]) addWay(corner(i, j + 1), corner(i, j), block)
  }
const shapes = Array.from({ length: count + 1 }, () => ({ outside: null, holes: [] }))
for (const [start, list] of ways)
  while (list.length) {
    const { block, to } = list.pop()
    const ring = [start]
    for (let at = to; at !== start; ) {
      ring.push(at)
      const next = ways.get(at)
      const k = next.findIndex(way => way.block === block)
      at = next.splice(k, 1)[0].to
    }
    const points = ring.map(at => [
      (at % (SIZE + 1)) * PIXEL - HALF,
      Math.floor(at / (SIZE + 1)) * PIXEL - HALF
    ])
    const area = areaOf(points)
    if (area > 45) shapes[block].outside = points
    else if (area < -60) shapes[block].holes.push(points)
  }
const random = createRandom(61)
for (const { outside, holes } of shapes) {
  if (!outside) continue
  const rings = [outside, ...holes].map(ring => simplifyRing(ring, 1.5))
  if (rings[0].length < 3) continue
  const isLow = areaOf(outside) < 250
  city.blocks.push([
    Math.round(isLow ? random.between(5, 9) : random.between(10, 15)),
    ...rings.filter(ring => ring.length > 2).map(pack)
  ])
}

// --- Trees in the parks and along the canals
const trees = []
const plant = (x, z) => {
  const isFree = [-3, 0, 3].every(dx =>
    [-3, 0, 3].every(dz => {
      const at = indexAt(x + dx, z + dz)
      return at >= 0 && !built[at] && (dx || dz || !water[at])
    })
  )
  if (isFree && !frame.isInside(x, z, -frame.margin - 4) && Math.hypot(x, z) < townEnd(x, z))
    trees.push([x, z])
}
for (let z = -HALF; z < HALF; z += 15)
  for (let x = -HALF; x < HALF; x += 15) {
    const [px, pz] = [x + random.between(0, 14), z + random.between(0, 14)]
    if (parks[indexAt(px, pz)] && random.next() < 0.75) plant(px, pz)
  }
for (const element of land.elements) {
  if (!element.tags.natural || isHidden(element)) continue
  for (const ring of ringsOf(element).map(pairs)) {
    let left = 0
    ring.slice(1).forEach((to, i) => {
      const from = ring[i]
      const length = Math.hypot(to[0] - from[0], to[1] - from[1])
      const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
      for (; left < length; left += 14)
        for (const side of [-3, 3]) {
          const [x, z] = [from[0] + dx * left - dz * side, from[1] + dz * left + dx * side]
          // Only at a canal: the other quay is near
          const across = [x - dz * -side * 13, z + dx * -side * 13]
          if (!water[indexAt(x, z)] && !water[indexAt(...across)]) plant(x, z)
        }
      left -= length
    })
  }
}
city.trees = pack(trees)

const file = gzipSync(JSON.stringify(city), { level: 9 })
writeFileSync(fileURLToPath(new URL('../public/city/around.dat', import.meta.url)), file)
const points = city.blocks
  .flatMap(block => block.slice(1))
  .reduce((n, ring) => n + ring.length / 2, 0)
console.log(
  `${city.blocks.length} blocks with ${points} corners, ${city.water.length} waters, ` +
    `${city.streets.length} streets, ${trees.length} trees, ${Math.round(file.length / 1000)} kB`
)
