/** Colors of the walls. */
export const BRICKS = [
  '#7a3b2a',
  '#8a4632',
  '#5e3328',
  '#693a2e',
  '#94563c',
  '#4d302a',
  '#a36a4a',
  '#7d5a48',
  '#3f2d2a'
]
export const PLASTER = ['#d9d2c2', '#c9bfa9', '#b9bdb8']
/** Shapes of the top of a house. */
export const GABLES = ['step', 'neck', 'bell', 'spout', 'cornice', 'cornice']

/** Heights of the doors above the street. The first ones have no stairs. */
export const STAIRS = [0, 0.18, 0.36, 0.72, 0.9]
export const STOOP_HALF = 0.8
/** Metres from the middle of a door to the side of the house. */
export const DOOR_SIDE = 0.95
export const stepsOf = height => Math.max(1, Math.round(height / 0.18))
/** How far stairs come out of the front, in metres. */
export const stoopDepth = height => 0.35 + stepsOf(height) * 0.24
/** How far the awning of a shop comes out of the front, in metres. */
export const AWNING_OUT = 1.25

/**
 * The look of a house as one number for the file of the city. `gable`, `color` and `stairs` are places in the lists
 * above.
 */
export const packLook = ({
  gable,
  floors,
  color,
  hasAwning,
  isCorner,
  isAtWater,
  isDoorRight,
  stairs
}) =>
  gable +
  8 * floors +
  64 * color +
  1024 * hasAwning +
  2048 * isCorner +
  4096 * isAtWater +
  8192 * isDoorRight +
  16384 * stairs
export const readLook = look => ({
  gable: GABLES[look & 7],
  floors: (look >> 3) & 7,
  color: [...BRICKS, ...PLASTER][(look >> 6) & 15],
  hasAwning: (look & 1024) > 0,
  isCorner: (look & 2048) > 0,
  isAtWater: (look & 4096) > 0,
  isDoorRight: (look & 8192) > 0,
  stairs: STAIRS[look >> 14]
})
