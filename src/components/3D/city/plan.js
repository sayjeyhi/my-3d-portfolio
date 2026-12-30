import { frame } from '../ride/map.js'
import { createRandom } from './random.js'

/** The open part of the side behind the station, in metres along it: there is the river IJ. */
const RIVER = [-370, 290]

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
        const isAtRiver = axis === 1 && side < 0 && along > RIVER[0] && along < RIVER[1]
        if (!isAtRiver) houses.push([x, z, turn, random.between(1, 1.15)])
      }
    }
  return houses
}
