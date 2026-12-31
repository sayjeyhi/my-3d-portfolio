import { isOpen, isWalkable, wrap } from '../ride/map.js'
import { createRandom } from './random.js'

/** How the pigeons live: they walk, pick, look around, and fly a round when the bike comes. No three.js in here. */
const PER_FLOCK = 9
/** Metres from the middle of the flock that a bird walks to. */
const FLOCK = 2.6
/** They fly up when the bike is this close, in metres, and come down only when it is farther than `CALM`. */
const FEAR = 5.5
const CALM = 10
/** A walker scares them from less far away. */
const FOOT_FEAR = 2.8
/** A bird fears a bike above this speed, in metres per second. */
const LEAST_SPEED = 0.6
const WALK_SPEED = 0.34
/** Metres between two birds. */
const SPACE = 0.36
/** The round in the air: its radius and height in metres, and the metres per second. */
const [ROUND, HEIGHT, FLY_SPEED] = [11, 19, 10]
/** Part of the round in which a bird goes up, and in which it comes down again. */
const [UP, DOWN] = [0.24, 0.36]
const TINTS = ['#ffffff', '#ffffff', '#d5dae0', '#a9afb8', '#e9d6c4', '#8d939c']

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const smooth = value => {
  const t = clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}

/** Birds for the flocks, as [x, z] of the middle. */
export function createPigeons(flocks) {
  const random = createRandom(29)
  return flocks.flatMap(([middleX, middleZ]) =>
    Array.from({ length: PER_FLOCK }, () => {
      const bird = {
        middle: [middleX, middleZ],
        random,
        size: random.between(0.92, 1.1),
        tint: random.pick(TINTS),
        turn: random.between(-3, 3),
        /** Turn that the bird wants, and where it walks to. */
        goal: null,
        doing: 'look',
        /** Seconds left of what the bird does now. */
        left: random.between(0, 3),
        time: random.between(0, 30),
        height: 0,
        /** How far the bird bends to the ground, 0 to 1. */
        bend: 0,
        ...{ climb: 0, lean: 0, beat: 0 },
        isFlying: false,
        /** Part of the round that is done, and the side of its middle: 1 or -1. */
        round: 0,
        side: 1
      }
      const [x, z] = freeSpot(bird) ?? bird.middle
      return Object.assign(bird, { x, z, home: [x, z] })
    })
  )
}

function freeSpot({ middle, random }) {
  for (let i = 0; i < 8; i++) {
    const [x, z] = middle.map(value => value + random.between(-FLOCK, FLOCK))
    if (isWalkable(x, z)) return [x, z]
  }
  return null
}

/** The place in the round, for a part from 0 to 1. It starts and ends at `home` in the direction `way`. */
function placeInRound({ home, way, side }, part) {
  const angle = part * Math.PI * 2
  const [ahead, aside] = [Math.sin(angle) * ROUND, (1 - Math.cos(angle)) * ROUND * side]
  return [
    home[0] + Math.sin(way) * ahead + Math.cos(way) * aside,
    home[1] + Math.cos(way) * ahead - Math.sin(way) * aside
  ]
}

const heightInRound = part => HEIGHT * smooth(part / UP) * smooth((1 - part) / DOWN)

/** Flies up, away from the bike, on the side where no house is in the way. */
function flyUp(bird, bike) {
  const away = Math.atan2(bird.x - bike.x, bird.z - bike.z)
  Object.assign(bird, { home: [bird.x, bird.z], round: 0, isFlying: true, height: 0 })
  let most = -1
  for (const change of [0, 0.5, -0.5, 1, -1, 1.5, -1.5])
    for (const side of [1, -1]) {
      const way = away + change + bird.random.between(-0.2, 0.2)
      // The parts of the round where the bird is lower than the houses
      const free = [0.03, 0.07, 0.11, 0.15, 0.82, 0.87, 0.91, 0.95, 0.98].filter(part =>
        isOpen(...placeInRound({ home: bird.home, way, side }, part))
      ).length
      if (free > most) {
        most = free
        Object.assign(bird, { way, side })
      }
    }
}

