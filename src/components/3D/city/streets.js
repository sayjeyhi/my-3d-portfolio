import {
  CANAL,
  CROSSING_HALF,
  CROSSINGS,
  END,
  FENCE,
  heightAt,
  HORIZON,
  RADIUS,
  STOP_WIDTH,
  STOPS,
  VIEW_END,
  WATER_Y
} from '../ride/map'
import { addHouse } from './houses'
import { createMesher } from './mesher'
import { isInStairs } from './places'
import { createRandom } from './random'

/** Width of the house with the office, in metres. */
export const HOME_WIDTH = 5.4

const STREET = '#735a4b'
const PAVEMENT = '#7f7b74'
const KERB = '#8b867d'
const ASPHALT = '#615b52'
const RED = '#7c4a40'
const IRON = '#15181a'

/** Parts of the map between the crossings, up to `end`: [from u, to u]. */
const segments = end =>
  [-end, ...CROSSINGS.flatMap(u => [u - CROSSING_HALF, u + CROSSING_HALF]), end].reduce(
    (pairs, u, i, all) => (i % 2 ? [...pairs, [all[i - 1], u]] : pairs),
    []
  )
const SEGMENTS = segments(VIEW_END)
const GROUND = segments(HORIZON)

/**
 * A street that crosses the canal ends at a small street with houses: [end of the crossing, front of the houses,
 * turn of the houses].
 */
const CLOSINGS = [
  [-30, -45, 0],
  [61.4, 78, Math.PI]
]
/** Half of the length of such a row of houses. */
export const CLOSING_HALF = 14

/** Rows of houses: [front v, turn, stop in this row]. */
export const ROWS = [
  [0, 0, 'contact'],
  [-22, Math.PI, null],
  [-30, 0, null],
  [29, Math.PI, 'projects'],
  [51, 0, 'talks'],
  [63, Math.PI, 'books']
]

/** Flat strip of the plan that follows the curve and the bridges. */
function strip({ quad }, material, [u0, u1], [v0, v1], y, color) {
  const columns = Math.max(1, Math.ceil((u1 - u0) / 6))
  const rows = v0 < CANAL[1] && v1 > CANAL[0] ? 24 : 1
  for (let i = 0; i < columns; i++) {
    for (let k = 0; k < rows; k++) {
      const [a, b] = [i, i + 1].map(n => u0 + ((u1 - u0) * n) / columns)
      const [c, d] = [k, k + 1].map(n => v0 + ((v1 - v0) * n) / rows)
      const at = (u, v) => [u, y + (rows > 1 ? heightAt((u0 + u1) / 2, v) : 0), v]
      quad(material, [at(a, d), at(b, d), at(b, c), at(a, c)], color, [
        [a, -d],
        [b, -d],
        [b, -c],
        [a, -c]
      ])
    }
  }
}

/** Upright strip along u. `side` 1 faces +v. */
function upright({ quad }, material, [u0, u1], v, [y0, y1], side, color) {
  const columns = Math.max(1, Math.ceil((u1 - u0) / 6))
  for (let i = 0; i < columns; i++) {
    let [a, b] = [i, i + 1].map(n => u0 + ((u1 - u0) * n) / columns)
    if (side < 0) [a, b] = [b, a]
    quad(
      material,
      [
        [a, y0, v],
        [b, y0, v],
        [b, y1, v],
        [a, y1, v]
      ],
      color,
      [
        [a, y0],
        [b, y0],
        [b, y1],
        [a, y1]
      ]
    )
  }
}

/** Upright face across the street at u. `side` 1 faces +u. */
function across({ quad }, material, u, [v0, v1], [y0, y1], side, color) {
  const [near, far] = side > 0 ? [v1, v0] : [v0, v1]
  quad(
    material,
    [
      [u, y0, near],
      [u, y0, far],
      [u, y1, far],
      [u, y1, near]
    ],
    color
  )
}

/** Raised pavement with a kerb. `side` is the side of the street. */
function pavement(tools, range, [v0, v1], side) {
  const kerb = side > 0 ? v1 : v0
  const [low, high] = side > 0 ? [v0, v1 - 0.18] : [v0 + 0.18, v1]
  strip(tools, 'pavement', range, [low, high], 0.08, PAVEMENT)
  strip(tools, 'stone', range, side > 0 ? [high, kerb] : [kerb, low], 0.08, KERB)
  upright(tools, 'stone', range, kerb, [-0.02, 0.08], side, KERB)
  across(tools, 'stone', range[0], [v0, v1], [-0.02, 0.08], -1, KERB)
  across(tools, 'stone', range[1], [v0, v1], [-0.02, 0.08], 1, KERB)
}

