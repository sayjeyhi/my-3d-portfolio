import { MathUtils } from 'three'
import { standOnPlanet } from './geography'

/**
 * The whole trip, driven by the scroll. `page` counts screens:
 * 0 office in Assendelft, 1 the street outside, 2 high above Europe, 3 the bike ride in Amsterdam, 4 the parked bike,
 * 5 contact.
 *
 * Both towns stand on one small planet, so the camera flies from one to the other without a cut.
 * Amsterdam uses the space of its model, which is also the space of the world: y = 1.27 is the street,
 * the street runs along x and the canal is on the +z side. Assendelft uses the space of the office model:
 * the ground is y = 0.
 */
export const LAST_PAGE = 5
export const PARK_PAGE = 3.92
export const CONTACT_PAGE = 4.8

/** The camera leaves Assendelft, is at its highest point and is back at the avatar on these pages. */
export const FLIGHT = { leave: 1.42, top: 2, arrive: 3 }
/** From this page the avatar is in Amsterdam. The camera is too high to see the change. */
export const isInAssendelft = page => page < FLIGHT.top

/** Metres to the east and to the north of Amsterdam. */
export const ASSENDELFT = [-8, 68]
export const ASSENDELFT_MATRIX = standOnPlanet(ASSENDELFT, 0.7)

export const STREET_Y = 1.27

// Each row is [page, ...values]
const TRACKS = {
  /**
   * Assendelft.
   * Type, stand up, run through the door, stop on the quay, hide in the alley next to the house.
   */
  homePosition: [
    [0, -0.683, 0.136, 0.451],
    [0.25, -0.683, 0.136, 0.451],
    [0.4, -0.3, 0.131, 0.98],
    [0.6, 0.93, 0.131, 1],
    [0.72, 0.95, 0, 1.9],
    [0.96, 2.5, 0, 3.1],
    [1.08, 2.5, 0, 3.1],
    [1.3, -2.1, 0, 2.9],
    [1.4, -2.95, 0, 1.5],
    [1.56, -2.8, 0, -2.6]
  ],
  // Lean forward and backward, turn
  homeRotation: [
    [0, 0, 2.868],
    [0.25, 0, 2.868],
    [0.34, 0, 1.5],
    [0.55, 0, 1.45],
    [0.64, 0, 0.2],
    [0.74, 0, 0.4],
    [0.82, 0, 0.9],
    [0.9, 0, 0.9],
    [0.98, 0, 0.56],
    [1.07, 0, 0.56],
    [1.13, 0, -1.5],
    [1.28, 0, -1.6],
    [1.39, 0, -3],
    [1.54, 0, -3.1],
    [1.6, 0, -4.7]
  ],
  homeScale: [
    [0, 1.5],
    [0.25, 1.5],
    [0.7, 1.3]
  ],
  homeCamera: [
    [0, 2.085, 1.978, 3.022],
    [0.2, 2.085, 1.978, 3.022],
    [0.6, 4.6, 2.9, 6.6],
    [1, 8, 5.4, 12],
    [1.4, 3.4, 6.2, 15.5]
  ],
  homeTarget: [
    [0, -6.085, 0.076, -3.699],
    [0.2, -6.085, 0.076, -3.699],
    [0.6, 0, 1.4, 0],
    [1, 0, 2.1, 0.6],
    [1.4, -2, 1.4, 0.4]
  ],

  // Amsterdam
  // The ride: out of the alley, along the canal, around the corner to the other bikes
  bikePosition: [
    [2.95, -9.4, -9.05],
    [3.16, -11.5, -9.05],
    [3.26, -12.2, -8.5],
    [3.34, -12.35, -7.6],
    [3.6, -12.3, -4.4],
    [3.68, -11.9, -3.5],
    [3.76, -11, -3.1],
    [PARK_PAGE, -8.1, -2.75]
  ],
  // 1 on the bike, 0 next to it
  ride: [
    [PARK_PAGE, 1],
    [4.06, 0]
  ],
  // The walk, from the moment that the avatar gets off the bike
  avatarPosition: [
    [PARK_PAGE, -8.1, STREET_Y, -2.75],
    [4.08, -7.7, STREET_Y, -3.1],
    [4.18, -7.1, STREET_Y, -3.1],
    [4.64, 0.2, STREET_Y, -2.9],
    [CONTACT_PAGE, 2.95, STREET_Y, -2.5],
    [LAST_PAGE, 2.98, STREET_Y, -2.48]
  ],
  // Views of the ride. After it the camera moves with the avatar.
  rideCamera: [
    [3, -10.9, 3.3, 0],
    [3.35, -10.7, 2.9, -0.7],
    [3.7, -7.2, 2.7, -1.7]
  ],
  rideTarget: [
    [3, -12, 1.8, -8.4],
    [3.35, -12.2, 1.8, -6.6],
    [3.7, -11.4, 1.7, -3.4]
  ],
  // Both relative to the avatar
  camera: [
    [PARK_PAGE, 2.5, 0.75, 0.5],
    [4.45, 2.6, 0.8, 0.4],
    [CONTACT_PAGE, 0.8, 0.75, 0.04],
    [LAST_PAGE, 0.77, 0.75, 0.02]
  ],
  target: [
    [4.45, 0, 0.45, 0],
    [CONTACT_PAGE, -9.48, -1.7, 2.14]
  ],
  // Position of the sun, relative to the avatar. It turns with the camera, so faces and the sign stay lit.
  sun: [
    [3, 5, 11, 8],
    [PARK_PAGE, 7, 10, -2.5]
  ]
}

