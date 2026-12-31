/**
 * Things that nobody can walk through: trams, cars, trees and lamps, as circles { x, z, radius }. A tram and a car also
 * have `turn` and `move`, their direction and metres per second.
 */

/** Metres between the middle of somebody on foot and the side of a thing. */
export const BODY = 0.32
/** Metres between two people who run. */
const SHOULDERS = 0.5
/** Metres per second that a tram or a car pushes somebody out of its way. */
const PUSH = 5
/** Turns away from the goal that somebody who runs tries, the best first. */
const TURNS = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4]

/** True when a move from one place to another goes into a circle. Who is already inside can come out. */
export const isInto = (from, x, z, { x: thingX, z: thingZ, radius }) => {
  const gap = Math.hypot(x - thingX, z - thingZ)
  return gap < radius && gap < Math.hypot(from.x - thingX, from.z - thingZ)
}

/** True when a place is free of all things, now and in `times`, in seconds from now. */
export const isFreeOf = (x, z, solids, times = [0]) =>
  solids.every(({ x: thingX, z: thingZ, radius, turn = 0, move = 0 }) =>
    times.every(
      time =>
        Math.hypot(
          thingX + Math.sin(turn) * move * time - x,
          thingZ + Math.cos(turn) * move * time - z
        ) >
        radius + BODY
    )
  )

/** The things that are less than `reach` metres away. */
export const closeTo = ({ x, z }, things, reach) =>
  things.filter(thing => Math.abs(thing.x - x) < reach && Math.abs(thing.z - z) < reach)

/**
 * Moves somebody up to `length` metres to `goal`, around the things and the people in the way. Gives the metres of the
 * move, and 0 at the goal or when all ways are closed. `isOpen(x, z)` is true where somebody can stand.
 */
export function stepTo(person, goal, length, { isOpen, solids, people }) {
  const [dx, dz] = [goal[0] - person.x, goal[1] - person.z]
  const left = Math.hypot(dx, dz)
  if (left < 0.03) return 0
  const move = Math.min(left, length)
  const heading = Math.atan2(dx, dz)
  const isInside = !isOpen(person.x, person.z)
  for (const turn of TURNS) {
    // The side step is shorter, so nobody runs past the goal
    const way = turn ? move * 0.8 : move
    const x = person.x + Math.sin(heading + turn) * way
    const z = person.z + Math.cos(heading + turn) * way
    if (!isInside && !isOpen(x, z)) continue
    if (solids.some(thing => isInto(person, x, z, { ...thing, radius: thing.radius + BODY })))
      continue
    if (
      people.some(
        other =>
          other !== person && isInto(person, x, z, { x: other.x, z: other.z, radius: SHOULDERS })
      )
    )
      continue
    Object.assign(person, { x, z })
    return way
  }
  return 0
}

/**
 * Pushes somebody out of the trams and the cars, to the side. `solids` are close things, and `isOpen` is like in
 * `stepTo`. At a wall the person goes along it.
 */
export function pushAside(person, solids, isOpen, step) {
  for (const { x, z, radius, turn } of solids) {
    let [dx, dz] = [person.x - x, person.z - z]
    const gap = Math.hypot(dx, dz)
    const deep = radius + BODY - gap
    if (deep <= 0) continue
    if (turn !== undefined) {
      // Not to the front, or the tram would push the same person along its whole way
      const side = Math.sign(dx * Math.cos(turn) - dz * Math.sin(turn)) || 1
      dx = dx / (gap || 1) + Math.cos(turn) * side
      dz = dz / (gap || 1) - Math.sin(turn) * side
    }
    const length = Math.hypot(dx, dz) || 1
    const move = Math.min(deep, PUSH * step)
    const [mx, mz] = [(dx / length) * move, (dz / length) * move]
    const free = [
      [mx, mz],
      [mx, 0],
      [0, mz]
    ].find(([ax, az]) => isOpen(person.x + ax, person.z + az))
    if (!free) continue
    person.x += free[0]
    person.z += free[1]
  }
}
