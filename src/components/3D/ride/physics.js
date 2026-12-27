import { angleAt, bend, heightAt, isFree, streetTurn, unbend, wrap } from './map.js'

export const MAX_SPEED = 7.5
const REVERSE_SPEED = 1.4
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
    ridden: 0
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

function step(bike, throttle, steer, brake, dt) {
  // Speed
  const slowing = brake || throttle * bike.speed < 0
  if (slowing) bike.speed = towards(bike.speed, 0, 9 * dt)
  if (!brake && throttle && !(slowing && bike.speed !== 0)) {
    const top = throttle > 0 ? MAX_SPEED : -REVERSE_SPEED
    const missing = Math.abs(1 - bike.speed / top)
    bike.speed = towards(bike.speed, top, (0.6 + 3 * missing) * dt)
  }
  if (!throttle) bike.speed = towards(bike.speed, 0, (0.35 + 0.12 * Math.abs(bike.speed)) * dt)

  // Direction
  bike.steer += (steer - bike.steer) * (1 - Math.exp(-7 * dt))
  const rate = (bike.steer * bike.speed) / (2.2 + 0.55 * Math.abs(bike.speed))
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
      bike.heading = wrap(bike.heading + wrap(wall - turn) * (1 - Math.exp(-5 * dt)))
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
