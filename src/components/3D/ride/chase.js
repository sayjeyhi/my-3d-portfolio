import { heightAt, isOpen } from './map.js'

/** View from behind the bike: metres behind it, height, height of the point it looks at. */
export const CHASE = { distance: 3.3, height: 2.15, target: 1.12, fov: 56 }
/** The camera does not come closer to the rider. */
export const NEAREST = 0.8
/** Lowest height above the ground: over a covered car. */
const LOWEST = 1.75
/** Radius in metres of the things that are as high as the camera. It stays above bikes, benches and cars. */
const RADIUS = { trees: 0.35, lamps: 0.2, masts: 0.15 }
/** A coffee cart is long, so it has a row of circles. */
const CART = { radius: 0.65, offsets: [-0.95, -0.35, 0.25] }
/** Circles { x, z, radius } that the camera must not enter. `isLow` things are not higher than 2 m. The people, the trams and the cars move their own. */
export const obstacles = { fixed: [], walkers: [], cyclists: [], trams: [], cars: [] }

/**
 * The tram or the car that a move of the bike would go into, or undefined. A move away from it is possible. For the car
 * of the visitor see `crash.js`.
 */
export const hitsTram = (from, to, margin = 0.5) =>
  [...obstacles.trams, ...obstacles.cars].find(({ x, z, radius }) => {
    const gap = Math.hypot(to.x - x, to.z - z)
    return gap < radius + margin && gap < Math.hypot(from.x - x, from.z - z)
  })

/** Remembers the objects of the streets. `places` has lists of [x, z, turn, size]. */
export function fixObstacles(places) {
  obstacles.fixed = [
    ...Object.entries(RADIUS).flatMap(([list, radius]) =>
      places[list].map(([x, z, , size]) => ({ x, z, radius: radius * size }))
    ),
    ...places.carts.flatMap(([x, z, turn]) =>
      CART.offsets.map(offset => ({
        x: x + offset * Math.cos(turn),
        z: z - offset * Math.sin(turn),
        radius: CART.radius,
        isLow: true
      }))
    )
  ]
}

/** Metres behind the rider at x, z that are free of houses, up to `wanted`. `angle` is the direction of the view. */
function distanceToWall(x, z, angle, wanted) {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  let free = NEAREST
  while (free < wanted && isOpen(x - sin * (free + 0.4), z - cos * (free + 0.4))) free += 0.1
  return Math.min(free, wanted)
}

/** Parts [start, end] of the line behind the rider that are in an obstacle, the closest first. */
function coveredParts(x, z, angle, wanted, margin) {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  const parts = []
  for (const list of Object.values(obstacles)) {
    for (const thing of list) {
      const [dx, dz] = [thing.x - x, thing.z - z]
      const behind = -(dx * sin + dz * cos)
      const aside = dx * cos - dz * sin
      const radius = thing.radius + margin
      if (behind <= 0 || behind > wanted + radius || Math.abs(aside) >= radius) continue
      const half = Math.sqrt(radius ** 2 - aside ** 2)
      parts.push([behind - half, behind + half])
    }
  }
  return parts.sort((a, b) => a[0] - b[0])
}

/**
 * Best distance of the camera: as far as `wanted`, but in front of a house and of each thing behind the rider.
 * A thing directly at the rider leaves no place in front of it, so there the camera goes behind the thing.
 */
export function freeDistance(x, z, angle, wanted, margin) {
  const wall = distanceToWall(x, z, angle, wanted)
  let from = NEAREST
  for (const [start, end] of coveredParts(x, z, angle, wanted, margin)) {
    if (start > from) return Math.min(wall, start)
    // No place behind it: directly at the rider the camera looks over people and carts
    if (end > wall) return NEAREST
    from = Math.max(from, end)
  }
  return Math.max(from, wall)
}

/** Moves a camera at `distance` out of a house or an obstacle, by the shortest way to the rider. */
export function pushOut(x, z, angle, distance, wanted, margin) {
  const wall = distanceToWall(x, z, angle, wanted)
  let free = Math.min(distance, wall)
  for (const [start, end] of coveredParts(x, z, angle, wanted, margin).reverse())
    if (free > start && free < end) free = start
  return free < NEAREST ? freeDistance(x, z, angle, wanted, margin) : free
}

const lerp = (from, to, share) => from + (to - from) * share

/** Height of the camera at x, z. A close camera is higher and looks down at the rider. `lift` is the part from the mouse, `y` the height of the bike. */
export const chaseHeight = (x, z, y, lift, distance, wanted) =>
  Math.max(
    y + CHASE.height + lerp(0.5, lift, Math.min(1, distance / wanted)),
    // The street can go up to a bridge behind the rider
    heightAt(x, z) + LOWEST
  )
