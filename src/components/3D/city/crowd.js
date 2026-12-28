/**
 * The pavements where people walk: [front of the houses, side of the street, smallest distance to the wall].
 * On the quays people walk between the iron posts and the bikes.
 */
export const PAVEMENTS = [
  [0, 1, 1.85],
  [29, -1, 1.85],
  [51, 1, 1],
  [63, -1, 1]
]
const pavementOf = v =>
  PAVEMENTS.findIndex(([front, side]) => (v - front) * side > 0 && Math.abs(v - front) < 3)

/** Distance to the wall where people like to walk: in the middle of a tram street pavement, or next to the posts. */
const HOME = { 1: 1.05, 1.85: 2.05 }

/** People who walk the same way on a pavement form a row: 4 pavements with 2 ways each. */
const ROWS = 2 * PAVEMENTS.length
const paceOf = (pavement, direction) => 1.08 + 0.07 * pavement + (direction > 0 ? 0.13 : 0)

/**
 * What person `i` of `count` needs to walk along the houses. All people of a row have the same pace and are far
 * apart. So nobody overtakes, and somebody who makes place for one person does not step in front of another.
 */
export function placeWalker(random, i, count, end) {
  const pavement = Math.floor(i / 2) % PAVEMENTS.length
  const direction = i % 2 ? -1 : 1
  const place = (Math.floor(i / ROWS) + random.between(0.1, 0.7)) / Math.ceil(count / ROWS)
  const home = HOME[PAVEMENTS[pavement][2]] + random.between(-0.05, 0.15)
  return {
    pavement,
    u: (2 * place - 1) * end,
    direction,
    home,
    line: home,
    goal: home,
    move: 0,
    drift: 0,
    /** Seconds that the person still runs from the bike. */
    flight: 0
  }
}

/** Metres between the middles of two people who pass each other, and between somebody and the bike. */
const SPACE = 0.64
const BIKE_SPACE = 0.9
/** People look this many seconds ahead. */
const AHEAD = 3.2
/** Metres along the street in which two people are next to each other. */
const BESIDE = 1
/** Steps to the side, in metres per second. */
const SIDESTEP = 0.85
const RUN_ASIDE = 3

/** Seconds until two people are next to each other, 0 when they are, or null when they do not meet soon. */
function timeToMeet(gap, closing) {
  if (Math.abs(gap) < BESIDE) return 0
  const time = (Math.abs(gap) - BESIDE) / (closing * Math.sign(gap))
  return time > 0 && time < AHEAD ? time : null
}

/**
 * The distance to the wall that somebody wants. `others` are the people who do not make place. Only one of two
 * people steps aside, so they never step to the same side.
 */
function chooseLine(person, others, low, way, bike) {
  const { u, direction, line, home } = person
  const taken = []
  for (const other of others) {
    const speed = person.move * direction
    const time = timeToMeet(other.u - u, speed - other.move * other.direction)
    if (time === null) continue
    const place = u + speed * time
    const at = Math.max(low(place), time ? other.goal : other.line)
    taken.push({ at, space: SPACE, wall: way(place) })
  }
  if (bike) taken.push({ at: bike.line, space: BIKE_SPACE, wall: bike.wall })
  const isFree = goal =>
    taken.every(({ at, space, wall }) => Math.abs(Math.max(wall, goal) - at) >= space - 1e-6)
  const options = [home, ...taken.flatMap(({ at, space }) => [at - space, at + space])]
  // One way goes around the front of the bike. The other way uses the pavement behind the posts, if it is free
  const isInside = bike && direction < 0
  if (isInside) options.push(1)
  const lowest = isInside ? 1 : bike ? Math.max(low(u), bike.line) : low(u)
  const cost = goal => Math.abs(goal - home) + 0.4 * Math.abs(goal - line)
  return options
    .filter(goal => goal >= lowest - 1e-6 || goal === home)
    .filter(isFree)
    .reduce((best, goal) => (cost(goal) < cost(best) ? goal : best), Math.max(...options))
}

/**
 * Moves everybody who walks along the houses. `ways` has the way around the objects for each pavement, from
 * `walkWay`. A person has `u`, `direction`, `home` (the wanted distance to the wall), `line` (the
 * distance of now), `goal` and `move` (metres per second). `flight` is above 0 while the person runs from the bike.
 */
export function moveWalkers(walkers, ways, bike, end, runSpeed, step) {
  walkers.forEach(person => {
    const [front, side, least] = PAVEMENTS[person.pavement]
    const way = ways[person.pavement]
    const low = u => Math.max(way(u), least)
    const isRunning = person.flight > 0
    // Somebody who ran away can come back into a row right behind another person
    const isBehind = walkers.some(other => {
      const gap = (other.u - person.u) * person.direction
      const isSameRow = other.pavement === person.pavement && other.direction === person.direction
      return other !== person && isSameRow && gap >= 0 && gap < 2.5 && !(other.flight > 0)
    })
    const pace = paceOf(person.pavement, person.direction)
    person.move = isRunning ? runSpeed : isBehind ? 0.6 * pace : pace
    const beside = (bike.v - front) * side
    if (isRunning) person.goal = Math.max(1, beside + (person.line < beside ? -1.3 : 1.3))
    else {
      const others = walkers.filter(
        other => other.pavement === person.pavement && other.direction > 0 && person.direction < 0
      )
      // After the bell people make place earlier
      const isNear = Math.abs(bike.u - person.u) < (person.interest > 0 ? 8 : 4)
      const isBeside = beside > 0 && beside < 3.4
      // Along the whole bike there must be space between it and the objects at the wall
      const wall = Math.max(...[-0.9, 0, 0.9].map(part => way(bike.u + part)))
      person.goal = chooseLine(
        person,
        others,
        low,
        way,
        isNear && isBeside ? { line: beside, wall } : null
      )
    }
    person.u += person.move * person.direction * step
    if (person.u * person.direction > end) person.u = -end * person.direction
    const most = (isRunning ? RUN_ASIDE : SIDESTEP) * step
    const before = person.line
    const change = person.goal - before
    person.line = Math.max(way(person.u), before + Math.max(-most, Math.min(most, change)))
    /** Metres to the side for each metre ahead. */
    person.drift = step ? (person.line - before) / (person.move * step) : 0
  })
}
