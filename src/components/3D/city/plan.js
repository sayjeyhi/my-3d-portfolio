import { SplineCurve, Vector2 } from 'three'
import { NORTH } from '../geography.js'
import { angleAt, HORIZON, RADIUS, unbend } from '../ride/map.js'
import { createRandom } from './random.js'

/**
 * Plan of Amsterdam around the streets of the ride, in metres. The colours of the land and the places of the
 * buildings both come from here, so no building can stand in the water.
 *
 * The rings of canals have one middle, the Dam. From there `e` runs to the east and `n` to the north. The river IJ
 * closes the rings in the north. `a` is the angle around the Dam: 0 in the south, positive to the east.
 */
const EAST = { x: -NORTH.z, z: NORTH.x }
const SOUTH_TURN = Math.atan2(-NORTH.x, -NORTH.z)
/** The rings are circles up to this angle on both sides. Then they go straight on to the river. */
const BEND_END = 1.9
const [LEG_E, LEG_N] = [Math.sin(BEND_END), -Math.cos(BEND_END)]

const toDam = (x, z) => [x * EAST.x + (z + RADIUS) * EAST.z, x * NORTH.x + (z + RADIUS) * NORTH.z]
const fromDam = (e, n) => [e * EAST.x + n * NORTH.x, e * EAST.z + n * NORTH.z - RADIUS]
const polar = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r]

const RIVER_HALF = 88
/** Middle of the IJ, as a distance to the north. */
const RIVER = { n: 232, curve: [45, 520], wave: [15, 260] }
const riverAt = e =>
  RIVER.n +
  RIVER.curve[0] * (1 - Math.cos(e / RIVER.curve[1])) +
  RIVER.wave[0] * Math.sin(e / RIVER.wave[1])

/** Canals around the Dam: [distance to the front of quay A, half of the width]. The third is the canal of the ride. */
const RIDE_RING = [14.5, 7]
const RINGS = [
  [-160, 4.5],
  [-118, 4.5],
  [-76, 4.5],
  RIDE_RING,
  [108, 4.5],
  [150, 4.5],
  [192, 4.5],
  [232, 7],
  [560, 6],
  [880, 5]
]
/** The canal belt ends behind the houses of the Singelgracht. Outside of it are the later districts. */
const BELT_END = RADIUS + 254
/** Streets from the Dam to the outside cross the belt at each multiple of this angle. */
const SPOKE = 0.3

/** Canals that leave the belt. The districts lie between them. */
const SPOKES = [-1.35, -0.78, -0.18, 0.42]
const line = (points, half) =>
  points.slice(1).map((point, i) => ({ from: points[i], to: point, half }))
/** Points on a smooth line through the given points. */
const bends = (points, parts) =>
  new SplineCurve(points.map(point => new Vector2(...point)))
    .getPoints(parts)
    .map(({ x, y }) => [x, y])
/** Straight pieces of water: { from: [e, n], to: [e, n], half of the width }. */
const PIECES = [
  // Damrak
  ...line(
    [
      [0, 22],
      [0, 84]
    ],
    6
  ),
  // The Amstel. It is narrow in the old city
  ...line(bends([polar(1.0, 118), polar(1.08, 200), polar(1.16, 330), polar(1.12, 480)], 6), 11),
  ...line(
    bends(
      [polar(1.12, 480), polar(1.17, 640), polar(1.05, 860), polar(1.13, 1120), polar(1.04, 1500)],
      14
    ),
    17
  ),
  ...SPOKES.flatMap(a => line([polar(a, RADIUS + 232), polar(a, 1350)], 5)),
  // Canal and docks on the north side of the river
  ...line(
    [
      [10, 300],
      [60, 620],
      [-30, 900],
      [40, 1400]
    ],
    10
  ),
  ...line(
    [
      [-430, 340],
      [-400, 480]
    ],
    16
  ),
  ...line(
    [
      [390, 340],
      [360, 470]
    ],
    14
  )
]
/** Parks, as lines with round ends. The first is the long Vondelpark. */
const PARKS = [
  { from: polar(-0.48, 570), to: polar(-0.5, 960), half: 48 },
  { from: polar(-1.52, 610), to: polar(-1.56, 730), half: 44 },
  { from: polar(-1.07, 930), to: polar(-1.02, 1050), half: 75 },
  { from: polar(0.78, 640), to: polar(0.86, 690), half: 52 },
  { from: polar(0.13, 620), to: polar(0.17, 650), half: 26 },
  { from: polar(0.68, 1010), to: polar(0.76, 1060), half: 80 },
  { from: polar(1.62, 850), to: polar(1.6, 960), half: 70 },
  { from: [170, 520], to: [220, 680], half: 62 },
  { from: [-620, 640], to: [-560, 720], half: 80 }
]

