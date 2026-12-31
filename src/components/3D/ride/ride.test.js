import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { Vector3 } from 'three'
import { chooseLine, createMemory } from '../city/speech.js'
import {
  allFiles,
  captionOf,
  CALLERS,
  GROUPS,
  PEOPLE,
  RIDERS,
  WALKERS,
  replyOf
} from '../city/talks.js'
import { REPLIES, TALK_REPLIES } from '../city/replies.js'
import { languageOf } from '../city/language.js'
import { createWay, KINDS, moveCrowd, REACH } from '../city/crowd.js'
import { createCars, createTrams, moveCars, moveTrams, partsOf } from '../city/traffic.js'
import { createRandom } from '../city/random.js'
import { readAround } from '../city/around.js'
import { placeEdge } from '../city/plan.js'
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
  closestStop,
  frame,
  getCity,
  heightAt,
  isAsphalt,
  isFree,
  isOnRail,
  isOnTrack,
  isOpen,
  isWalkable,
  isWater,
  kindAt,
  LANDMARKS,
  nameAt,
  NORTH,
  placeNear,
  readCity,
  routeTo,
  START,
  stopAt,
  STOPS,
  streetsAt,
  wrap
} from './map.js'
import { escapeFrom, isInDanger } from './danger.js'
import { createBike, MAX_SPEED, moveBike, WHEELIE } from './physics.js'
import { ALLEY, KIND } from './grid.js'
import { FIELDS, GLOBE, onPlanet, toMap } from '../geography.js'
import { readLook } from '../city/looks.js'
import { createFlight, DIVE_SECONDS, ZOOM_SECONDS } from './flight.js'
import { HERO_CAMERA } from './visit.js'
import { carRate, carVolume, trafficVolume, tramVolume } from './sound.js'
import { createWeather, moveWeather } from './weather.js'

await readCity(readFileSync('public/city/amsterdam.dat'))
const { sheet, shops, houses, walls } = JSON.parse(readFileSync('public/city/shops.json', 'utf8'))
const { nodes, parts, places, talks, tiles, boats } = getCity()

const near = (a, b, distance = 1e-6) => assert.ok(Math.abs(a - b) < distance, `${a} is not ${b}`)
const gapOf = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
/** Middle of the bridge closest to the office. */
const BRIDGE = parts
  .map(({ from, to, dx, dz, isRide }) => ({
    ...{ x: (nodes[from].x + nodes[to].x) / 2, z: (nodes[from].z + nodes[to].z) / 2 },
    ...{ turn: Math.atan2(dx, dz), isRide }
  }))
  .filter(({ x, z, isRide }) => isRide && isFree(x, z) && heightAt(x, z) > 0.6)
  // Both sides go down, and a bike can ride there
  .filter(({ x, z, turn }) =>
    [-9, 9].every(out => {
      const place = [x + Math.sin(turn) * out, z + Math.cos(turn) * out]
      return isFree(...place) && heightAt(...place) < 0.3
    })
  )
  .sort((a, b) => gapOf(a, START) - gapOf(b, START))[0]
/** Places on the streets for bikes, one in each `step` parts of the streets: { x, z, turn, part }. */
const ridePlaces = step =>
  parts
    .filter(({ isRide, length }) => isRide && length > 6)
    .filter((_, i) => i % step === 0)
    .map(part => ({
      x: nodes[part.from].x + (part.dx * part.length) / 2,
      z: nodes[part.from].z + (part.dz * part.length) / 2,
      turn: Math.atan2(part.dx, part.dz),
      part
    }))
    .filter(({ x, z }) => isFree(x, z))

test('streets and bridges are free, the canal and the houses are not', () => {
  assert.ok(isFree(START.x, START.z))
  assert.ok(isFree(BRIDGE.x, BRIDGE.z))
  const [, x, z] = boats[0]
  assert.ok(isWater(x, z))
  assert.ok(!isFree(x, z))
  assert.ok(!isFree(0, -5))
  assert.ok(!isOpen(0, -5))
})

test('a row of houses closes the map, also at the end of a canal', () => {
  const houses = placeEdge()
  const [a, b] = frame.half.map(value => value + frame.margin - 1)
  // Along all sides but the one with the river behind the station
  for (const [from, to] of [
    [
      [-a, -b],
      [-a, b]
    ],
    [
      [-a, b],
      [a, b]
    ],
    [
      [a, b],
      [a, -b]
    ]
  ])
    for (let t = 0; t <= 1; t += 0.002) {
      const [x, z] = frame.fromFrame(...from.map((value, i) => value + (to[i] - value) * t))
      const gap = Math.min(...houses.map(house => Math.hypot(house[0] - x, house[1] - z)))
      assert.ok(gap < 5, `nothing at ${x}, ${z}`)
    }
})

test('the famous places are as far from each other as in the real city, only the station is closer', () => {
  const at = name => LANDMARKS.find(place => place.name === name)
  // About the straight distances in the real city, in metres. The square before the station is 55 m shorter.
  for (const [from, to, metres] of [
    ['Central Station', 'Dam', 750 - 55],
    ['Royal Palace', 'Dam', 90],
    ['Oude Kerk', 'Nieuwe Kerk', 430]
  ])
    near(gapOf(at(from), at(to)), metres, metres * 0.08)
  assert.equal(nameAt(START.x, START.z)[0], 'Nieuwendijk')
  // The office is just north of the Dam
  assert.ok(gapOf(START, at('Dam')) < 90)
  assert.ok(gapOf(START, at('Central Station')) > 600)
  assert.equal(nameAt(STOPS.projects.x, STOPS.projects.z)[0], 'Damrak')
})

