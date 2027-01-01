import { obstacles } from './chase.js'
import { addDent, HALF_LENGTHS, HALF_WIDTH, onBody, strike, toCar } from './dents.js'
import { BOUNCE, drive, MIX } from './drive.js'
import { canFall, FLAT, knockOver } from './knock.js'
import { isFree } from './map.js'
import { moveParked, parking } from './parking.js'
import { playCrash } from './sound.js'

/** What happens when the car of the visitor hits something: dents, a jolt, a sound, and others who fall. */

/** A slower hit leaves no dent, and a slower car knocks nobody over. In metres per second. */
const LEAST = 2
const KNOCKS = 1.2
/** Seconds in which a car that rubs along a wall gets no second dent. */
const CALM = 0.35
/** Two circles for each car, as in `partsOf` of the traffic. */
const PARTS = [-1.1, 1.1]
const RADIUS = 0.95
/** Seconds that a driver stands after somebody hit the car, and the longest way that the hit moves it, in metres. */
const SHOCK = 4
const SHOVE = 0.7
/** Metres around the point of a hit in which a parked car gets a dent, and parked bikes fall. */
const CAR_REACH = 2.9
const BIKE_REACH = 1.2

const circlesOf = ({ x, z, heading }) =>
  PARTS.map(at => ({ x: x + Math.sin(heading) * at, z: z + Math.cos(heading) * at }))

/** Cars that the visitor left on the street. The map knows only the cars that always stood there. */
const leftCars = car =>
  parking.cars.flatMap(([x, z, turn], slot) =>
    Math.abs(x - car.x) < 6 && Math.abs(z - car.z) < 6 && isFree(x, z)
      ? circlesOf({ x, z, heading: turn }).map(part => ({ ...part, turn, slot, radius: RADIUS }))
      : []
  )

/**
 * The tram or the car that a move of the car goes into: { thing, x, z } with the point between the two, or null. A move
 * away from it is possible.
 */
export function hitOf(from, to) {
  const [before, after] = [circlesOf(from), circlesOf(to)]
  for (const thing of [...obstacles.trams, ...obstacles.cars, ...leftCars(to)])
    for (const [i, { x, z }] of after.entries()) {
      const gap = Math.hypot(x - thing.x, z - thing.z)
      if (gap >= thing.radius + RADIUS) continue
      if (gap >= Math.hypot(before[i].x - thing.x, before[i].z - thing.z)) continue
      const share = RADIUS / (thing.radius + RADIUS)
      return { thing, x: x + (thing.x - x) * share, z: z + (thing.z - z) * share }
    }
  return null
}

/** The own car gets a dent and a jolt. */
function damage(point, speed, height) {
  drive.dents = addDent(drive.dents, onBody(point, drive.kind), speed, height)
  strike(drive.jolt, point, speed)
}

/** A dent in a parked car, at a place of the world. */
function dentParked(slot, at, speed) {
  const [x, z, turn, size, raised = 0, kind = MIX[slot % MIX.length], dents] = parking.cars[slot]
  const point = onBody(toCar({ x, z, heading: turn }, at), kind)
  const next = addDent(dents, point, speed)
  moveParked('cars', slot, [x, z, turn, size, raised, kind, next])
}

/** The parked bikes that fall now: { slot, place, roll, goal }. `ParkedBikes` moves them and puts them back in the list. */
export const falling = []

function hitParked(at, speed, car) {
  parking.bikes.forEach((place, slot) => {
    const [x, z, turn, , , roll = 0] = place
    if (roll || Math.hypot(x - at.x, z - at.z) > BIKE_REACH) return
    if (falling.some(other => other.slot === slot)) return
    // Away from the car
    const [side] = toCar({ x, z, heading: turn }, car)
    falling.push({ slot, place, roll: 0, speed: 0, goal: side > 0 ? FLAT : -FLAT, isDone: false })
  })
  let [best, least] = [-1, CAR_REACH]
  parking.cars.forEach(([x, z], slot) => {
    const gap = Math.hypot(x - at.x, z - at.z)
    // A car that the visitor left is not in the map: `hitOf` finds it
    if (gap < least && !isFree(x, z)) [best, least] = [slot, gap]
  })
  if (best < 0) return
  const [x, z, turn, , , kind = MIX[best % MIX.length]] = parking.cars[best]
  const [side, front] = toCar({ x, z, heading: turn }, at)
  // The hit can also be at a tree next to it
  if (Math.abs(side) < HALF_WIDTH + 0.6 && Math.abs(front) < HALF_LENGTHS[kind] + 0.6)
    dentParked(best, at, speed)
}

/** A car of the traffic gets a dent, moves a little, and stands for some seconds. */
function hitTraffic(car, at, speed, heading) {
  const point = toCar({ x: car.x, z: car.z, heading: car.turn }, at)
  car.dents = addDent(car.dents, onBody(point, car.kindIndex), speed)
  strike(car.jolt, point, speed)
  const way = Math.min(SHOVE, 0.07 * speed)
  Object.assign(car, { speed: 0, move: 0, shock: SHOCK })
  car.shove = [Math.sin(heading) * way, Math.cos(heading) * way]
}

/** Call it after each move of the car. `before` is the car before the move, and `car.impact` comes from `moveCar`. */
export function crash(before, car, step) {
  drive.calm = Math.max(0, drive.calm - step)
  const hit = hitOf(before, car)
  if (hit) {
    const { thing } = hit
    const speed = Math.abs(
      car.speed - (thing.move ?? 0) * Math.cos((thing.turn ?? 0) - car.heading)
    )
    const heading = car.speed < 0 ? car.heading + Math.PI : car.heading
    Object.assign(car, before, { speed: speed > LEAST ? -BOUNCE * car.speed : 0 })
    if (speed < LEAST || drive.calm) return
    damage(toCar(car, hit), speed)
    if (thing.car) hitTraffic(thing.car, hit, speed, heading)
    if (thing.slot !== undefined) dentParked(thing.slot, hit, speed)
    playCrash(speed / 13)
  } else {
    const { impact } = car
    if (!impact || impact.speed < LEAST || drive.calm) return
    const { side, front, speed } = impact
    damage([side, front], speed)
    const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)]
    // The point of the car that hit is a little inside of its body
    const [out, ahead] = onBody([side, front], drive.kind)
    hitParked(
      { x: car.x + cos * out + sin * ahead, z: car.z - sin * out + cos * ahead },
      speed,
      car
    )
    playCrash(speed / 13)
  }
  drive.calm = CALM
}

/** True when the car hits somebody now. Then the person falls, and the car gets a small dent. */
export function hitSomebody(person, car, hasBike) {
  if (!drive.isOn || Math.abs(car.speed) < KNOCKS || !canFall(person)) return false
  const point = toCar(car, person)
  const [side, front] = point
  if (Math.abs(side) > HALF_WIDTH + 0.25 || Math.abs(front) > HALF_LENGTHS[drive.kind] + 0.3)
    return false
  // Only the end that goes ahead hits somebody
  if (front * car.speed <= 0) return false
  const isFirst = !person.knock
  const speed = Math.abs(car.speed)
  knockOver(person, car, hasBike)
  if (!isFirst) return true
  damage(point, speed * (hasBike ? 0.55 : 0.35), 0.8)
  car.speed *= hasBike ? 0.75 : 0.85
  playCrash((speed / 13) * 0.6, hasBike)
  return true
}
