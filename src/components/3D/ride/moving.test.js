import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readCity } from './map.js'
import { addParked, parking, traffic } from './parking.js'
import { hero, nearTarget, visit } from './visit.js'

await readCity(readFileSync('public/city/amsterdam.dat'))

test('the visitor can take the bike of a cyclist and the car of a driver who are close', () => {
  visit.stage = 'street'
  Object.assign(hero, { x: 40, z: 40 })
  const cyclist = { x: 41, z: 40, turn: 0, isPlaced: true }
  const car = { x: 80, z: 80, turn: 0, isTaken: false }
  traffic.cyclists = [cyclist]
  traffic.cars = [car]
  assert.equal(nearTarget(), 'bike')
  assert.equal(visit.at.who, cyclist)
  assert.equal(visit.at.slot, -2)

  cyclist.isPlaced = false
  assert.equal(nearTarget(), null)

  Object.assign(hero, { x: 81, z: 80 })
  assert.equal(nearTarget(), 'car')
  assert.equal(visit.at.who, car)

  car.isTaken = true
  assert.equal(nearTarget(), null)
})

test('a car that the visitor leaves is added to the parked cars with its model', () => {
  const before = parking.cars.length
  const slot = addParked('cars', [1, 2, 0, 1, 0, 3])
  assert.equal(slot, before)
  assert.equal(parking.cars[slot][5], 3)
})