test('a bridge is higher than the street', () => {
  assert.equal(heightAt(START.x, START.z), 0)
  assert.ok(heightAt(BRIDGE.x, BRIDGE.z) > 0.6)
  near(createBike(BRIDGE).y, heightAt(BRIDGE.x, BRIDGE.z))
})

test('the bike never leaves the streets, at any angle and any frame time', () => {
  for (const frame of [1 / 144, 1 / 30, 1])
    for (const [i, place] of [START, ...ridePlaces(70)].entries()) {
      const bike = createBike({ ...place, turn: i * 2.4 })
      for (let k = 0; k < 600; k++) {
        moveBike(bike, { throttle: 1, steer: Math.sin(k * 0.05 + i) }, frame)
        assert.ok(isFree(bike.x, bike.z), `left the street at ${bike.x}, ${bike.z}`)
        assert.ok(Math.abs(bike.speed) <= MAX_SPEED)
      }
    }
})

test('without steering the bike follows the street', () => {
  const bike = createBike(START)
  let furthest = 0
  for (let k = 0; k < 60 * 11; k++) {
    moveBike(bike, { throttle: 1 }, 1 / 60)
    furthest = Math.max(furthest, gapOf(bike, START))
  }
  assert.ok(furthest > 45, `only came ${furthest} m far`)
  assert.ok(bike.speed > 5, `${bike.speed} m/s`)
})

test('the bike can make a U-turn on the streets, at any speed and to both sides', () => {
  const slow = []
  let count = 0
  for (const place of ridePlaces(20))
    for (const speed of [0, 3, MAX_SPEED])
      for (const steer of [-1, 1]) {
        const bike = createBike(place)
        bike.speed = speed
        const goal = bike.heading + Math.PI
        let time = 0
        while (Math.abs(wrap(goal - bike.heading)) > 0.3 && time < 8) {
          moveBike(bike, { throttle: 1, steer }, 1 / 60)
          time += 1 / 60
        }
        count++
        if (time >= 8) slow.push([place.x, place.z, speed, steer])
      }
  assert.ok(count > 200)
  assert.deepEqual(slow, [])
})

