import { createJolt } from '../ride/dents.js'
import { getCity } from '../ride/map.js'
import { createLine } from './lines.js'

/** Length of one car of a tram. A tram has three cars. */
export const CAR = 7.6
/** Trams on each line. */
const PER_LINE = 4
const SPEED = 7
/** Metres in front of a tram that must be free. */
const FREE = [5, 9, 13, 17, 21]

/** The trams: { line, at, speed, cars: [{ x, z, turn }] }. `at` is the middle of the tram on its line. */
export function createTrams() {
  return getCity().lines.flatMap((points, i) => {
    const line = createLine(points)
    return Array.from({ length: PER_LINE }, (_, k) => {
      const tram = {
        line,
        at: ((k + 0.21 * i + 0.1) / PER_LINE) * line.length,
        speed: SPEED,
        /** Seconds that the tram waits for another tram or for a car. */
        waited: 0,
        waitsFor: null,
        isAway: false,
        cars: []
      }
      placeCars(tram)
      return tram
    })
  })
}

/** Car 0 leads. */
function placeCars(tram) {
  tram.cars = [1, 0, -1].map(offset => tram.line.placeAt(tram.at + offset * CAR, CAR * 0.62))
}

/** Metres around the start of a line that must be free for a tram. */
const START_SPACE = 34
/** After this time a tram goes on, so two trams never wait for each other. */
const PATIENCE = 14

/** A tram waits for the bike, for people and for `cars` on the rails, and keeps a distance to other trams. */
export function moveTrams(trams, people, cars, step) {
  if (!step) return
  trams.forEach((tram, i) => {
    if (tram.isAway) {
      // After the end of its line a tram is away, until the start of the line is free
      const [x, z] = tram.line.pointAt(0)
      const isFar = car => Math.hypot(car.x - x, car.z - z) > START_SPACE
      const canStart = trams.every(other => other === tram || other.cars.every(isFar))
      if (canStart) Object.assign(tram, { isAway: false, at: 0 })
      else for (const car of tram.cars) Object.assign(car, { x: 1e6, z: 1e6 })
      if (!canStart) return
    }
    const front = tram.at + 1.5 * CAR
    const ahead = FREE.map(metres => tram.line.pointAt(front + metres - 3))
    const [headX, headZ] = ahead[0]
    const isTaken = (thing, gap) =>
      Math.hypot(thing.x - headX, thing.z - headZ) < 30 &&
      ahead.some(([x, z]) => Math.hypot(thing.x - x, thing.z - z) < gap)
    const isInWay = other =>
      other.cars.some(car => {
        const isSameWay = Math.cos(car.turn - tram.cars[0].turn) > 0.5
        return isTaken(car, isSameWay ? 3.2 : 1.7)
      })
    // Two trams side by side come to the same track: the later one lets the other one go first
    const meets = other => {
      const [x, z] = other.line.pointAt(other.at + 1.5 * CAR + 8)
      return isTaken({ x, z }, 1.6)
    }
    // Of two trams that wait for each other, the first one goes
    tram.waitsFor =
      trams.find(
        (other, k) =>
          other !== tram &&
          !(other.waitsFor === tram && i < k) &&
          (isInWay(other) || (k < i && other.line !== tram.line && meets(other)))
      ) ?? null
    const isAtTraffic = tram.waitsFor || cars.some(car => isTaken(car, 1.9))
    if (!isAtTraffic) tram.waited = 0
    else if (tram.speed < 0.3) tram.waited += step
    const isBlocked =
      (isAtTraffic && tram.waited < PATIENCE) || people.some(person => isTaken(person, 2.2))
    tram.speed +=
      ((isBlocked ? 0 : SPEED) - tram.speed) * (1 - Math.exp(-(isBlocked ? 3 : 0.8) * step))
    tram.at += tram.speed * step
    if (tram.at > tram.line.length) tram.isAway = true
    if (!tram.isAway) placeCars(tram)
  })
}

/** Cars on each round, their speed, and the metres between two middles in a queue. */
const PER_ROUND = 15
const CAR_SPEED = 5.2
const QUEUE = 7
/** Metres in front of the middle of a car that must be free. */
const CAR_FREE = [2.6, 4.2, 6, 8]
/** Middles of the two circles of a car, and their size. */
const CAR_PARTS = [-1.1, 1.1]
export const CAR_RADIUS = 0.95
/** Before the ride, cars do not come closer than this to the door, because the visitor walks there. */
const DOOR_SPACE = 22

