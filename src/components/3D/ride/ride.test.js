import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import test, { after } from 'node:test'
import { createServer } from 'vite'
import { isInStairs, placeObjects, walkWay } from '../city/places.js'
import { chooseLine, createMemory } from '../city/speech.js'
import { allFiles, captionOf, CALLERS, GROUPS, PEOPLE, RIDERS, WALKERS } from '../city/talks.js'
import { REPLIES, TALK_REPLIES } from '../city/replies.js'
import { languageOf } from '../city/language.js'
import { moveWalkers, PAVEMENTS, placeWalker } from '../city/crowd.js'
import { createRandom } from '../city/random.js'
import { footprint, HOUSE, placeBelt, placeDistricts, TERRACE, waterGap } from '../city/plan.js'
import {
  CHASE,
  chaseHeight,
  fixObstacles,
  freeDistance,
  hitsTram,
  NEAREST,
  obstacles,
  pushOut
} from './chase.js'
import { isComplete, newGame, readGame, tulipAt, TULIPS } from './game.js'
import {
  FENCE,
  angleAt,
  bend,
  CROSSINGS,
  groundAt,
  heightAt,
  isFree,
  isOpen,
  routeTo,
  START,
  stopAt,
  STOPS,
  STREETS,
  unbend,
  wrap
} from './map.js'
import { escapeFrom, isInDanger } from './danger.js'
import { createBike, MAX_SPEED, moveBike, WHEELIE } from './physics.js'
import { createWeather, moveWeather } from './weather.js'

// The code of the houses needs Vite to load. It knows where the doors are
const vite = await createServer({ server: { middlewareMode: true, ws: false }, logLevel: 'error' })
after(() => vite.close())
const { buildBlocks } = await vite.ssrLoadModule('/src/components/3D/city/streets.js')
const { doors } = buildBlocks()

const near = (a, b, distance = 1e-6) => assert.ok(Math.abs(a - b) < distance, `${a} is not ${b}`)

test('unbend is the inverse of bend', () => {
  for (const [u, v] of [
    [0, 0],
    [-108, -29],
    [100, 61],
    [22, 14]
  ]) {
    const back = unbend(...bend(u, v))
    near(back[0], u)
    near(back[1], v)
  }
})

test('streets and bridges are free, the canal and the houses are not', () => {
  assert.ok(isFree(0, 4))
  assert.ok(isFree(CROSSINGS[1], 14))
  assert.ok(!isFree(0, 14))
  assert.ok(!isFree(0, -5))
  assert.ok(!isFree(50, 40))
})

test('a bridge is higher than the street', () => {
  assert.equal(heightAt(0, 4), 0)
  near(heightAt(CROSSINGS[0], 14.5), 1.2)
  near(createBike({ u: CROSSINGS[0], v: 14.5, turn: 0 }).y, 1.2)
})

test('the bike never leaves the streets, at any angle and any frame time', () => {
  for (const frame of [1 / 144, 1 / 30, 1]) {
    for (let i = 0; i < 48; i++) {
      const bike = createBike({ ...START, turn: (i / 48) * Math.PI * 2 })
      for (let k = 0; k < 600; k++) {
        moveBike(bike, { throttle: 1, steer: Math.sin(k * 0.05 + i) }, frame)
        assert.ok(isFree(bike.u, bike.v), `left the street at ${bike.u}, ${bike.v}`)
        assert.ok(Math.abs(bike.speed) <= MAX_SPEED)
      }
    }
  }
})

test('without steering the bike follows the curve of the quay', () => {
  const bike = createBike(START)
  for (let k = 0; k < 60 * 11; k++) moveBike(bike, { throttle: 1 }, 1 / 60)
  assert.ok(bike.u > 55, `only came to ${bike.u}`)
  // From the parking place into the lane, and then along it
  assert.ok(bike.v > STREETS.quayA[0] && bike.v < STREETS.quayA[1], `at ${bike.v}`)
  assert.ok(bike.speed > 6)
})

