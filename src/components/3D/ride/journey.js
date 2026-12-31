import { Vector3 } from 'three'
import { START, STOPS } from './map'
import { obstacles } from './chase'
import { createBike } from './physics'
import { playBell } from './sound'
import * as map from './map'
import { cityUniforms } from './uniforms'
import { settings } from './settings'
import { createWeather } from './weather'
import { hero, nearTarget, placeBeside, resetVisit, visit } from './visit'
import { CAR_BESIDE, drive, MIX, startSpot } from './drive'
import { moveParked, parking } from './parking'
import { reportTheft } from './theft'

/**
 * State of the visit. The director writes it once per frame, all other parts read it.
 * Phases: 'dive' from the globe to the street in front of the office, 'street' the visitor walks there, 'visit' the
 * visitor is in the office, 'walk' from the desk to the bike (the view of Jafar, from the menu), 'ride' through the city.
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
  /** Blur of the picture, 0 to 1: at all corners, behind a dialogue at the bottom right, and at the edges in fast riding. */
  blur: { corners: 0, dialogue: 0, speed: 0 },
  /** Black screen between two places, 0 to 1. */
  veil: 0,
  travel: null
}

/** False in the house, where the sounds of the street are soft. */
export const isOutside = () => {
  if (journey.phase === 'visit') return hero.z > -0.25
  if (journey.phase === 'street') return true
  return journey.phase === 'ride' || journey.walk > 0.7
}

export const bike = createBike(START)

/** Where the visitor is, on foot or on the bike. `view` is the direction that is up on the small map. */
export const whereabouts = () => {
  const isOnFoot = journey.phase === 'street'
  const { x, z, heading } = isOnFoot ? hero : bike
  return { x, z, heading, view: isOnFoot ? visit.yaw : heading, isOnFoot }
}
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
  visit.parked = { x: bike.x, z: bike.z }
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

/** Where the bike is now, as a place of the map. */
const bikePlace = () => ({ x: bike.x, z: bike.z, turn: bike.heading })

/** The visitor gets off the bike, which stays where it is, and stands next to it. */
export function leaveBike() {
  if (journey.phase !== 'ride' || journey.travel) return
  journey.travel = () => {
    const place = bikePlace()
    const { slot, size, bike: own } = drive
    const wasDriving = drive.isOn
    setWalk(0)
    resetBike(wasDriving ? own : place)
    const beside = wasDriving ? placeBeside(place.turn, place, CAR_BESIDE) : placeBeside(place.turn)
    if (beside) {
      resetVisit(beside)
      journey.phase = 'street'
    } else {
      // No room to stand: the ride goes on
      setWalk(1)
      if (wasDriving) seatInCar(slot, place, size, own)
      else resetBike(place)
      journey.phase = 'ride'
    }
  }
}

/** The visitor takes the bike that stands in front of them: the own one, or one that is parked on the street. */
export function rideBike() {
  if (journey.phase !== 'street' || journey.travel) return
  const isNear = nearTarget() === 'bike'
  const { slot } = visit.at
  if (!isNear || slot < 0) return goToPlace(bikePlace())
  const { x: ownerX, z: ownerZ } = visit.at
  // The own bike takes the place of the other bike, so the street keeps as many bikes as before
  const [x, z, turn] = moveParked('bikes', slot, [
    ...[visit.parked.x, visit.parked.z, bike.heading],
    ...parking.bikes[slot].slice(3)
  ])
  goToPlace({ x, z, turn })
  runAlso(() => reportTheft('bike', ownerX, ownerZ))
}

/** `after` runs behind the black screen, when the move to the bike or the car is done. */
function runAlso(after) {
  const travel = journey.travel
  journey.travel = () => {
    travel()
    after()
  }
}

/** The visitor gets into the parked car in front of them, and drives it. */
export function driveCar() {
  if (journey.phase !== 'street' || journey.travel || nearTarget() !== 'car') return
  const { slot } = visit.at
  const [px, pz, heading, size = 1] = parking.cars[slot]
  const { x, z, turn } = startSpot(px, pz, heading)
  journey.travel = () => {
    const own = { x: bike.x, z: bike.z, turn: bike.heading }
    setWalk(1)
    seatInCar(slot, { x, z, turn }, size, own)
    reportTheft('car', px, pz)
  }
}

/** The visitor sits in the car of the parked `slot`, at the place. The own bike waits at `own`. */
function seatInCar(slot, place, size, own) {
  moveParked('cars', slot, null)
  resetBike(place)
  Object.assign(drive, { isOn: true, slot, size, kind: MIX[slot % MIX.length], bike: own })
  journey.phase = 'ride'
}

/** The car stays where it is. */
function releaseCar() {
  if (!drive.isOn) return
  moveParked('cars', drive.slot, [bike.x, bike.z, bike.heading, drive.size])
  drive.isOn = false
}

/** The bike goes back to the house, and the game starts again: the tulips are back in the streets. */
export function resetRide() {
  if (journey.phase === 'ride' && !journey.travel) goToStart(() => journey.restarts++)
}

function setWalk(value) {
  releaseCar()
  resetVisit()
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
  window.ride = {
    journey,
    bike,
    weather,
    shared,
    settings,
    resetBike,
    goToStop,
    obstacles,
    map,
    hero,
    visit
  }

/** Above this height the flight shows the globe and the city around the ride, and below it only the ride. */
const HIGH = 88
export const isHigh = camera => journey.phase === 'dive' && camera.position.y > HIGH