function fly(bird, bike, step) {
  const pace = FLY_SPEED * (0.55 + 0.45 * smooth(bird.round / 0.1))
  bird.round += (pace * step) / (Math.PI * 2 * ROUND)
  // Another round while the bike is at the place
  const gap = Math.hypot(bird.home[0] - bike.x, bird.home[1] - bike.z)
  if (bird.round > 1 - DOWN && bird.round < 1 - DOWN + 0.05 && gap < CALM)
    bird.round -= 1 - DOWN - UP
  if (bird.round >= 1) {
    const [x, z] = bird.home
    Object.assign(bird, { x, z, height: 0, climb: 0, lean: 0, isFlying: false })
    Object.assign(bird, { doing: 'look', left: bird.random.between(0.6, 2) })
    return
  }
  const [x, z] = placeInRound(bird, bird.round)
  const height = heightInRound(bird.round)
  const rise = (height - bird.height) / Math.max(step * pace, 1e-4)
  const heading = bird.way + bird.round * Math.PI * 2 * bird.side
  const ease = Math.min(1, 7 * step)
  Object.assign(bird, { x, z, height })
  bird.turn = wrap(bird.turn + wrap(heading - bird.turn) * ease)
  // Close to the ground the bird stands up, to brake or to jump
  const wanted = clamp(Math.atan(rise) * 0.7, -0.35, 0.8) + 0.4 * (1 - smooth(height / 1.5))
  bird.climb += (wanted - bird.climb) * ease
  bird.lean += (-0.45 * bird.side * smooth(height / 5) - bird.lean) * ease
  // Fast beats up and before the landing, slow ones down
  const isGliding = rise < -0.05 && height > 3
  bird.beat += step * (isGliding ? 9 : height < 8 ? 46 : 30)
}

/** What the bird does next on the street. */
function choose(bird) {
  const { random } = bird
  const luck = random.next()
  if (luck < 0.45) Object.assign(bird, { doing: 'pick', left: random.between(1.5, 4.5) })
  else if (luck < 0.62)
    Object.assign(bird, {
      doing: 'look',
      left: random.between(0.6, 2),
      goal: bird.turn + random.between(-1, 1)
    })
  else {
    const spot = freeSpot(bird)
    if (!spot) return
    Object.assign(bird, { doing: 'walk', left: random.between(1.5, 6), spot })
  }
}

function walk(bird, birds, step) {
  const [dx, dz] = [bird.spot[0] - bird.x, bird.spot[1] - bird.z]
  if (Math.hypot(dx, dz) < 0.1) {
    bird.left = 0
    return
  }
  bird.goal = Math.atan2(dx, dz)
  const x = bird.x + Math.sin(bird.turn) * WALK_SPEED * step
  const z = bird.z + Math.cos(bird.turn) * WALK_SPEED * step
  const isTaken = birds.some(other => {
    if (other === bird || other.isFlying) return false
    const gap = Math.hypot(other.x - x, other.z - z)
    return gap < SPACE && gap < Math.hypot(other.x - bird.x, other.z - bird.z)
  })
  if (isTaken || !isWalkable(x, z)) bird.left = 0
  else Object.assign(bird, { x, z })
}

/** Moves one bird. `birds` are all of them, so nobody walks through another one. */
export function movePigeon(bird, birds, bike, step) {
  bird.time += step
  const gap = Math.hypot(bird.x - bike.x, bird.z - bike.z)
  const fear = bike.isOnFoot ? FOOT_FEAR : FEAR
  const isAfraid = gap < fear + Math.sin(bird.size * 90) && Math.abs(bike.speed) > LEAST_SPEED
  if (!bird.isFlying && isAfraid && step) flyUp(bird, bike)
  if (bird.isFlying) {
    fly(bird, bike, step)
    return
  }
  bird.left -= step
  if (bird.left <= 0) choose(bird)
  if (bird.doing === 'walk') walk(bird, birds, step)
  if (bird.goal !== null) {
    const change = clamp(wrap(bird.goal - bird.turn), -4 * step, 4 * step)
    bird.turn = wrap(bird.turn + change)
  }
  // Two fast picks and a short stop, or the nod of each step
  const pick = Math.max(0, Math.sin(bird.time * 8.5)) ** 0.7 * (Math.sin(bird.time * 1.9) > -0.35)
  const nod = 0.09 + 0.09 * Math.sin(bird.time * 15)
  const wanted = bird.doing === 'pick' ? pick : bird.doing === 'walk' ? nod : 0
  bird.bend += (wanted - bird.bend) * Math.min(1, 22 * step)
}
