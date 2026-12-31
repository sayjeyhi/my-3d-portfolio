import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getCity, isWalkable, readCity } from './map.js'
import { fixObstacles, obstacles } from './chase.js'
import { escapeFrom } from './danger.js'
import { BODY, pushAside, stepTo } from './solids.js'
import { daylightAt, hourText, moveHour, NOON, SUN } from './daylight.js'
import { DEFAULTS, repair } from './settings.js'
import { createWay, moveCrowd } from '../city/crowd.js'
import { createTrams, moveTrams } from '../city/traffic.js'
import { FLOOR, placePassengers, rowsOf, SEATS } from '../city/cabins.js'
import { createPigeons, movePigeon } from '../city/pigeons.js'
import { createWeather, moveWeather } from './weather.js'
import { createRandom } from '../city/random.js'

await readCity(readFileSync('public/city/amsterdam.dat'))
fixObstacles(getCity().places)

/** Circles of a tram, like in Tram.jsx. */
const circlesOf = trams =>
  trams.flatMap(({ cars, speed }) =>
    cars.flatMap(({ x, z, turn }) =>
      [-2.9, -1.45, 0, 1.45, 2.9].map(offset => ({
        x: x + Math.sin(turn) * offset,
        z: z + Math.cos(turn) * offset,
        ...{ radius: 1.4, turn, move: speed }
      }))
    )
  )
const gapTo = (person, circles) =>
  Math.min(...circles.map(({ x, z, radius }) => Math.hypot(person.x - x, person.z - z) - radius))

test('somebody who runs goes around a thing, and never into it', () => {
  const person = { x: 0, z: 0 }
  const solids = [{ x: 0, z: 3, radius: 1.4 }]
  const goal = [0.2, 6]
  for (let i = 0; i < 200; i++) {
    stepTo(person, goal, 0.06, { isOpen: () => true, solids, people: [] })
    assert.ok(gapTo(person, solids) > BODY - 0.01)
  }
  assert.ok(
    Math.hypot(person.x - goal[0], person.z - goal[1]) < 0.1,
    'the person comes to the goal'
  )
})

test('a tram pushes somebody to its side, not along its way', () => {
  const person = { x: 0.3, z: 0.5 }
  const tram = { x: 0, z: 0, radius: 1.4, turn: 0, move: 7 }
  for (let i = 0; i < 60; i++) pushAside(person, [tram], () => true, 1 / 30)
  assert.ok(gapTo(person, [tram]) > BODY - 0.05)
  assert.ok(person.x > 1, 'on the closer side')
})

test('nobody runs or walks into a tram, also when the bike frightens everybody at the rails', () => {
  const random = createRandom(5)
  const trams = createTrams()
  const tram = trams[0]
  const { x, z, turn } = tram.cars[0]
  const eye = { x, z, turn, speed: 0, isVisible: () => false }
  const people = Array.from({ length: 90 }, () => ({
    ...createWay('walkers', random, random.between(1, 1.4)),
    flight: 0
  }))
  let runs = 0
  for (let k = 0; k < 900; k++) {
    moveTrams(trams, people, [], 1 / 30)
    obstacles.trams = circlesOf(trams)
    if (k % 90 === 45)
      for (const person of people) {
        if (gapTo(person, obstacles.trams) > 5) continue
        const bike = { x: person.x + 2, z: person.z, heading: -Math.PI / 2, speed: 7 }
        Object.assign(person, { flight: 0.9, escape: escapeFrom(bike, person.x, person.z) })
        runs++
      }
    moveCrowd('walkers', people, eye, [], obstacles.trams, random, 1 / 30)
    const closest = Math.min(...people.map(person => gapTo(person, obstacles.trams)))
    assert.ok(closest > 0, `${closest} m in a tram after ${k} steps`)
  }
  obstacles.trams = []
  assert.ok(runs > 5, `${runs} people ran`)
})