function buildGround(mesher) {
  const { plan } = mesher
  // A layer under everything, so no gap between two parts shows the sky or the water
  const under = [
    [-64, CANAL[0] - 0.2],
    [CANAL[1] + 0.2, 100]
  ]
  for (const range of under) strip(plan, 'street', [-HORIZON, HORIZON], range, -0.12, '#574840')
  for (const range of GROUND) {
    // Back street
    pavement(plan, range, [-30, -28.7], 1)
    strip(plan, 'street', range, [-28.7, -23.3], 0, STREET)
    pavement(plan, range, [-23.3, -22], -1)
    // Gardens
    strip(plan, 'grass', range, [-12.4, -9.6], 0.02, '#55703a')
    strip(plan, 'grass', range, [38.6, 41.4], 0.02, '#55703a')
    // Both quays: pavement, street, strip with trees, stone edge
    pavement(plan, range, [0, 1.7], 1)
    strip(plan, 'street', range, [1.7, 6.1], 0, STREET)
    strip(plan, 'street', range, [6.1, 7.15], 0.012, '#574840')
    pavement(plan, range, [27.3, 29], -1)
    strip(plan, 'street', range, [22.9, 27.3], 0, STREET)
    strip(plan, 'street', range, [21.85, 22.9], 0.012, '#574840')
    // Tram street with red lanes for bikes
    pavement(plan, range, [51, 52.6], 1)
    pavement(plan, range, [61.4, 63], -1)
  }
  for (const [side, edge] of [
    [1, CANAL[0]],
    [-1, CANAL[1]]
  ]) {
    const all = [-HORIZON, HORIZON]
    const inner = edge - side * 0.36
    upright(plan, 'brick', all, edge, [WATER_Y - 1.5, 0.02], side, '#53443b')
    for (const range of GROUND) {
      strip(
        plan,
        'stone',
        range,
        [Math.min(edge + side * 0.05, inner), Math.max(edge + side * 0.05, inner)],
        0.14,
        KERB
      )
      upright(plan, 'stone', range, inner, [0, 0.14], -side, KERB)
      upright(plan, 'stone', range, edge + side * 0.05, [-0.2, 0.14], side, KERB)
    }
  }
  const long = [-HORIZON, HORIZON]
  strip(plan, 'asphalt', [-FENCE, FENCE], [54.5, 59.5], 0, ASPHALT)
  // Behind the fences the trams go on through grass, where no bike can ride
  for (const range of [
    [-HORIZON, -FENCE],
    [FENCE, HORIZON]
  ])
    strip(plan, 'grass', range, [54.5, 59.5], 0, '#55703a')
  strip(plan, 'asphalt', long, [52.6, 54.4], 0.004, RED)
  strip(plan, 'asphalt', long, [59.6, 61.4], 0.004, RED)
  strip(plan, 'stone', long, [54.4, 54.5], 0.006, '#c9c6bd')
  strip(plan, 'stone', long, [59.5, 59.6], 0.006, '#c9c6bd')
  for (const v of TRACKS) {
    for (const rail of [-0.72, 0.72]) {
      strip(plan, 'rail', long, [v + rail - 0.035, v + rail + 0.035], 0.012, '#bcbfc1')
      strip(plan, 'stone', long, [v + rail + 0.035, v + rail + 0.085], 0.01, '#17181a')
    }
  }

  // Streets that cross the canal
  for (const u of CROSSINGS) {
    const lane = [u - 3, u + 3]
    for (const range of [
      [-30, -21],
      [-21, CANAL[0] - 1.5],
      [CANAL[1] + 1.5, 40],
      [40, 52.6]
    ]) {
      strip(plan, 'street', [u - 4, u + 4], range, 0.002, STREET)
    }
    for (const range of [
      [-22, 0],
      [29, 51]
    ]) {
      for (const side of [-1, 1]) {
        const walk = side < 0 ? [u - 4, u - 3] : [u + 3, u + 4]
        strip(plan, 'pavement', walk, range, 0.08, PAVEMENT)
        upright(plan, 'stone', walk, range[0], [-0.02, 0.08], -1, KERB)
        upright(plan, 'stone', walk, range[1], [-0.02, 0.08], 1, KERB)
        const edge = u + side * 3
        // The kerb looks to the middle of the street
        const [near, far] = side > 0 ? range : [range[1], range[0]]
        plan.quad(
          'stone',
          [
            [edge, 0, near],
            [edge, 0, far],
            [edge, 0.08, far],
            [edge, 0.08, near]
          ],
          KERB
        )
      }
    }
    for (const [end, front, turn] of CLOSINGS) {
      const side = turn ? -1 : 1
      const kerb = front + side * 1.5
      const row = [u - CLOSING_HALF, u + CLOSING_HALF]
      // From the crossing along the corner houses, and the small street in front of the row
      const corner = turn ? 73 : -40
      strip(
        plan,
        'street',
        [u - 4, u + 4],
        [end, corner].sort((a, b) => a - b),
        0.002,
        STREET
      )
      strip(
        plan,
        'street',
        row,
        [corner, kerb].sort((a, b) => a - b),
        0.002,
        STREET
      )
      pavement(
        plan,
        row,
        [front, kerb].sort((a, b) => a - b),
        side
      )
    }
    // A zebra at both ends of the tram street
    for (let i = 0; i < 6; i++)
      strip(plan, 'stone', [u - 2.7 + i, u - 2.2 + i], [55, 59], 0.008, '#d6d3ca')
    buildBridge(mesher, u, lane)
  }
}

