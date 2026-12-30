import { Vector3 } from 'three'
import { START, STOPS } from './map'
import { obstacles } from './chase'
import { createBike } from './physics'
import { playBell } from './sound'
import * as map from './map'
import { cityUniforms } from './uniforms'
import { createWeather } from './weather'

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
  /** The automatic walk is fast, after the button to head out. */
  isHurried: false,
  /** Speed that the scroll wheel adds in the next frame. */
  push: 0,
  speed: 0,
  /** A panel or the menu is open. */
  isBlocked: false,
  /** 0 next to the bike, 1 on it. */
  ride: 0,
  /** Camera mode during the bike ride. False is the cockpit view. */
  // A phone held upright is too narrow for the handlebar
  isThirdPerson: window.matchMedia('(pointer: coarse) and (orientation: portrait)').matches,
  isFirstPerson: false,
  /** Turn of the head of the rider to the person in a chat, in radians. Positive is to the left. */
  gaze: 0,
  /** How far the hand is at the door handle, 0 to 1, and where the handle is. */
  reach: 0,
  /** 0 closed, 1 open. */
  door: 0,
  handle: new Vector3(),
  /** Middle of the part of the city that is drawn: the bike, or the way ahead of the camera in the dive. */
  focus: { x: START.x, z: START.z },
  /** 0 close to the ground, 1 in space. */
  altitude: 1,
  /** Counts how often the bell rang. */
  bell: 0,
  /** Counts the restarts. The director empties the crate when it changes. */
  restarts: 0,
  /** Blur of the picture, 0 to 1: at all corners, and behind a dialogue at the bottom right. */
  blur: { corners: 0, dialogue: 0 },
  /** Black screen between two places, 0 to 1. */
  veil: 0,
  travel: null
}

/** False in the house, where the sounds of the street are soft. */
export const isOutside = () => journey.phase === 'ride' || journey.walk > 0.7

export const bike = createBike(START)
export const weather = createWeather()

/** Uniforms that all custom shaders share. One write per frame updates every material. */
export const shared = {
  ...cityUniforms,
  // Pixels that one world unit covers at a distance of one unit. Used to size particles.
  uPixelsPerUnit: { value: 800 },
  /** Nothing in the city moves for visitors who prefer reduced motion. */
  isStill: window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function resetBike(place = START) {
  Object.assign(bike, createBike(place), { ridden: bike.ridden, crank: bike.crank })
}

/** People hear the bell and make place. */
export function ringBell() {
  journey.bell++
  playBell()
}

export function startWalk() {
  if (journey.phase === 'walk') Object.assign(journey, { isAutomatic: true, isHurried: true })
}

/** Fades out, then starts again at the desk or at a stop. */
export function goHome() {
  journey.travel = () => setWalk(0)
}
export const goToStop = name => goToPlace(STOPS[name])

/** Puts the bike at a place { x, z, turn } of the map. */
export function goToPlace(place) {
  journey.travel = () => {
    setWalk(1)
    resetBike(place)
    journey.phase = 'ride'
  }
}

/** Puts the bike back in front of the house. `onArrive` runs behind the black screen. */
export function goToStart(onArrive) {
  journey.travel = () => {
    onArrive()
    setWalk(1)
    journey.phase = 'ride'
  }
}

/** The bike goes back to the house, and the game starts again: the tulips are back in the streets. */
export function resetRide() {
  if (journey.phase === 'ride' && !journey.travel) goToStart(() => journey.restarts++)
}

function setWalk(value) {
  Object.assign(journey, {
    phase: 'walk',
    walk: value,
    walkTarget: value,
    isAutomatic: false,
    isHurried: false,
    push: 0
  })
  resetBike()
}

// Lets a test put the visit in any state. It is not in the production build.
if (import.meta.env.MODE !== 'production')
  window.ride = { journey, bike, weather, shared, resetBike, goToStop, obstacles, map }

/** Above this height the flight shows the globe and the city around the ride, and below it only the ride. */
const HIGH = 88
export const isHigh = camera => journey.phase === 'dive' && camera.position.y > HIGH