test('the bike can make a U-turn on every street, at any speed and to both sides', () => {
  for (const [name, [from, to]] of Object.entries(STREETS)) {
    for (const v of [from, (from + to) / 2, to]) {
      for (const speed of [0, 3, MAX_SPEED]) {
        for (const steer of [-1, 1]) {
          const bike = createBike({ u: 45, v, turn: Math.PI / 2 })
          bike.speed = speed
          const goal = bike.heading + Math.PI
          let time = 0
          while (Math.abs(wrap(goal - bike.heading)) > 0.15 && time < 10) {
            moveBike(bike, { throttle: 1, steer }, 1 / 60)
            time += 1 / 60
          }
          const label = `${name}, v ${v}, speed ${speed}, steer ${steer}`
          assert.ok(time < 3, `${label}: ${time.toFixed(1)} s`)
          // After the turn the bike rides back
          const { u } = bike
          for (let k = 0; k < 120; k++) moveBike(bike, { throttle: 1 }, 1 / 60)
          assert.ok(bike.u < u - 4, `${label}: did not ride back`)
        }
      }
    }
  }
})

test('a bike in front of a wall stops and can go back', () => {
  const bike = createBike({ u: 0, v: 4, turn: Math.PI })
  for (let k = 0; k < 300; k++) moveBike(bike, { throttle: 1 }, 1 / 60)
  assert.ok(Math.abs(bike.speed) < 0.5)
  const { v } = bike
  for (let k = 0; k < 120; k++) moveBike(bike, { throttle: -1 }, 1 / 60)
  assert.ok(bike.v > v + 0.8)
})

test('the bike rolls out and the brake stops it', () => {
  const bike = createBike(START)
  moveBike(bike, { push: 5 }, 1 / 60)
  assert.ok(bike.speed > 4.5)
  for (let k = 0; k < 60; k++) moveBike(bike, { brake: true }, 1 / 60)
  assert.equal(bike.speed, 0)
})

test('the pedals stand still while the bike rolls', () => {
  const bike = createBike(START)
  for (let k = 0; k < 60; k++) moveBike(bike, { throttle: 1 }, 1 / 60)
  const { crank, ridden } = bike
  assert.ok(crank > 0)
  for (let k = 0; k < 60; k++) moveBike(bike, {}, 1 / 60)
  assert.equal(bike.crank, crank)
  assert.ok(bike.ridden > ridden + 1)
})

test('the rider puts a foot on the street when the bike stops, and takes it off to ride', () => {
  const bike = createBike(START)
  assert.equal(bike.foot, 1)
  for (let k = 0; k < 60; k++) moveBike(bike, { throttle: 1 }, 1 / 60)
  assert.equal(bike.foot, 0)
  for (let k = 0; k < 60; k++) moveBike(bike, { brake: true }, 1 / 60)
  assert.equal(bike.speed, 0)
  assert.equal(bike.foot, 1)
})

test('there is a route from the parked bike to each stop', () => {
  for (const [name, { shop, v }] of Object.entries(STOPS)) {
    const route = routeTo(name, START.u, START.v)
    assert.ok(route.flat().every(Number.isFinite), name)
    assert.deepEqual(route.at(-1), [shop, v])
  }
})

test('a bridge makes the bike faster on the way down and slower on the way up', () => {
  const coast = turn => {
    const bike = createBike({ u: CROSSINGS[1], v: 10.5, turn })
    bike.speed = 3
    for (let k = 0; k < 30; k++) moveBike(bike, {}, 1 / 60)
    return bike.speed
  }
  assert.ok(coast(Math.PI) > 3.1)
  assert.ok(coast(0) < 2.8)
})

test('the nose goes down when the bike brakes, and nothing shakes for ever', () => {
  const bike = createBike(START)
  for (let k = 0; k < 240; k++) moveBike(bike, { throttle: 1 }, 1 / 60)
  for (let k = 0; k < 20; k++) moveBike(bike, { brake: true }, 1 / 60)
  assert.ok(bike.pitch > 0.02)
  for (let k = 0; k < 180; k++) moveBike(bike, { brake: true }, 1 / 60)
  for (const part of ['pitch', 'bump', 'shock', 'lean', 'wobble'])
    assert.ok(Math.abs(bike[part]) < 0.055, `${part} is ${bike[part]}`)
})