test('a bike in front of a wall stops and can go back', () => {
  // The wall of the office
  const bike = createBike({ x: 0, z: 3.6, turn: Math.PI })
  for (let k = 0; k < 300; k++) moveBike(bike, { throttle: 1 }, 1 / 60)
  assert.ok(Math.abs(bike.speed) < 0.5)
  const place = { ...bike }
  for (let k = 0; k < 120; k++) moveBike(bike, { throttle: -1 }, 1 / 60)
  assert.ok(gapOf(bike, place) > 0.8)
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

test('a bridge makes the bike faster on the way down and slower on the way up', () => {
  // The two sides of the bridge, 5 m from its middle
  const coast = (side, way) => {
    const [dx, dz] = [Math.sin(BRIDGE.turn) * side, Math.cos(BRIDGE.turn) * side]
    const turn = Math.atan2(dx * way, dz * way)
    const bike = createBike({ x: BRIDGE.x + dx * 5, z: BRIDGE.z + dz * 5, turn })
    bike.speed = 3
    for (let k = 0; k < 30; k++) moveBike(bike, {}, 1 / 60)
    return bike.speed
  }
  const sides = [-1, 1].map(side => [coast(side, -1), coast(side, 1)])
  for (const [up, down] of sides) assert.ok(down > up + 0.1, `${up} up and ${down} down`)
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
  assert.equal(stopAt(START.x, START.z), null)
  for (const [name, { x, z }] of Object.entries(STOPS)) {
    assert.ok(isFree(x, z), name)
    assert.equal(stopAt(x, z), name)
  }
})

test('a route goes over the streets from every place to each shop', () => {
  for (const name of Object.keys(STOPS))
    for (const { x, z } of [START, ...ridePlaces(25)]) {
      const route = routeTo(name, x, z)
      const label = `${name} from ${x.toFixed(1)}, ${z.toFixed(1)}`
      assert.ok(route.length > 1 && route.flat().every(Number.isFinite), label)
      assert.deepEqual(route.at(-1), STOPS[name].door)
      for (let i = 1; i < route.length; i++) {
        const [[ax, az], [bx, bz]] = [route[i - 1], route[i]]
        for (let t = 0; t <= 1; t += 0.1) {
          const [px, pz] = [ax + (bx - ax) * t, az + (bz - az) * t]
          assert.ok(isOpen(px, pz) && !isWater(px, pz), `${label}: ${px}, ${pz}`)
        }
      }
    }
})

test('every tulip is on a street, and a bike there finds it once', () => {
  assert.equal(TULIPS.length, 12)
  TULIPS.forEach(([x, z], i) => {
    assert.ok(isFree(x, z), `tulip ${i} is not on a street`)
    assert.equal(tulipAt(x, z, []), i)
    assert.equal(tulipAt(x, z, [i]), -1)
  })
})

test('a click on the large map goes to a street close to it', () => {
  for (const { x, z } of LANDMARKS) {
    const place = placeNear(x, z)
    assert.ok(place && isFree(place.x, place.z), `${x}, ${z}`)
    assert.ok(gapOf(place, { x, z }) < 90)
  }
  assert.equal(placeNear(5000, 5000), null)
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
  assert.ok(isOpen(START.x, START.z))
  assert.ok(isOpen(boats[0][1], boats[0][2]))
  assert.ok(!isOpen(0, -10))
})

/** Checks the view from behind for a rider at x, z: each view that the mouse can give, in some directions. */
function sweepCamera({ x, z, turn = 0 }) {
  let nearest = Infinity
  const things = Object.values(obstacles)
    .flat()
    .filter(thing => gapOf(thing, { x, z }) < 8)
  for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
    for (let look = -1.05; look <= 1.05; look += 0.05) {
      const angle = turn + heading + look
      const distance = freeDistance(x, z, angle, CHASE.distance, 0.15)
      const start = 0.8 + (((look + 1.05) * 7.3) % 2.5)
      const pushed = pushOut(x, z, angle, start, CHASE.distance, 0.15)
      for (const metres of [distance, pushed]) {
        const [cx, cz] = [x - Math.sin(angle) * metres, z - Math.cos(angle) * metres]
        const where = `rider ${x}, ${z}, view ${angle.toFixed(2)}`
        assert.ok(distance >= NEAREST && distance <= CHASE.distance, where)
        // The line of the view can cut the corner of a cell of 0.5 m. Then the open street is 6 cm away.
        const isOutside = [-0.06, 0, 0.06].some(dx =>
          [-0.06, 0, 0.06].some(dz => isOpen(cx + dx, cz + dz))
        )
        assert.ok(isOutside, `${where}: in a house`)
        for (const thing of things) {
          const gap = Math.hypot(thing.x - cx, thing.z - cz) - thing.radius
          const height = () => chaseHeight(cx, cz, heightAt(x, z), -0.66, metres, CHASE.distance)
          assert.ok(gap > 0.05 || (thing.isLow && height() > 2.05), `${where}: in an object`)
        }
      }
      nearest = Math.min(nearest, distance)
    }
  return nearest
}

test('the camera behind the rider never enters a tree, a lamp, a cart or a house', () => {
  fixObstacles(places)
  assert.ok(obstacles.fixed.length > 1000)
  for (const place of ridePlaces(8)) sweepCamera(place)
})

test('the camera stays in front of a person and a tram behind the rider', () => {
  const place = { x: 2, z: 5.6 }
  for (const list of ['walkers', 'cyclists', 'trams']) {
    obstacles[list] = [{ x: -0.6, z: 5.6, radius: list === 'trams' ? 1.4 : 0.6 }]
    assert.ok(sweepCamera(place) < 2.6, list)
    obstacles[list] = []
  }
})

test('the camera is always above the parked bikes and the cars, also on a bridge', () => {
  // The lowest view: the mouse is at the bottom of the window, and the rider is on the street
  for (const [list, height] of [
    [places.bikes, 1.2],
    [places.cars, 1.5]
  ])
    for (const [x, z] of list)
      assert.ok(chaseHeight(x, z, 0, -0.66, 3.3, 3.3) > heightAt(x, z) + height + 0.1)
})

test('a bike cannot ride into a tram, but it can ride away from it', () => {
  obstacles.trams = [{ x: 0, z: 0, radius: 1.4 }]
  assert.ok(hitsTram({ x: 2, z: 0 }, { x: 1.8, z: 0 }))
  assert.ok(!hitsTram({ x: 1.8, z: 0 }, { x: 2, z: 0 }))
  assert.ok(!hitsTram({ x: 2.4, z: 0 }, { x: 2.4, z: 0.2 }))
  obstacles.trams = []
})

test('the real shops stand on houses at the street, each on its own, in the order of Damrak', () => {
  const { bays } = getCity()
  const bayAt = ([x, z]) => bays.find(bay => bay[0] === x && bay[1] === z)
  // Without these houses the city file is newer than the shops: run scripts/bake-shops.mjs
  for (const at of [...shops.map(({ at }) => at), ...houses]) assert.ok(bayAt(at), `${at}`)
  assert.equal(new Set(shops.map(({ at }) => at.join())).size, shops.length)
  for (const { at, name } of shops) {
    const [x, z, turn] = bayAt(at)
    assert.ok(isOpen(x + Math.sin(turn) * 2.5, z + Math.cos(turn) * 2.5), name)
    assert.ok(!Object.values(STOPS).some(({ front }) => Math.hypot(front[0] - x, front[1] - z) < 1))
  }
  const count = sheet.columns * sheet.rows
  for (const sign of [...shops.map(({ sign }) => sign), ...walls.map(wall => wall[5])])
    assert.ok(sign >= 0 && sign < count, `sign ${sign}`)
  // From the station to the Dam
  const far = name => frame.toFrame(...shops.find(shop => shop.name === name).at)[1]
  const row = ['Snipes', 'Jamin', 'Cheese Inn', 'Royal Delft', 'Primark', 'KFC', 'Swissôtel'].map(
    far
  )
  assert.deepEqual(
    row,
    [...row].sort((a, b) => a - b)
  )
})

test('Swarovski and Dior have both sides of their corners, and the Damrak is full of shops', () => {
  const { bays } = getCity()
  const streetOf = ([x, z, turn]) => {
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
    return streetsAt(x + sin * 3, z + cos * 3, 16, ({ name }) => name)[0]?.part.name
  }
  const turnsOf = name =>
    shops
      .filter(shop => shop.name === name)
      .map(({ at }) => bays.find(bay => bay[0] === at[0] && bay[1] === at[1])[2])
  for (const name of ['Swarovski', 'Dior']) {
    const turns = turnsOf(name)
    assert.ok(Math.max(...turns) - Math.min(...turns) > 1, `${name}: ${turns}`)
  }
  const isShop = ([x, z]) =>
    shops.some(({ at }) => at[0] === x && at[1] === z) ||
    Object.values(STOPS).some(({ front }) => Math.hypot(front[0] - x, front[1] - z) < 0.5)
  const damrak = bays.filter(bay => streetOf(bay) === 'Damrak')
  assert.ok(damrak.length > 80, `${damrak.length} fronts`)
  assert.ok(damrak.filter(bay => !isShop(bay)).length <= 2)
})

test('the city is not empty: shops, trees, lamps, bikes and boats are everywhere', () => {
  const kinds = tiles.length
  assert.ok(kinds > 20, `${kinds} tiles with buildings`)
  for (const [list, least] of [
    [places.trees, 500],
    [places.lamps, 300],
    [places.bikes, 700],
    [boats, 300],
    [talks, 60],
    [places.cars, 240]
  ])
    assert.ok(list.length > least, `${list.length} of ${least}`)
  // No place on the streets is far from a lamp, a tree or a bike
  const things = [...places.trees, ...places.lamps, ...places.bikes, ...places.frames]
  const empty = ridePlaces(12).filter(
    ({ x, z }) => !things.some(([px, pz]) => Math.hypot(px - x, pz - z) < 45)
  )
  assert.ok(empty.length < 4, `${empty.map(({ x, z }) => [x, z]).join(' / ')}`)
})

test('parked bikes and cars touch no other object, and stand in no house and no water', () => {
  // Points along the length of an object
  const points = ([x, z, turn], half) =>
    [-1, -0.5, 0, 0.5, 1].map(t => [x + Math.sin(turn) * half * t, z + Math.cos(turn) * half * t])
  const gap = (a, b) =>
    Math.min(...a.flatMap(p => b.map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))))
  const isNear = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 5
  const { bikes, trees, cars } = places
  bikes.forEach((bike, i) => {
    const shape = points(bike, 0.88)
    for (const [x, z] of points(bike, 0.8))
      assert.ok(isOpen(x, z) && !isWater(x, z), `bike at ${bike}`)
    for (const other of bikes.slice(i + 1))
      if (isNear(bike, other))
        assert.ok(gap(shape, points(other, 0.88)) > 0.12, `bikes at ${bike} and ${other}`)
    for (const tree of trees)
      if (isNear(bike, tree)) assert.ok(gap(shape, [tree]) > 0.25, `bike ${bike}, tree ${tree}`)
    for (const car of cars)
      if (isNear(bike, car))
        assert.ok(gap(shape, points(car, 2.2)) > 0.6, `bike ${bike} and car ${car}`)
  })
})

