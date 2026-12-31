import { isOpen, isWalkable } from '../ride/map.js'
import { COLORS } from './lights.js'

/** The big buildings that shine at night, as [x, z] of a point inside, and the metres to look for their walls. */
const BUILDINGS = [
  // Royal Palace, Nieuwe Kerk, and Central Station
  [-114, -42, 75],
  [-31, -71, 60],
  [705, 158, 190]
]
/** Metres between two lamps, and from a lamp to the wall. */
const APART = 7
const TO_WALL = 1.6

/** Lamps on the ground that shine up the walls of the big buildings, for `setLights`. */
export function createFloodlights() {
  const lamps = []
  for (const [x, z, far] of BUILDINGS)
    for (let i = 0; i < 180; i++) {
      const angle = (i / 180) * Math.PI * 2
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
      const isInside = metres => !isOpen(x + sin * metres, z + cos * metres)
      // The wall is where the building ends and a wide free place begins
      let wall = 0
      while (wall < far && !(isInside(wall) && [1, 2.5, 4].every(out => !isInside(wall + out))))
        wall += 0.5
      if (wall >= far) continue
      const [lampX, lampZ] = [x + sin * (wall + TO_WALL), z + cos * (wall + TO_WALL)]
      if (!isWalkable(lampX, lampZ)) continue
      if (lamps.some(([otherX, , otherZ]) => Math.hypot(otherX - lampX, otherZ - lampZ) < APART))
        continue
      lamps.push([lampX, 3, lampZ, COLORS.spot, 11, 0.85])
    }
  return lamps
}