/** The station stands at the river and closes the middle: half of its length, and [from, to] to the north. */
const STATION = { half: 34, n: [98, 122] }

/** Distance from a point to a line with round ends, less than 0 inside. */
function pieceGap({ from, to, half }, e, n) {
  const [de, dn] = [to[0] - from[0], to[1] - from[1]]
  const t = Math.min(
    1,
    Math.max(0, ((e - from[0]) * de + (n - from[1]) * dn) / (de * de + dn * dn))
  )
  return Math.hypot(e - from[0] - de * t, n - from[1] - dn * t) - half
}

/** Distance to the middle of the rings, also where they go straight on. */
function ringAt(e, n) {
  const a = Math.atan2(e, -n)
  return Math.abs(a) <= BEND_END ? Math.hypot(e, n) : Math.abs(e) * LEG_E + n * LEG_N
}

/** Metres to the closest water, less than 0 in the water. */
export function waterGap(x, z) {
  const [e, n] = toDam(x, z)
  const river = n - riverAt(e)
  const gaps = [Math.abs(river) - RIVER_HALF, ...PIECES.map(piece => pieceGap(piece, e, n))]
  if (river < 0) {
    const ring = ringAt(e, n) - RADIUS
    gaps.push(...RINGS.map(([v, half]) => Math.abs(ring - v) - half))
  }
  return Math.min(...gaps)
}

const parkGap = (x, z) => Math.min(...PARKS.map(park => pieceGap(park, ...toDam(x, z))))
const isStation = (x, z) => {
  const [e, n] = toDam(x, z)
  return Math.abs(e) < STATION.half + 4 && n > STATION.n[0] - 4 && n < STATION.n[1] + 4
}

const float = value => value.toFixed(3)
const pieceCode = ({ from, to, half }) =>
  `piece(dam, vec2(${from.map(float)}), vec2(${to.map(float)}), ${float(half)})`
const smallest = list => list.reduce((all, item) => `min(${all}, ${item})`)
/** The same distances in the language of the graphics card: `waterGap` and `parkGap`, in metres. */
export const PLAN_SHADER = `
  float piece(vec2 p, vec2 from, vec2 to, float width) {
    vec2 way = to - from;
    return distance(p, from + way * clamp(dot(p - from, way) / dot(way, way), 0.0, 1.0)) - width;
  }
  vec2 toDam(vec2 place) {
    vec2 p = place + vec2(0.0, ${float(RADIUS)});
    return vec2(dot(p, vec2(${float(EAST.x)}, ${float(EAST.z)})), dot(p, vec2(${float(
      NORTH.x
    )}, ${float(NORTH.z)})));
  }
  float waterGap(vec2 dam) {
    float river = dam.y - (${float(RIVER.n)} + ${float(
      RIVER.curve[0]
    )} * (1.0 - cos(dam.x / ${float(RIVER.curve[1])}))
      + ${float(RIVER.wave[0])} * sin(dam.x / ${float(RIVER.wave[1])}));
    float gap = abs(river) - ${float(RIVER_HALF)};
    gap = min(gap, ${smallest(PIECES.map(pieceCode))});
    if (river > 0.0) return gap;
    float a = atan(dam.x, -dam.y);
    float ring = abs(a) <= ${float(BEND_END)}
      ? length(dam)
      : abs(dam.x) * ${float(LEG_E)} + dam.y * ${float(LEG_N)};
    ring -= ${float(RADIUS)};
    float canal = ${smallest(RINGS.map(([v, half]) => `abs(ring - ${float(v)}) - ${float(half)}`))};
    // Bridges, where the streets from the Dam cross the canals
    float side = abs(a - ${float(SPOKE)} * floor(a / ${float(SPOKE)} + 0.5)) * length(dam);
    if (ring < ${float(BELT_END - RADIUS)} && abs(a) < ${float(
      BEND_END
    )}) canal = max(canal, 3.5 - side);
    return min(gap, canal);
  }
  float parkGap(vec2 dam) { return ${smallest(PARKS.map(pieceCode))}; }
`

