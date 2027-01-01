import {
  getCity,
  hasBodyRoom,
  isFree,
  isOnTrack,
  isPavement,
  isWalkable,
  streetsAt,
  wrap
} from '../ride/map.js'
import { obstacles } from '../ride/chase.js'
import { closeTo, isFreeOf, pushAside, stepTo } from '../ride/solids.js'

/**
 * People and cyclists who move over the streets of the map. Everybody follows the lines of the streets, on the right
 * side. There are only some around the visitor: who is too far away comes back on a closer street.
 */
export const KINDS = {
  walkers: {
    /** Metres to the right of the middle of the street, and least metres to a wall. */
    side: [1, 3.4],
    isOnFoot: true,
    wall: 1.1,
    /** The point on the way that somebody walks to is so far ahead. */
    ahead: 1.8,
    /** Radians per second that the way can turn. */
    agility: 7,
    /** Metres between the middles of two people. */
    space: 0.66,
    // A street without a pavement is only good to cross
    isWanted: part =>
      !part.isRoad &&
      !part.isAlley &&
      (part.length < CROSSING || pavementsOf(part, KINDS.walkers).length > 0),
    isOpen: hasBodyRoom,
    /** Where they go when they can. They only cross the other places. */
    isLiked: isPavement
  },
  cyclists: {
    side: [0.8, 1.5],
    wall: 0.7,
    ahead: 3.4,
    agility: 2.6,
    space: 1.1,
    isWanted: ({ hasCyclists }) => hasCyclists,
    isOpen: isFree,
    isLiked: () => true
  }
}
/** A part of a street that is shorter than this can be a way over a road, in metres. */
const CROSSING = 5
/**
 * Busy places of the real city: the pavement of the Bijenkorf, the Damrak, and the square of the station. The extra
 * people only appear there.
 */
const BUSY = [
  { x: 10, z: 77, radius: 14 },
  { x: 40, z: 79, radius: 14 },
  { x: 70, z: 82, radius: 14 },
  { x: 30, z: 62, radius: 16 },
  { x: 90, z: 67, radius: 16 },
  { x: 150, z: 70, radius: 20 },
  { x: 210, z: 74, radius: 20 },
  { x: 280, z: 80, radius: 20 },
  { x: 350, z: 85, radius: 20 },
  { x: 420, z: 93, radius: 20 },
  { x: 490, z: 98, radius: 20 },
  { x: 600, z: 115, radius: 24 },
  { x: 622, z: 90, radius: 24 },
  { x: 622, z: 145, radius: 24 }
]
/** Nobody is farther from the visitor than this, in metres. */
export const REACH = 88
/** People do not appear closer than this to each other, so no crowd walks in one place. In metres. */
const APART = 2.5
/** Also not where so many others are less than this many metres away. */
const [GROUP, GROUP_REACH] = [7, 8]
/** People do not appear closer than this in the view of the visitor. */
const HIDDEN = 62
/** The visitor moved this far at once: everybody gets a new place. */
const JUMP = 30
/** Metres between the middle of somebody and the bike of the visitor. */
const BIKE_SPACE = 1.15
/** Trams and cars closer than this can be in the way of somebody, in metres. */
const SOLID_REACH = 12
/** Metres between the middle of somebody and the side of a tram or a car. */
const SIDE = 0.7
/** Turns away from the way that somebody tries, the best first. */
const TRIES = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4]
/** Turns of a short step that lets somebody slip along a wall that is not straight along an axis. */
const SLIDES = [0.5, -0.5, 1, -1]
/** Seconds without progress after which somebody gets another place, when nobody sees it. */
const STUCK = 5
/** Seconds that somebody waits for others who stand in the way. Then they pass close to each other. */
const PATIENCE = 1.2
/** Who comes less than this many metres away in so many seconds is trapped, and turns around. */
const PROGRESS = 0.8
const PROGRESS_SECONDS = 2.5
/** Where somebody can go when things close the own side: parts of the way from the own side to the other one. */
const SIDES = [1, 0.7, 0.4, 0.1, -0.2, -0.5, -0.8]
/** Metres to the left and to the right to pass a thing that stands on a pavement. */
const ASIDE = [0.7, -0.7, 1.4, -1.4, 2.1, -2.1]
/** Metres that stay free for the cars on both sides of the middle of their street. */
const CAR_LANE = 2.4
/** On a strip that is smaller than this, in metres, two people who meet go off it. */
const LEAST_STRIP = 1.5