/** Middle of the two tram tracks. */
export const TRACKS = [55.8, 58.2]

/** Brick bridge with one arch, stone edges and iron railings. */
function buildBridge({ plan }, u, lane) {
  const [from, to] = [CANAL[0] - 1.5, CANAL[1] + 1.5]
  strip(plan, 'street', lane, [from, to], 0.004, STREET)
  for (const side of [-1, 1]) {
    const edge = u + side * 4
    const walk = side < 0 ? [edge, u - 3] : [u + 3, edge]
    strip(plan, 'pavement', walk, [from, to], 0.1, PAVEMENT)
    upright(plan, 'stone', walk, from, [-0.05, 0.1], -1, KERB)
    upright(plan, 'stone', walk, to, [-0.05, 0.1], 1, KERB)
    // The outer side, where the bridge is above the street
    for (const [a, b] of [
      [from, CANAL[0]],
      [CANAL[1], to]
    ]) {
      const [p, q] = side > 0 ? [b, a] : [a, b]
      plan.quad(
        'stone',
        [
          [edge, -0.05, p],
          [edge, -0.05, q],
          [edge, heightAt(u, q) + 0.1, q],
          [edge, heightAt(u, p) + 0.1, p]
        ],
        KERB
      )
    }
  }
  // Kerbs between the pavements and the street
  for (let i = 0; i < 24; i++) {
    const [a, b] = [i, i + 1].map(n => from + ((to - from) * n) / 24)
    for (const side of [-1, 1]) {
      const [p, q] = side > 0 ? [a, b] : [b, a]
      const [x, low, high] = [u + side * 3, heightAt(u, p), heightAt(u, q)]
      plan.quad(
        'stone',
        [
          [x, low - 0.05, p],
          [x, high - 0.05, q],
          [x, high + 0.1, q],
          [x, low + 0.1, p]
        ],
        KERB
      )
    }
  }
  const top = v => heightAt(u, v) + 0.12
  const middle = (CANAL[0] + CANAL[1]) / 2
  const arch = v => {
    const x = (v - middle) / 5.6
    return Math.abs(x) >= 1
      ? WATER_Y - 1
      : WATER_Y - 0.5 + (heightAt(u, middle) + 0.98 - WATER_Y) * Math.sqrt(1 - x * x) - 0.5
  }
  const parts = 40
  for (let i = 0; i < parts; i++) {
    const [a, b] = [i, i + 1].map(n => CANAL[0] + ((CANAL[1] - CANAL[0]) * n) / parts)
    for (const side of [-1, 1]) {
      const x = u + side * 4.05
      const order = side > 0 ? [b, a] : [a, b]
      const [p, q] = order
      const uvs = [
        [p, arch(p)],
        [q, arch(q)],
        [q, top(q)],
        [p, top(p)]
      ]
      plan.quad(
        'brick',
        [
          [x, arch(p), p],
          [x, arch(q), q],
          [x, top(q), q],
          [x, top(p), p]
        ],
        '#6e4234',
        uvs
      )
      const stone = x + side * 0.05
      plan.quad(
        'stone',
        [
          [stone, top(p) - 0.22, p],
          [stone, top(q) - 0.22, q],
          [stone, top(q) + 0.04, q],
          [stone, top(p) + 0.04, p]
        ],
        KERB
      )
      if (arch(a) > WATER_Y - 1 || arch(b) > WATER_Y - 1) {
        plan.quad(
          'stone',
          [
            [stone, arch(p), p],
            [stone, arch(q), q],
            [stone, arch(q) + 0.3, q],
            [stone, arch(p) + 0.3, p]
          ],
          '#b3aea3'
        )
      }
      const inside = u + side * 3.85
      const [l, r] = side > 0 ? [inside, stone] : [stone, inside]
      plan.quad(
        'stone',
        [
          [l, top(b) + 0.04, b],
          [r, top(b) + 0.04, b],
          [r, top(a) + 0.04, a],
          [l, top(a) + 0.04, a]
        ],
        KERB
      )
    }
    // Vault above the water
    plan.quad(
      'brick',
      [
        [u - 4, arch(a), a],
        [u + 4, arch(a), a],
        [u + 4, arch(b), b],
        [u - 4, arch(b), b]
      ],
      '#4a352c'
    )
  }
  for (const side of [-1, 1]) {
    const x = u + side * 3.92
    const posts = 12
    const points = Array.from(
      { length: posts + 1 },
      (_, i) => CANAL[0] - 0.5 + ((CANAL[1] - CANAL[0] + 1) * i) / posts
    )
    for (const height of [0.45, 0.75, 1.05]) {
      plan.pipe(
        'metal',
        points.map(v => [x, top(v) + height, v]),
        height > 1 ? 0.035 : 0.016,
        IRON,
        6
      )
    }
    points.forEach((v, i) => {
      plan.box(
        'metal',
        [x - 0.03, top(v), v - 0.03],
        [x + 0.03, top(v) + (i % 6 ? 1.05 : 1.2), v + 0.03],
        IRON,
        'b'
      )
    })
  }
}