test('nothing stands on the rails of the trams', () => {
  for (const [name, list] of Object.entries(places))
    for (const [x, z] of list) assert.ok(!isOnRail(x, z), `${name} at ${x}, ${z}`)
})

test('every bridge has an outline for its railings', () => {
  const { bridges } = getCity()
  const outlines = bridges.flat().map(ring => {
    const points = Array.from({ length: ring.length / 2 }, (_, i) => [ring[i * 2], ring[i * 2 + 1]])
    return points.slice(1).map((point, i) => [points[i], point])
  })
  const gapTo = ([[ax, az], [bx, bz]], x, z) => {
    const [dx, dz] = [bx - ax, bz - az]
    const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)
    const at = Math.min(1, Math.max(0, t))
    return Math.hypot(ax + dx * at - x, az + dz * at - z)
  }
  let [edges, open] = [0, 0]
  for (let a = -frame.half[0]; a < frame.half[0]; a += 0.5)
    for (let b = -frame.half[1]; b < frame.half[1]; b += 0.5) {
      const [x, z] = frame.fromFrame(a, b)
      // Water with the deck of a bridge next to it
      if (!isWater(x, z) || heightAt(x, z) < 0.5) continue
      const next = [frame.fromFrame(a + 0.5, b), frame.fromFrame(a, b + 0.5)]
      if (!next.some(place => isWalkable(...place))) continue
      edges++
      if (!outlines.some(lines => lines.some(line => gapTo(line, x, z) < 1.2))) open++
    }
  assert.ok(edges > 300, `${edges} edges`)
  assert.ok(open / edges < 0.02, `${open} of ${edges} edges have no railing`)
})

test('the fences cross the streets, and nobody can ride around them', () => {
  const { ends, posts } = getCity()
  assert.ok(ends.length > 25, `${ends.length} fences`)
  // A longer fence would run along a street
  for (const [x, z, , half] of ends) assert.ok(half * 2 < 32, `${half * 2} m at ${x}, ${z}`)
  for (const [x, z] of posts) assert.ok(!isFree(x, z), `a post in the way at ${x}, ${z}`)
  // The bike does not come far outside of the frame
  const { toFrame, half } = frame
  for (const { x, z } of ridePlaces(1)) {
    const [a, b] = toFrame(x, z)
    assert.ok(Math.abs(a) < half[0] + 41 && Math.abs(b) < half[1] + 41, `${x}, ${z}`)
  }
})

test('the city around the ride is the real one, and starts where the ride ends', async () => {
  const { water, blocks, trees, streets } = await readAround(readFileSync('public/city/around.dat'))
  assert.ok(blocks.length > 1000 && water.length > 100 && streets.length > 1000)
  const isIn = (ring, x, z) => {
    let inside = false
    ring.forEach(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length]
      if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) inside = !inside
    })
    return inside
  }
  const isWet = (x, z) =>
    water.some(rings => rings.filter(ring => isIn(ring, x, z)).length % 2 === 1)
  for (const { outside, holes } of blocks)
    for (const [x, z] of [outside, ...holes].flat())
      assert.ok(!frame.isInside(x, z, 2 - frame.margin), `house in the ride at ${x}, ${z}`)
  // A tree on the quay can hang over the water, but not stand in the middle of it
  const steps = [-2, 0, 2].flatMap(dx => [-2, 0, 2].map(dz => [dx, dz]))
  for (const [x, z] of trees.filter((_, i) => i % 5 === 0))
    assert.ok(!steps.every(([dx, dz]) => isWet(x + dx, z + dz)), `tree in the water at ${x}, ${z}`)
  // The IJ behind the station
  assert.ok(isWet(...frame.fromFrame(0, -frame.half[1] - frame.margin - 150)))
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
    for (const line of lines) assert.ok([2, 3].includes(line.split(' | ').length), line)
  const files = allFiles().map(({ id }) => `${id}.mp3`)
  assert.equal(new Set(files).size, files.length)
  const folders = ['en', 'nl', 'fa', 'phone'].flatMap(language =>
    readdirSync(`public/audio/talks/${language}`).map(file => `${language}/${file}`)
  )
  // The talk in the office and the owners of the bikes can wait for their voices, but a file that exists must have a line
  const made = files.filter(file => !file.startsWith('visit/') && !file.startsWith('theft/'))
  assert.deepEqual(folders.sort(), made.sort())
  if (existsSync('public/audio/talks/visit'))
    for (const file of readdirSync('public/audio/talks/visit'))
      assert.ok(files.includes(`visit/${file}`), `no line for visit/${file}`)
  if (existsSync('public/audio/talks/theft'))
    for (const file of readdirSync('public/audio/talks/theft'))
      assert.ok(files.includes(`theft/${file}`), `no line for theft/${file}`)
})