/** Metres to the right of the middle of the street, moved so far that it is not in a wall. */
const keepOff = ({ left, right }, wall, wanted) =>
  left + right > 2 * wall
    ? Math.max(wall - left, Math.min(right - wall, wanted))
    : (right - left) / 2

const pavements = new Map()
/**
 * The strips of a street that people like, as [from, to] in metres to the right of its middle. Nearly the whole length
 * of a strip is free.
 */
function pavementsOf(part, { wall, isOpen, isLiked }) {
  if (pavements.has(part)) return pavements.get(part)
  const { x, z } = getCity().nodes[part.from]
  const steps = Math.ceil(part.length / 1.5)
  const isGood = right => {
    if (part.hasCars && Math.abs(right) < CAR_LANE) return false
    let good = 0
    for (let i = 0; i <= steps; i++) {
      const along = (part.length * i) / steps
      const place = [x + part.dx * along - part.dz * right, z + part.dz * along + part.dx * right]
      if (isOpen(...place) && isLiked(...place)) good++
    }
    return good >= 0.8 * (steps + 1)
  }
  const strips = []
  let last = null
  for (let right = wall - part.left; right <= part.right - wall; right += 0.25) {
    if (!isGood(right)) last = null
    else if (last) last[1] = right
    else strips.push((last = [right, right]))
  }
  /** Behind the rails is the pavement of another line of the street. */
  const isBehindTrack = right =>
    Array.from({ length: Math.ceil(Math.abs(right) / 0.5) }, (_, i) => i * 0.5 * Math.sign(right))
      .map(aside => [
        x + (part.dx * part.length) / 2 - part.dz * aside,
        z + (part.dz * part.length) / 2 + part.dx * aside
      ])
      .some(place => isOnTrack(...place))
  const good = strips.filter(
    ([from, to]) => to - from >= LEAST_STRIP && !isBehindTrack((from + to) / 2)
  )
  pavements.set(part, good)
  return good
}

const gapTo = ([from, to], right) => Math.max(from - right, right - to, 0)

/** Metres to the right of the middle of the street where somebody can walk or ride, the best first. */
function lanesOf({ street, direction, side, x, z }, kind) {
  const { nodes, parts } = getCity()
  const part = parts[street]
  const start = nodes[part.from]
  const now = (z - start.z) * part.dx - (x - start.x) * part.dz
  const { wall, isOnFoot } = kind
  // Where cars drive, people walk along the houses at the wider side
  const wide = part.right > part.left ? part.right : -part.left
  const wanted = part.hasCars && isOnFoot ? wide : side * direction
  const keep = right => keepOff(part, wall, right)
  // In a strip next to the wanted place, both directions keep to their right half, so they do not meet
  const inside = ([from, to]) => {
    if (wanted >= from && wanted <= to) return wanted
    const width = Math.min(to - from, 3)
    const edge = wanted < from ? from : to - width
    return edge + (width / 2) * ((direction > 0 ? 1 : 0) + (side - 1) / 2.4)
  }
  // The pavement where somebody is comes first, so nobody changes to the other one at each corner
  const strips = isOnFoot
    ? [...pavementsOf(part, kind)].sort((a, b) => gapTo(a, now) - gapTo(b, now)).map(inside)
    : []
  const shares = SIDES.map(share => keep((strips[0] ?? wanted) * share))
  if (!strips.length) return shares
  // Around a thing in the way first, not over the street to its other pavement
  const [own, ...others] = strips
  return [own, ...ASIDE.map(aside => keep(own + aside)), ...shares, ...others]
}

/** The line of the street, or the closest place to it that is not in a wall. */
const middleOf = (part, { wall }) => keepOff(part, wall, 0)

/** The point of the way that somebody goes to, `right` metres from the middle of the street. */
function goalOf({ street, direction, at }, right) {
  const { nodes, parts } = getCity()
  const part = parts[street]
  const { x, z } = nodes[part.from]
  const along = direction > 0 ? at : part.length - at
  return [x + part.dx * along - part.dz * right, z + part.dz * along + part.dx * right]
}