/** Smooth curve through the keys that never overshoots a key (monotone cubic). */
function interpolate(keys, page, column) {
  const last = keys.length - 1
  if (page <= keys[0][0]) return keys[0][column]
  if (page >= keys[last][0]) return keys[last][column]

  const i = keys.findIndex(key => key[0] > page) - 1
  const slope = k => (keys[k + 1][column] - keys[k][column]) / (keys[k + 1][0] - keys[k][0])
  const tangent = k => {
    if (k === 0 || k === last) return 0
    const a = slope(k - 1)
    const b = slope(k)
    return a * b > 0 ? (2 * a * b) / (a + b) : 0
  }

  const span = keys[i + 1][0] - keys[i][0]
  const t = (page - keys[i][0]) / span
  const t2 = t * t
  const t3 = t2 * t
  return (
    (2 * t3 - 3 * t2 + 1) * keys[i][column] +
    (t3 - 2 * t2 + t) * span * tangent(i) +
    (3 * t2 - 2 * t3) * keys[i + 1][column] +
    (t3 - t2) * span * tangent(i + 1)
  )
}

/** Writes the value of a track into `out` (an array) and returns it. */
export function sample(name, page, out = []) {
  const keys = TRACKS[name]
  for (let column = 1; column < keys[0].length; column++) {
    out[column - 1] = interpolate(keys, page, column)
  }
  return out
}

/** 0 outside [start, end], 1 between `full` and `fade`, with smooth edges. */
export const envelope = (x, start, full, fade, end) =>
  MathUtils.smoothstep(x, start, full) * (1 - MathUtils.smoothstep(x, fade, end))

/** What the avatar does now. The director writes it once per frame, the effects read it. */
export const journey = {
  page: 0,
  position: [0, 0, 0],
  speed: 0,
  // 0 on the ground, 1 at the highest point, and the distance from the camera to its target
  altitude: 0,
  distance: 0,
  // 1 when the avatar sits on the bike, and the length of the ride in metres
  ride: 0,
  ridden: 0
}

/** Uniforms that all custom shaders share. One write per frame updates every material. */
export const shared = {
  uTime: { value: 0 },
  // Pixels that one world unit covers at a distance of one unit. Used to size particles.
  uPixelsPerUnit: { value: 800 }
}
