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
/** The rider pushes with this many m/s2 at most, and with this power for each kilo. So a start is strong and the last km/h are slow. */
const PUSH = 2.9
const POWER = 12.9
/** Slowing down by the tyres and by the air. */
const ROLLING = 0.16
const AIR = 0.028
const BRAKES = 9.5
/** How fast the bike comes down to a speed limit, in m/s2. Softer than the brakes. */
const EASE = 6
/** Share of the real weight on a slope. The bridges are short, so the full weight would feel like a wall. */
const WEIGHT = 0.7
/** Turn of the crank for each metre. */
const PEDAL_RATIO = 1.1
/** The v of the four tram rails. A wheel that goes over one gets a knock. */
const RAILS = [55.08, 56.52, 57.48, 58.92]
// The free lane of a quay is 3 m wide. In a turn the rider slows down to this part of the speed,
// and pushes off with a foot when the bike is slower than TURN_PACE. So a U-turn fits in every street.
const TURN_SPEED = 0.4
const TURN_PACE = 1.8
/** Angle of the bike on its back wheel, in radians. */
export const WHEELIE = 0.62
/** Slower than this, nobody can ride on one wheel or without hands. */
const TRICK_SPEED = 1.5
/** Under this speed the rider puts a foot on the street, unless the rider starts to pedal. */
const FOOT_SPEED = 0.4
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
    leanSpeed: 0,
    /** Turn of the pedals. They stand still while the bike rolls. */
    crank: 0,
    /** How hard the brakes are pulled, 0 to 1. */
    braking: 0,
    /** The nose goes down when the bike brakes, in radians. */
    pitch: 0,
    /** Height in metres that the stones and the rails add. */
    bump: 0,
    shock: 0,
    shockSpeed: 0,
    /** A slow bike is hard to keep straight: extra angle of the handlebar. */
    wobble: 0,
    time: 0,
    ridden: 0,
    endTurn: 0,
    /** 0 is both feet on the pedals, 1 is the left foot on the street. */
    foot: 1,
    /** Angle of the bike on its back wheel, 0 to about WHEELIE. */
    wheelie: 0,
    /** 0 is both hands on the handlebar, 1 is no hand. */
    hands: 0
  }
}

/**
 * Moves the bike. `throttle` and `steer` go from -1 to 1, a positive `steer` is to the left.
 * `push` adds speed at once, it comes from the scroll wheel. `wheelie` and `noHands` are the tricks.
 * A bike that is faster than `limit` slows down to it.
 */
