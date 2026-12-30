import { MathUtils, SplineCurve, Vector2 } from 'three'
import { frame, LANDMARKS } from '../ride/map.js'
import { createRandom } from './random.js'

/**
 * Plan of Amsterdam around the real map of the ride, in metres. Only the dive shows it, and it is simple. The colours
 * of the land and the places of the buildings both come from here, so no building can stand in the water.
 *
 * The rings of canals have one middle, the Dam. From there `n` runs to Central Station and the river IJ, which closes
 * the rings, and `e` runs to the right of it. `a` is the angle around the Dam: 0 away from the river, positive to `e`.
 */
const DAM = LANDMARKS.find(({ name }) => name === 'Royal Palace')
const UP = { x: Math.sin(frame.turn), z: -Math.cos(frame.turn) }
const RIGHT = { x: -UP.z, z: UP.x }
const DOWN_TURN = Math.atan2(-UP.x, -UP.z)
/** Distance from the Dam to the houses at the Singel. */
const RADIUS = 325
/** The rings are circles up to this angle on both sides. Then they go straight on to the river. */
const BEND_END = 1.9
const [LEG_E, LEG_N] = [Math.sin(BEND_END), -Math.cos(BEND_END)]

const toDam = (x, z) => {
  const [dx, dz] = [x - DAM.x, z - DAM.z]
  return [dx * RIGHT.x + dz * RIGHT.z, dx * UP.x + dz * UP.z]
}
const fromDam = (e, n) => [DAM.x + e * RIGHT.x + n * UP.x, DAM.z + e * RIGHT.z + n * UP.z]
/** The real map covers this part. There is nothing of the plan in it. */
const isInRide = (x, z) => frame.isInside(x, z, -frame.margin - 12)
const polar = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r]

const RIVER_HALF = 88
/** Middle of the IJ, right behind the real map. */
const RIVER = {
  n: frame.toFrame(DAM.x, DAM.z)[1] + frame.half[1] + frame.margin + RIVER_HALF - 25,
  curve: [45, 520],
  wave: [15, 260]
}
const riverAt = e =>
  RIVER.n +
  RIVER.curve[0] * (1 - Math.cos(e / RIVER.curve[1])) +
  RIVER.wave[0] * Math.sin(e / RIVER.wave[1])

