/** Where the real places of Amsterdam are in the ride, and the downloads of open data. The bake scripts share it. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFrame } from '../src/components/3D/ride/grid.js'

/** Middle of the downloads in RD metres (EPSG:28992), and half of their size. */
export const CENTER = [121550, 487675]
export const HALF = [600, 525]
/** The front of the office on the Nieuwendijk, just north of the Dam, in metres from CENTER: x to the east, z to the south, and its direction. */
const HOUSE = { x: -219.32, z: 236.4, turn: 0.9692, out: 0.3 }
/** The axes of the plan: metres from its middle, to the right and down with the station at the top. */
export const PLAN = createFrame({
  center: [11.5, 47.5],
  turn: Math.PI / 6,
  half: [348, 446],
  margin: 0
})
/** The part of the city for the ride on these axes, from Singel to the Oudezijds Voorburgwal and from the station to
 * the Dam. */
const CROP = { center: [-43, 27.5], half: [305, 418.5], margin: 70 }
/** Half of the sides of the large map: a wide part of the city around the ride. */
export const AROUND = [880, CROP.half[1] + CROP.margin]
/** The water and the open square before the station are this many metres shorter than the real ones. */
export const SHORTER = 55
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

const [cos, sin] = [Math.cos(HOUSE.turn), Math.sin(HOUSE.turn)]
const door = [HOUSE.x + sin * HOUSE.out, HOUSE.z + cos * HOUSE.out]
/** The world of the ride has the front of the house at 0, 0, and the house looks to +z. */
export const toWorld = (x, z) => {
  const [dx, dz] = [x - door[0], z - door[1]]
  return [dx * cos - dz * sin, dx * sin + dz * cos]
}
export const frame = createFrame({
  ...CROP,
  center: toWorld(...PLAN.fromFrame(...CROP.center)),
  turn: PLAN.turn + HOUSE.turn
})
export const isNear = (x, z) => frame.isInside(x, z, -CROP.margin)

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
export function shiftAt(a, b) {
  const near = Math.min(348, Math.max(-348, a))
  const [from, to] = [valueAt(BAND_FROM, near), valueAt(BAND_TO, near)]
  return SHORTER * Math.min(1, Math.max(0, (from - b) / (from - to)))
}
/** From the plan to the world. */
export const fromPlan = (a, b) => toWorld(...PLAN.fromFrame(a, b + shiftAt(a, b)))
/** From metres from CENTER to the world. */
export const toMoved = (x, z) => fromPlan(...PLAN.toFrame(x, z))

/** The JSON of a download. It stays in the folder `cache`, so the next run does not load it again. */
export async function cached(cache, name, load) {
  const file = join(cache, name)
  if (!existsSync(file)) writeFileSync(file, JSON.stringify(await load()))
  return JSON.parse(readFileSync(file, 'utf8'))
}
export async function getJson(url, options) {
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
export const round = (value, digits = 1) => Number(value.toFixed(digits))
export const toOffset = ({ lat, lon }) => {
  const [x, y] = toRd(lat, lon)
  return [x - CENTER[0], CENTER[1] - y]
}
export const place = point => toMoved(...toOffset(point)).map(value => round(value))

/** A line of places. A long piece gets more points where the city is moved, so it stays on its street. */
export function placeLine(geometry) {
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
/** The rings of a way or a multipolygon, each as [x, z, x, z, ...] in the world. */
export const ringsOf = element =>
  (element.geometry
    ? [placeLine(element.geometry)]
    : joinWays(element.members.filter(m => m.geometry).map(m => placeLine(m.geometry)))
  ).map(ring => ring.flat())

/** The line with less points, at most `rough` metres away from the real one (Douglas-Peucker). */
export function simplify(points, rough) {
  const [first, last] = [points[0], points[points.length - 1]]
  const [dx, dz] = [last[0] - first[0], last[1] - first[1]]
  const length = Math.hypot(dx, dz)
  let [far, away] = [0, rough]
  points.slice(1, -1).forEach(([x, z], i) => {
    const [px, pz] = [x - first[0], z - first[1]]
    const distance = length ? Math.abs(px * dz - pz * dx) / length : Math.hypot(px, pz)
    if (distance > away) [far, away] = [i + 1, distance]
  })
  return far
    ? [
        ...simplify(points.slice(0, far + 1), rough).slice(0, -1),
        ...simplify(points.slice(far), rough)
      ]
    : [first, last]
}