export function moveBike(
  bike,
  {
    throttle = 0,
    steer = 0,
    brake = false,
    push = 0,
    wheelie = false,
    noHands = false,
    limit = MAX_SPEED
  },
  delta
) {
  bike.speed = clamp(bike.speed + push, -REVERSE_SPEED, Math.max(bike.speed, limit))
  let time = Math.min(delta, MAX_FRAME)
  while (time > 1e-6) {
    const dt = Math.min(time, STEP)
    balance(bike, wheelie, noHands, brake, dt)
    step(bike, throttle, steer, brake, limit, dt)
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

/** Rise of the street in front of the bike for each metre. */
function riseAt({ x, z, heading }) {
  const [front, back] = [0.5, -0.5].map(way =>
    heightAt(...unbend(x + Math.sin(heading) * way, z + Math.cos(heading) * way))
  )
  return front - back
}

/** What the rider feels of the street and of his own weight. It does not change the way of the bike. */
function shake(bike, before, throttle, dt) {
  const { speed, ridden } = bike
  const pace = Math.abs(speed)
  bike.time += dt
  // Bricks shake more than asphalt
  const rough = bike.v > 52.5 && bike.v < 61.5 ? 0.35 : 1
  const stones =
    Math.sin(ridden * 19) + 0.6 * Math.sin(ridden * 31 + 1) + 0.7 * Math.sin(ridden * 7.3)
  bike.bump = 0.0021 * rough * Math.min(1, pace / 5) * stones
  if (RAILS.some(rail => (before.v - rail) * (bike.v - rail) < 0))
    bike.shockSpeed += 0.05 + 0.035 * pace
  bike.shockSpeed += (-bike.shock * 900 - bike.shockSpeed * 34) * dt
  bike.shock += bike.shockSpeed * dt
  const pull = clamp((before.speed - speed) / dt, -4, 9)
  bike.pitch += (pull * 0.0052 - bike.pitch) * (1 - Math.exp(-9 * dt))
  const balance = pace > 0.15 ? Math.exp(-0.75 * pace) : 0
  bike.wobble = (throttle ? 0.085 : 0.05) * balance * Math.sin(bike.time * 5.4)
}

/** The tricks. A brake, a slow bike or the turn at the end of a street needs both wheels and both hands. */
function balance(bike, wheelie, noHands, brake, dt) {
  const isPossible = bike.speed > TRICK_SPEED && !brake && !bike.endTurn
  const isUp = wheelie && isPossible
  // On one wheel the rider always moves a little to stay up
  const sway = 0.05 * Math.sin(bike.time * 2.9) + 0.025 * Math.sin(bike.time * 6.7)
  const before = bike.wheelie
  bike.wheelie = isUp
    ? before + (WHEELIE + sway - before) * (1 - Math.exp(-4.5 * dt))
    : towards(before, 0, 1.9 * dt)
  // The front wheel comes down with a knock
  if (before > 0 && bike.wheelie === 0) bike.shockSpeed -= 0.35
  bike.hands = towards(bike.hands, noHands && isPossible && !wheelie ? 1 : 0, 2.8 * dt)
}

function step(bike, throttle, steer, brake, limit, dt) {
  const before = { v: bike.v, speed: bike.speed }
  move(bike, throttle, steer, brake, dt)
  if (bike.speed > limit)
    bike.speed = Math.max(limit, Math.min(bike.speed, before.speed - EASE * dt))
  shake(bike, before, throttle, dt)
  const isWaiting = Math.abs(bike.speed) < FOOT_SPEED && (brake || !throttle)
  bike.foot = towards(bike.foot, isWaiting ? 1 : 0, 3.5 * dt)
}

function move(bike, throttle, steer, brake, dt) {
  bike.endTurn = turnAtEnd(bike, throttle, steer, brake)
  if (bike.endTurn) [throttle, steer] = [1, bike.endTurn]
  const lifted = Math.min(1, bike.wheelie / WHEELIE)
  // Only the weight of the rider steers
  steer *= 1 - 0.45 * Math.max(lifted, bike.hands)

  // Speed
  const slowing = brake || throttle * bike.speed < 0
  // The hand needs a moment to pull the brakes
  bike.braking = towards(bike.braking, slowing ? 1 : 0, 8 * dt)
  if (slowing) bike.speed = towards(bike.speed, 0, BRAKES * (0.3 + 0.7 * bike.braking) * dt)
  if (!brake && throttle && !(slowing && bike.speed !== 0)) {
    const corner = 1 - (1 - TURN_SPEED) * Math.abs(bike.steer)
    const top = throttle > 0 ? MAX_SPEED * corner * (1 - 0.25 * lifted) : -REVERSE_SPEED
    if (throttle > 0 && bike.speed <= top) {
      // Each leg pushes once for each turn of the pedals
      const legs = 1 + 0.3 * Math.sin(2 * bike.crank)
      const push = Math.min(PUSH, POWER / Math.max(bike.speed, 0.5)) * legs
      const drag = ROLLING + AIR * bike.speed ** 2
      bike.speed = Math.min(top, bike.speed + (push - drag) * dt)
    } else {
      const missing = Math.abs(1 - bike.speed / top)
      bike.speed = towards(bike.speed, top, (0.6 + 3 * missing) * dt)
    }
  }
  if (!throttle && !brake)
    bike.speed = towards(bike.speed, 0, (ROLLING + AIR * bike.speed ** 2) * dt)
  // Up a bridge the bike gets slower, down it gets faster
  if (Math.abs(bike.speed) > 0.3 && !brake)
    bike.speed = clamp(bike.speed - 9.81 * WEIGHT * riseAt(bike) * dt, -REVERSE_SPEED, MAX_SPEED)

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
  // The body comes into the turn a little late, and swings back a little too far
  bike.leanSpeed += ((lean - bike.lean) * 62 - bike.leanSpeed * 11.5) * dt
  bike.lean += bike.leanSpeed * dt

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
  const ridden = Math.sign(length) * Math.hypot(bike.u - oldU, bike.v - oldV)
  bike.ridden += ridden
  if (throttle && !brake) bike.crank += ridden * PEDAL_RATIO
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