/** Canals around the Dam: [distance to the front of quay A, half of the width]. The fourth is the Singel. */
const RINGS = [
  [-160, 4.5],
  [-118, 4.5],
  [-76, 4.5],
  [14.5, 7],
  [108, 4.5],
  [150, 4.5],
  [192, 4.5],
  [232, 7]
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
  // The Amstel. It is narrow in the old city
  ...line(bends([polar(1.0, 203), polar(1.08, 285), polar(1.16, 415), polar(1.12, 565)], 6), 11),
  ...line(
    bends(
      [polar(1.12, 565), polar(1.17, 700), polar(1.05, 860), polar(1.13, 1120), polar(1.04, 1500)],
      14
    ),
    17
  ),
  ...SPOKES.flatMap(a => line([polar(a, RADIUS + 232), polar(a, 1350)], 5)),
  // Canal and docks on the north side of the river
  ...line(
    [
      [10, RIVER.n + 68],
      [60, RIVER.n + 390],
      [-30, RIVER.n + 670],
      [40, RIVER.n + 1170]
    ],
    10
  ),
  ...line(
    [
      [-430, RIVER.n + 108],
      [-400, RIVER.n + 248]
    ],
    16
  ),
  ...line(
    [
      [390, RIVER.n + 108],
      [360, RIVER.n + 238]
    ],
    14
  )
]
/** Parks, as lines with round ends. The first is the long Vondelpark. */
const PARKS = [
  { from: polar(-0.48, 655), to: polar(-0.5, 1045), half: 48 },
  { from: polar(-1.52, 695), to: polar(-1.56, 815), half: 44 },
  { from: polar(-1.07, 1015), to: polar(-1.02, 1135), half: 75 },
  { from: polar(0.78, 725), to: polar(0.86, 775), half: 52 },
  { from: polar(0.13, 705), to: polar(0.17, 735), half: 26 },
  { from: polar(0.68, 1095), to: polar(0.76, 1145), half: 80 },
  { from: polar(1.62, 935), to: polar(1.6, 1045), half: 70 },
  { from: [170, RIVER.n + 288], to: [220, RIVER.n + 448], half: 62 },
  { from: [-620, RIVER.n + 408], to: [-560, RIVER.n + 488], half: 80 }
]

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
    vec2 p = place - vec2(${float(DAM.x)}, ${float(DAM.z)});
    return vec2(
      dot(p, vec2(${float(RIGHT.x)}, ${float(RIGHT.z)})),
      dot(p, vec2(${float(UP.x)}, ${float(UP.z)}))
    );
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
/** Rows of canal houses along the rings: [x, z, turn, height], each with its front to a canal. */
export function placeBelt() {
  const random = createRandom(61)
  const houses = []
  const add = (e, n, turn) => {
    const [x, z] = fromDam(e, n)
    const isFree = footprint(x, z, turn, ...HOUSE).every(
      ([px, pz]) => waterGap(px, pz) > 3 && !isInRide(px, pz)
    )
    if (isFree) houses.push([x, z, turn, random.between(0.85, 1.12)])
  }
  const rows = RINGS.filter(ring => RADIUS + ring[0] < BELT_END).flatMap(([v, half]) => [
    [v - half - 4, 0],
    [v + half + 4, Math.PI]
  ])
  for (const [v, turn] of rows) {
    const r = RADIUS + v
    // The narrow side of a house is on the inside of the curve
    const step = HOUSE_STEP / Math.min(r, turn ? r : r - 9)
    for (let a = -BEND_END + step / 2; a < BEND_END; a += step) {
      // Close to the Dam only each second street goes on
      const spoke = r < 150 ? 2 * SPOKE : SPOKE
      if (Math.abs(a - spoke * Math.round(a / spoke)) * r < 7) continue
      add(...polar(a, r), a + DOWN_TURN + turn)
    }
    for (const side of [-1, 1]) {
      for (let t = HOUSE_STEP; t < 1300; t += HOUSE_STEP) {
        const [e, n] = [side * (LEG_E * r - LEG_N * t), LEG_N * r + LEG_E * t]
        if (n > riverAt(e) - RIVER_HALF || side * e < 0) break
        add(e, n, side * BEND_END + DOWN_TURN + turn)
      }
    }
  }
  return houses
}

/** About the radius of the city, in metres from the Dam. */
const CITY = 1500

/**
 * Neighbourhoods outside of the belt: [e, n] of their middle, the turn and the size of their streets, and
 * whether they are built. Each fills its own part of the land, so streets meet at odd angles where two meet.
 * Some at the outside stay fields, so the edge of the city has no simple shape.
 */
const NEIGHBOURHOODS = (() => {
  const random = createRandom(29)
  const list = []
  while (list.length < 72) {
    const [a, r] = [random.between(-Math.PI, Math.PI), random.between(BELT_END + 40, CITY * 1.08)]
    const [e, n] = polar(a, r)
    // Not too close to another middle, so no neighbourhood is tiny
    if (list.some(other => Math.hypot(other.e - e, other.n - n) < 150)) continue
    const outside = MathUtils.smoothstep(r, CITY * 0.55, CITY * 1.05)
    list.push({
      e,
      n,
      // Close to the belt the streets look to the middle, as in the real city. Further out anything goes.
      turn: a + DOWN_TURN + random.between(-0.25, 0.25) + outside * random.between(-1.2, 1.2),
      row: random.between(28, 38),
      column: random.between(86, 104),
      isBuilt: random.next() > outside * 0.85,
      // Blocks at the edge of a built neighbourhood go missing now and then
      ragged: outside
    })
  }
  // Villages out in the fields
  for (let i = 0; i < 7; i++) {
    const [a, r] = [random.between(-Math.PI, Math.PI), random.between(CITY * 1.12, CITY * 1.32)]
    const [e, n] = polar(a, r)
    list.push({
      e,
      n,
      turn: random.between(0, Math.PI),
      row: random.between(30, 40),
      column: random.between(88, 100),
      isBuilt: true,
      ragged: 0.6,
      village: random.between(70, 130)
    })
  }
  return list
})()