/** Corners and sides of a rectangle on the ground. Local +z looks to `turn`. */
export function footprint(x, z, turn, [x0, x1], [z0, z1]) {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  const points = []
  const parts = Math.ceil((x1 - x0) / 5)
  for (let i = 0; i <= parts; i++) {
    const a = x0 + ((x1 - x0) * i) / parts
    for (const b of [z0, (z0 + z1) / 2, z1])
      points.push([x + a * cos + b * sin, z - a * sin + b * cos])
  }
  return points
}

/** Size of a simple house, with its front at z = 0. */
export const HOUSE = [
  [-3.2, 3.2],
  [-9, 0]
]
/** Size of half a block of a district. */
export const TERRACE = [
  [-19.5, 19.5],
  [-10, 10]
]
const HOUSE_STEP = 6.5
/** Fronts of the streets of the ride that go on where the near city ends: [v, turn]. */
const RIDE_ROWS = [
  [0, 0],
  [-22, Math.PI],
  [-30, 0],
  [29, Math.PI],
  [51, 0],
  [63, Math.PI]
]

/** Rows of canal houses along the rings: [x, z, turn, height], each with its front to a canal. */
export function placeBelt() {
  const random = createRandom(61)
  const houses = []
  const add = (e, n, turn) => {
    const [x, z] = fromDam(e, n)
    const isFree = footprint(x, z, turn, ...HOUSE).every(
      ([px, pz]) => waterGap(px, pz) > 3 && !isStation(px, pz)
    )
    if (isFree) houses.push([x, z, turn, random.between(0.85, 1.12)])
  }
  const rows = RINGS.filter(ring => ring !== RIDE_RING && RADIUS + ring[0] < BELT_END).flatMap(
    ([v, half]) => [
      [v - half - 4, 0],
      [v + half + 4, Math.PI]
    ]
  )
  for (const [v, turn] of [...rows, ...RIDE_ROWS]) {
    const isRide = RIDE_ROWS.some(row => row[0] === v)
    const r = RADIUS + v
    // The narrow side of a house is on the inside of the curve
    const step = HOUSE_STEP / Math.min(r, turn ? r : r - 9)
    for (let a = -BEND_END + step / 2; a < BEND_END; a += step) {
      if (isRide && Math.abs(a + SOUTH_TURN) < angleAt(HORIZON) + step / 2) continue
      // Close to the Dam only each second street goes on
      const spoke = r < 150 ? 2 * SPOKE : SPOKE
      if (Math.abs(a - spoke * Math.round(a / spoke)) * r < 7) continue
      add(...polar(a, r), a + SOUTH_TURN + turn)
    }
    for (const side of [-1, 1]) {
      for (let t = HOUSE_STEP; t < 400; t += HOUSE_STEP) {
        const [e, n] = [side * (LEG_E * r - LEG_N * t), LEG_N * r + LEG_E * t]
        if (n > riverAt(e) - RIVER_HALF || side * e < 0) break
        add(e, n, side * BEND_END + SOUTH_TURN + turn)
      }
    }
  }
  // Both sides of the Damrak
  for (const side of [-1, 1])
    for (let n = 28; n < 82; n += HOUSE_STEP) add(side * 11, n, SOUTH_TURN - (side * Math.PI) / 2)
  return houses
}

/** A place for `Instances`, which uses the plan of the ride. */
export function toRide([x, z, turn, size], raised = 0) {
  const [u, v] = unbend(x, z)
  return [u, v, turn - angleAt(u), size, raised]
}

/** Edge of the city in one direction. It is not a perfect circle. */
export const CITY = 1500
const isCity = (x, z) => {
  const angle = Math.atan2(x, z)
  const edge = CITY * (0.84 + 0.07 * Math.sin(angle * 3 + 1) + 0.05 * Math.sin(angle * 7 + 4))
  return Math.hypot(x, z) < edge
}