/** Half of the width that a straight way needs. So nobody goes between two things that touch at their corners. */
const SLIM = 0.06
/** True when somebody can go straight from a person to a point. */
function isStraight({ x, z }, [toX, toZ], { isOpen }) {
  const length = Math.hypot(toX - x, toZ - z)
  if (!length) return true
  const [dx, dz] = [(toX - x) / length, (toZ - z) / length]
  const steps = Math.ceil(length / 0.12)
  for (let i = 1; i <= steps; i++) {
    const [px, pz] = [x + (dx * length * i) / steps, z + (dz * length * i) / steps]
    if (!isOpen(px + dz * SLIM, pz - dx * SLIM) || !isOpen(px - dz * SLIM, pz + dx * SLIM))
      return false
  }
  return true
}

/** The point of the way that somebody goes to, as close to the best lane as things on the street allow. */
function reachableGoal(person, kind) {
  const goals = lanesOf(person, kind).map(right => goalOf(person, right))
  const isPossible = goal => isStraight(person, goal, kind)
  return (
    goals.find(goal => kind.isLiked(...goal) && isPossible(goal)) ??
    goals.find(isPossible) ??
    goals[0]
  )
}

/** Goes on to the next street. Mostly straight on, sometimes around a corner, and back at the end of a street. */
function turnCorner(person, { isWanted }, random) {
  const { nodes, parts } = getCity()
  const old = parts[person.street]
  const node = person.direction > 0 ? old.to : old.from
  const options = nodes[node].parts
    .filter(number => number !== person.street && isWanted(parts[number]))
    .map(number => {
      const part = parts[number]
      const direction = part.from === node ? 1 : -1
      const straight = (part.dx * old.dx + part.dz * old.dz) * direction * person.direction
      return { number, direction, weight: Math.max(0.02, straight + 0.55) ** 3 }
    })
  person.at -= old.length
  if (!options.length) {
    Object.assign(person, { direction: -person.direction, at: 0 })
    return
  }
  let luck = random.next() * options.reduce((sum, { weight }) => sum + weight, 0)
  const next = options.find(({ weight }) => (luck -= weight) <= 0) ?? options[0]
  Object.assign(person, { street: next.number, direction: next.direction })
}

/** Metres of connected streets that somebody needs, or they turn around all the time. */
const LEAST_WAY = 25
const longWays = new Map()
/** True when a street and the streets that go on from it are long enough for people of this kind. */
function isLong(first, kind) {
  const { nodes, parts } = getCity()
  const known = longWays.get(kind) ?? new Map()
  longWays.set(kind, known)
  if (known.has(first)) return known.get(first)
  const found = new Set([first])
  let length = 0
  for (const part of found) {
    length += part.length
    if (length > LEAST_WAY) break
    for (const node of [part.from, part.to])
      for (const number of nodes[node].parts)
        if (kind.isWanted(parts[number])) found.add(parts[number])
  }
  known.set(first, length > LEAST_WAY)
  return length > LEAST_WAY
}

/** True when somebody more at a place would push others off the pavement. */
function isCrowded(people, x, z) {
  let count = 0
  for (const other of people) {
    const gap = Math.hypot(other.x - x, other.z - z)
    if (gap < APART || (gap < GROUP_REACH && ++count >= GROUP)) return true
  }
  return false
}