test('all stops are on a street and a bike there finds them', () => {
  assert.ok(isFree(START.u, START.v))
  assert.equal(stopAt(START.u, START.v), null)
  for (const [name, { u, v }] of Object.entries(STOPS)) {
    assert.ok(isFree(u, v), name)
    assert.equal(stopAt(u, v), name)
  }
})

test('a route stays on the streets and ends at the shop', () => {
  for (const name of Object.keys(STOPS)) {
    for (const [u, v] of [
      [2.7, 4.4],
      [-95, 25],
      [60, 57],
      [22, 14.5],
      [-40, -26]
    ]) {
      const route = routeTo(name, u, v)
      assert.deepEqual(route.at(-1), [STOPS[name].shop, STOPS[name].v])
      for (let i = 1; i < route.length; i++) {
        const [[u0, v0], [u1, v1]] = [route[i - 1], route[i]]
        for (let t = 0; t <= 1; t += 0.02)
          assert.ok(isFree(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t), `${name} from ${u}, ${v}`)
      }
    }
  }
})

test('every tulip is on a street, and a bike there finds it once', () => {
  TULIPS.forEach(([u, v], i) => {
    assert.ok(isFree(u, v), `tulip ${i} is not on a street`)
    assert.equal(tulipAt(u, v, []), i)
    assert.equal(tulipAt(u, v, [i]), -1)
  })
})

test('the game is complete with all tulips and all stops', () => {
  const game = { ...newGame(), tulips: TULIPS.map((_, i) => i), stops: Object.keys(STOPS) }
  assert.ok(isComplete(game))
  assert.ok(!isComplete({ ...game, stops: ['talks'] }))
  assert.ok(!isComplete({ ...game, tulips: [0] }))
})

test('a damaged save gives a clean game', () => {
  for (const saved of [null, 'text', 4, [], { tulips: 'x', seconds: -3, stops: { a: 1 } }]) {
    assert.deepEqual(readGame(saved), newGame())
  }
  assert.deepEqual(
    readGame({ tulips: [1, 1, 99, 'length'], stops: ['talks', 'toString'], seconds: 12 }),
    {
      tulips: [1],
      stops: ['talks'],
      seconds: 12,
      isFinished: false
    }
  )
  assert.equal(readGame({ isFinished: true }).isFinished, false)
})

test('the camera can stand in the streets and above the canal, not in the houses', () => {
  assert.ok(isOpen(START.u, START.v))
  assert.ok(isOpen(0, 14))
  assert.ok(!isOpen(0, -10))
  assert.ok(!isOpen(50, 40))
})

/** Checks the view from behind for a rider at u, v: each view that the mouse can give, in both directions. */
function sweepCamera(u, v) {
  const [x, z] = bend(u, v)
  let nearest = Infinity
  for (const heading of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
    for (let look = -1.05; look <= 1.05; look += 0.05) {
      const angle = heading + look
      const distance = freeDistance(x, z, angle, CHASE.distance, 0.15)
      const start = 0.8 + (((look + 1.05) * 7.3) % 2.5)
      const pushed = pushOut(x, z, angle, start, CHASE.distance, 0.15)
      for (const metres of [distance, pushed]) {
        const [cx, cz] = [x - Math.sin(angle) * metres, z - Math.cos(angle) * metres]
        const where = `rider ${u}, ${v}, view ${angle.toFixed(2)}`
        assert.ok(distance >= NEAREST && distance <= CHASE.distance, where)
        assert.ok(isOpen(...unbend(cx, cz)), `${where}: in a house`)
        for (const thing of Object.values(obstacles).flat()) {
          const gap = Math.hypot(thing.x - cx, thing.z - cz) - thing.radius
          const isAbove =
            thing.isLow && chaseHeight(cx, cz, heightAt(u, v), -0.66, metres, CHASE.distance) > 2.05
          assert.ok(gap > 0.05 || isAbove, `${where}: in an object`)
        }
      }
      nearest = Math.min(nearest, distance)
    }
  }
  return nearest
}