/** Splits a row in houses of 4.6 to 7.4 m. */
function splitRow(random, from, to) {
  const widths = []
  let length = 0
  while (length < to - from) {
    const width = random.between(4.6, 7.4)
    widths.push(width)
    length += width
  }
  const factor = (to - from) / length
  let u = from
  return widths.map(width => {
    const place = { u: u + (width * factor) / 2, width: width * factor }
    u += width * factor
    return place
  })
}

/**
 * All solid parts of the city that do not move, in blocks. The camera skips blocks that it does not see.
 * `doors` are the places [u, v, half of the width, depth of the stairs] that must stay free.
 */
export function buildBlocks() {
  const random = createRandom(29)
  const blocks = []
  const doors = []
  const house = (mesher, u, front, turn, y, options) => {
    const { x, half, out } = addHouse(mesher.standing(u, front, turn, y), random, options)
    doors.push([u + (Math.cos(turn) * x * RADIUS) / (RADIUS + front), front, half, out])
  }

  const ground = createMesher()
  buildGround(ground)
  blocks.push(ground.build())

  ROWS.forEach(([front, turn, stopName], row) => {
    for (const [from, to] of SEGMENTS) {
      const parts =
        row === 0 && from < 0 && to > 0
          ? [
              [from, -HOME_WIDTH / 2],
              [HOME_WIDTH / 2, to]
            ]
          : [[from, to]]
      const mesher = createMesher()
      const stop = STOPS[stopName]
      if (stop && stop.shop > from && stop.shop < to) {
        const index = parts.findIndex(([start, end]) => stop.shop > start && stop.shop < end)
        const [start, end] = parts[index]
        const [left, right] = [stop.shop - STOP_WIDTH / 2, stop.shop + STOP_WIDTH / 2]
        parts.splice(index, 1, [start, left], [right, end])
        house(mesher, stop.shop, front, turn, 0, {
          width: (STOP_WIDTH * (RADIUS + front)) / RADIUS - 0.03,
          ground: 'shop',
          sign: stop.label.toUpperCase(),
          brand: stop.color,
          floors: 3,
          gable: 'bell'
        })
      }
      for (const [start, end] of parts) {
        splitRow(random, start, end).forEach(({ u, width }) => {
          const isCorner = CROSSINGS.some(
            c => Math.abs(Math.abs(u - c) - width / 2 - CROSSING_HALF) < 0.1
          )
          const shops = row >= 4 ? 0.75 : row === 3 ? 0.35 : 0.14
          house(mesher, u, front, turn, random.between(-0.02, 0), {
            width: (width * (RADIUS + front)) / RADIUS - 0.03,
            ground: random.chance(shops) ? 'shop' : 'house',
            corner: isCorner
          })
        })
      }
      blocks.push(mesher.build())
    }
  })

  for (const crossing of CROSSINGS) {
    const mesher = createMesher()
    for (const [, front, turn] of CLOSINGS) {
      splitRow(random, crossing - CLOSING_HALF, crossing + CLOSING_HALF).forEach(({ u, width }) => {
        house(mesher, u, front, turn, 0, {
          width: (width * (RADIUS + front)) / RADIUS - 0.03
        })
      })
    }
    blocks.push(mesher.build())
  }

  // Walls that close the gardens
  const walls = createMesher()
  for (const crossing of CROSSINGS) {
    for (const side of [-1, 1]) {
      for (const v of [-11, 40]) {
        const wall = walls.standing(
          crossing + side * (CROSSING_HALF + 0.15),
          v,
          side > 0 ? -Math.PI / 2 : Math.PI / 2
        )
        wall.box('brick', [-1.6, 0, -0.2], [1.6, 2.3, 0], '#6a4335', 'b')
        wall.box('stone', [-1.65, 2.3, -0.25], [1.65, 2.4, 0.06], KERB)
        wall.box('paint', [-0.5, 0, 0], [0.5, 2, 0.04], '#24483a', 'fb')
      }
    }
  }
  // Iron posts of Amsterdam along the pavements, and a row that closes each street
  const post = (u, v) => {
    if (isInStairs(doors, u, v, 0.085)) return
    const tools = walls.standing(u, v)
    tools.pipe(
      'paint',
      [
        [0, 0, 0],
        [0, 0.78, 0],
        [0, 0.86, 0],
        [0, 0.95, 0],
        [0, 0.96, 0]
      ],
      [0.085, 0.07, 0.085, 0.04, 0],
      '#5a2320',
      8
    )
  }
  const isNearCrossing = u => CROSSINGS.some(crossing => Math.abs(u - crossing) < 5)
  for (let u = -END; u <= END; u += 2.6) {
    if (isNearCrossing(u)) continue
    const isFree = ({ shop }) => Math.abs(shop - u) > STOP_WIDTH / 2
    if (Math.abs(u) > 3 && isFree(STOPS.contact)) post(u, 1.5)
    if (isFree(STOPS.projects)) post(u, 27.5)
  }
  /** Red and white board between two posts. `part` is a sixth of its length. */
  const board = ({ box }, part) => {
    for (let i = 0; i < 6; i++)
      box(
        'paint',
        [(i - 3) * part, 0.5, -0.025],
        [(i - 2) * part, 0.72, 0.025],
        i % 2 ? '#f1ede4' : '#c8402f'
      )
  }
  // Fences close the streets for bikes. Walkers pass beside them, trams pass between them
  for (const side of [-1, 1]) {
    for (const [from, count] of [
      [-28.4, 4],
      [2.9, 3],
      [22.4, 3],
      [52.95, 1],
      [59.85, 1]
    ]) {
      for (let i = 0; i <= count; i++) post(side * FENCE, from + i * 1.2)
      for (let i = 0; i < count; i++)
        board(walls.standing(side * FENCE, from + (i + 0.5) * 1.2, Math.PI / 2), 0.2)
    }
    // No entry: a red sign with a white bar on both sides of the tracks
    for (const v of [54.3, 59.7]) {
      const sign = walls.standing(side * (END + 0.5), v, (-side * Math.PI) / 2)
      const disc = Array.from({ length: 24 }, (_, i) => {
        const angle = (i / 24) * Math.PI * 2
        return [0.3 * Math.cos(angle), 2.2 + 0.3 * Math.sin(angle)]
      })
      sign.pipe(
        'metal',
        [
          [0, 0, 0],
          [0, 2.45, 0]
        ],
        0.03,
        '#8d9196'
      )
      sign.face('paint', disc, 0.04, '#c4202b')
      sign.face('paint', disc, 0.035, '#8d9196', true)
      sign.box('paint', [-0.21, 2.15, 0.04], [0.21, 2.25, 0.046], '#f4f2ec', 'b')
    }
  }
  // The small streets behind the tram street and behind the back street are closed for bikes
  for (const u of CROSSINGS) {
    for (const v of [-30.3, 63.1]) {
      // The posts stand on the curve, so the space between two of them depends on v
      const part = (0.4 * (RADIUS + v)) / RADIUS
      for (const side of [-3.6, -1.2, 1.2, 3.6]) post(u + side, v)
      for (const side of [-2.4, 0, 2.4]) {
        board(walls.standing(u + side, v), part)
      }
    }
  }
  blocks.push(walls.build())
  return { blocks, doors }
}