/** Blocks of the districts outside of the belt: [x, z, turn, height, length], and trees: [x, z]. */
export function placeDistricts() {
  const random = createRandom(17)
  const blocks = []
  const trees = []

  /** Straight streets that fill the area where `isInside` is true. The middle is [e, n]. */
  const fill = ([e0, n0], turn, isInside) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const add = (a, b, length) => {
      const [x0, z0] = fromDam(e0, n0)
      const [x, z] = [x0 + a * cos + b * sin, z0 - a * sin + b * cos]
      const size = TERRACE[0].map(value => value * length)
      const isFree = footprint(x, z, turn, size, TERRACE[1]).every(
        ([px, pz]) =>
          isCity(px, pz) &&
          waterGap(px, pz) > 6 &&
          parkGap(px, pz) > 7 &&
          isInside(...toDam(px, pz))
      )
      if (isFree) blocks.push([x, z, turn, random.between(0.82, 1.2), length])
      return isFree
    }
    for (let row = -45; row <= 45; row++) {
      // Now and then a wide street with trees
      const b = row * 33 + Math.floor(row / 4) * 9
      for (let column = -20; column <= 20; column++) {
        for (const half of [-19.6, 19.6]) {
          const a = column * 91 + half
          if (add(a, b, 1)) continue
          // Shorter blocks fill the space at the water and the parks
          for (const quarter of [-9.8, 9.8]) add(a + quarter, b, 0.5)
        }
      }
    }
  }

  const bounds = [-2.3, ...SPOKES, 1.1, 2.3]
  bounds.slice(1).forEach((to, i) => {
    const from = bounds[i]
    const middle = (from + to) / 2
    fill(polar(middle, 800), middle + SOUTH_TURN + [0.1, -0.06, 0, 0.05, -0.1, 0.08][i], (e, n) => {
      const [a, r] = [Math.atan2(e, -n), ringAt(e, n)]
      return n < riverAt(e) && r > BELT_END + 6 && a > from && a < to
    })
  })
  // The north side, on both sides of its canal
  const isNorth = (e, n) => n > riverAt(e)
  fill([-500, 700], SOUTH_TURN + 0.16, (e, n) => isNorth(e, n) && e < 15)
  fill([500, 700], SOUTH_TURN - 0.12, (e, n) => isNorth(e, n) && e > 15)

  const plant = (e, n, gap) => {
    const [x, z] = fromDam(e, n)
    // The near streets have trees of their own
    const [u, v] = unbend(x, z)
    if (Math.abs(u) < HORIZON + 5 && v > -70 && v < 102) return
    if (waterGap(x, z) > gap && !isStation(x, z)) trees.push([x, z])
  }
  for (const { from, to, half } of PARKS) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    for (let i = 0; i < (length + half) * half * 0.022; i++) {
      const t = random.next()
      const [angle, r] = [random.between(0, 6.283), (half - 4) * Math.sqrt(random.next())]
      plant(
        from[0] + (to[0] - from[0]) * t + Math.cos(angle) * r,
        from[1] + (to[1] - from[1]) * t + Math.sin(angle) * r,
        3
      )
    }
  }
  // Rows of trees on the quays
  for (const [v, half] of RINGS) {
    for (const side of [-1, 1]) {
      const r = RADIUS + v + side * (half + 1.8)
      for (let a = -BEND_END; a < BEND_END; a += 15 / r) plant(...polar(a, r), 1)
    }
  }
  return { blocks, trees }
}

/** The station and the palace on the Dam. `standing` gives tools that look to the north. */
export function addLandmarks(at) {
  const tools = at(...fromDam(0, 0), SOUTH_TURN + Math.PI)
  const { box, pipe } = tools
  const [brick, stone, roof] = ['#8a4632', '#cdbf9f', '#6f7f86']
  const [from, to] = STATION.n
  const { half } = STATION
  // Long front with two towers, and the round roofs over the tracks
  box('stone', [-half, -2, from], [half, 11, from + 8], brick, 'b')
  box('stone', [-9, -2, from - 2], [9, 16, from + 8], brick, 'b')
  for (const x of [-10, 10])
    box('stone', [x - 2.5, -2, from - 3], [x + 2.5, 24, from + 3], brick, 'b')
  for (const z of [from + 12, to - 4])
    pipe(
      'stone',
      [
        [-half - 0.1, 3, z],
        [-half, 3, z],
        [half, 3, z],
        [half + 0.1, 3, z]
      ],
      [0, 5.5, 5.5, 0],
      roof,
      16
    )
  // Palace
  box('stone', [-22, -2, -14], [22, 17, 12], stone, 'b')
  box('stone', [-20, 17, -12], [20, 20, 10], roof, 'b')
  box('stone', [-4, 20, -5], [4, 25, 3], stone, 'b')
  pipe(
    'stone',
    [
      [0, 25, -1],
      [0, 29, -1],
      [0, 32, -1]
    ],
    [4, 3, 0],
    roof,
    12
  )
}
