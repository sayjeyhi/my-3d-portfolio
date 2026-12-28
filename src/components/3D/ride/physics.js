import {
  angleAt,
  bend,
  heightAt,
  isFree,
  RIDE_END,
  STREETS,
  streetTurn,
  unbend,
  wrap
} from './map.js'

export const MAX_SPEED = 7.5
const REVERSE_SPEED = 1.4
// The free lane of a quay is 3 m wide. In a turn the rider slows down to this part of the speed,
// and pushes off with a foot when the bike is slower than TURN_PACE. So a U-turn fits in every street.
const TURN_SPEED = 0.4
const TURN_PACE = 1.8
const STEP = 1 / 60
// A tab that was in the background must not send the bike far away
const MAX_FRAME = 0.1

export function createBike({ u, v, turn }) {
  const [x, z] = bend(u, v)
  return {
    x,
    z,
    y: heightAt(u, v),
    u,
    v,
    heading: turn + angleAt(u),
    speed: 0,
    steer: 0,
    lean: 0,
    ridden: 0,
    endTurn: 0
  }
}

/**
 * Moves the bike. `throttle` and `steer` go from -1 to 1, a positive `steer` is to the left.
 * `push` adds speed at once, it comes from the scroll wheel.
 */
export function moveBike(bike, { throttle = 0, steer = 0, brake = false, push = 0 }, delta) {
  bike.speed = clamp(bike.speed + push, -REVERSE_SPEED, MAX_SPEED)
  let time = Math.min(delta, MAX_FRAME)
  while (time > 1e-6) {
    step(bike, throttle, steer, brake, Math.min(time, STEP))
    time -= STEP
  }
  return bike
}

/**
 * In front of the fence at the end of a street the bike turns around, also when only the scroll wheel moves it.
 * Returns the direction of this turn, 1 is to the left, or 0 when there is no turn.
 */
function turnAtEnd(bike, throttle, steer, brake) {
  const side = Math.sign(bike.u)
  const turn = bike.heading - angleAt(bike.u)
  const room = RIDE_END - Math.abs(bike.u)
  if (brake || throttle < 0 || room > 12) return 0
  if (bike.endTurn) return Math.abs(wrap(-side * (Math.PI / 2) - turn)) > 0.5 ? bike.endTurn : 0
  if (bike.speed < 0.2 || room > 2 + 0.6 * bike.speed || Math.sin(turn) * side < 0.2) return 0
  if (Math.abs(steer) > 0.3) return Math.sign(steer)
  // To the side of the street that has more space
  const street = Object.values(STREETS).find(([from, to]) => bike.v >= from && bike.v <= to)
  return street && bike.v < (street[0] + street[1]) / 2 ? -side : side
}

function step(bike, throttle, steer, brake, dt) {
  bike.endTurn = turnAtEnd(bike, throttle, steer, brake)
  if (bike.endTurn) [throttle, steer] = [1, bike.endTurn]

  // Speed
  const slowing = brake || throttle * bike.speed < 0
  if (slowing) bike.speed = towards(bike.speed, 0, 9 * dt)
  if (!brake && throttle && !(slowing && bike.speed !== 0)) {
    const corner = 1 - (1 - TURN_SPEED) * Math.abs(bike.steer)
    const top = throttle > 0 ? MAX_SPEED * corner : -REVERSE_SPEED
    const missing = Math.abs(1 - bike.speed / top)
    bike.speed = towards(bike.speed, top, (0.6 + 3 * missing) * dt)
  }
  if (!throttle) bike.speed = towards(bike.speed, 0, (0.35 + 0.12 * Math.abs(bike.speed)) * dt)

  // Direction
  bike.steer += (steer - bike.steer) * (1 - Math.exp(-7 * dt))
  const pace = Math.max(Math.abs(bike.speed), throttle && !brake ? TURN_PACE : 0)
  const rate = (bike.steer * pace * Math.sign(bike.speed || throttle)) / (0.7 + 0.25 * pace)
  bike.heading += rate * dt
  if (Math.abs(steer) < 0.05 && bike.speed > 0.2) {
    // Without steering the bike follows the curve of the street, so the scroll wheel alone is enough
    const turn = bike.heading - angleAt(bike.u)
    const street = streetTurn(bike.u, bike.v, turn)
    const error = street === null ? 0 : wrap(street - turn)
    if (Math.abs(error) < 0.75) bike.heading += error * (1 - Math.exp(-0.45 * bike.speed * dt))
  }
  bike.heading = wrap(bike.heading)
  const lean = Math.atan((rate * bike.speed) / 9.81)
  bike.lean += (lean - bike.lean) * (1 - Math.exp(-6 * dt))

  // Position. At a wall, keep only the part of the move that goes along it.
  const length = bike.speed * dt
  if (!length) return
  const [u, v] = unbend(
    bike.x + Math.sin(bike.heading) * length,
    bike.z + Math.cos(bike.heading) * length
  )
  const [oldU, oldV] = [bike.u, bike.v]
  if (isFree(u, v)) place(bike, u, v)
  else {
    if (isFree(u, oldV)) place(bike, u, oldV)
    else if (isFree(oldU, v)) place(bike, oldU, v)
    // A bike that rubs along a wall loses speed, a bike that rides into a wall stops
    const kept = Math.hypot(bike.u - oldU, bike.v - oldV) / Math.abs(length)
    bike.speed *= 1 - Math.min(1, (1 - Math.min(kept, 1)) * 9 * dt + (kept < 0.2 ? 0.2 : 0))
    if (kept >= 0.2 && bike.speed > 0) {
      const turn = bike.heading - angleAt(bike.u)
      const wall =
        bike.u !== oldU
          ? Math.sign(Math.sin(turn)) * (Math.PI / 2)
          : Math.cos(turn) > 0
          ? 0
          : Math.PI
      const along = wrap(wall - turn)
      // The wall must not turn the bike against the rider, or a U-turn ends at the wall
      if (along * steer >= 0) bike.heading = wrap(bike.heading + along * (1 - Math.exp(-5 * dt)))
    }
  }
  bike.ridden += Math.sign(length) * Math.hypot(bike.u - oldU, bike.v - oldV)
}

function place(bike, u, v) {
  bike.u = u
  bike.v = v
  ;[bike.x, bike.z] = bend(u, v)
  bike.y = heightAt(u, v)
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const towards = (value, goal, amount) =>
  value < goal ? Math.min(goal, value + amount) : Math.max(goal, value - amount)