test('the camera behind the rider never enters a tree, a lamp, a cart or a house', () => {
  fixObstacles(placeObjects(doors))
  assert.ok(obstacles.fixed.length > 50)
  for (let u = -110; u <= 110; u += 0.7) {
    for (const v of [2, 3.4, 4.8, 24.2, 25.6, 27, 53.4, 60.5]) if (isFree(u, v)) sweepCamera(u, v)
  }
})

test('the camera stays in front of a person and a tram behind the rider', () => {
  const [u, v] = [START.u, START.v]
  for (const list of ['walkers', 'cyclists', 'trams', 'signs']) {
    const [x, z] = bend(u - 2.6, v)
    obstacles[list] = [{ x, z, radius: list === 'trams' ? 1.4 : 0.6 }]
    assert.ok(sweepCamera(u, v) < 2.6, list)
    obstacles[list] = []
  }
})

test('the camera is always above the parked bikes and the cars, also on a bridge', () => {
  const { bikes, cars } = placeObjects(doors)
  for (const [list, height] of [
    [bikes, 1.2],
    [cars, 1.5]
  ]) {
    for (const [u, v] of list) {
      const [x, z] = bend(u, v)
      // The lowest view: the mouse is at the bottom of the window, and the rider is on the street
      assert.ok(chaseHeight(x, z, 0, -0.66, 3.3, 3.3) > heightAt(u, v) + height + 0.1)
    }
  }
})

test('a bike cannot ride into a tram, but it can ride away from it', () => {
  obstacles.trams = [{ x: 0, z: 0, radius: 1.4 }]
  assert.ok(hitsTram({ x: 2, z: 0 }, { x: 1.8, z: 0 }))
  assert.ok(!hitsTram({ x: 1.8, z: 0 }, { x: 2, z: 0 }))
  assert.ok(!hitsTram({ x: 2.4, z: 0 }, { x: 2.4, z: 0.2 }))
  obstacles.trams = []
})

test('parked bikes touch no other bike, no tree and no railing', () => {
  const { bikes, trees, cars } = placeObjects(doors)
  // Points along the length of an object, in metres on the ground
  const points = ([u, v, turn], half) =>
    [-1, -0.5, 0, 0.5, 1].map(t => {
      const [x, z] = bend(u, v)
      const angle = turn + angleAt(u)
      return [x + Math.sin(angle) * half * t, z + Math.cos(angle) * half * t]
    })
  const gap = (a, b) =>
    Math.min(...a.flatMap(p => b.map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))))
  const shapes = bikes.map(place => points(place, 0.88))
  shapes.forEach((shape, i) => {
    for (let k = i + 1; k < shapes.length; k++)
      assert.ok(gap(shape, shapes[k]) > 0.12, `bikes at ${bikes[i]} and ${bikes[k]}`)
    for (const tree of trees)
      assert.ok(gap(shape, [bend(tree[0], tree[1])]) > 0.25, `bike ${bikes[i]} and tree ${tree}`)
    for (const car of cars)
      assert.ok(gap(shape, points(car, 2.2)) > 0.6, `bike ${bikes[i]} and car ${car}`)
  })
  for (const [u, v] of bikes) {
    const beside = Math.min(...CROSSINGS.map(crossing => Math.abs(u - crossing)))
    // Half of a handlebar is 0.37 m, the railing stands at 3.92 m
    if (v > 7.2 && v < 21.8) assert.ok(beside < 3.55 && beside > 3, `bike on the bridge at ${u}`)
  }
})