/** Metres from [e, n] to the border of the neighbourhood `index`. Less than 0 outside of it. */
function insideOf(index, e, n) {
  const own = NEIGHBOURHOODS[index]
  const near = (own.e - e) ** 2 + (own.n - n) ** 2
  let gap = own.village ? own.village - Math.sqrt(near) : Infinity
  for (const [other, length] of own.around) {
    const far = (other.e - e) ** 2 + (other.n - n) ** 2
    gap = Math.min(gap, (far - near) / (2 * length))
  }
  return gap
}
// Only close neighbourhoods can share a border. Their distance is the divisor above.
for (const hood of NEIGHBOURHOODS)
  hood.around = NEIGHBOURHOODS.filter(other => other !== hood)
    .map(other => [other, Math.hypot(other.e - hood.e, other.n - hood.n)])
    .filter(([, length]) => length < 900)

/** Winding roads from the belt out into the fields, as lists of [e, n]. The houses keep away from them. */
const ROADS = (() => {
  const random = createRandom(43)
  return Array.from({ length: 9 }, (_, i) => {
    let a = (i / 9) * Math.PI * 2 + random.between(-0.25, 0.25)
    let heading = a
    let [e, n] = polar(a, BELT_END - 10)
    const points = [[e, n]]
    for (let step = 0; step < 40; step++) {
      // The road turns a little, but on the whole it goes outside
      heading += random.between(-0.32, 0.32) + 0.25 * Math.sin(a - heading)
      e += Math.sin(heading) * 65
      n -= Math.cos(heading) * 65
      a = Math.atan2(e, -n)
      points.push([e, n])
      if (Math.hypot(e, n) > CITY * 1.75) break
    }
    return points
  })
})()
const ROAD_HALF = 6
const ROAD_PIECES = ROADS.flatMap(points =>
  points.slice(1).map((to, i) => ({ from: points[i], to, half: ROAD_HALF }))
)
/** Metres to the closest road. Pieces are 65 m long, so a far one is skipped by the distance to its start. */
function roadGap(e, n) {
  let gap = Infinity
  for (const piece of ROAD_PIECES)
    if (Math.abs(piece.from[0] - e) < gap + 80 && Math.abs(piece.from[1] - n) < gap + 80)
      gap = Math.min(gap, pieceGap(piece, e, n))
  return gap
}