test('the screen shows the words and their meaning, without the mood', () => {
  const line = '[sighs] Hoi! [laughs] Dag. | Hi! [laughs] Bye.'
  assert.equal(captionOf(line, 'nl'), '“Hoi! Dag.”\nHi! Bye.')
  assert.equal(captionOf(line, 'en'), '“Hi! Bye.”')
  assert.equal(captionOf('[sighs] سلام! | Hi!', 'fa'), '“سلام!”\nHi!')
  assert.equal(captionOf('Hoi! | Hi! | سلام!', 'fa'), '“سلام!”\nHi!')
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
  // With people from Iran, the visitor can speak Persian, and then they can go on in Persian
  GROUPS.forEach(({ language, cast }, i) => {
    if (language !== 'fa') return
    for (const { options } of [TALK_REPLIES[i], ...cast.map(name => REPLIES[name])])
      assert.deepEqual(
        options.map(([mine]) => replyOf(mine).language),
        ['fa', 'en']
      )
    for (const name of cast)
      for (const line of PEOPLE[name].lines) assert.equal(line.split(' | ').length, 3, line)
  })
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
  const bike = { x: 0, z: 0, heading: 0, speed: 7 }
  assert.ok(isInDanger(bike, { x: 0.3, z: 4 }))
  assert.ok(!isInDanger({ ...bike, speed: 5 }, { x: 0, z: 4 }), 'below 23 km/h nobody is scared')
  assert.ok(isInDanger({ ...bike, speed: 2 }, { x: 0, z: 0.4 }), 'a slow bike that hits somebody')
  assert.ok(!isInDanger(bike, { x: 2, z: 4 }), 'the bike passes')
  assert.ok(!isInDanger(bike, { x: 0, z: -2 }), 'the bike is gone')
  assert.ok(!isInDanger(bike, { x: 0, z: 20 }), 'the bike is far')
  assert.ok(!isInDanger({ ...bike, speed: 1 }, { x: 0, z: 2 }), 'the bike is slow')
  // Another cyclist: just as fast in the same direction, and then the other way
  assert.ok(!isInDanger(bike, { x: 0, z: 4 }, 7, 0))
  assert.ok(isInDanger(bike, { x: 0, z: 10 }, 7, Math.PI))
})

test('two people talk in front of the house, and nobody stands in another group or in the canal', () => {
  const [first] = talks
  assert.ok(Math.hypot(first[0], first[1] - START.z) < 4)
  assert.equal(GROUPS[1].cast.length, 2, 'the first place takes this group')
  const own = GROUPS.flatMap(({ place }) => (place ? [[place.x, place.z]] : []))
  const all = [...talks, ...own]
  all.forEach(([x, z], i) => {
    for (const [otherX, otherZ] of all.slice(i + 1))
      assert.ok(Math.hypot(x - otherX, z - otherZ) > 2.5)
    assert.ok(isWalkable(x, z) && !isWater(x, z), `${x}, ${z}`)
  })
})

test('people run off the way of the bike, and not into the water', () => {
  fixObstacles(places)
  let stays = 0
  for (const [x, z, facing] of talks)
    for (const heading of [facing + Math.PI / 2, facing - Math.PI / 2]) {
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
      const bike = { x: x - sin * 4, z: z - cos * 4, heading, speed: 6 }
      const [toX, toZ] = escapeFrom(bike, x, z)
      assert.ok(isWalkable(toX, toZ) && !isWater(toX, toZ), `${toX}, ${toZ} is in the water`)
      if (Math.abs((toX - bike.x) * cos - (toZ - bike.z) * sin) < 0.9) stays++
    }
  assert.equal(stays, 0, 'somebody stays in the way')
})

/** People around a visitor who stands or rides. `look` gets the crowd after each step. */
function live(seconds, eye, look) {
  const random = createRandom(91)
  const [walkers, cyclists] = [
    ['walkers', 130, () => random.between(1, 1.4)],
    ['cyclists', 26, () => random.between(3.6, 5.2)]
  ].map(([kind, count, pace]) =>
    Array.from({ length: count }, () => createWay(kind, random, pace()))
  )
  const step = 1 / 30
  for (let k = 0; k < seconds * 30; k++) {
    eye.x += Math.sin(eye.turn) * eye.speed * step
    eye.z += Math.cos(eye.turn) * eye.speed * step
    moveCrowd('walkers', walkers, eye, [cyclists], [], random, step)
    moveCrowd('cyclists', cyclists, eye, [walkers], [], random, step)
    look(walkers, cyclists, k)
  }
}
const createEye = ({ x, z, turn }) => ({ x, z, turn, speed: 0, isVisible: () => false })