test('nothing stands in the stairs or in front of a door', () => {
  const places = placeObjects(doors)
  const atWalls = {
    planters: 0.46,
    plants: 0.35,
    tables: 0.8,
    barrels: 0.3,
    bikes: 0.88,
    carts: 1.5
  }
  for (const [list, half] of Object.entries(atWalls)) {
    assert.ok(places[list].length, list)
    for (const [u, v] of places[list])
      for (const [door, front, width] of doors)
        if (Math.abs(front - v) < 1)
          assert.ok(Math.abs(door - u) > half + width, `${list} at ${u}, ${v} and door ${door}`)
  }
  for (const [u, v] of places.lamps) assert.ok(!isInStairs(doors, u, v, 0.2), `lamp ${u}, ${v}`)
})

test('bikes on a pavement stand on it', () => {
  for (const [u, v, , , raised = 0] of placeObjects(doors).bikes) {
    const isAtWall = [0, 29, 51, 63].some(front => Math.abs(front - v) < 1)
    assert.equal(raised, isAtWall ? 0.08 : heightAt(u, v) > 0 ? 0.1 : 0)
  }
})

test('at the end of each street the bike turns around, also with the scroll wheel only', () => {
  for (const [name, [from, to]] of Object.entries(STREETS)) {
    for (const v of [from, (from + to) / 2, to]) {
      for (const side of [-1, 1]) {
        for (const isScroll of [false, true]) {
          const bike = createBike({ u: side * 85, v, turn: (side * Math.PI) / 2 })
          let furthest = 0
          for (let k = 0; k < 60 * 30 && (furthest < 100 || side * bike.u > 94); k++) {
            const push = isScroll && k % 20 === 0 ? 0.8 : 0
            moveBike(bike, { throttle: isScroll ? 0 : 1, push }, 1 / 60)
            furthest = Math.max(furthest, side * bike.u)
          }
          const label = `${name}, v ${v}, side ${side}, scroll ${isScroll}`
          assert.ok(furthest > 100, `${label}: turned at ${furthest}`)
          assert.ok(side * bike.u < 95, `${label}: still at ${bike.u}`)
          assert.ok(isFree(bike.u, bike.v), label)
        }
      }
    }
  }
})

test('the brake still stops the bike at the end of a street', () => {
  const bike = createBike({ u: 104, v: 57, turn: Math.PI / 2 })
  bike.speed = 3
  for (let k = 0; k < 120; k++) moveBike(bike, { brake: true }, 1 / 60)
  assert.equal(bike.speed, 0)
})

test('walkers go around the stairs, the lamps and the objects', () => {
  const { taken } = placeObjects(doors)
  for (const front of [0, 29, 51, 63]) {
    const way = walkWay(taken, front)
    for (let u = -160; u <= 160; u += 0.1) {
      for (const [wall, middle, half, out] of taken)
        if (wall === front && Math.abs(middle - u) < half + 0.25)
          assert.ok(way(u) > out + 0.24, `way at ${u}, front ${front}: ${way(u)}, object ${out}`)
      assert.ok(way(u) < 1.9, `way at ${u}, front ${front} is in the bike lane`)
    }
  }
})

test('the lamps of the tram street stand on the pavement, next to stairs and carts', () => {
  const { lamps, carts } = placeObjects(doors)
  const atTram = lamps.filter(([, v]) => v > 50)
  assert.ok(atTram.length > 10)
  for (const [u, v, , , raised] of atTram) {
    assert.ok(Math.min(v - 51, 63 - v) + 0.2 <= 1.6, `lamp ${u}, ${v} is over the kerb`)
    assert.equal(raised, 0.08)
    for (const cart of carts)
      assert.ok(Math.abs(cart[1] - v) > 2 || Math.abs(cart[0] - u) > 1.75, `lamp ${u} in a cart`)
  }
})

