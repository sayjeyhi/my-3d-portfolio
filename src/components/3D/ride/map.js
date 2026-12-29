/**
 * Street plan in metres. It is flat and simple: `u` runs along the canal, `v` runs across it.
 * `bend` turns this plan into the curved canal belt of Amsterdam. The front door of the house is close to [0, 0]
 * and looks to +v. All rules of the ride use the flat plan, all models stand in the world.
 *
 *   v  63  shops        ^ v
 *      51  tram street  |
 *      29  houses       +--> u
 *    21.5  quay B
 *     7.5  canal
 *       0  quay A, the house is on this side
 *     -22  houses
 *     -30  back street
 */
export const RADIUS = 240
export const WATER_Y = -1.5
export const CANAL = [7.5, 21.5]
/** Middle of the streets that cross the canal, and half of their width. */
export const CROSSINGS = [-70, 22, 74]
export const CROSSING_HALF = 4
export const END = 112
/** Trees, people and houses with details go on behind the last bollards. */
export const VIEW_END = 168
/** The streets, the canal and simple houses go on until the haze hides them. */
export const HORIZON = 330
/** Width of the shops with the content. */
export const STOP_WIDTH = 8
const BRIDGE_RISE = 1.2
const BRIDGE_RAMP = 1.5

/** [from v, to v] of the parts of the streets where the middle of the bike can go. The parked bikes start 0.8 m further. */
export const STREETS = {
  back: [-29, -23],
  quayA: [1.9, 4.9],
  quayB: [24.1, 27.1],
  tram: [52.8, 61.2]
}
/** The middle of the bike cannot go further. The fences stand behind it. */
export const RIDE_END = END - 4
export const FENCE = END - 2.6
const FREE = [
  ...Object.values(STREETS).map(([from, to]) => [-RIDE_END, RIDE_END, from, to]),
  ...CROSSINGS.map(u => [u - 2.7, u + 2.7, STREETS.back[0], STREETS.tram[1]])
]

/** Where the parked bike waits: at the side of the canal, a little turned to the street. `turn` is the heading of the bike in the plan. */
export const START = { u: 2.7, v: 5.6, turn: Math.PI / 2 + 0.3 }
/** The place next to the lane for the parked bike: [from u, to u, from v, to v]. */
const PARKING = [1.7, 4.6, STREETS.quayA[1], 5.7]
/** Places with content. The menu puts the bike some metres before the shop, so its sign is in view. */
export const STOPS = {
  projects: { label: 'Projects', color: '#12a66a', shop: 46, u: 41.5, v: 26, turn: Math.PI / 2 },
  talks: { label: 'Talks', color: '#f07818', shop: -22, u: -17.5, v: 53.8, turn: -Math.PI / 2 },
  books: { label: 'Books', color: '#8a3fd1', shop: 44, u: 39.5, v: 60.2, turn: Math.PI / 2 },
  contact: { label: 'Contact', color: '#2468e8', shop: -40, u: -35.5, v: 4.8, turn: -Math.PI / 2 }
}
/** Metres along the street and across it in which the bike is at a shop. About the width of the shop. */
const STOP_REACH = [5, 3]

/** Angle of the plan at `u`. A model with this turn around y looks along +v. */
export const angleAt = u => u / RADIUS

export function bend(u, v) {
  const angle = u / RADIUS
  return [(RADIUS + v) * Math.sin(angle), (RADIUS + v) * Math.cos(angle) - RADIUS]
}

export function unbend(x, z) {
  return [Math.atan2(x, z + RADIUS) * RADIUS, Math.hypot(x, z + RADIUS) - RADIUS]
}

export const isFree = (u, v) =>
  [...FREE, PARKING].some(
    ([left, right, from, to]) => u >= left && u <= right && v >= from && v <= to
  )

// Between the fronts of the houses, with some space to the walls
const OPEN = [
  ...[
    [-29.4, -22.6],
    [0.5, 28.5],
    [51.5, 62.5]
  ].map(([from, to]) => [-END, END, from, to]),
  ...CROSSINGS.map(u => [u - 3.5, u + 3.5, -29.4, 62.5])
]
/** The camera can be here: there is no house. */
export const isOpen = (u, v) =>
  OPEN.some(([left, right, from, to]) => u >= left && u <= right && v >= from && v <= to)