/** A place on a street around the visitor for somebody. `isHidden` says that nobody sees it. */
function place(person, people, kind, eye, trams, random, isHidden) {
  const { parts } = getCity()
  const spots =
    person.isExtra &&
    BUSY.filter(spot => Math.hypot(spot.x - eye.x, spot.z - eye.z) < REACH - spot.radius / 2)
  if (spots && !spots.length) return false
  const options = []
  for (let tries = 0; tries < 24 && options.length < 3; tries++) {
    const middle = spots ? random.pick(spots) : { x: eye.x, z: eye.z, radius: REACH * 0.96 }
    const [angle, away] = [random.between(0, Math.PI * 2), middle.radius * Math.sqrt(random.next())]
    const [x, z] = [middle.x + Math.sin(angle) * away, middle.z + Math.cos(angle) * away]
    const [found] = streetsAt(x, z, 14, kind.isWanted)
    if (!found || !isLong(found.part, kind)) continue
    const next = {
      street: parts.indexOf(found.part),
      at: found.at,
      direction: random.chance(0.5) ? 1 : -1,
      side: person.side
    }
    if (next.direction < 0) next.at = found.part.length - found.at
    // From the middle of the street, so nobody starts in a corner behind parked bikes
    const [midX, midZ] = goalOf(next, middleOf(found.part, kind))
    const [px, pz] = reachableGoal({ ...next, x: midX, z: midZ }, kind)
    const far = Math.hypot(px - eye.x, pz - eye.z)
    if (
      far < 5 ||
      far > REACH ||
      !kind.isOpen(px, pz) ||
      !kind.isOpen(midX, midZ) ||
      !kind.isLiked(px, pz) ||
      isCrowded(people, px, pz) ||
      !isFreeOf(px, pz, trams, [0, 1]) ||
      !isHidden(px, pz, far)
    )
      continue
    // People in front of the visitor and close by make a street busy
    const front = (px - eye.x) * Math.sin(eye.turn) + (pz - eye.z) * Math.cos(eye.turn)
    options.push({ ...next, x: px, z: pz, score: front / far - far / 60 })
  }
  if (!options.length) return false
  const {
    street: number,
    at,
    direction,
    x,
    z
  } = options.reduce((a, b) => (b.score > a.score ? b : a))
  const { dx, dz } = parts[number]
  Object.assign(person, {
    ...{ street: number, at, direction, x, z },
    turn: Math.atan2(dx * direction, dz * direction),
    move: person.pace,
    ...{ stuck: 0, waited: 0, watched: 0, from: [x, z], detour: [], knock: null },
    isPlaced: true
  })
  return true
}

/** What somebody needs to go through the streets. An extra person only appears at the busy places. */
export const createWay = (kind, random, pace, isExtra = false) => ({
  isExtra,
  street: 0,
  at: 0,
  direction: 1,
  side: random.between(...KINDS[kind].side),
  pace,
  move: pace,
  turn: 0,
  /** Seconds without progress, and seconds of waiting for others. */
  stuck: 0,
  waited: 0,
  /** Seconds since the last look at the progress, and the place of that time. */
  watched: 0,
  from: [0, 0],
  /** Points of a way out of a corner. */
  detour: [],
  isPlaced: false,
  /** The fall after a hit by a car, see `knock.js`. */
  knock: null,
  x: 1e6,
  z: 1e6
})

/** Squares of people, to find the ones who are close. */
function createSquares(lists) {
  const squares = new Map()
  const keyOf = (x, z) => Math.floor(x / 4) * 100003 + Math.floor(z / 4)
  for (const list of lists)
    for (const thing of list) {
      if (Math.abs(thing.x) > 1e5) continue
      const key = keyOf(thing.x, thing.z)
      if (squares.has(key)) squares.get(key).push(thing)
      else squares.set(key, [thing])
    }
  return (x, z) =>
    [-4, 0, 4].flatMap(dx => [-4, 0, 4].flatMap(dz => squares.get(keyOf(x + dx, z + dz)) ?? []))
}

/** True when somebody would hit another person, the bike or a tram within a short time. */
function isBlocked(person, turn, { space }, near, eye, trams) {
  const [dx, dz] = [Math.sin(turn) * person.move, Math.cos(turn) * person.move]
  for (const time of [0.3, 0.8]) {
    const [x, z] = [person.x + dx * time, person.z + dz * time]
    const isClose = (thing, gap, speed = thing.move ?? 0) => {
      const [tx, tz] = [
        thing.x + Math.sin(thing.turn ?? 0) * speed * time,
        thing.z + Math.cos(thing.turn ?? 0) * speed * time
      ]
      const next = Math.hypot(tx - x, tz - z)
      // Two who are already too close can go apart
      return next < gap && next < Math.hypot(thing.x - person.x, thing.z - person.z)
    }
    if (near.some(other => other !== person && isClose(other, Math.max(space, other.space ?? 0))))
      return true
    if (isClose({ x: eye.x, z: eye.z, turn: eye.turn }, BIKE_SPACE, eye.speed)) return true
    if (trams.some(tram => isClose(tram, tram.radius + SIDE))) return true
  }
  return false
}

/**
 * Moves all `people` of one kind. `eye` is the visitor: { x, z, turn, speed, isVisible(x, z) }. `others` are lists of
 * people who do not get out of the way, and `trams` the circles of trams and cars. Somebody with `flight` above 0 runs to `escape`.
 */