test('no building of the city stands in the water or in another building', () => {
  const { blocks } = placeDistricts()
  const buildings = [
    ...placeBelt().map(([x, z, turn]) => ({ x, z, turn, size: HOUSE })),
    ...blocks.map(([x, z, turn, , length]) => ({
      x,
      z,
      turn,
      size: [TERRACE[0].map(value => value * length), TERRACE[1]]
    }))
  ]
  assert.ok(buildings.length > 3000)
  // The streets of the ride go on in the haze, also there must be land
  for (let u = -330; u <= 330; u += 5)
    for (const v of [-40, 0, 29, 73]) assert.ok(waterGap(...bend(u, v)) > 0, `street at ${u}, ${v}`)
  const cells = new Map()
  const cellsAround = (x, z) =>
    [-1, 0, 1].flatMap(i =>
      [-1, 0, 1].flatMap(
        k => cells.get(`${Math.floor(x / 40) + i},${Math.floor(z / 40) + k}`) ?? []
      )
    )
  for (const building of buildings) {
    const { x, z, turn, size } = building
    for (const [px, pz] of footprint(x, z, turn, ...size)) {
      assert.ok(waterGap(px, pz) > 0, `water at ${px}, ${pz}`)
      for (const other of cellsAround(px, pz)) {
        const [dx, dz] = [px - other.x, pz - other.z]
        const [cos, sin] = [Math.cos(other.turn), Math.sin(other.turn)]
        const [a, b] = [dx * cos - dz * sin, dx * sin + dz * cos]
        // Neighbours in a curve touch a little at the back
        const [[x0, x1], [z0, z1]] = other.size
        const isInside = a > x0 + 0.7 && a < x1 - 0.7 && b > z0 + 0.7 && b < z1 - 0.7
        assert.ok(!isInside, `building at ${px}, ${pz}`)
      }
    }
    const key = `${Math.floor(x / 40)},${Math.floor(z / 40)}`
    cells.set(key, [...(cells.get(key) ?? []), building])
  }
})

test('everybody has one voice of their own, and each line has a file', () => {
  const people = Object.values({ ...PEOPLE, ...WALKERS, ...RIDERS })
  assert.equal(new Set(people.map(({ voice }) => voice)).size, people.length)
  const names = [...GROUPS, ...CALLERS].flatMap(({ cast, talks }) => {
    for (const [speaker] of talks.flat()) assert.ok(PEOPLE[cast[speaker]])
    return cast
  })
  // Nobody stands at two places
  assert.deepEqual([...names].sort(), Object.keys(PEOPLE).sort())
  for (const { lines } of people)
    for (const line of lines) assert.equal(line.split(' | ').length, 2, line)
  const files = allFiles().map(({ id }) => `${id}.mp3`)
  assert.equal(new Set(files).size, files.length)
  const folders = ['en', 'nl'].flatMap(language =>
    readdirSync(`public/audio/talks/${language}`).map(file => `${language}/${file}`)
  )
  assert.deepEqual(folders.sort(), files.sort())
})

test('the groups have the size of their places', () => {
  const sizes = placeObjects(doors).talks.map(([, , size]) => size)
  const sizesOf = groups => groups.map(({ cast }) => cast.length)
  assert.deepEqual(
    sizes.filter(size => size > 1),
    sizesOf(GROUPS)
  )
  assert.deepEqual(
    sizes.filter(size => size === 1),
    sizesOf(CALLERS)
  )
})

test('the screen shows the words and their meaning, without the mood', () => {
  const line = '[sighs] Hoi! [laughs] Dag. | Hi! [laughs] Bye.'
  assert.equal(captionOf(line, 'nl'), '“Hoi! Dag.”\nHi! Bye.')
  assert.equal(captionOf(line, 'en'), '“Hi! Bye.”')
})

test('people speak Dutch in 3 of 10 cases', () => {
  const languages = Array.from({ length: 100 }, (_, i) => languageOf(i))
  assert.equal(languages.filter(language => language === 'nl').length, 30)
  assert.equal(languages[0], 'en')
})

test('the visitor can answer everybody, and each group after its first talk', () => {
  assert.deepEqual(Object.keys(REPLIES).sort(), Object.keys(PEOPLE).sort())
  assert.equal(TALK_REPLIES.length, GROUPS.length)
  for (const [name, { line, options }] of Object.entries(REPLIES)) {
    assert.ok(PEOPLE[name].lines[line], name)
    assert.equal(options.length, 2)
  }
  TALK_REPLIES.forEach(({ speaker }, i) => assert.ok(GROUPS[i].cast[speaker]))
})

