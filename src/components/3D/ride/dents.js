/** The damage of a car. A dent is [side, front, depth, height] in metres, in the car: `side` is to the left. */

/** The shader of the cars has room for this many. */
export const MAX_DENTS = 4
/** Half of the width of a car, and half of the length of each model, in the order of `KINDS` in `Cars`. */
export const HALF_WIDTH = 0.87
export const HALF_LENGTHS = [1.98, 2.2, 2.1, 1.34, 2.54]
/** Metres of a dent for each m/s of the impact, and the deepest one. */
const SOFT = 0.034
const DEEPEST = 0.42
/** A second hit closer than this makes the same dent deeper. */
const SAME = 0.7
/** Height of the bumper. */
const BUMPER = 0.6

/** A place of the world, seen from a car: [to the left, to the front]. */
export function toCar({ x, z, heading }, point) {
  const [dx, dz, sin, cos] = [point.x - x, point.z - z, Math.sin(heading), Math.cos(heading)]
  return [dx * cos - dz * sin, dx * sin + dz * cos]
}

/** The point of the bodywork in the direction of a place [side, front] of the car. */
export function onBody([side, front], kind) {
  const half = HALF_LENGTHS[kind]
  const share = Math.max(Math.abs(side) / HALF_WIDTH, Math.abs(front) / half)
  return share ? [side / share, front / share] : [0, half]
}

/** New dents of a car after a hit with `speed` m/s at a point of its body. */
export function addDent(dents = [], [side, front], speed, height = BUMPER) {
  const depth = Math.min(DEEPEST, SOFT * speed)
  const near = dents.findIndex(([x, z]) => Math.hypot(x - side, z - front) < SAME)
  if (near >= 0)
    return dents.map((dent, i) =>
      i === near ? [dent[0], dent[1], Math.min(DEEPEST, Math.hypot(dent[2], depth)), dent[3]] : dent
    )
  const all = [...dents, [side, front, depth, height]]
  // The smallest dents go when there are too many
  return all.sort((a, b) => b[2] - a[2]).slice(0, MAX_DENTS)
}

/** How the body of a car moves on its springs after a hit, in radians. */
export const createJolt = () => ({ pitch: 0, roll: 0, pitchSpeed: 0, rollSpeed: 0 })

/** A hit at a point of the body: the car dips to that side. */
export function strike(jolt, [side, front], speed) {
  const power = Math.min(1.6, 0.13 * speed)
  const length = Math.hypot(side, front) || 1
  jolt.pitchSpeed += (power * front) / length
  jolt.rollSpeed -= (power * side) / length
}

const [SPRING, DAMPER] = [130, 8]
export function settle(jolt, step) {
  // Small steps, or the spring gets stronger in a slow frame
  for (let time = step; time > 1e-6; time -= 1 / 60) {
    const dt = Math.min(time, 1 / 60)
    for (const part of ['pitch', 'roll']) {
      const speed = `${part}Speed`
      jolt[speed] += (-SPRING * jolt[part] - DAMPER * jolt[speed]) * dt
      jolt[part] += jolt[speed] * dt
    }
  }
}