export function moveCrowd(name, people, eye, others, trams, random, step) {
  const kind = KINDS[name]
  const last = people.eye ?? { x: 1e6, z: 1e6 }
  const isNew = Math.hypot(eye.x - last.x, eye.z - last.z) > JUMP
  people.eye = { x: eye.x, z: eye.z }
  if (isNew) for (const person of people) person.isPlaced = false
  const isHidden = (x, z, far) => isNew || far > HIDDEN || !eye.isVisible(x, z)
  for (const person of people) {
    const far = Math.hypot(person.x - eye.x, person.z - eye.z)
    const isLost = person.stuck > STUCK && (far > HIDDEN || !eye.isVisible(person.x, person.z))
    if (person.isPlaced && far < REACH + 4 && !isLost) continue
    if (!place(person, people, kind, eye, trams, random, isHidden))
      Object.assign(person, { x: 1e6, z: 1e6, isPlaced: false, knock: null })
  }
  if (!step) return
  const nearOf = createSquares([people, ...others])
  const closeTrams = trams.filter(tram => Math.hypot(tram.x - eye.x, tram.z - eye.z) < REACH + 10)
  for (const person of people) {
    // Who fell moves in `knock.js`
    if (!person.isPlaced || person.knock) continue
    const near = nearOf(person.x, person.z)
    const solids = closeTo(person, closeTrams, SOLID_REACH)
    if (person.flight > 0) {
      run(person, near, solids, eye, step)
      pushAside(person, solids, isWalkable, step)
      continue
    }
    let goal = detourGoal(person, kind) ?? reachableGoal(person, kind)
    for (let i = 0; i < 12 && !person.detour.length; i++) {
      if (Math.hypot(goal[0] - person.x, goal[1] - person.z) > kind.ahead) break
      person.at += 0.35
      if (person.at > getCity().parts[person.street].length) turnCorner(person, kind, random)
      goal = reachableGoal(person, kind)
    }
    const wanted = Math.atan2(goal[0] - person.x, goal[1] - person.z)
    const reach = 0.35 + person.pace * 0.25
    const canStand = turn =>
      [0.5, 1].every(share =>
        kind.isOpen(
          person.x + Math.sin(turn) * reach * share,
          person.z + Math.cos(turn) * reach * share
        )
      )
    // A detour goes through places that are too narrow to look for another way
    const ways = person.detour.length ? [wanted] : TRIES.map(turn => wanted + turn).filter(canStand)
    const others = person.waited > PATIENCE ? [] : near
    const open = ways.find(turn => !isBlocked(person, turn, kind, others, eye, solids))
    const free = open ?? ways[0]
    // Waits when there is no way, or turns around at a wall
    const pace = open === undefined ? 0 : person.pace * (person.limit ?? 1)
    person.move += (pace - person.move) * Math.min(1, 5 * step)
    const change = wrap((free ?? wanted + Math.PI) - person.turn)
    const most = kind.agility * step
    person.turn = wrap(person.turn + Math.max(-most, Math.min(most, change)))
    // Nobody walks fast to the side of the own body
    const length = person.move * Math.max(0.15, Math.cos(change)) * step
    const [dx, dz] = [Math.sin(person.turn) * length, Math.cos(person.turn) * length]
    // At the corner of a thing the person slides along it, or the next small step would never be possible
    const isInside = !kind.isOpen(person.x, person.z)
    const move = [
      [dx, dz],
      [dx, 0],
      [0, dz],
      ...SLIDES.map(turn => {
        const heading = person.turn + turn
        return [Math.sin(heading) * length * 0.7, Math.cos(heading) * length * 0.7]
      })
    ].find(([mx, mz]) => {
      const [x, z] = [person.x + mx, person.z + mz]
      // Who stands too close to a wall can leave it, but not go through it
      return (
        kind.isOpen(x, z) || (isInside && (isWalkable(x, z) || !isWalkable(person.x, person.z)))
      )
    }) ?? [0, 0]
    person.x += move[0]
    person.z += move[1]
    person.length = Math.hypot(...move)
    makeSpace(person, near, kind, step)
    pushAside(person, solids, isWalkable, step)
    person.waited =
      open === undefined ? person.waited + step : Math.max(0, person.waited - step / 2)
    watchProgress(person, kind, step)
  }
}