test('a person says the line that fits, and does not repeat the others soon', () => {
  const memory = createMemory()
  const say = (visit, isRaining = false) => chooseLine(memory, 7, { visit, isRaining })
  assert.deepEqual([say(0), say(0), say(0), say(0), say(0)], [0, 4, 5, 6, 4])
  assert.deepEqual([say(0, true), say(0, true)], [2, 5], 'once in each shower')
  assert.deepEqual([say(1), say(1)], [1, 6], 'the visitor comes back')
  assert.equal(say(1, true), 2, 'the next shower')
  const asks = createMemory(6)
  const first = [0, 0].map(() => chooseLine(asks, 7, { visit: 0, isRaining: false }))
  assert.deepEqual(first, [0, 6], 'the line with answers comes soon')
})

test('only a fast bike that comes straight to somebody is a danger', () => {
  const bike = { x: 0, z: 0, heading: 0, speed: 5 }
  assert.ok(isInDanger(bike, { x: 0.3, z: 4 }))
  assert.ok(!isInDanger(bike, { x: 2, z: 4 }), 'the bike passes')
  assert.ok(!isInDanger(bike, { x: 0, z: -2 }), 'the bike is gone')
  assert.ok(!isInDanger(bike, { x: 0, z: 20 }), 'the bike is far')
  assert.ok(!isInDanger({ ...bike, speed: 1 }, { x: 0, z: 2 }), 'the bike is slow')
  // Another cyclist: just as fast in the same direction, and then the other way
  assert.ok(!isInDanger(bike, { x: 0, z: 4 }, 5, 0))
  assert.ok(isInDanger(bike, { x: 0, z: 10 }, 5, Math.PI))
})

test('people run off the way of the bike, and not into the water', () => {
  const places = placeObjects(doors)
  fixObstacles(places)
  // The bike does not go behind the fences
  for (const [u, v] of places.talks.filter(([u]) => Math.abs(u) < FENCE))
    for (const turn of [Math.PI / 2, -Math.PI / 2]) {
      const [x, z] = bend(u - Math.sin(turn) * 4, v)
      const bike = { x, z, heading: turn + angleAt(u), speed: 6 }
      const [toU, toV] = escapeFrom(bike, u, v)
      assert.ok(Math.abs(toV - v) > 0.9, `${u}, ${v} stays in the way`)
      assert.ok(toV < 7 || toV > 22, `${toU}, ${toV} is in the water`)
    }
})

/** Walkers in the streets without a bike near them. `look` runs after each step. */
function walk(seconds, look, bike = { u: 1e4, v: 0 }) {
  const { taken } = placeObjects(doors)
  const ways = PAVEMENTS.map(([front]) => walkWay(taken, front))
  const random = createRandom(91)
  const walkers = Array.from({ length: 60 }, (_, i) => placeWalker(random, i, 60, 168))
  for (let k = 0; k < seconds * 30; k++) {
    moveWalkers(walkers, ways, bike, 168, 3.7, 1 / 30)
    // At the ends of the streets people come back out of the haze, also next to somebody
    if (k > 300)
      look(
        walkers.filter(({ u }) => Math.abs(u) < 145),
        ways
      )
  }
}

test('people who walk do not go through each other or through objects', () => {
  let closest = Infinity
  walk(600, (walkers, ways) =>
    walkers.forEach((a, i) => {
      assert.ok(a.line >= ways[a.pavement](a.u) - 1e-6)
      assert.ok(a.line < 2.9, `${a.line} m from the wall`)
      for (const b of walkers.slice(i + 1))
        if (a.pavement === b.pavement)
          closest = Math.min(closest, Math.hypot(a.u - b.u, a.line - b.line))
    })
  )
  assert.ok(closest > 0.5, `only ${closest.toFixed(2)} m between two people`)
})

