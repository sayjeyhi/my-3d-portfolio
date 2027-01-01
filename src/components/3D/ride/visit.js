import { hasBodyRoom, heightAt, START, wrap } from './map.js'
import { obstacles } from './chase.js'
import { sampleWalk } from './walk.js'
import { closestParked, parking, traffic } from './parking.js'
import { startSpot } from './drive.js'

/**
 * The visit of a stranger at the office: the visitor walks in front of the house, goes in through the door, talks to
 * Jafar, and goes out again. This file has the places, the movement and the stages. The screen and the voices are in
 * the director and in `visit/conversation.js`.
 *
 * Stages: 'street' the visitor walks free, 'enter' the walk through the door, 'talk' the talk, 'leave' the walk out.
 */

/** Index in `FIGURES` of the person that the visitor is. */
export const HERO_FIGURE = 4
/** The visitor starts in front of the office, and looks at the door. */
export const SPAWN = { x: 1.3, z: 3.4, heading: Math.PI }
/** The camera behind the visitor: metres behind, height, and the height of the point that it looks at. */
export const CAMERA = { distance: 3.1, height: 1.9, look: 1.5 }
export const HERO_CAMERA = [SPAWN.x, CAMERA.height, SPAWN.z + CAMERA.distance]
export const HERO_LOOK = [SPAWN.x, CAMERA.look, SPAWN.z]
/** Height of the floor in the office. */
export const FLOOR = 0.12

/** The place in front of the door, and the largest distance at which the label of the door shows. */
export const DOOR_AT = { x: 1.52, z: 0.6 }
const NEAR_DOOR = 1.9
/** The label hangs at the handle of the door, on the street side. */
export const DOOR_LABEL = [1.2, 1.3, 0.1]
const NEAR_BIKE = 1.6
/** Largest distance from the middle of a parked car at which the visitor can get in. */
const NEAR_CAR = 3
/** Largest distance from a cyclist at which the visitor can take the bike. */
const NEAR_CYCLIST = 2.2
/** Height of the label above the parked bike. */
export const BIKE_LABEL_HEIGHT = 1.25
/** The bike on its stand is in the way. */
const BIKE_RADIUS = 0.55
/** Distance from the bike at which the visitor stands after getting off. */
const BESIDE = 1.1

/**
 * Where the visitor and Jafar stand for the talk. Jafar walks the way from the desk to this point of the walk, and
 * stops in front of the visitor. The camera goes in through the door at `door`, turns left along the front wall to
 * `eye`, and shows both from the side. On a tall screen it goes farther, where the two are closer together in the
 * picture. `side` is the half width of the picture at a distance of 1, so that both fit in it.
 */
export const TALK = {
  hero: [0.2, -2.15],
  jafar: 0.22,
  door: [1.5, 1.65, -0.6],
  wide: { eye: [-0.4, 1.55, -0.42], look: [-0.25, 1.3, -2.9], side: 0.8 },
  tall: { eye: [-1, 1.55, -0.42], look: [-0.22, 1.25, -2.6], side: 0.5 },
  fov: 56
}
/** Seconds of the camera from the street to its place in the office, and back. */
const SHOT_SECONDS = { in: 1.8, out: 1.2 }
/** The visitor is this far in the room when the camera follows. */
const CAMERA_FOLLOWS = -0.9
/** Progress of the walk of Jafar for each second. */
const JAFAR_PACE = 0.075
/** Walk through the door, in metres per second. */
const DOOR_PACE = 1.45

export const WALK_SPEED = 3
export const RUN_SPEED = 7
const ACCELERATION = 9
/** Distance from the middle of the visitor to an obstacle. */
const BODY = 0.28

/** The visitor is a person of the crowd: `People` draws it with the same fields. */
export const hero = {
  figure: HERO_FIGURE,
  tint: [1, 1, 1],
  size: 1,
  part: 0,
  look: 0,
  mouth: [0, 0],
  facing: null,
  before: [0, 0, 0],
  rest: 0,
  ground: null,
  x: SPAWN.x,
  y: 0,
  z: SPAWN.z,
  heading: SPAWN.heading,
  speed: 0,
  /** Metres that the visitor moved in the last frame. */
  moved: 0,
  /** The clip that it should play now. */
  want: 'listen',
  clip: 'listen',
  inside: false
}

