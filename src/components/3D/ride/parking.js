import { useSyncExternalStore } from 'react'

/** Far away place of a bike or a car that somebody took: nobody sees it there. */
const GONE = [1e6, 1e6, 0, 1]

/**
 * The bikes and cars that stand on the streets, as lists of [x, z, turn, size, raised]. A bike or a car that the visitor
 * takes leaves its place in the list, so the places of the others do not change. The lists are new arrays after each change.
 * A bike can also have the angle `roll` when it fell over, and a car its model and its dents: [..., kind, dents].
 */
export const parking = { bikes: [], cars: [], version: 0 }
/**
 * The bikes and cars that move: the cyclists of `People` and the cars of `Cars`. The visitor can take them like a parked
 * one. A taken car has `isTaken`, and a taken cyclist is put away like somebody who is not placed.
 */
export const traffic = { cars: [], cyclists: [] }
const listeners = new Set()

/** Takes the lists of the city. It does not draw again: call it before the first draw. */
export function parkAll({ bikes, cars }) {
  parking.bikes = bikes
  parking.cars = cars
  parking.version++
}

function changed() {
  parking.version++
  listeners.forEach(listener => listener())
}

/** Puts one thing of a list somewhere else: a place, or null when the visitor takes it. */
export function moveParked(list, slot, place) {
  const old = parking[list][slot]
  parking[list] = parking[list].map((entry, i) => (i === slot ? place ?? GONE : entry))
  changed()
  return old
}

/** Adds one thing to a list, for example a moving car that the visitor leaves. Returns its slot. */
export function addParked(list, place) {
  parking[list] = [...parking[list], place]
  changed()
  return parking[list].length - 1
}

/** The slot of the closest thing of a list within `reach` metres of x, z, or -1. */
export function closestParked(list, x, z, reach) {
  let [best, least] = [-1, reach]
  parking[list].forEach(([px, pz], i) => {
    const gap = Math.hypot(px - x, pz - z)
    if (gap < least) [best, least] = [i, gap]
  })
  return best
}

/** The size of a parked car: the bike or the car that the visitor took is put back with it. */
export const sizeOf = entry => entry?.[3] ?? 1

const subscribe = listener => (listeners.add(listener), () => listeners.delete(listener))
/** The lists, and a new render when they change. */
export function useParking() {
  useSyncExternalStore(subscribe, () => parking.version)
  return parking
}