test('people who walk make place for a bike that stands in their way', () => {
  walk(
    200,
    walkers => {
      for (const { pavement, u, line } of walkers)
        if (pavement === 0) assert.ok(Math.hypot(u, line - 2.2) > 0.6, `${u}, ${line}`)
    },
    { u: 0, v: 2.2 }
  )
})

test('feet are on the pavement only where there is one', () => {
  assert.equal(groundAt(40, 1), 0.08)
  assert.equal(groundAt(40, 2.05), 0)
  // The crossing cuts the pavement of the tram street
  assert.equal(groundAt(CROSSINGS[1], 52), 0)
  assert.equal(groundAt(CROSSINGS[1] + 3.5, 52), 0)
  assert.equal(groundAt(CROSSINGS[1] + 5, 52), 0.08)
  near(groundAt(CROSSINGS[1] + 3.5, 14.5), 1.3)
  near(groundAt(CROSSINGS[1], 14.5), 1.2)
})

test('the weather changes: rain makes the streets wet, and later they dry', () => {
  const weather = createWeather()
  const seen = []
  for (let k = 0; k < 600 * 10; k++) {
    moveWeather(weather, 0.1, () => 0.5)
    seen.push({ ...weather })
  }
  assert.equal(seen[300].wet, 0)
  const wettest = seen.findIndex(({ wet }) => wet === 1)
  assert.ok(wettest > 0)
  assert.ok(seen.slice(wettest).some(({ rain, wet }) => rain === 0 && wet === 0))
  assert.ok(seen.slice(0, wettest).every(({ rain, wet }) => wet === 0 || rain > 0))
})

test('the bike goes on its back wheel and rides without hands, and a brake ends both', () => {
  const bike = createBike(START)
  const ride = (options, frames) => {
    for (let k = 0; k < frames; k++) moveBike(bike, options, 1 / 60)
  }
  ride({ wheelie: true, noHands: true }, 60)
  assert.deepEqual([bike.wheelie, bike.hands], [0, 0], 'a bike that stands does no tricks')
  ride({ throttle: 1 }, 120)
  ride({ throttle: 1, wheelie: true }, 90)
  assert.ok(Math.abs(bike.wheelie - WHEELIE) < 0.15)
  ride({ throttle: 1, noHands: true }, 90)
  assert.deepEqual([bike.wheelie, bike.hands], [0, 1])
  assert.ok(isFree(bike.u, bike.v))
  ride({ brake: true, wheelie: true, noHands: true }, 60)
  assert.deepEqual([bike.wheelie, bike.hands], [0, 0])
})

test('two people talk in front of the house, and nobody stands in another person', () => {
  const { talks } = placeObjects(doors)
  assert.ok(talks.some(([u, v, size]) => Math.abs(u) < 1.5 && v > 5 && v < 7 && size === 2))
  talks.forEach(([u, v], i) => {
    for (const [otherU, otherV] of talks.slice(i + 1))
      assert.ok(Math.hypot(u - otherU, v - otherV) > 2.5)
    assert.ok(!isFree(u, v), `${u}, ${v} is in the lane of the bikes`)
  })
})

test('a speed limit slows the bike down softly, and neither the pedals nor the scroll wheel break it', () => {
  const bike = createBike({ u: 14, v: 3.4, turn: Math.PI / 2 })
  bike.speed = 7
  moveBike(bike, { throttle: 1, limit: 1.5 }, 0.1)
  assert.ok(bike.speed > 6 && bike.speed < 7, `${bike.speed} after 0.1 s`)
  for (let i = 0; i < 20; i++) moveBike(bike, { throttle: 1, push: 1, limit: 1.5 }, 0.1)
  assert.ok(Math.abs(bike.speed - 1.5) < 1e-6, `${bike.speed} at the limit`)
  for (let i = 0; i < 20; i++) moveBike(bike, { throttle: 1 }, 0.1)
  assert.ok(bike.speed > 3, `${bike.speed} without a limit`)
})
