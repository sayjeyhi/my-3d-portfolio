import { CROSSINGS, END, RADIUS, STOP_WIDTH, STOPS, VIEW_END } from '../ride/map.js'
import { createRandom } from './random.js'

/** Half of the length along the wall, in metres. */
const HALF = {
  frames: 0.32,
  planters: 0.5,
  plants: 0.42,
  tables: 1,
  barrels: 0.35,
  bikes: 0.95,
  carts: 1.6
}
/** How far the objects at a wall come out of it, in metres. */
const OUT = {
  frames: 0.72,
  planters: 0.6,
  plants: 0.85,
  tables: 0.9,
  barrels: 0.75,
  bikes: 0.85,
  carts: 1.3
}
/** Distance of the lamps to the wall. The foot is on the pavement, the pole is in front of the awnings. */
const LAMP = { out: 1.38, radius: 0.2 }
/** Height of the pavements at the houses and on the bridges. */
const [PAVEMENT, BRIDGE_PAVEMENT] = [0.08, 0.1]

/** True when a thing with this radius stands in the stairs of a house. `doors` comes from `buildBlocks`. */
export const isInStairs = (doors, u, v, radius) =>
  doors.some(
    ([door, front, half, out]) =>
      Math.abs(door - u) < half + radius && Math.abs(front - v) < out + radius
  )

/** The free `u` that is closest to the wanted one, or null when there is none within `reach` metres. */
function closestFree(wanted, reach, isFree) {
  for (let step = 0; step <= reach; step += 0.1) {
    for (const u of [wanted + step, wanted - step]) if (isFree(u)) return u
  }
  return null
}

/**
 * Places [u, v, turn, size, height above the street] of trees and objects along the streets.
 * Nothing stands in front of the `doors` of the houses.
 */
export function placeObjects(doors) {
  const random = createRandom(7)
  const places = {
    trees: [],
    lamps: [],
    bikes: [],
    cars: [],
    benches: [],
    planters: [],
    plants: [],
    tables: [],
    carts: [],
    barrels: [],
    /** People who stand and talk: [u, v, number of people]. */
    talks: [],
    meters: [],
    signs: [],
    bins: [],
    boxes: [],
    /** Boards of the shops on the pavement. */
    frames: []
  }
  const isBlocked = u => CROSSINGS.some(crossing => Math.abs(u - crossing) < 5.5)

  for (const [v, water] of [
    [6.7, 1],
    [22.3, -1]
  ]) {
    let i = 0
    for (let u = -VIEW_END + 4; u < VIEW_END - 4; u += 3.1, i++) {
      if (isBlocked(u) || (v < 10 ? Math.abs(u) < 2 : Math.abs(u - 3) < 6)) continue
      const shop = v < 10 ? STOPS.contact.shop : STOPS.projects.shop
      const slot = i % 6
      if (Math.abs(u - shop) < 8 && slot !== 5) continue
      if (slot === 0 || slot === 3)
        places.trees.push([u, v, random.between(0, 6), random.between(0.85, 1.2)])
      else if (slot === 5) places.lamps.push([u, v, water > 0 ? Math.PI : 0, 1])
      else if (slot === 1 && random.chance(0.2))
        places.benches.push([u, v, water > 0 ? 0 : Math.PI, 1])
      else if (slot === 4 && random.chance(0.6))
        places.cars.push([
          u,
          v - water * 0.42,
          random.chance(0.8) ? (water * Math.PI) / 2 : (-water * Math.PI) / 2,
          1
        ])
      else if (slot === 1 && random.chance(0.4))
        // The front looks to the street
        places[random.pick(['meters', 'signs', 'bins', 'boxes'])].push([
          u,
          v + water * 0.1,
          water > 0 ? Math.PI : 0,
          1
        ])
      else if (slot === 2 && Math.abs(u) > 5 && random.chance(0.5))
        places.talks.push([u, v - water * 0.12, random.pick([2, 2, 3, 1])])
      else {
        // A group of parked bikes against the edge
        const count = Math.floor(random.between(1, 5))
        for (let k = 0; k < count; k++) {
          places.bikes.push([
            u - 1.2 + k * 0.8,
            v - water * 0.55,
            (water > 0 ? 0 : Math.PI) + random.between(-0.05, 0.05),
            1
          ])
        }
      }
    }
  }
  // Between a tree and the next lamp or tree there is often one more thing. The front looks to the street.
  const kinds = ['bins', 'signs', 'meters', 'boxes']
  places.trees.forEach(([u, v], i) => {
    if (i % 3 === 2) return
    const isLeft = v < 10
    places[kinds[(i * 5 + (isLeft ? 0 : 1)) % 4]].push([
      u + 0.95,
      v + (isLeft ? 0.1 : -0.1),
      isLeft ? Math.PI : 0,
      1
    ])
  })
  for (const u of CROSSINGS) {
    // Bikes against the railings of the bridges
    for (const side of [-1, 1]) {
      for (const v of [11, 12.9, 16, 18.2])
        if (random.chance(0.7))
          places.bikes.push([
            u + side * 3.5,
            v,
            random.chance(0.5) ? 0 : Math.PI,
            1,
            BRIDGE_PAVEMENT
          ])
    }
  }
  const isWall = u =>
    !isBlocked(u) &&
    Math.abs(u) >= 5 &&
    Object.values(STOPS).every(({ shop }) => Math.abs(shop - u) >= STOP_WIDTH / 2 + 1)
  // Parts [front v, u, half, metres out of the wall] of the walls that have a door or an object
  const taken = doors.map(([u, front, half, out]) => [front, u, half, out])
  // The flower tubs at both ends of the shops with the content
  for (const [front, { shop }] of [
    [0, STOPS.contact],
    [29, STOPS.projects],
    [51, STOPS.talks],
    [63, STOPS.books]
  ]) {
    const tub = ((STOP_WIDTH / 2 - 0.12) * RADIUS) / (RADIUS + front)
    for (const side of [-1, 1]) taken.push([front, shop + side * tub, 0.3, 0.95])
  }
  /** Puts an object at the wall with this front, next to the doors and the other objects. */
  const placeAtWall = (list, front, wanted, reach, ...rest) => {
    const half = HALF[list]
    const u = closestFree(
      wanted,
      reach,
      u =>
        isWall(u) &&
        taken.every(
          ([wall, middle, other]) => wall !== front || Math.abs(middle - u) > half + other + 0.1
        )
    )
    if (u === null) return
    taken.push([front, u, half, OUT[list]])
    places[list].push([u, ...rest])
  }
  placeAtWall('carts', 29, 52.5, 6, 28.28, Math.PI, 1)
  placeAtWall('carts', 51, -29, 6, 51.72, 0, 1)
  for (let u = -END; u < END; u += 4.2) {
    if (!isWall(u)) continue
    for (const [front, v, turn] of [
      [0, 0.35, 0],
      [29, 28.65, Math.PI],
      [51, 51.4, 0],
      [63, 62.6, Math.PI]
    ]) {
      const place = (list, ...rest) => placeAtWall(list, front, u, 2.1, ...rest)
      const kind = random.next()
      if (kind < 0.16) place('planters', v, turn, 1)
      else if (kind < 0.34) place('plants', v, random.between(0, 6), random.between(0.8, 1.1))
      else if (kind < 0.42 && v > 20) place('tables', v, turn + Math.PI / 2, 1)
      else if (kind < 0.46) place('barrels', v, random.between(0, 6), 0.8)
      else if (kind < 0.6)
        place(
          'bikes',
          v + (turn ? -0.1 : 0.1),
          Math.PI / 2 + random.between(-0.03, 0.03),
          1,
          PAVEMENT
        )
      else if (kind < 0.72)
        place('frames', v + (turn ? -0.06 : 0.06), turn + Math.PI / 2, 1, PAVEMENT)
    }
  }
  for (let u = -VIEW_END + 8; u < VIEW_END; u += 24) {
    if (isBlocked(u)) continue
    for (const [wanted, front, turn] of [
      [u, 51, 0],
      [u + 8, 63, Math.PI]
    ]) {
      const { out, radius } = LAMP
      const free = closestFree(wanted, 3, u =>
        taken.every(
          ([wall, middle, half, depth]) =>
            wall !== front ||
            depth < out - radius - 0.05 ||
            Math.abs(middle - u) > half + radius + 0.05
        )
      )
      if (free === null) continue
      taken.push([front, free, radius, out + radius])
      places.lamps.push([free, front + (turn ? -out : out), turn, 1, PAVEMENT])
    }
  }
  moveTalk(places.talks, [84.1, 6.58], IN_FRONT_OF_HOUSE)
  moveTalk(places.talks, [9.6, 6.58], [84.1, 6.58])
  return { ...places, taken }
}

