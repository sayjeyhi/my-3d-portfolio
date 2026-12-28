import { obstacles } from './chase.js'
import { bend, isOpen, unbend } from './map.js'

/** Slower than this, the bike frightens nobody. In metres per second. */
const CALM = 2

/**
 * True when the bike comes straight to somebody at x, z. `speed` and `heading` are the way
 * of that person, for somebody who rides too.
 */
export function isInDanger(bike, { x, z }, speed = 0, heading = 0) {
  if (bike.speed < CALM) return false
  const [sin, cos] = [Math.sin(bike.heading), Math.cos(bike.heading)]
  const along = (x - bike.x) * sin + (z - bike.z) * cos
  const side = (x - bike.x) * cos - (z - bike.z) * sin
  const closing = bike.speed - speed * Math.cos(heading - bike.heading)
  return Math.abs(side) < 0.95 && along > 0 && closing > 1 && along < 1 + 1.25 * closing
}

/** Metres that somebody runs to the side. */
const RUN = 2.8
const isClear = (x, z) =>
  obstacles.fixed.every(thing => Math.hypot(thing.x - x, thing.z - z) > thing.radius + 0.35)

/**
 * The best place [u, v] for somebody at u, v to run to: far from the way of the bike, on the
 * street, and not through a tree. `taken` are places where others run to.
 */
export function escapeFrom(bike, u, v, taken = []) {
  const [sin, cos] = [Math.sin(bike.heading), Math.cos(bike.heading)]
  let best = [u, v]
  let most = -Infinity
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2
    const at = way => [u + Math.sin(angle) * way, v + Math.cos(angle) * way]
    const points = [RUN / 2, RUN].map(way => bend(...at(way)))
    if (!points.every(([x, z]) => isOnStreet(...unbend(x, z)) && isClear(x, z))) continue
    const [x, z] = points[1]
    const side = Math.abs((x - bike.x) * cos - (z - bike.z) * sin)
    const along = (x - bike.x) * sin + (z - bike.z) * cos
    const goal = at(RUN)
    const crowd = taken.filter(other => Math.hypot(other[0] - goal[0], other[1] - goal[1]) < 0.8)
    const score = Math.min(side, 2.5) + 0.15 * along - 2 * crowd.length
    if (score > most) [best, most] = [goal, score]
  }
  return best
}
/** Not in the water, and not in a wall. */
const isOnStreet = (u, v) => isOpen(u, v) && !(v > 7 && v < 22)
