import { CANAL, CROSSING_HALF, CROSSINGS, END, heightAt, RADIUS, STOPS, WATER_Y } from '../ride/map'
import { addHouse } from './houses'
import { createMesher } from './mesher'
import { createRandom } from './random'

/** The streets go on behind the last bollards, until the haze hides them. */
export const VIEW_END = 168
/** Width of the house with the office, in metres. */
export const HOME_WIDTH = 5.4
/** Width of the shops with the content. */
export const STOP_WIDTH = 8

const STREET = '#6d4a3d'
const PAVEMENT = '#8b8780'
const KERB = '#a19d95'
const ASPHALT = '#4a4b4c'
const RED = '#8c3a30'
const IRON = '#15181a'

/** Parts of the map between the crossings: [from u, to u]. */
const SEGMENTS = [
  -VIEW_END,
  ...CROSSINGS.flatMap(u => [u - CROSSING_HALF, u + CROSSING_HALF]),
  VIEW_END
].reduce((pairs, u, i, all) => (i % 2 ? [...pairs, [all[i - 1], u]] : pairs), [])

/** Rows of houses: [front v, turn, stop in this row]. */
export const ROWS = [
  [0, 0, 'contact'],
  [-22, Math.PI, null],
  [-30, 0, null],
  [29, Math.PI, 'projects'],
  [51, 0, 'talks'],
  [63, Math.PI, null]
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

/** Raised pavement with a kerb. `side` is the side of the street. */
function pavement(tools, range, [v0, v1], side) {
  const kerb = side > 0 ? v1 : v0
  const [low, high] = side > 0 ? [v0, v1 - 0.18] : [v0 + 0.18, v1]
  strip(tools, 'pavement', range, [low, high], 0.08, PAVEMENT)
  strip(tools, 'stone', range, side > 0 ? [high, kerb] : [kerb, low], 0.08, KERB)
  upright(tools, 'stone', range, kerb, [-0.02, 0.08], side, KERB)
}

function buildGround(mesher) {
  const { plan } = mesher
  for (const range of SEGMENTS) {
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
    const all = [-VIEW_END, VIEW_END]
    const inner = edge - side * 0.36
    upright(plan, 'brick', all, edge, [WATER_Y - 1.5, 0.02], side, '#53443b')
    for (const range of SEGMENTS) {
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
  const long = [-VIEW_END, VIEW_END]
  strip(plan, 'asphalt', long, [54.5, 59.5], 0, ASPHALT)
  strip(plan, 'asphalt', long, [52.6, 54.4], 0.004, RED)
  strip(plan, 'asphalt', long, [59.6, 61.4], 0.004, RED)
  strip(plan, 'stone', long, [54.4, 54.5], 0.006, '#c9c6bd')
  strip(plan, 'stone', long, [59.5, 59.6], 0.006, '#c9c6bd')
  for (const v of TRACKS) {
    for (const rail of [-0.72, 0.72]) {
      strip(plan, 'metal', long, [v + rail - 0.05, v + rail + 0.05], 0.012, '#8d9196')
      strip(plan, 'stone', long, [v + rail + 0.05, v + rail + 0.09], 0.01, '#17181a')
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
    strip(plan, 'pavement', side < 0 ? [edge, u - 3] : [u + 3, edge], [from, to], 0.1, PAVEMENT)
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

/** All solid parts of the city that do not move, in blocks. The camera skips blocks that it does not see. */
export function buildBlocks() {
  const random = createRandom(29)
  const blocks = []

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
        addHouse(mesher.standing(stop.shop, front, turn), random, {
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
          addHouse(mesher.standing(u, front, turn, random.between(-0.02, 0)), random, {
            width: (width * (RADIUS + front)) / RADIUS - 0.03,
            ground: random.chance(shops) ? 'shop' : 'house',
            corner: isCorner
          })
        })
      }
      blocks.push(mesher.build())
    }
  })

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
    const tools = walls.standing(u, v)
    tools.pipe(
      'paint',
      [
        [0, 0, 0],
        [0, 0.78, 0],
        [0, 0.86, 0],
        [0, 0.95, 0]
      ],
      [0.085, 0.07, 0.085, 0.04],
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
  for (const u of [-END + 2.6, END - 2.6]) {
    for (const [from, to] of [
      [-28.4, -23.6],
      [2, 7],
      [22, 27],
      [52.8, 61.2]
    ]) {
      for (let v = from; v <= to; v += 1.2) {
        if (TRACKS.every(track => Math.abs(v - track) > 1)) post(u, v)
      }
    }
  }
  blocks.push(walls.build())
  return blocks
}

/** Places [u, v, turn, size] of trees and objects along the streets. */
export function placeObjects() {
  const random = createRandom(7)
  const places = {
    trees: [],
    lamps: [],
    bikes: [],
    cars: [],
    benches: [],
    planters: [],
    plants: [],
    tables: [],
    carts: [],
    barrels: []
  }
  const isBlocked = u => CROSSINGS.some(crossing => Math.abs(u - crossing) < 5.5)

  for (const [v, water] of [
    [6.7, 1],
    [22.3, -1]
  ]) {
    let i = 0
    for (let u = -VIEW_END + 4; u < VIEW_END - 4; u += 3.1, i++) {
      if (isBlocked(u) || (v < 10 ? Math.abs(u) < 2 : Math.abs(u - 3) < 6)) continue
      const shop = v < 10 ? STOPS.contact.shop : STOPS.projects.shop
      const slot = i % 6
      if (Math.abs(u - shop) < 8 && slot !== 5) continue
      if (slot === 0 || slot === 3)
        places.trees.push([u, v, random.between(0, 6), random.between(0.85, 1.2)])
      else if (slot === 5) places.lamps.push([u, v, water > 0 ? Math.PI : 0, 1])
      else if (slot === 1 && random.chance(0.2))
        places.benches.push([u, v, water > 0 ? 0 : Math.PI, 1])
      else if (slot === 4 && random.chance(0.22))
        places.cars.push([u - 1.2, v - water * 0.55, Math.PI / 2, 1])
      else {
        // A group of parked bikes against the edge
        const count = Math.floor(random.between(1, 5))
        for (let k = 0; k < count; k++) {
          places.bikes.push([
            u - 0.9 + k * 0.55,
            v - water * 0.1,
            (water > 0 ? 0 : Math.PI) + random.between(-0.25, 0.25),
            1
          ])
        }
      }
    }
  }
  for (const u of CROSSINGS) {
    // Bikes against the railings of the bridges
    for (const side of [-1, 1]) {
      for (const v of [11, 12.9, 16, 18.2])
        if (random.chance(0.7))
          places.bikes.push([u + side * 3.65, v, random.chance(0.5) ? 0 : Math.PI, 1])
    }
  }
  for (let u = -END; u < END; u += 4.2) {
    if (isBlocked(u) || Math.abs(u) < 5) continue
    if (Object.values(STOPS).some(({ shop }) => Math.abs(shop - u) < STOP_WIDTH / 2 + 1)) continue
    for (const [v, turn] of [
      [0.35, 0],
      [28.65, Math.PI],
      [51.4, 0],
      [62.6, Math.PI]
    ]) {
      const kind = random.next()
      if (kind < 0.16) places.planters.push([u, v, turn, 1])
      else if (kind < 0.34)
        places.plants.push([u, v, random.between(0, 6), random.between(0.8, 1.1)])
      else if (kind < 0.42 && v > 20) places.tables.push([u, v, turn + Math.PI / 2, 1])
      else if (kind < 0.46) places.barrels.push([u, v, random.between(0, 6), 0.8])
      else if (kind < 0.6)
        places.bikes.push([u, v + (turn ? -0.1 : 0.1), Math.PI / 2 + random.between(-0.1, 0.1), 1])
    }
  }
  for (let u = -VIEW_END + 8; u < VIEW_END; u += 24) {
    if (isBlocked(u)) continue
    places.lamps.push([u, 52.45, 0, 1], [u + 8, 61.55, Math.PI, 1])
  }
  places.carts.push([52.5, 28.1, Math.PI, 1], [-29, 51.9, 0, 1])
  return places
}