/** Jafar as somebody who speaks: the place for the voice, and the mouth. */
export const jafar = { x: -1.75, z: -3.3, mouth: [0, 0], isSpeaking: false }

export const visit = {
  stage: 'street',
  /** Where the bike stands. `resetBike` in `journey.js` writes it. */
  parked: { x: START.x, z: START.z },
  /** 0 closed, 1 open. */
  door: 0,
  /** Progress of Jafar on the walk from the desk, 0 to 1, and where he goes. */
  jafar: 0,
  jafarGoal: 0,
  /** Direction of the view of the camera in the street. */
  yaw: SPAWN.heading,
  /** 0 is the camera behind the visitor in the street, 1 is the camera of the talk. */
  shot: 0,
  path: [],
  /** The last direction of a free walk. */
  direction: null,
  /** Who speaks now: 'jafar', 'me', or null. */
  speaker: null,
  /** Seconds of talk and of the stage. */
  time: 0,
  /** Where the label is on the screen, in pixels, and what it says. `kind` is 'door', 'bike' or null. */
  label: { kind: null, x: 0, y: 0, isOnScreen: false },
  /** What the label is at: the bike or the car that the visitor can take, as a place of the street. `slot` is -1 for the own bike. */
  at: { x: 0, z: 0, slot: -1, who: null },
  /** The answer that the visitor picked: its place in the list, or null. The director reads it and clears it. */
  pick: null,
  /** The group of the avatar of Jafar, and so of the rider on the bike: `People` draws the visitor in its place. */
  rider: null,
  /** The director sets these. They run when the stage changes. */
  onEnter: () => {},
  onTalk: () => {},
  onStreet: () => {}
}

/** Puts everything back for a new visit, for example after the bike ride. */
export function resetVisit(place = SPAWN) {
  Object.assign(visit, {
    stage: 'street',
    door: 0,
    jafar: 0,
    jafarGoal: 0,
    shot: 0,
    path: [],
    direction: null,
    speaker: null,
    time: 0
  })
  visit.yaw = place.heading
  Object.assign(hero, {
    x: place.x,
    z: place.z,
    y: heightAt(place.x, place.z),
    heading: place.heading,
    speed: 0,
    moved: 0,
    inside: false,
    mouth: [0, 0]
  })
  jafar.mouth = [0, 0]
}

/** The thing that the visitor can use: 'door', 'bike', 'car' or null. `visit.at` says where the bike or the car is. */
export function nearTarget() {
  if (visit.stage !== 'street') return null
  if (Math.hypot(hero.x - DOOR_AT.x, hero.z - DOOR_AT.z) < NEAR_DOOR) return 'door'
  const candidates = [['bike', visit.parked.x, visit.parked.z, -1, NEAR_BIKE, null]]
  for (const [kind, list, reach] of [
    ['bike', 'bikes', NEAR_BIKE],
    ['car', 'cars', NEAR_CAR]
  ]) {
    const slot = closestParked(list, hero.x, hero.z, reach)
    const [px, pz, turn] = parking[list][slot] ?? []
    // A car that has no place to start on the street cannot be driven
    if (slot >= 0 && (list === 'bikes' || startSpot(px, pz, turn)))
      candidates.push([kind, parking[list][slot][0], parking[list][slot][1], slot, reach, null])
  }
  // Bikes and cars that somebody uses: slot -2, and `who` is the cyclist or the car
  for (const person of traffic.cyclists)
    if (person.isPlaced) candidates.push(['bike', person.x, person.z, -2, NEAR_CYCLIST, person])
  // A car on the street needs no `startSpot`: it starts where it is
  for (const car of traffic.cars)
    if (!car.isTaken) candidates.push(['car', car.x, car.z, -2, NEAR_CAR, car])
  let best = null
  for (const [kind, x, z, slot, reach, who] of candidates) {
    const gap = Math.hypot(hero.x - x, hero.z - z)
    if (gap < reach && (!best || gap < best.gap)) best = { kind, x, z, slot, who, gap }
  }
  if (!best) return null
  Object.assign(visit.at, { x: best.x, z: best.z, slot: best.slot, who: best.who })
  return best.kind
}

/** The visitor goes in. Returns false when it is not possible now. */
export function enterOffice() {
  if (nearTarget() !== 'door') return false
  Object.assign(visit, {
    stage: 'enter',
    time: 0,
    path: [[DOOR_AT.x, DOOR_AT.z], [DOOR_AT.x, -0.35], [1.42, -1], TALK.hero],
    direction: null,
    jafarGoal: 0
  })
  visit.onEnter()
  return true
}

