import { obstacles } from './chase.js'
import { hasBodyRoom } from './map.js'
import { closeTo, isFreeOf } from './solids.js'

/** Slower than this, the bike frightens nobody who is not touched. In metres per second (23 km/h). */
const CALM = 6.4
/** A bike this close in front, at any speed above `CRAWL`, hits somebody. In metres. */
const TOUCH = 0.6
const CRAWL = 0.5

/**
 * True when the bike comes straight to somebody at x, z. `speed` and `heading` are the way
 * of that person, for somebody who rides too.
 */
export function isInDanger(bike, { x, z }, speed = 0, heading = 0) {
  if (bike.speed < CRAWL) return false
  const [sin, cos] = [Math.sin(bike.heading), Math.cos(bike.heading)]
  const along = (x - bike.x) * sin + (z - bike.z) * cos
  const side = (x - bike.x) * cos - (z - bike.z) * sin
  const closing = bike.speed - speed * Math.cos(heading - bike.heading)
  if (Math.abs(side) < TOUCH && along > -0.2 && along < TOUCH && closing > 0.3) return true
  if (bike.speed < CALM) return false
  return Math.abs(side) < 0.7 && along > 0 && closing > 1.5 && along < 1 + closing
}

/** Metres that somebody runs to the side. */
const RUN = 2.8
/** Seconds from now in which no tram and no car may come to the place. */
const SOON = [0, 0.5, 1, 1.6]

/**
 * The best place [x, z] for somebody at x, z to run to: far from the way of the bike, on the
 * street, and not through a tree, a tram or a car. `taken` are places where others run to.
 */
export function escapeFrom(bike, fromX, fromZ, taken = []) {
  const [sin, cos] = [Math.sin(bike.heading), Math.cos(bike.heading)]
  const from = { x: fromX, z: fromZ }
  const fixed = closeTo(from, obstacles.fixed, RUN + 2)
  const traffic = closeTo(from, [...obstacles.trams, ...obstacles.cars], RUN + 16)
  const isClear = (x, z) => isFreeOf(x, z, fixed) && isFreeOf(x, z, traffic, SOON)
  let best = [fromX, fromZ]
  let most = -Infinity
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2
    const points = [RUN / 4, RUN / 2, (RUN * 3) / 4, RUN].map(way => [
      fromX + Math.sin(angle) * way,
      fromZ + Math.cos(angle) * way
    ])
    if (!points.every(([x, z]) => hasBodyRoom(x, z) && isClear(x, z))) continue
    const [x, z] = points[3]
    const side = Math.abs((x - bike.x) * cos - (z - bike.z) * sin)
    const along = (x - bike.x) * sin + (z - bike.z) * cos
    const goal = [x, z]
    const crowd = taken.filter(other => Math.hypot(other[0] - goal[0], other[1] - goal[1]) < 0.8)
    const score = Math.min(side, 2.5) + 0.15 * along - 2 * crowd.length
    if (score > most) [best, most] = [goal, score]
  }
  return best
}
