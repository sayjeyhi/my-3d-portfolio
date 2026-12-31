import { COLORS } from './lights'

/**
 * Lamps on the walls of houses. Each function draws one with the tools of a mesher, and gives its light as a list for
 * `lights.js`, in metres from the middle of the front. The front looks to +z.
 */
const IRON = '#15181a'
const BULB = '#ffc67a'

/** A lamp on an arm over a sign. It shines down on the sign and on the wall. */
export function addSpot({ pipe }, x, y) {
  const line = (points, radius, color = IRON, material = 'metal', sides = 6) =>
    pipe(material, points, radius, color, sides)
  line(
    [
      [x, y, 0],
      [x, y + 0.2, 0.12],
      [x, y + 0.26, 0.34],
      [x, y + 0.2, 0.52],
      [x, y + 0.1, 0.56]
    ],
    0.014
  )
  const shade = [
    [x, y + 0.11, 0.56],
    [x, y + 0.06, 0.548],
    [x, y - 0.03, 0.525]
  ]
  line(shade, [0.03, 0.045, 0.105], IRON, 'metal', 10)
  line(
    [
      [x, y + 0.01, 0.535],
      [x, y - 0.015, 0.529],
      [x, y - 0.045, 0.522]
    ],
    [0.07, 0.066, 0.001],
    '#ffe2b0',
    'glow',
    8
  )
  return [x, y - 0.1, 0.42, COLORS.spot, 2.7, 1.15, { halo: 0.42, day: 0.2 }]
}

/** An old lantern on a short arm next to a door. */
export function addLantern({ pipe, box }, x, y) {
  pipe(
    'metal',
    [
      [x, y + 0.3, 0],
      [x, y + 0.38, 0.12],
      [x, y + 0.34, 0.24]
    ],
    0.014,
    IRON,
    5
  )
  const [low, high] = [y - 0.02, y + 0.24]
  // The glass is wider at the top, with a roof over it
  pipe(
    'glow',
    [
      [x, low, 0.24],
      [x, high, 0.24]
    ],
    [0.05, 0.08],
    BULB,
    4
  )
  pipe(
    'metal',
    [
      [x, high - 0.005, 0.24],
      [x, high + 0.03, 0.24],
      [x, high + 0.1, 0.24]
    ],
    [0.105, 0.1, 0.012],
    IRON,
    4
  )
  box('metal', [x - 0.045, low - 0.03, 0.195], [x + 0.045, low, 0.285], IRON)
  box('metal', [x - 0.03, y + 0.22, 0], [x + 0.03, y + 0.4, 0.02], IRON, 'b')
  return [x, y + 0.1, 0.3, COLORS.wall, 3.4, 0.95, { halo: 0.85, day: 0.15 }]
}

/** The light of a shop window on the pavement. */
export const windowLight = (x, width) => [
  ...[x, 1.7, 0.25, COLORS.shop, 3.2 + width * 0.6, 1.25],
  { turn: 0, cone: -0.15, day: 0.03 }
]

/** A light from the front of a house to its place in the city, where the house is turned by `turn`. */
export function placeLight([lx, y, lz, color, reach, strength, options], x, z, turn) {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
  return [
    ...[x + lx * cos + lz * sin, y, z - lx * sin + lz * cos, color, reach, strength],
    options.turn === undefined ? options : { ...options, turn: options.turn + turn }
  ]
}
