import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getCity, isFree, isWalkable, placeNear, readCity } from './map.js'
import { obstacles } from './chase.js'
import { crash, falling, hitOf, hitSomebody } from './crash.js'
import { addDent, createJolt, HALF_LENGTHS, MAX_DENTS, onBody, settle, strike } from './dents.js'
import { drive, isClear, moveCar } from './drive.js'
import { moveKnock } from './knock.js'
import { parkAll, parking } from './parking.js'
import { createCars, moveCars, partsOf } from '../city/traffic.js'

await readCity(readFileSync('public/city/amsterdam.dat'))
const { places } = getCity()
const STEP = 1 / 60

beforeEach(() => {
  parkAll(places)
  falling.length = 0
  Object.assign(obstacles, { trams: [], cars: [] })
  Object.assign(drive, { isOn: true, kind: 0, dents: [], jolt: createJolt(), calm: 0 })
})

const createCar = place => ({ y: 0, speed: 0, steer: 0, heading: place.turn, ...place })
/** Drives with full power until the first dent, at most some seconds. */
function driveUntilHit(car, seconds = 12) {
  for (let time = 0; time < seconds; time += STEP) {
    const before = { ...car }
    moveCar(car, { throttle: 1 }, STEP)
    crash(before, car, STEP)
    if (drive.dents.length) return before
  }
  return null
}
/** A free street with a straight way of some metres. */
const street = placeNear(places.cars[40][0], places.cars[40][1])

test('a car that drives into something gets a dent at its front, comes back and swings', () => {
  let hits = 0
  for (let i = 0; i < places.cars.length; i += 24) {
    const place = placeNear(places.cars[i][0], places.cars[i][1])
    for (const turn of [0, 1.3, 2.6, 3.9, 5.2]) {
      if (!isClear(place.x, place.z, turn)) continue
      drive.dents = []
      Object.assign(drive, { jolt: createJolt(), calm: 0 })
      const car = createCar({ ...place, turn })
      const before = driveUntilHit(car)
      if (!before) continue
      hits++
      assert.ok(before.speed >= 2)
      const [[side, front, depth]] = drive.dents
      assert.ok(front > 0 && Math.abs(side) < 1 && depth > 0.05, `${side}, ${front}, ${depth}`)
      assert.ok(car.speed < before.speed)
      assert.ok(drive.jolt.pitchSpeed !== 0)
      assert.ok(isFree(car.x, car.z), 'the car is still on the street')
    }
  }
  assert.ok(hits > 10, `${hits} hits`)
})

test('a slow touch leaves no dent', () => {
  const car = createCar(street)
  car.impact = { side: 0, front: 1.9, speed: 1 }
  crash({ ...car }, car, STEP)
  assert.equal(drive.dents.length, 0)
})

test('a hit at a parked car dents it, and the parked bikes next to the hit fall', () => {
  const slot = places.cars.findIndex(([x, z]) => !isFree(x, z))
  const [x, z, turn] = places.cars[slot]
  const car = createCar({ x: x - Math.sin(turn) * 4, z: z - Math.cos(turn) * 4, turn })
  car.impact = { side: 0, front: 1.9, speed: 9 }
  crash({ ...car }, car, STEP)
  const [, front, depth] = parking.cars[slot][6][0]
  assert.ok(front < 0 && depth > 0.2, 'the back of the parked car')
  assert.equal(drive.dents.length, 1)

  const [bikeX, bikeZ] = places.bikes[0]
  const other = createCar({ x: bikeX, z: bikeZ - HALF_LENGTHS[0], turn: 0 })
  other.impact = { side: 0, front: 1.9, speed: 6 }
  drive.calm = 0
  crash({ ...other }, other, STEP)
  assert.ok(falling.some(({ slot }) => slot === 0))
})

test('a car of the traffic that the visitor hits gets a dent, stands, and drives on', () => {
  const cars = createCars()
  const [target] = cars
  target.kindIndex = 0
  obstacles.cars = partsOf(target).map(part => ({ ...part, car: target }))
  const { x, z, turn } = target
  const at = back => createCar({ x: x - Math.sin(turn) * back, z: z - Math.cos(turn) * back, turn })
  const [before, car] = [at(4.3), at(3.9)]
  assert.ok(hitOf(before, car))
  assert.equal(hitOf(car, before), null, 'it can go back')
  before.speed = car.speed = 12
  target.speed = target.move = 0
  crash(before, car, STEP)
  assert.ok(car.speed < 0)
  assert.equal(target.dents.length, 1)
  assert.ok(target.dents[0][1] < 0, 'at its back')
  const from = target.at
  for (let time = 0; time < 2; time += STEP) moveCars([target], [], [], true, STEP)
  assert.ok(Math.abs(target.at - from) < 0.01, 'the driver has a shock')
  for (let time = 0; time < 6; time += STEP) moveCars([target], [], [], true, STEP)
  assert.ok(target.at - from > 3)
})

test('somebody in front of the car falls and stays down, and nobody falls behind it', () => {
  const car = { ...createCar(street), speed: 8 }
  const ahead = metres => ({
    x: car.x + Math.sin(car.heading) * metres,
    z: car.z + Math.cos(car.heading) * metres,
    facing: car.heading + Math.PI
  })
  assert.ok(!hitSomebody(ahead(-1.8), car))
  assert.ok(!hitSomebody(ahead(4), car))
  assert.ok(!hitSomebody(ahead(2), { ...car, speed: 0.5 }), 'the car is slow')
  for (const hasBike of [false, true]) {
    const person = ahead(2)
    car.speed = 8
    assert.ok(hitSomebody(person, car, hasBike))
    assert.ok(car.speed < 8 && drive.dents.length)
    assert.ok(!hitSomebody(person, car, hasBike), 'the same hit counts once')
    let flat = 0
    for (let seconds = 0; seconds < 20; seconds += STEP) {
      assert.ok(!moveKnock(person, STEP), 'nobody stands up again')
      flat = Math.max(flat, Math.abs(person.knock.tilt))
      assert.ok(isWalkable(person.x, person.z))
    }
    assert.equal(flat, 1)
    assert.equal(person.knock.phase, 'lie')
    assert.equal(Math.abs(person.knock.tilt), 1)
    if (hasBike) assert.ok(Math.abs(person.knock.bike.roll) > 1.2, 'the bike lies too')
  }
})

test('dents stay on the body, get deeper at the same place, and are not too many', () => {
  for (const [kind, half] of HALF_LENGTHS.entries()) {
    const [side, front] = onBody([0.3, 1.4], kind)
    assert.ok(Math.abs(side) <= 0.88 && front <= half + 1e-9)
  }
  const once = addDent([], [0, 1.98], 5)
  const twice = addDent(once, [0.1, 1.98], 5)
  assert.equal(twice.length, 1)
  assert.ok(twice[0][2] > once[0][2])
  let dents = []
  for (let i = 0; i < 9; i++) dents = addDent(dents, [i % 2 ? 0.87 : -0.87, i - 4], 4 + i)
  assert.equal(dents.length, MAX_DENTS)
})

test('the body of a car comes to rest after a hit', () => {
  const jolt = createJolt()
  strike(jolt, [0.4, 1.9], 13)
  let most = 0
  for (let time = 0; time < 2; time += STEP) {
    settle(jolt, STEP)
    most = Math.max(most, jolt.pitch)
  }
  assert.ok(most > 0.04 && most < 0.3, `${most}`)
  assert.ok(Math.abs(jolt.pitch) < 0.005 && Math.abs(jolt.roll) < 0.005)
})
