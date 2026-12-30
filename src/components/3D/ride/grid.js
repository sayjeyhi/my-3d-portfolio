/** Size of a cell of the grid, in metres. */
export const CELL = 0.5
/** What a cell is. The bike can go where it is `free`, people also where it is `edge`. */
export const KIND = { free: 0, water: 1, building: 2, object: 3, edge: 4 }
/** The kind is in the low bits of a cell. The other bits say what the ground is. */
export const KIND_BITS = 7
export const ASPHALT = 8
export const RAIL = 16
/** A tram needs this place, so people only cross it. */
export const TRACK = 32
/** Too close to the wall of a house for the body of somebody who walks. */
export const WALL = 64
/** Between two walls that are closer than this, in metres, nobody walks: there is no room to pass. */
export const ALLEY = 4.5

/** The frame is a turned rectangle. Returns the way to its own axes [a, b] and back. */
export function createFrame({ center, turn, half, margin }) {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  const toFrame = (x, z) => {
    const [dx, dz] = [x - center[0], z - center[1]]
    return [dx * cos + dz * sin, dz * cos - dx * sin]
  }
  const fromFrame = (a, b) => [center[0] + a * cos - b * sin, center[1] + a * sin + b * cos]
  /** True inside of the frame, `space` metres away from its sides. */
  const isInside = (x, z, space = 0) =>
    toFrame(x, z).every((value, i) => Math.abs(value) < half[i] - space)
  return { center, turn, half, margin, toFrame, fromFrame, isInside }
}

/** The cells lie over the frame and its margin. `indexAt` is -1 outside of it. */
export function createCells({ half, margin, toFrame }) {
  const [left, top] = half.map(value => value + margin)
  const [width, height] = [left, top].map(value => Math.round((2 * value) / CELL))
  const toCell = (x, z) => {
    const [a, b] = toFrame(x, z)
    return [(a + left) / CELL, (b + top) / CELL]
  }
  const indexAt = (x, z) => {
    const [i, j] = toCell(x, z)
    return i < 0 || j < 0 || i >= width || j >= height ? -1 : Math.floor(j) * width + Math.floor(i)
  }
  return { width, height, toCell, indexAt }
}