test('the passengers sit and stand inside of the walls, and not in each other', () => {
  const shoulder = 0.26
  for (const z of SEATS) assert.ok(Math.abs(z) + shoulder <= 1.07)
  for (const kind of ['front', 'middle'])
    for (const row of rowsOf(kind)) assert.ok(row - 0.3 > 0.8 || row + 0.6 < -0.6, 'free doors')
  const cars = new Map()
  for (const { car, x, z } of placePassengers().filter(({ car }) => car < 48))
    cars.set(car, [...(cars.get(car) ?? []), [x, z]])
  for (const people of cars.values())
    people.forEach(([x, z], i) => {
      assert.ok(Math.abs(z) + shoulder <= 1.07)
      for (const [otherX, otherZ] of people.slice(i + 1))
        assert.ok(Math.hypot(x - otherX, z - otherZ) > 0.5)
    })
  assert.ok(FLOOR > 0)
})

test('pigeons fly up from the bike, stay on the street, and come back when it is gone', () => {
  const birds = createPigeons(getCity().flocks.slice(0, 3))
  const still = { x: 1e4, z: 1e4, speed: 0 }
  for (let k = 0; k < 900; k++)
    for (const bird of birds) {
      movePigeon(bird, birds, still, 1 / 30)
      assert.ok(isWalkable(bird.x, bird.z) && !bird.isFlying)
    }
  const [bird] = birds
  movePigeon(bird, birds, { x: bird.x + 1, z: bird.z, speed: 4 }, 1 / 30)
  assert.ok(bird.isFlying)
  let highest = 0
  for (let k = 0; k < 600 && bird.isFlying; k++) {
    movePigeon(bird, birds, still, 1 / 30)
    highest = Math.max(highest, bird.height)
  }
  assert.ok(highest > 15 && !bird.isFlying && bird.height === 0)
  assert.ok(isWalkable(bird.x, bird.z))
})

test('the light of the day follows the hour', () => {
  const [noon, sunset, night] = [NOON, 19.6, 0].map(daylightAt)
  assert.ok(noon.night === 0 && night.night === 1)
  noon.sun.direction.forEach((value, i) => assert.ok(Math.abs(value - SUN[i]) < 0.02))
  assert.ok(noon.sun.strength > sunset.sun.strength && sunset.sun.strength > night.sun.strength)
  // No jump of the light between two minutes
  for (let hour = 0; hour < 24; hour += 1 / 60) {
    const [a, b] = [daylightAt(hour), daylightAt(hour + 1 / 60)]
    assert.ok(Math.abs(a.sun.strength - b.sun.strength) < 0.06, `a jump at ${hourText(hour)}`)
    assert.ok(Math.abs(a.night - b.night) < 0.06)
  }
  assert.equal(hourText(13.5), '13:30')
  assert.equal(hourText(23.999), '00:00')
  // Over midnight, not back through the whole day
  assert.ok(moveHour(23, 1, 0.5) === 0)
})

test('saved settings that are broken do not stop the game', () => {
  assert.deepEqual(repair(null), DEFAULTS)
  assert.deepEqual(repair('text'), DEFAULTS)
  const some = repair({ hour: 99, isRainAllowed: false, volumes: { city: 'loud', voices: 0.3 } })
  assert.ok(some.hour >= 0 && some.hour < 24)
  assert.equal(some.isRainAllowed, false)
  assert.equal(some.volumes.city, DEFAULTS.volumes.city)
  assert.equal(some.volumes.voices, 0.3)
})

test('without rain in the settings, a shower ends and no other one comes', () => {
  const weather = { ...createWeather(), rain: 1, wet: 1, isRaining: true, left: 40 }
  for (let k = 0; k < 4000; k++) moveWeather(weather, 0.1, () => 0.5, false)
  assert.ok(weather.rain === 0 && weather.wet === 0)
  for (let k = 0; k < 150; k++) moveWeather(weather, 0.1, () => 0.5, true)
  assert.ok(weather.rain > 0.5, 'the rain comes soon after the visitor allows it')
})
