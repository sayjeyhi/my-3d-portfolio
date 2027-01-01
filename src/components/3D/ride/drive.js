import { createJolt } from './dents.js'
import { heightAt, isFree, placeNear, wrap } from './map.js'

/** The car that the visitor drives. `slot` is its place in the list of the parked cars, and `kind` its model. */
export const drive = {
  isOn: false,
  slot: -1,
  kind: 0,
  size: 1,
  /** Where the own bike stands while the visitor drives. */
  bike: null,
  /** The damage, see `dents.js`, the swing of the body after a hit, and seconds without a new dent. */
  dents: [],
  jolt: createJolt(),
  calm: 0
}

export const CAR_TOP = 13
/** Model of the car at each place of the parked cars, by its place in the list of the models. */
export const MIX = [0, 1, 2, 0, 3, 1, 0, 4, 2, 3, 1]
/** Metres from the middle of the car at which the visitor stands after getting out. */
export const CAR_BESIDE = 1.9
const REVERSE = 3
const POWER = 4.2
const BRAKES = 9
const ROLLING = 0.5
const AIR = 0.0042
/** Share of the speed with which the car comes back from a wall. A slower car than this, in m/s, just stops. */
export const BOUNCE = 0.22
const BOUNCE_FROM = 2
const STEP = 1 / 60
const MAX_FRAME = 0.1
/** Distance between the axles in metres, and the largest angle of the wheels. */
const WHEELBASE = 2.7
const LOCK = 0.55
/** Points of the car that must be on the street: [to the left, to the front]. */
const BODY = [
  [0, 1.9],
  [0, -1.9],
  [0.85, 1.4],
  [-0.85, 1.4],
  [0.85, -1.4],
  [-0.85, -1.4]
]
/** Turns from its own way that a car tries at a wall, the smallest first. */
const WALL_TURNS = [0.12, -0.12, 0.25, -0.25, 0.45, -0.45, 0.7, -0.7]

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const towards = (value, goal, amount) =>
  value < goal ? Math.min(goal, value + amount) : Math.max(goal, value - amount)

/** The points of the body that are not on the street. */
function blockedAt(x, z, heading) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
  return BODY.filter(
    ([side, front]) => !isFree(x + cos * side + sin * front, z - sin * side + cos * front)
  )
}
/** True when the whole body of a car with this heading can be here. */
export const isClear = (x, z, heading) => !blockedAt(x, z, heading).length

/**
 * Drives the car. `state` is the object of the bike: the same fields (x, z, y, heading, speed, steer) are used by the camera,
 * the people and the sound. `throttle` and `steer` go from -1 to 1, a positive `steer` is to the left.
 * `state.impact` is the hardest hit of this move, { side, front, speed } with the point of the car, or null.
 */
export function moveCar(state, { throttle = 0, steer = 0, brake = false, limit = CAR_TOP }, delta) {
  state.impact = null
  let time = Math.min(delta, MAX_FRAME)
  while (time > 1e-6) {
    stepCar(state, throttle, steer, brake, limit, Math.min(time, STEP))
    time -= STEP
  }
  Object.assign(state, { lean: 0, pitch: 0, wheelie: 0, hands: 0, foot: 0, bump: 0, shock: 0 })
  return state
}

function stepCar(car, throttle, steer, brake, limit, dt) {
  const slowing = brake || throttle * car.speed < 0
  car.braking = towards(car.braking ?? 0, slowing ? 1 : 0, 8 * dt)
  if (slowing) car.speed = towards(car.speed, 0, BRAKES * (0.3 + 0.7 * car.braking) * dt)
  else if (throttle) {
    const top = throttle > 0 ? limit : -REVERSE
    const push = Math.max(0.6, POWER * (1 - Math.abs(car.speed) / (limit + 2)))
    car.speed = towards(car.speed, top, push * Math.abs(throttle) * dt)
  } else car.speed = towards(car.speed, 0, (ROLLING + AIR * car.speed ** 2) * dt)
  if (car.speed > limit) car.speed = Math.max(limit, car.speed - 6 * dt)

  // The wheels turn less when the car is fast
  const lock = LOCK / (1 + Math.abs(car.speed) / 6)
  car.steer += (steer - car.steer) * (1 - Math.exp(-7 * dt))
  car.heading += ((car.speed * Math.tan(car.steer * lock)) / WHEELBASE) * dt
  car.heading =
    ((((car.heading + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI

  const length = car.speed * dt
  if (!length) return
  const isStuck = !isClear(car.x, car.z, car.heading)
  const tryTurn = turn => {
    const heading = car.heading + turn
    const [x, z] = [car.x + Math.sin(heading) * length, car.z + Math.cos(heading) * length]
    if (!isClear(x, z, car.heading) && !(isStuck && isFree(x, z))) return false
    Object.assign(car, { x, z, y: heightAt(x, z) })
    return true
  }
  if (tryTurn(0)) return
  const pace = Math.abs(car.speed)
  const points = blockedAt(
    car.x + Math.sin(car.heading) * length,
    car.z + Math.cos(car.heading) * length,
    car.heading
  )
  const along = WALL_TURNS.find(turn => tryTurn(turn * Math.sign(length)))
  // Along a wall only the part of the speed to the wall hits it
  const speed = along === undefined ? pace : pace * Math.sin(Math.abs(along))
  if (points.length && speed > (car.impact?.speed ?? 0)) {
    const [side, front] = [0, 1].map(
      i => points.reduce((sum, point) => sum + point[i], 0) / points.length
    )
    car.impact = { side, front, speed }
  }
  // A car that rubs along a wall slows down, and a car that drives into it comes back a little
  if (along !== undefined) car.speed *= 1 - Math.min(0.9, 7 * Math.abs(along) * dt)
  else car.speed *= pace > BOUNCE_FROM ? -BOUNCE : 0.2
}

const spots = new Map()
/** A parked car pulls out to the street at most this far, in metres. */
const PULL_OUT = 9
/**
 * The place where a car that stands at x, z starts. A parked car stands in a gap of the map, so it first rolls to the
 * middle of the closest street, in the direction that is closest to its own. `{ x, z, turn }`, or null when the street is far.
 */
export function startSpot(x, z, turn) {
  const key = `${x},${z}`
  if (spots.has(key)) return spots.get(key)
  const street = placeNear(x, z)
  let spot = null
  if (street && Math.hypot(street.x - x, street.z - z) <= PULL_OUT) {
    const back = Math.abs(wrap(street.turn + Math.PI - turn)) < Math.abs(wrap(street.turn - turn))
    spot = { ...street, turn: back ? wrap(street.turn + Math.PI) : street.turn }
  }
  spots.set(key, spot)
  return spot
}
