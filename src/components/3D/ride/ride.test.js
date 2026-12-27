import assert from 'node:assert/strict'
import test from 'node:test'
import { bend, CROSSINGS, heightAt, isFree, routeTo, START, stopAt, STOPS, unbend } from './map.js'
import { createBike, MAX_SPEED, moveBike } from './physics.js'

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
  near(bike.v, START.v, 1.5)
  assert.ok(bike.speed > 6)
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