/** Height of the ground. Only the bridges are higher than the streets. */
export function heightAt(u, v) {
  const [from, to] = [CANAL[0] - BRIDGE_RAMP, CANAL[1] + BRIDGE_RAMP]
  if (v <= from || v >= to) return 0
  if (!CROSSINGS.some(crossing => Math.abs(u - crossing) <= CROSSING_HALF + 0.01)) return 0
  return BRIDGE_RISE * Math.sin(((v - from) / (to - from)) * Math.PI) ** 2
}

/** The raised pavements along the houses, as [from v, to v], and the ones beside the crossings. */
const PAVED = [
  [-30, -28.7],
  [-23.3, -22],
  [0, 1.7],
  [27.3, 29],
  [51, 52.6],
  [61.4, 63]
]
const PAVED_BESIDE = [
  [-22, 0],
  [29, 51]
]
const isIn = (ranges, v) => ranges.some(([from, to]) => v >= from && v <= to)

/** Height of the ground under the feet of somebody: `heightAt`, and the pavement where there is one. */
export function groundAt(u, v) {
  const ground = heightAt(u, v)
  const beside = Math.min(...CROSSINGS.map(crossing => Math.abs(u - crossing)))
  // A crossing cuts the pavements of the streets, and has its own at both sides
  if (beside > CROSSING_HALF) return ground + (isIn(PAVED, v) ? 0.08 : 0)
  if (beside < 3) return ground
  if (v > CANAL[0] - BRIDGE_RAMP && v < CANAL[1] + BRIDGE_RAMP) return ground + 0.1
  return ground + (isIn(PAVED_BESIDE, v) ? 0.08 : 0)
}

/** Direction of the street that is closest to `turn` (in the plan), or null between streets. */
export function streetTurn(u, v, turn) {
  const options = []
  FREE.forEach(([left, right, from, to], i) => {
    if (u < left || u > right || v < from || v > to) return
    options.push(...(i < 4 ? [Math.PI / 2, -Math.PI / 2] : [0, Math.PI]))
  })
  const distance = option => Math.abs(wrap(option - turn))
  return options.sort((a, b) => distance(a) - distance(b))[0] ?? null
}

/** The stop next to a point of the plan, or null. */
export function stopAt(u, v) {
  const found = Object.entries(STOPS).find(
    ([, stop]) => Math.abs(u - stop.shop) < STOP_REACH[0] && Math.abs(v - stop.v) < STOP_REACH[1]
  )
  return found ? found[0] : null
}

/** Way over the streets from a point of the plan to a stop, as a list of [u, v]. */
export function routeTo(name, u, v) {
  const { shop, v: goal } = STOPS[name]
  // The parking place is a part of its quay
  const lane =
    u >= PARKING[0] && u <= PARKING[1] && v > PARKING[2] && v <= PARKING[3] ? PARKING[2] : v
  const street = Object.values(STREETS).find(([from, to]) => lane >= from && lane <= to)
  if (street && goal >= street[0] && goal <= street[1])
    return [
      [u, v],
      [shop, goal]
    ]
  // Another street: over the crossing that makes the way short. Between the streets the bike is on one already.
  const length = crossing => Math.abs(u - crossing) + Math.abs(shop - crossing)
  const crossing = street
    ? [...CROSSINGS].sort((a, b) => length(a) - length(b))[0]
    : CROSSINGS.find(c => Math.abs(u - c) <= CROSSING_HALF)
  return [
    [u, v],
    [crossing, v],
    [crossing, goal],
    [shop, goal]
  ].filter(([a, b], i, all) => i === 0 || Math.hypot(a - all[i - 1][0], b - all[i - 1][1]) > 0.5)
}

/** Angle between -PI and PI. */
export const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))

const CROSS_STREETS = ['Reestraat', 'Berenstraat', 'Runstraat']
const NAMES = [
  [-15, 'Langestraat'],
  [14.5, 'Keizersgracht'],
  [40, 'Keizersgracht'],
  [Infinity, 'Raadhuisstraat']
]
/** Name of the street at a place, and what is next to it. */
export function nameAt(u, v) {
  const closest = CROSSINGS.reduce((best, crossing) =>
    Math.abs(crossing - u) < Math.abs(best - u) ? crossing : best
  )
  const cross = CROSS_STREETS[CROSSINGS.indexOf(closest)]
  const street = NAMES.find(([end]) => v < end)[1]
  const isOnStreet = Object.values(STREETS).some(([from, to]) => v > from - 1 && v < to + 1)
  if (!isOnStreet)
    return [
      cross,
      v > CANAL[0] && v < CANAL[1] ? 'on the bridge, Grachtengordel' : `near ${street}`
    ]
  return [street, `at ${cross}, Grachtengordel`]
}