/** Blocks of the districts outside of the belt: [x, z, turn, height, length], and trees: [x, z]. */
export function placeDistricts() {
  const random = createRandom(17)
  const blocks = []
  const trees = []
  const isAfterBelt = (e, n) => ringAt(e, n) > BELT_END + 6 || n > riverAt(e) + RIVER_HALF

  NEIGHBOURHOODS.forEach((hood, index) => {
    if (!hood.isBuilt) return
    const { turn, row: rowStep, column: columnStep } = hood
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const [x0, z0] = fromDam(hood.e, hood.n)
    const add = (a, b, length) => {
      const [x, z] = [x0 + a * cos + b * sin, z0 - a * sin + b * cos]
      if (insideOf(index, ...toDam(x, z)) < 5) return false
      const size = TERRACE[0].map(value => value * length)
      const isFree = footprint(x, z, turn, size, TERRACE[1]).every(([px, pz]) => {
        const [e, n] = toDam(px, pz)
        return (
          insideOf(index, e, n) > 5 &&
          isAfterBelt(e, n) &&
          !isInRide(px, pz) &&
          waterGap(px, pz) > 6 &&
          parkGap(px, pz) > 7 &&
          roadGap(e, n) > 3
        )
      })
      if (isFree && random.next() > hood.ragged * 0.35)
        blocks.push([x, z, turn, random.between(0.82, 1.2), length])
      return isFree
    }
    for (let row = -16; row <= 16; row++) {
      // Now and then a wide street with trees
      const b = row * rowStep + Math.floor(row / 4) * 9
      for (let column = -6; column <= 6; column++) {
        for (const half of [-19.6, 19.6]) {
          const a = column * columnStep + half
          if (add(a, b, 1)) continue
          // Shorter blocks fill the space at the water and the parks
          for (const quarter of [-9.8, 9.8]) add(a + quarter, b, 0.5)
        }
      }
    }
  })

  const plant = (e, n, gap) => {
    const [x, z] = fromDam(e, n)
    // The real map has trees of its own
    if (!isInRide(x, z) && waterGap(x, z) > gap) trees.push([x, z])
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

/** Size of the map of the town, in metres on each side of the middle, and in pixels. */
export const TOWN_MAP = { extent: 2600, size: 1024 }

/**
 * Picture of the land seen from above. Red: built town, green: roads. The land shader reads it, so the
 * town ends exactly where the houses end, and the roads go on through the fields.
 */
export function bakeTown(blocks, houses) {
  const { extent, size } = TOWN_MAP
  const pixel = (2 * extent) / size
  const town = new Float32Array(size * size)
  const road = new Float32Array(size * size)
  const toPixel = value => Math.floor((value + extent) / pixel)
  const disc = (map, x, z, radius, value = 1) => {
    const [cx, cz, reach] = [toPixel(x), toPixel(z), Math.ceil(radius / pixel)]
    for (let j = cz - reach; j <= cz + reach; j++)
      for (let i = cx - reach; i <= cx + reach; i++) {
        if (i < 0 || j < 0 || i >= size || j >= size) continue
        const gap = Math.hypot((i - cx) * pixel, (j - cz) * pixel)
        if (gap <= radius) map[j * size + i] = Math.max(map[j * size + i], value)
      }
  }
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const [e, n] = toDam(-extent + (i + 0.5) * pixel, -extent + (j + 0.5) * pixel)
      if (ringAt(e, n) < BELT_END + 4 && n < riverAt(e)) town[j * size + i] = 1
    }
  for (const [x, z, , , length] of blocks) disc(town, x, z, 14 + 10 * length)
  for (const [x, z] of houses) disc(town, x, z, 9)
  for (const points of ROADS)
    points.slice(1).forEach((to, k) => {
      const from = points[k]
      const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (pixel * 0.5))
      for (let t = 0; t <= steps; t++) {
        const [x, z] = fromDam(
          from[0] + ((to[0] - from[0]) * t) / steps,
          from[1] + ((to[1] - from[1]) * t) / steps
        )
        disc(road, x, z, ROAD_HALF)
      }
    })
  // Soft edges, so the picture has no steps of pixels
  const blur = (map, reach) => {
    const copy = new Float32Array(map.length)
    for (const [di, dj] of [
      [1, 0],
      [0, 1]
    ]) {
      copy.set(map)
      for (let j = 0; j < size; j++)
        for (let i = 0; i < size; i++) {
          let sum = 0
          for (let k = -reach; k <= reach; k++) {
            const [a, b] = [
              Math.min(size - 1, Math.max(0, i + k * di)),
              Math.min(size - 1, Math.max(0, j + k * dj))
            ]
            sum += copy[b * size + a]
          }
          map[j * size + i] = sum / (2 * reach + 1)
        }
    }
  }
  blur(town, 2)
  blur(road, 1)
  const data = new Uint8Array(size * size * 4)
  for (let p = 0; p < size * size; p++) {
    data[p * 4] = Math.round(255 * town[p])
    data[p * 4 + 1] = Math.round(255 * Math.min(1, road[p] * 1.6))
    data[p * 4 + 3] = 255
  }
  return data
}

/** Rows of simple houses around the map, so a street or a canal at its edge does not end in the sky. */
export function placeEdge() {
  const random = createRandom(61)
  const { half, margin, fromFrame } = frame
  const middle = fromFrame(0, 0)
  const houses = []
  for (const axis of [0, 1])
    for (const side of [-1, 1]) {
      const out = side * (half[axis] + margin - 1)
      const inward = fromFrame(...(axis ? [0, -side] : [-side, 0]))
      const turn = Math.atan2(inward[0] - middle[0], inward[1] - middle[1])
      const long = half[1 - axis] + margin
      for (let along = -long; along < long; along += 6.4) {
        const [x, z] = fromFrame(...(axis ? [along, out] : [out, along]))
        // Only the river behind the station stays open. At the end of a canal there is a house too
        const isAtRiver = axis === 1 && side < 0
        if (!isAtRiver || waterGap(x, z) > 2) houses.push([x, z, turn, random.between(1, 1.15)])
      }
    }
  return houses
}