/** The visitor goes out. */
export function leaveOffice() {
  if (visit.stage !== 'talk' && visit.stage !== 'enter') return false
  Object.assign(visit, {
    stage: 'leave',
    time: 0,
    path: [
      [1.42, -1],
      [DOOR_AT.x, -0.3],
      [DOOR_AT.x, 0.9],
      [DOOR_AT.x, 1.9]
    ],
    // The camera looks at the front of the house from the street, as at the start
    yaw: Math.PI,
    direction: null,
    speaker: null
  })
  return true
}

const wrapTo = (from, to, share) => from + wrap(to - from) * share

/** Moves the visitor along the path. Returns true at the end. */
function walkPath(step) {
  const [goal] = visit.path
  if (!goal) return true
  const [dx, dz] = [goal[0] - hero.x, goal[1] - hero.z]
  const left = Math.hypot(dx, dz)
  const move = Math.min(left, DOOR_PACE * step)
  hero.speed = DOOR_PACE
  hero.moved = move
  if (left > 0.001) {
    hero.x += (dx / left) * move
    hero.z += (dz / left) * move
    hero.heading = wrapTo(hero.heading, Math.atan2(dx, dz), 1 - Math.exp(-9 * step))
  }
  if (left - move < 0.02) visit.path.shift()
  if (visit.path.length > 0) return false
  hero.speed = 0
  hero.moved = 0
  return true
}

/** The visitor can stand here. */
function isClear(x, z) {
  if (!hasBodyRoom(x, z)) return false
  const gap = Math.hypot(x - visit.parked.x, z - visit.parked.z)
  const isInBike = visit.stage === 'street' && gap < BIKE_RADIUS + BODY
  return (
    !isInBike &&
    obstacles.fixed.every(({ x: ox, z: oz, radius }) => Math.hypot(x - ox, z - oz) > radius + BODY)
  )
}

/** A clear place next to the parked bike, with the view along the bike. The left side is first. Null when all is full. */
export function placeBeside(heading, origin = visit.parked, distance = BESIDE) {
  for (const turn of [1, -1, 1.5, -1.5, 0.5, -0.5, 2, 0]) {
    const angle = heading + (turn * Math.PI) / 2
    const x = origin.x + Math.sin(angle) * distance
    const z = origin.z + Math.cos(angle) * distance
    if (isClear(x, z)) return { x, z, heading }
  }
  return null
}

/** Free walk. `input` is { forward, right, run } from -1 to 1, and the move is in the direction of the camera, `visit.yaw`. */
function walkFree(step, { forward, right, run }) {
  const length = Math.hypot(forward, right)
  const want = length > 0.05 ? (run ? RUN_SPEED : WALK_SPEED) * Math.min(1, length) : 0
  hero.speed += (want - hero.speed) * (1 - Math.exp(-ACCELERATION * step))
  if (hero.speed < 0.02) hero.speed = 0
  hero.moved = 0
  if (length <= 0.05 && hero.speed === 0) return
  const [sin, cos] = [Math.sin(visit.yaw), Math.cos(visit.yaw)]
  // `right` is to the right of the view: looking at -z, right is +x
  let [dx, dz] = [sin * forward - cos * right, cos * forward + sin * right]
  const size = Math.hypot(dx, dz)
  if (size > 0.01) {
    ;[dx, dz] = [dx / size, dz / size]
    visit.direction = [dx, dz]
    hero.heading = wrapTo(hero.heading, Math.atan2(dx, dz), 1 - Math.exp(-10 * step))
  }
  const [ux, uz] = visit.direction ?? [0, 0]
  const move = hero.speed * step
  const [x, z] = [hero.x + ux * move, hero.z + uz * move]
  // Along a wall the visitor slides
  const next = [
    [x, z],
    [x, hero.z],
    [hero.x, z]
  ].find(([nx, nz]) => isClear(nx, nz))
  if (next) {
    hero.moved = Math.hypot(next[0] - hero.x, next[1] - hero.z)
    ;[hero.x, hero.z] = next
  } else hero.speed = 0
  hero.y = heightAt(hero.x, hero.z)
}