/** Metres between the points of a detour, and how many of them it looks around on each side. */
const DETOUR_STEP = 0.4
const DETOUR_REACH = 22
/** The shortest way out of a corner to the middle of the street, as points on the free ground. Empty when there is none. */
function findDetour(person, kind) {
  const lanes = lanesOf(person, kind)
  const middle = middleOf(getCity().parts[person.street], kind)
  const targets = [middle, ...lanes.slice(0, 7)].map(right => goalOf(person, right))
  const size = DETOUR_REACH * 2 + 1
  const pointOf = cell => [
    person.x + ((cell % size) - DETOUR_REACH) * DETOUR_STEP,
    person.z + (Math.floor(cell / size) - DETOUR_REACH) * DETOUR_STEP
  ]
  const start = DETOUR_REACH * size + DETOUR_REACH
  const before = new Map([[start, null]])
  const cells = [start]
  // The list grows while the loop goes through it
  for (const cell of cells) {
    const [x, z] = pointOf(cell)
    if (cell !== start && targets.some(target => Math.hypot(target[0] - x, target[1] - z) < 0.6)) {
      const way = []
      for (let at = cell; at !== start; at = before.get(at)) way.unshift(pointOf(at))
      return way
    }
    const column = cell % size
    for (const [next, isInside] of [
      [cell - 1, column > 0],
      [cell + 1, column < size - 1],
      [cell - size, cell >= size],
      [cell + size, cell < size * (size - 1)]
    ])
      if (isInside && !before.has(next) && isStraight({ x, z }, pointOf(next), kind)) {
        before.set(next, cell)
        cells.push(next)
      }
  }
  return []
}

/** The farthest point of the detour that somebody can go to now, or null without a detour. */
function detourGoal(person, kind) {
  const { detour } = person
  const isThere = ([x, z]) => Math.hypot(x - person.x, z - person.z) < DETOUR_STEP
  if (detour.length && isThere(detour[detour.length - 1])) person.detour = []
  if (!person.detour.length) return null
  const seen = detour.map(point => isStraight(person, point, kind)).lastIndexOf(true)
  if (seen < 0) person.detour = []
  return detour[seen] ?? null
}

/** Finds who goes back and forth in one place, or stands. They take a detour, or the other direction of the street. */
function watchProgress(person, kind, step) {
  person.watched += step
  if (person.watched < PROGRESS_SECONDS) return
  const isTrapped = Math.hypot(person.x - person.from[0], person.z - person.from[1]) < PROGRESS
  person.stuck = isTrapped ? person.stuck + person.watched : 0
  if (isTrapped) person.detour = findDetour(person, kind)
  if (isTrapped && !person.detour.length) {
    person.direction *= -1
    person.at = getCity().parts[person.street].length - person.at
  }
  Object.assign(person, { watched: 0, from: [person.x, person.z] })
}

/** Two people who came too close go a little apart. */
function makeSpace(person, near, { space, isOpen }, step) {
  let [x, z] = [person.x, person.z]
  for (const other of near) {
    const [dx, dz] = [person.x - other.x, person.z - other.z]
    const gap = Math.hypot(dx, dz)
    // `room` is what somebody needs who does not go around the others
    const wanted = other.room ?? space
    if (other === person || gap >= wanted || gap < 1e-4) continue
    // The closer, the harder: people who walk into each other part within a few frames, and do not stay inside
    const deep = (wanted - gap) / wanted
    const push = Math.min((wanted - gap) / gap, 1) * (1.4 + 7 * deep * deep) * step
    x += dx * push
    z += dz * push
  }
  if (isOpen(x, z)) Object.assign(person, { x, z })
}

/** The bike of the visitor, for somebody who runs. */
const BIKE = { radius: 0.35 }
/** Metres per second of somebody who runs from the bike. */
export const RUN_SPEED = 3.7
/** Runs to the place `escape`, around everything in the way, and then the way goes on from there. */
function run(person, near, solids, bike, step) {
  person.flight -= step
  const { x, z } = person
  const things = [
    ...solids,
    ...closeTo(person, obstacles.fixed, 3),
    { ...BIKE, x: bike.x, z: bike.z }
  ]
  const ways = { isOpen: hasBodyRoom, solids: things, people: near }
  person.length = stepTo(person, person.escape, RUN_SPEED * step, ways)
  person.move = person.length ? RUN_SPEED : 0
  if (person.length) person.turn = Math.atan2(person.x - x, person.z - z)
}
