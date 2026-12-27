import { Vector3 } from 'three'
import { START, STOPS } from './map'
import { createBike } from './physics'

/**
 * State of the visit. The director writes it once per frame, all other parts read it.
 * Phases: 'dive' from the globe to the desk, 'walk' from the desk to the bike, 'ride' through the city.
 */
export const journey = {
  phase: 'dive',
  /** Progress of the dive and of the walk, 0 to 1. The walk moves to `walkTarget`. */
  dive: 0,
  walk: 0,
  walkTarget: 0,
  /** The walk goes on without scrolling. */
  isAutomatic: false,
  /** Speed that the scroll wheel adds in the next frame. */
  push: 0,
  speed: 0,
  /** 0 next to the bike, 1 on it. */
  ride: 0,
  isFirstPerson: false,
  /** How far the hand is at the door handle, 0 to 1, and where the handle is. */
  reach: 0,
  /** 0 closed, 1 open. */
  door: 0,
  handle: new Vector3(),
  /** 0 close to the ground, 1 in space. */
  altitude: 1,
  /** White clouds in front of the camera, 0 to 1. */
  cloud: 0,
  /** Black screen between two places, 0 to 1. */
  veil: 0,
  travel: null
}

export const bike = createBike(START)

/** Uniforms that all custom shaders share. One write per frame updates every material. */
export const shared = {
  uTime: { value: 0 },
  // Pixels that one world unit covers at a distance of one unit. Used to size particles.
  uPixelsPerUnit: { value: 800 },
  /** Nothing in the city moves for visitors who prefer reduced motion. */
  isStill: window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function resetBike(place = START) {
  Object.assign(bike, createBike(place), { ridden: bike.ridden })
}

export function startWalk() {
  if (journey.phase === 'walk') journey.isAutomatic = true
}

export function skipDive() {
  if (journey.phase !== 'dive') return
  journey.travel = () => setWalk(0)
}

/** Fades out, then starts again at the desk or at a stop. */
export function goHome() {
  journey.travel = () => setWalk(0)
}
export function goToStop(name) {
  journey.travel = () => {
    setWalk(1)
    resetBike(STOPS[name])
    journey.phase = 'ride'
  }
}

function setWalk(value) {
  Object.assign(journey, {
    phase: 'walk',
    walk: value,
    walkTarget: value,
    isAutomatic: false,
    push: 0
  })
  resetBike()
}
