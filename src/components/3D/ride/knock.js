import { isFree, isWalkable, wrap } from './map.js'
import { toCar } from './dents.js'

/**
 * Somebody who falls because a car hits them. They fly, and then lie on the street and do not stand up again. The bike
 * of a cyclist lies next to them. The crowd puts them away when they are far from the visitor.
 *
 * Phases: 'fall' through the air and over the street, and 'lie'.
 */

const GRAVITY = 9.81
/** Slowing down on the street, in m/s2, and the highest speed of somebody who flies. */
const FRICTION = 8
const FASTEST = 8
/** Seconds until somebody lies flat. */
const TIP = 0.4
/** Seconds in which the same hit does not count again. */
const AGAIN = 0.35
/** Angle of a bike that lies on its handlebar and a pedal. */
export const FLAT = 1.3
/** Height of the middle of a body that lies on the street. */
const BODY = 0.13

/** True when a hit counts: not twice in the same moment. */
export const canFall = ({ knock }) => !knock || knock.time > AGAIN

/** `car` is { x, z, heading, speed }. With `hasBike` the person falls from a bike. */
export function knockOver(person, car, hasBike = false) {
  const heading = car.speed < 0 ? wrap(car.heading + Math.PI) : car.heading
  const pace = Math.abs(car.speed)
  const [side] = toCar(car, person)
  const along = Math.min(FASTEST, 0.4 + 0.95 * pace)
  const aside = (Math.sign(side) || 1) * (0.3 + 0.12 * pace)
  const [vx, vz] = [
    Math.sin(heading) * along + Math.cos(car.heading) * aside,
    Math.cos(heading) * along - Math.sin(car.heading) * aside
  ]
  const facing = person.facing ?? person.turn ?? person.heading
  // Who sees the car falls on the back, the others fall on their hands
  const isBack = Math.cos(facing - heading) < 0
  const old = person.knock
  person.knock = {
    phase: 'fall',
    time: 0,
    ...{ vx, vz, up: Math.min(3.2, 0.9 + 0.2 * pace), height: old?.height ?? 0 },
    /** -1 flat on the back, 1 flat on the front, 0 on the feet. */
    tilt: old?.tilt ?? 0,
    way: old?.tilt ? Math.sign(old.tilt) : isBack ? -1 : 1,
    facing: old?.tilt ? facing : isBack ? wrap(heading + Math.PI) : heading,
    // The bike slides less far than the rider
    bike:
      old?.bike ??
      (hasBike
        ? {
            ...{ x: person.x, z: person.z, turn: facing, roll: -(person.lean ?? 0) },
            ...{ vx: vx * 0.55, vz: vz * 0.55, side: Math.sign(side) || 1 }
          }
        : null)
  }
  Object.assign(person, { facing, move: 0, length: 0, flight: 0 })
}

/**
 * Slides something at `place` over the street, with the speed `vx` and `vz` of `way`. A wall and the water stop it.
 * Gives the speed that is left.
 */
function slide(place, way, isOpen, step, isOnGround) {
  const speed = Math.hypot(way.vx, way.vz)
  if (!speed) return 0
  const share = isOnGround ? Math.max(0, 1 - (FRICTION * step) / speed) : 1
  const [vx, vz] = [way.vx * share, way.vz * share]
  const [x, z] = [place.x + vx * step, place.z + vz * step]
  if (!isOpen(x, z)) {
    Object.assign(way, { vx: 0, vz: 0 })
    return 0
  }
  Object.assign(way, { vx, vz })
  Object.assign(place, { x, z })
  return speed * share
}

const next = (knock, phase) => Object.assign(knock, { phase, time: 0 })

/** One frame of somebody who fell. They never stand again, so it returns false. */
export function moveKnock(person, step) {
  const { knock } = person
  const { bike } = knock
  knock.time += step
  person.length = 0
  if (bike) {
    slide(bike, bike, isFree, step, true)
    const goal = -bike.side * FLAT
    bike.roll += (goal - bike.roll) * Math.min(1, 9 * step)
  }
  if (knock.phase !== 'fall') return false
  knock.up -= GRAVITY * step
  knock.height = Math.max(0, knock.height + knock.up * step)
  const isOnGround = knock.height === 0
  const speed = slide(person, knock, isWalkable, step, isOnGround)
  knock.tilt = Math.max(-1, Math.min(1, knock.tilt + (knock.way * step) / TIP))
  person.facing += wrap(knock.facing - person.facing) * Math.min(1, 12 * step)
  if (isOnGround && speed < 0.2 && Math.abs(knock.tilt) === 1) next(knock, 'lie')
  return false
}

/** How to draw somebody who fell: the angle of the body around the feet, and its height above the street. */
export const poseOf = ({ tilt, height }) => ({
  pitch: (tilt * Math.PI) / 2,
  height: height + BODY * Math.abs(tilt)
})