test('people walk and ride around the visitor in every street, on the ground', () => {
  for (const place of [
    START,
    STOPS.projects,
    STOPS.books,
    ...LANDMARKS.map(({ x, z }) => placeNear(x, z))
  ]) {
    const eye = createEye(place)
    live(12, eye, (walkers, cyclists, k) => {
      if (k % 30 || !k) return
      const isHere = person => person.isPlaced && gapOf(person, eye) < REACH + 4
      const label = `at ${place.x}, ${place.z}`
      assert.ok(walkers.filter(isHere).length > 100, label)
      // The square of the station is only for people on foot, as in the real city
      if (gapOf(place, LANDMARKS[0]) > 60) assert.ok(cyclists.filter(isHere).length > 15, label)
      for (const { x, z } of [...walkers, ...cyclists].filter(isHere))
        assert.ok(isOpen(x, z) && !isWater(x, z), `somebody at ${x}, ${z}`)
    })
  }
})

test('it is busier in front of the Bijenkorf, on the Damrak and at the station', () => {
  const count = (place, extra) => {
    const random = createRandom(91)
    const walkers = Array.from({ length: 44 + extra }, (_, i) =>
      createWay('walkers', random, 1.2, i >= 44)
    )
    let sum = 0
    for (let k = 0; k < 600; k++) {
      moveCrowd('walkers', walkers, createEye(place), [], [], random, 1 / 30)
      if (k % 100 === 99) sum += walkers.filter(person => gapOf(person, place) < 35).length / 6
    }
    return sum
  }
  for (const [x, z] of [
    [45, 76],
    [280, 85],
    [610, 115]
  ]) {
    const place = { ...placeNear(x, z), turn: Math.PI / 2 }
    const [before, after] = [count(place, 0), count(place, 32)]
    assert.ok(after > before * 1.35, `${before} and ${after} people at ${x}, ${z}`)
  }
})

test('nobody is trapped between parked bikes or goes back and forth in one place', () => {
  let [all, trapped] = [0, 0]
  for (const place of [START, STOPS.projects, STOPS.contact, placeNear(-189.8, 22.5)]) {
    let before = []
    live(41, createEye(place), (walkers, cyclists, k) => {
      if (k % 300) return
      const people = [...walkers, ...cyclists]
      people.forEach((person, i) => {
        // Somebody who got a new place is also far from the old one
        if (!person.isPlaced || !before[i]) return
        all++
        if (gapOf(person, before[i]) < 1) trapped++
      })
      before = people.map(({ x, z }) => ({ x, z }))
    })
  }
  assert.ok(all > 1500, `${all} people`)
  assert.ok(trapped / all < 0.015, `${trapped} of ${all} came less than 1 m far in 10 seconds`)
})

test('people who walk do not go through each other', () => {
  let [samples, pairs] = [0, 0]
  live(60, createEye(START), (walkers, _, k) => {
    if (k < 90 || k % 15) return
    samples++
    walkers.forEach((a, i) => {
      for (const b of walkers.slice(i + 1)) if (a.x < 1e5 && gapOf(a, b) < 0.4) pairs++
    })
  })
  // In a narrow street two people can touch for a moment
  assert.ok(pairs / samples < 1, `${pairs} pairs in ${samples} moments`)
})

test('people who walk make place for a bike that stands in their way', () => {
  const eye = createEye({ x: 4, z: 3, turn: 0 })
  live(60, eye, (walkers, _, k) => {
    if (k < 60) return
    for (const person of walkers) assert.ok(gapOf(person, eye) > 0.45, `${person.x}, ${person.z}`)
  })
})

test('the walkers go to the side of the street, and the cyclists ride where bikes can', () => {
  let [inside, all] = [0, 0]
  live(20, createEye(STOPS.contact), (_, cyclists) => {
    for (const { x, z, isPlaced } of cyclists)
      if (isPlaced) {
        all++
        if (KINDS.cyclists.isOpen(x, z)) inside++
      }
  })
  assert.ok(inside / all > 0.98, `${inside} of ${all}`)
})

test('people on foot stay on the pavement, out of the walls and out of tiny alleys', () => {
  let [all, track, road] = [0, 0, 0]
  for (const place of [START, STOPS.projects, STOPS.talks, placeNear(-22.6, -71.3)])
    live(15, createEye(place), (walkers, _, k) => {
      if (k % 30) return
      for (const { x, z, street, isPlaced } of walkers) {
        if (!isPlaced) continue
        all++
        if (isOnTrack(x, z)) track++
        if (isAsphalt(x, z)) road++
        assert.ok(parts[street].left + parts[street].right >= ALLEY, `an alley at ${x}, ${z}`)
        for (let i = 0; i < 8; i++) {
          const [px, pz] = [
            x + 0.4 * Math.sin((i * Math.PI) / 4),
            z + 0.4 * Math.cos((i * Math.PI) / 4)
          ]
          assert.notEqual(kindAt(px, pz), KIND.building, `in a wall at ${x}, ${z}`)
        }
      }
    })
  assert.ok(track / all < 0.05, `${track} of ${all} are on the rails`)
  assert.ok(road / all < 0.15, `${road} of ${all} are on a road`)
})

test('the station and the buildings at the Dam have their own models, with open squares before them', () => {
  const { models } = getCity()
  assert.deepEqual(
    models.map(({ name }) => name),
    ['Central Station', 'Royal Palace', 'Nieuwe Kerk', 'National Monument', 'Dam']
  )
  for (const { name, parts } of models)
    for (const { positions, indices } of parts) {
      assert.ok(indices.length, name)
      assert.ok(Math.max(...new Set(indices)) < positions.length / 3, name)
    }
  // Places before the front of the station, on both axes of the frame
  for (let a = 80; a <= 155; a += 5)
    for (let b = -365; b <= -345; b += 5)
      assert.notEqual(kindAt(...frame.fromFrame(a, b)), KIND.building, `a house at ${a}, ${b}`)
})