/** At the canal, opposite the front door and next to the parked bike. */
export const IN_FRONT_OF_HOUSE = [0.3, 6.4]
/** Puts the people closest to a place somewhere else. They stay the same people. */
function moveTalk(talks, [u, v], [toU, toV]) {
  const talk = talks.reduce((best, other) =>
    Math.hypot(other[0] - u, other[1] - v) < Math.hypot(best[0] - u, best[1] - v) ? other : best
  )
  talk.splice(0, 2, toU, toV)
}

/** Space in metres between the middle of a walker and an object. */
const BODY = 0.28
const WAY_STEP = 0.25
/** A walker starts to go around an object this far before it. */
const WAY_REACH = 1.2

/**
 * The way of the walkers along the houses with this front. Returns a function that gives, for each `u`, the
 * smallest distance to the wall that keeps a walker out of the stairs, the lamps and the objects.
 */
export function walkWay(taken, front) {
  const count = Math.ceil((2 * VIEW_END) / WAY_STEP) + 1
  const things = taken.filter(([wall]) => wall === front)
  const needed = Array.from({ length: count }, (_, i) => {
    const u = i * WAY_STEP - VIEW_END
    return things.reduce(
      (most, [, middle, half, out]) =>
        Math.abs(middle - u) < half + BODY + WAY_REACH + WAY_STEP
          ? Math.max(most, out + BODY)
          : most,
      1
    )
  })
  // The mean of the points around it is a smooth way. It is still far enough out beside each object
  const reach = WAY_REACH / WAY_STEP
  const way = needed.map((_, i) => {
    const part = needed.slice(Math.max(0, i - reach), i + reach + 1)
    return part.reduce((sum, value) => sum + value, 0) / part.length
  })
  return u => {
    const at = Math.min(count - 1.001, Math.max(0, (u + VIEW_END) / WAY_STEP))
    const i = Math.floor(at)
    return way[i] + (way[i + 1] - way[i]) * (at - i)
  }
}