/** The cars that drive: { line, round, at, speed, x, z, turn }. Each round is a closed way. */
export function createCars() {
  return getCity().rounds.flatMap((points, round) => {
    const line = createLine([...points, ...points.slice(0, 2)])
    return Array.from({ length: PER_ROUND }, (_, k) => {
      const at = ((k + 0.37 * round) / PER_ROUND) * line.length
      const car = {
        ...{ line, round, at, speed: CAR_SPEED, move: CAR_SPEED, waited: 0, waitsFor: null },
        /** After a hit by the visitor: the damage, the swing, seconds without driving, and metres off the way. */
        ...{ dents: [], jolt: createJolt(), shock: 0, shove: [0, 0], off: [0, 0] }
      }
      return Object.assign(car, placeOnRound(car, at))
    })
  })
}

/** Place of something on a closed way. */
function placeOnRound({ line }, at) {
  const [[ax, az], [bx, bz]] = [-1.25, 1.25].map(out =>
    line.pointAt((at + out + line.length) % line.length)
  )
  return { x: (ax + bx) / 2, z: (az + bz) / 2, turn: Math.atan2(bx - ax, bz - az) }
}

/** The circles of a car, for the bike, the camera and the people. */
export const partsOf = ({ x, z, turn, move }) =>
  CAR_PARTS.map(offset => ({
    ...{ x: x + Math.sin(turn) * offset, z: z + Math.cos(turn) * offset, turn, move },
    radius: CAR_RADIUS
  }))

/**
 * A car waits for the bike, for people, for trams and for other cars. `trams` are circles. Until `isRiding`, the way
 * from the door to the bike stays free.
 */
export function moveCars(cars, people, trams, isRiding, step) {
  if (!step) return
  cars.forEach((car, i) => {
    // The visitor took this car
    if (car.isTaken) return
    const { line } = car
    const isNear = ({ x, z }) => Math.abs(x - car.x) < 14 && Math.abs(z - car.z) < 14
    const ahead = CAR_FREE.map(metres => line.pointAt((car.at + metres) % line.length))
    const isInWay = (thing, gap) =>
      isNear(thing) && ahead.some(([x, z]) => Math.hypot(thing.x - x, thing.z - z) < gap)
    const isQueue = other =>
      other.round === car.round &&
      (other.at - car.at + line.length) % line.length < QUEUE + car.speed * 0.4
    // Of two cars that wait for each other, the first one goes
    car.waitsFor =
      cars.find(
        (other, k) =>
          other !== car &&
          !other.isTaken &&
          !(other.waitsFor === car && i < k) &&
          isNear(other) &&
          (isQueue(other) ||
            (other.round !== car.round && partsOf(other).some(part => isInWay(part, 1.9))))
      ) ?? null
    const isAtTraffic =
      (car.waitsFor && !isQueue(car.waitsFor)) || trams.some(tram => isInWay(tram, 2.2))
    // After some time a car goes on, so nothing waits for ever
    if (!isAtTraffic) car.waited = 0
    else if (car.speed < 0.3) car.waited += step
    const isAtDoor =
      !isRiding &&
      Math.hypot(ahead[3][0], ahead[3][1]) < DOOR_SPACE &&
      Math.hypot(car.x, car.z) >= DOOR_SPACE
    car.shock = Math.max(0, car.shock - step)
    const isBlocked =
      car.shock > 0 ||
      (car.waitsFor && isQueue(car.waitsFor)) ||
      (isAtTraffic && car.waited < PATIENCE) ||
      isAtDoor ||
      people.some(person => isInWay(person, 1.45))
    car.speed +=
      ((isBlocked ? 0 : CAR_SPEED) - car.speed) * (1 - Math.exp(-(isBlocked ? 4.5 : 1) * step))
    car.at = (car.at + car.speed * step) % line.length
    Object.assign(car, placeOnRound(car, car.at), { move: car.speed })
    // The hit moves the car to the side, and it comes back to its way while it drives
    if (!car.shock) car.shove = car.shove.map(value => value * Math.exp(-0.15 * car.speed * step))
    car.off = car.off.map((value, k) => value + (car.shove[k] - value) * Math.min(1, 9 * step))
    car.x += car.off[0]
    car.z += car.off[1]
  })
}
