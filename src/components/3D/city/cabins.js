import { createRandom } from './random.js'

/** Height of the floor in a tram. */
export const FLOOR = 0.55
/** Rows of seats along the car, on both sides of the doors. In the front car, the driver sits before them. */
export const rowsOf = kind => [-3, -2.15, -1.3, ...(kind === 'front' ? [1.4] : [1.3, 2.15, 3])]
/** Middles of the four seats of a row. The wall of the car is at 1.07, and a shoulder needs 0.26. */
export const SEATS = [-0.79, -0.36, 0.36, 0.79]
export const KINDS = ['front', 'middle', 'front']

/** Trams with three cars each, and sloops with a small party. */
export const [TRAMS, SLOOPS] = [16, 2]
/**
 * Place of each car of the trams, and then of the sloops that sail: the trams and the boats write it, and the
 * passengers read it. `y` is the height of the floor.
 */
export const cabins = Array.from({ length: TRAMS * 3 + SLOOPS }, () => ({
  x: 1e6,
  y: FLOOR,
  z: 1e6,
  turn: 0,
  /** Metres that the floor goes up for one metre to the front, on a bridge. */
  slope: 0
}))

/** Place of the driver, in metres from the middle of the front car. */
export const DRIVER = 2.6

/** Places of the passengers, as { car, x, z, clip, turn }, in metres from the middle of their car or sloop. */
export function placePassengers() {
  const random = createRandom(17)
  const inTrams = Array.from({ length: TRAMS * 3 }, (_, car) => {
    const kind = KINDS[car % 3]
    const seats = rowsOf(kind).flatMap(x => SEATS.map(z => ({ car, x: x - 0.06, z, clip: 'sit' })))
    // Most people want to sit at a window. Nobody sits next to somebody else, because two shoulders need more room
    const wanted = seats.filter(({ z }) => random.chance(Math.abs(z) > 0.6 ? 0.45 : 0.15))
    const seated = wanted.filter(
      ({ x, z }) =>
        Math.abs(z) > 0.6 ||
        !wanted.some(other => other.x === x && other.z !== z && other.z * z > 0)
    )
    const standing = [
      [-0.45, 0.45],
      [0.4, -0.35],
      [0.1, 0.6]
    ]
      .filter(() => random.chance(0.6))
      .map(([x, z]) => ({
        car,
        x,
        z,
        clip: random.pick(['listen', 'listen', 'phone']),
        turn: random.between(-3, 3)
      }))
    const driver = car % 3 ? [] : [{ car, x: DRIVER, z: 0, clip: 'sit' }]
    return [...seated, ...standing, ...driver]
  })
  const inSloops = Array.from({ length: SLOOPS }, (_, i) =>
    [
      [-1.95, 0.35],
      [-0.55, -0.35],
      [-0.55, 0.4],
      [0.85, 0]
    ].map(([x, z], k) => ({
      ...{ car: TRAMS * 3 + i, x, z, clip: 'sit' },
      // Who sits in front looks back to the others
      turn: k === 3 ? Math.PI : 0
    }))
  )
  return [...inTrams, ...inSloops].flat().map(place => ({ turn: 0, ...place }))
}