test('no house stands in the way of a tram', () => {
  for (const { line } of createTrams())
    for (let at = 0; at < line.length; at++) {
      const { x, z, turn } = line.placeAt(at, 4.7)
      if (!frame.isInside(x, z)) continue
      for (const side of [-1.4, 0, 1.4]) {
        const [px, pz] = [x + Math.cos(turn) * side, z - Math.sin(turn) * side]
        assert.notEqual(kindAt(px, pz), KIND.building, `a house on the rails at ${x}, ${z}`)
      }
    }
})

test('two shops that face each other in a tiny alley do not both have an awning', () => {
  const awnings = getCity()
    .bays.filter(bay => readLook(bay[5]).hasAwning)
    .map(([x, z, turn, width]) => ({ x, z, width, nx: Math.sin(turn), nz: Math.cos(turn) }))
  assert.ok(awnings.length > 200, `${awnings.length} awnings`)
  for (const a of awnings)
    for (const b of awnings) {
      if (a.nx * b.nx + a.nz * b.nz > -0.7) continue
      const [dx, dz] = [b.x - a.x, b.z - a.z]
      const out = dx * a.nx + dz * a.nz
      const aside = Math.abs(dx * a.nz - dz * a.nx)
      const isFacing = out > 0 && out < ALLEY && aside < (a.width + b.width) / 2
      assert.ok(!isFacing, `two awnings at ${a.x}, ${a.z}`)
    }
})

test('a tram is louder when it is closer, and silent from far', () => {
  const volumes = [2, 10, 30, 60, 89].map(metres => tramVolume(metres, 7))
  volumes.reduce((a, b) => (assert.ok(b < a, `${b} after ${a}`), b))
  assert.ok(volumes[0] > 0.9)
  assert.equal(tramVolume(95, 7), 0)
  assert.ok(
    tramVolume(5, 0) < tramVolume(5, 7) / 3,
    'a tram that waits is as loud as one that drives'
  )
})

test('trams follow the rails, keep their distance, and wait for the bike', () => {
  const trams = createTrams()
  const step = 1 / 20
  const heads = () => trams.map(({ cars }) => ({ ...cars[0] }))
  for (let k = 0; k < 20 * 240; k++) {
    moveTrams(trams, [], [], step)
    if (k % 10) continue
    trams.forEach(({ cars }, i) => {
      for (const { cars: others } of trams.slice(i + 1))
        for (const a of cars)
          for (const b of others) assert.ok(gapOf(a, b) > 2.2, `trams at ${a.x}, ${a.z}`)
    })
  }
  const [head] = trams[0].cars
  const bike = {
    x: head.x + Math.sin(head.turn) * 9,
    z: head.z + Math.cos(head.turn) * 9
  }
  for (let k = 0; k < 20 * 5; k++) moveTrams(trams, [bike], [], step)
  const before = heads()
  for (let k = 0; k < 20; k++) moveTrams(trams, [bike], [], step)
  assert.ok(gapOf(heads()[0], before[0]) < 0.1, 'the tram does not wait')
  assert.ok(gapOf(heads()[0], bike) > 2, 'the tram hits the bike')
})

test('cars follow the streets, keep their distance, and wait for the bike and for the visitor at the door', () => {
  const [cars, trams] = [createCars(), createTrams()]
  assert.ok(cars.length > 30)
  const step = 1 / 20
  const stills = cars.map(() => 0)
  const move = (people, isRiding) => {
    const circles = trams.flatMap(({ cars }) => cars.map(car => ({ ...car, radius: 1.4 })))
    moveTrams(trams, [], cars.flatMap(partsOf), step)
    moveCars(cars, people, circles, isRiding, step)
  }
  for (let k = 0; k < 20 * 200; k++) {
    move([], true)
    cars.forEach((car, i) => (stills[i] = car.speed < 0.2 ? stills[i] + step : 0))
    assert.ok(Math.max(...stills) < 60, 'a car waits for ever')
    if (k % 10) continue
    for (const car of cars) {
      assert.ok(isWalkable(car.x, car.z) || isOnRail(car.x, car.z), `a car at ${car.x}, ${car.z}`)
      for (const other of cars)
        if (other !== car && other.round === car.round)
          assert.ok(gapOf(car, other) > 4, `cars at ${car.x}, ${car.z}`)
    }
  }
  const [car] = cars
  const [x, z] = car.line.pointAt((car.at + 12) % car.line.length)
  for (let k = 0; k < 20 * 6; k++) move([{ x, z }], true)
  assert.ok(car.speed < 0.1, 'the car does not wait')
  assert.ok(gapOf(car, { x, z }) > 2.8, 'the car hits the bike')
  // Before the ride the way from the door to the bike is free
  for (let k = 0; k < 20 * 60; k++) move([], false)
  assert.ok(cars.every(car => Math.hypot(car.x, car.z) > 12))
})

test('the map shows the way to the closest shop that is not visited', () => {
  const names = Object.keys(STOPS)
  for (const place of ridePlaces(200)) {
    const { name, route, metres } = closestStop(place.x, place.z, [])
    for (const other of names) {
      const way = routeTo(other, place.x, place.z)
      const length = way
        .slice(1)
        .reduce((sum, [x, z], i) => sum + Math.hypot(x - way[i][0], z - way[i][1]), 0)
      assert.ok(metres <= length + 1e-6)
    }
    assert.deepEqual(route.at(-1), STOPS[name].door)
    assert.notEqual(closestStop(place.x, place.z, [name]).name, name)
  }
  assert.equal(closestStop(0, 5, names), null)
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
  assert.ok(isFree(bike.x, bike.z))
  ride({ brake: true, wheelie: true, noHands: true }, 60)
  assert.deepEqual([bike.wheelie, bike.hands], [0, 0])
})