/** Turns the camera behind the visitor while it walks, faster while it runs, but not when it walks toward the camera. */
export function followYaw(step, { forward, right }, isDragging) {
  if (isDragging || hero.speed < 0.3) return
  const length = Math.hypot(forward, right)
  // Backwards is toward the camera: the camera stays
  if (length < 0.05 || forward < -0.3 * length) return
  visit.yaw = wrapTo(
    visit.yaw,
    hero.heading,
    1 - Math.exp(-2.6 * step * Math.min(2, hero.speed / 1.5))
  )
}

/** The place of Jafar on the walk from the desk. */
export const jafarAt = progress => sampleWalk('position', progress)

/** The direction that Jafar looks in: to the visitor, as soon as he is on the way, and on the way back to the desk. */
export function jafarHeading(progress) {
  const [x, , z] = jafarAt(progress)
  const [trackTurn] = sampleWalk('turn', progress)
  if (progress < 0.09) return trackTurn
  if (visit.jafarGoal < progress) {
    const [ax, , az] = jafarAt(Math.max(0, progress - 0.01))
    return Math.atan2(ax - x, az - z)
  }
  const toHero = Math.atan2(hero.x - x, hero.z - z)
  // He turns to the visitor on the last part of his way
  const share = Math.min(1, Math.max(0, (progress - 0.4 * TALK.jafar) / (0.47 * TALK.jafar)))
  return wrapTo(trackTurn, toHero, share * share * (3 - 2 * share))
}

/** The visitor turns to Jafar, also while he is on his way. */
function faceJafar(step) {
  const [x, , z] = jafarAt(visit.jafar)
  hero.heading = wrapTo(hero.heading, Math.atan2(x - hero.x, z - hero.z), 1 - Math.exp(-6 * step))
}

const near = (value, goal) => Math.abs(value - goal) < 0.004

/** One frame of the visit. `input` is { forward, right, run }. */
export function updateVisit(step, input) {
  visit.time += step
  const { stage } = visit
  hero.moved = 0
  let doorWanted = 0

  if (stage === 'street') {
    walkFree(step, input)
    visit.jafarGoal = 0
  } else if (stage === 'enter') {
    const isDone = walkPath(step)
    // The camera comes in behind the visitor, through the same door
    doorWanted = hero.z < 1.7 && visit.shot < 0.7 ? 1 : 0
    visit.yaw = wrapTo(visit.yaw, Math.PI, 1 - Math.exp(-4 * step))
    visit.jafarGoal = hero.z < 0.4 ? TALK.jafar : 0
    if (isDone) faceJafar(step)
    if (isDone && near(visit.jafar, TALK.jafar)) {
      visit.stage = 'talk'
      visit.time = 0
      hero.speed = 0
      visit.onTalk()
    }
  } else if (stage === 'talk') {
    hero.speed = 0
    visit.jafarGoal = TALK.jafar
    faceJafar(step)
  } else if (stage === 'leave') {
    // The camera goes out first, or it would go through the visitor
    const isDone = visit.shot < 0.5 && walkPath(step)
    doorWanted = hero.z < 0.9 ? 1 : 0
    visit.jafarGoal = hero.z > -1.2 ? 0 : TALK.jafar
    if (isDone && near(visit.jafar, 0)) {
      visit.stage = 'street'
      visit.time = 0
      visit.onStreet()
    }
  }
  hero.inside = hero.z < -0.25
  if (hero.inside) hero.y = FLOOR
  else if (visit.stage !== 'street') hero.y = heightAt(hero.x, hero.z)

  visit.door += (doorWanted - visit.door) * (1 - Math.exp(-4.5 * step))
  if (Math.abs(visit.door - doorWanted) < 0.003) visit.door = doorWanted
  // Jafar walks to the visitor, and back
  const move = JAFAR_PACE * step
  visit.jafar += Math.max(-move, Math.min(move, visit.jafarGoal - visit.jafar))
  if (near(visit.jafar, visit.jafarGoal) && Math.abs(visit.jafar - visit.jafarGoal) < move)
    visit.jafar = visit.jafarGoal
  const [x, , z] = jafarAt(visit.jafar)
  Object.assign(jafar, { x, z })
  const isIndoors = stage === 'talk' || (stage === 'enter' && hero.z < CAMERA_FOLLOWS)
  const change = isIndoors ? step / SHOT_SECONDS.in : -step / SHOT_SECONDS.out
  visit.shot = Math.min(1, Math.max(0, visit.shot + change))
}