test('a speed limit slows the bike down softly, and neither the pedals nor the scroll wheel break it', () => {
  const bike = createBike(START)
  bike.speed = 7
  moveBike(bike, { throttle: 1, limit: 1.5 }, 0.1)
  assert.ok(bike.speed > 6 && bike.speed < 7, `${bike.speed} after 0.1 s`)
  for (let i = 0; i < 20; i++) moveBike(bike, { throttle: 1, push: 1, limit: 1.5 }, 0.1)
  assert.ok(Math.abs(bike.speed - 1.5) < 1e-6, `${bike.speed} at the limit`)
  for (let i = 0; i < 20; i++) moveBike(bike, { throttle: 1 }, 0.1)
  assert.ok(bike.speed > 3, `${bike.speed} without a limit`)
})

test('the first flight goes from the station over the Damrak and the Dam to the visitor in front of the house, and hits nothing', () => {
  const desk = new Vector3(...HERO_CAMERA)
  const flight = createFlight(desk)
  const streets = new Set()
  let last = -1
  for (let second = 0; second <= DIVE_SECONDS - ZOOM_SECONDS; second += 0.02) {
    const metres = flight.metresAt(second)
    assert.ok(metres >= last, `the camera goes back after ${second} seconds`)
    last = metres
    const { x, y, z } = flight.pointAt(metres, new Vector3())
    if (y < 45) {
      assert.ok(isOpen(x, z), `a house at ${x}, ${z}`)
      streets.add(nameAt(x, z)[0])
    }
    for (const [treeX, treeZ, , size] of places.trees)
      assert.ok(y > 12 * size || Math.hypot(treeX - x, treeZ - z) > 4, `a tree at ${x}, ${z}`)
    // Over the wires of the trams
    if (isOnTrack(x, z)) assert.ok(y > 7, `a wire at ${x}, ${z}`)
  }
  assert.ok(flight.pointAt(last, new Vector3()).distanceTo(desk) < 1e-3)
  const order = [...streets].filter(name => ['Damrak', 'Dam', 'Nieuwendijk'].includes(name))
  assert.deepEqual(order, ['Damrak', 'Dam', 'Nieuwendijk'])
})

test('the Dam has no trees', () => {
  const dam = LANDMARKS.find(({ name }) => name === 'Dam')
  for (const [x, z] of places.trees) {
    const [street] = streetsAt(x, z, 30, ({ name }) => name)
    assert.ok(gapOf({ x, z }, dam) > 130 || street?.part.name !== 'Dam', `a tree at ${x}, ${z}`)
  }
})

test('cables hold the wires over all tracks, and no mast stands in the way of a tram', () => {
  const { lines, supports } = getCity()
  for (const [x, z] of places.masts) assert.ok(!isOnTrack(x, z), `a mast at ${x}, ${z}`)
  for (const points of lines)
    for (let i = 0; i < points.length; i += 2) {
      const [x, z] = [points[i], points[i + 1]]
      if (!frame.isInside(x, z)) continue
      const gap = Math.min(...supports.map(([a, b]) => Math.hypot(a - x, b - z)))
      assert.ok(gap < 45, `no cable at ${x}, ${z}: ${gap}`)
    }
})

test('a car sounds higher when it is faster, the traffic is louder close to it, and it is nearly silent when it stands', () => {
  const volumes = [1, 5, 15, 39].map(metres => carVolume(metres, 5))
  assert.deepEqual(
    volumes,
    [...volumes].sort((a, b) => b - a)
  )
  assert.equal(carVolume(41, 5), 0)
  assert.ok(carVolume(3, 0) < carVolume(3, 5) / 5)
  assert.ok(carRate(5) > carRate(0))
  assert.ok(trafficVolume(10) > 1.5 * trafficVolume(100))
  assert.ok(trafficVolume(500) > 0, 'a city is never silent')
})

test('the globe has its north where the city has it, and Central Station is north of the Dam', () => {
  const headingOf = (...place) => {
    const { x, z } = onPlanet(toMap(...place))
    return Math.atan2(x, z) + GLOBE.turn
  }
  const isClose = (a, b) => assert.ok(Math.abs(wrap(a - b)) < 0.01, `${a} is not ${b}`)
  isClose(headingOf(4.9, 60), NORTH)
  isClose(headingOf(4.9, 45), NORTH + Math.PI)
  assert.ok(Math.abs(wrap(headingOf(10, 52.4) - (NORTH - Math.PI / 2))) < 0.1)
  const [station, dam] = ['Central Station', 'Dam'].map(place =>
    LANDMARKS.find(({ name }) => name === place)
  )
  const way = Math.atan2(station.x - dam.x, station.z - dam.z)
  // The real way from the Dam to the station goes to the north-north-east
  const east = wrap(NORTH - way)
  assert.ok(east > 0.2 && east < 0.9, `the station is ${east} radians east of north`)
})

test('the city and its fields stay inside the Netherlands', () => {
  const metresTo = (...place) => Math.hypot(...toMap(...place)) * GLOBE.scale
  // Border with Belgium south of Breda, border with Germany near Enschede, Antwerp and Brussels
  for (const place of [
    [4.76, 51.43],
    [7.05, 52.23],
    [4.4, 51.22],
    [4.35, 50.85]
  ])
    assert.ok(metresTo(...place) > FIELDS * 1.4, `${place} is at ${metresTo(...place)} m`)
})
