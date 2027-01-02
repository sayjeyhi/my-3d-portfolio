import { FRAME, LANDMARKS, STOP_PLACES } from './cityPlan.js'
import {
  ALLEY,
  ASPHALT,
  CELL,
  createCells,
  createFrame,
  KIND,
  KIND_BITS,
  RAIL,
  TRACK,
  WALL
} from './grid.js'

/**
 * The real map of Amsterdam between Singel, Central Station and the Dam, in metres. The front door of the house is
 * at 0, 0 and looks to +z. `scripts/bake-city.mjs` makes the map from open data, and `readCity` loads it.
 */
export const WATER_Y = -1.5
/** Width of the house with the office. */
export const HOME_WIDTH = 5.8
export const frame = createFrame(FRAME)
export { LANDMARKS }
/** Heading of the real north. The top of the map is 30 degrees away from it. */
export const NORTH = (Math.PI * 7) / 6 - frame.turn
const { width, toCell, indexAt } = createCells(frame)

/** Where the parked bike waits, a little turned to the street. `turn` is its heading. */
export const START = { x: 2.7, z: 4.2, turn: Math.PI / 2 + 0.3 }
/** Places with content. `door` is the place in front of the shop, `front` is its wall: [x, z, turn, width]. */
export const STOPS = {
  projects: { label: 'Projects', color: '#12a66a', ...STOP_PLACES.projects },
  talks: { label: 'Talks', color: '#f07818', ...STOP_PLACES.talks },
  books: { label: 'Books', color: '#8a3fd1', ...STOP_PLACES.books },
  contact: { label: 'Contact', color: '#2468e8', ...STOP_PLACES.contact }
}
/** Metres along the front of a shop and away from it in which the bike is at the shop. */
const STOP_REACH = [7, 7]

/** The data of the city. It is null until the file is there. */
let city = null
export const getCity = () => city

/** Size of the squares that find the closest streets fast, in metres. */
const SQUARE = 24
const squareOf = (x, z) => `${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)}`

/** Undoes the differences that make the file small. */
function addUp(values, size) {
  for (let i = size; i < values.length; i++) values[i] += values[i - size]
  return values
}

/** Reads the file of `scripts/bake-city.mjs`. All functions of this module work after it. */
export async function readCity(file) {
  const unpacked = new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))
  const buffer = await new Response(unpacked).arrayBuffer()
  const length = new DataView(buffer).getUint32(0, true)
  const data = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
  const list = (Type, [offset, count]) => new Type(buffer, 4 + length + offset, count)
  const nodes = Array.from({ length: data.nodes.length / 2 }, (_, i) => ({
    x: data.nodes[i * 2],
    z: data.nodes[i * 2 + 1],
    /** The numbers of the parts that meet here. */
    parts: []
  }))
  const parts = Array.from({ length: data.parts.length / 6 }, (_, i) => {
    const [from, to, left, right, name, use] = data.parts.slice(i * 6, i * 6 + 6)
    const [a, b] = [nodes[from], nodes[to]]
    const size = Math.hypot(b.x - a.x, b.z - a.z)
    a.parts.push(i)
    b.parts.push(i)
    return {
      ...{ from, to, left, right, length: size },
      name: data.names[name],
      /** The way from `from` to `to`, as a part of 1 metre. */
      dx: (b.x - a.x) / size,
      dz: (b.z - a.z) / size,
      isRide: (use & 1) > 0,
      hasCyclists: (use & 2) > 0,
      hasCars: (use & 4) > 0,
      /** For the traffic: nobody walks here. */
      isRoad: (use & 8) > 0,
      /** Too narrow for two people who meet. */
      isAlley: left + right < ALLEY
    }
  })
  const squares = new Map()
  parts.forEach(({ from, dx, dz, length }, i) => {
    const { x, z } = nodes[from]
    const found = new Set()
    for (let at = 0; at <= length + 1; at += 1)
      found.add(squareOf(x + dx * Math.min(at, length), z + dz * Math.min(at, length)))
    for (const key of found) squares.set(key, [...(squares.get(key) ?? []), i])
  })
  city = {
    ...data,
    nodes,
    parts,
    squares,
    cells: list(Uint8Array, data.layers.cells),
    heights: list(Uint8Array, data.layers.heights),
    tiles: data.tiles.map(({ positions, windows, seeds, indices }) => ({
      positions: addUp(list(Int16Array, positions), 3),
      windows: addUp(list(Int16Array, windows), 1),
      seeds: list(Uint8Array, seeds),
      indices: new Uint32Array(addUp(list(Int32Array, indices), 1))
    })),
    models: data.models.map(({ parts: pieces, ...model }) => ({
      ...model,
      parts: pieces.map(({ material, positions, normals, colors, indices }) => ({
        material,
        positions: addUp(list(Int16Array, positions), 3),
        normals: list(Int8Array, normals),
        colors: list(Uint8Array, colors),
        indices: new Uint32Array(addUp(list(Int32Array, indices), 1))
      }))
    })),
    routes: new Map()
  }
  // The real squares have far fewer benches than the baked plan: keep one in four. The cells of the others are free
  // again, or they would stop the bike and the car with nothing to see.
  if (city.places?.benches) {
    city.places.benches.forEach(
      ([x, z, turn], i) => i % 4 && clearThing(city.cells, x, z, turn, HALF_SIZES.benches)
    )
    city.places.benches = city.places.benches.filter((_, i) => i % 4 === 0)
  }
  return city
}

/** Half the size of the things on the street, as in `scripts/city-plan.mjs`: along them and across them. */
const HALF_SIZES = { benches: [0.9, 0.35], bikes: [0.3, 0.9], cars: [0.95, 2.2] }

/**
 * Makes the cells of a thing on the street free, like the baked plan has them before the thing. These are the cells
 * of its middle and its corners, and the cells with their middle in it, like `put` in `scripts/city-plan.mjs` marks them.
 * The plan also puts an `edge` around each thing, where people walk and the bike does not go: a cell next to it. That
 * edge goes too, unless the cell is still next to something else.
 */
function clearThing(cells, x, z, turn, [wide, deep]) {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  const corner = (a, b) => [x + a * cos + b * sin, z - a * sin + b * cos]
  const own = new Set(
    [
      [x, z],
      corner(-wide, -deep),
      corner(wide, -deep),
      corner(wide, deep),
      corner(-wide, deep)
    ].map(point => indexAt(...point))
  )
  const [left, top] = frame.half.map(value => value + frame.margin)
  const reach = Math.hypot(wide, deep) + CELL
  for (let a = -reach; a <= reach; a += CELL / 2)
    for (let b = -reach; b <= reach; b += CELL / 2) {
      const i = indexAt(x + a, z + b)
      if (i < 0) continue
      const [cx, cz] = frame.fromFrame(
        ((i % width) + 0.5) * CELL - left,
        (Math.floor(i / width) + 0.5) * CELL - top
      )
      const [dx, dz] = [cx - x, cz - z]
      if (Math.abs(dx * cos - dz * sin) < wide && Math.abs(dx * sin + dz * cos) < deep) own.add(i)
    }
  const kindOf = i => cells[i] & KIND_BITS
  const setKind = (i, kind) => (cells[i] = (cells[i] & ~KIND_BITS) | kind)
  const sides = i => [i - 1, i + 1, i - width, i + width]
  const isSolid = i => [KIND.building, KIND.water, KIND.object].includes(kindOf(i))
  const cleared = [...own].filter(i => i >= 0 && kindOf(i) === KIND.object)
  for (const i of cleared) setKind(i, KIND.free)
  const around = new Set(cleared.flatMap(i => [i, ...sides(i)]))
  for (const i of around)
    if (i >= 0 && [KIND.free, KIND.edge].includes(kindOf(i)))
      setKind(i, sides(i).some(isSolid) ? KIND.edge : KIND.free)
}

/**
 * The visitor took a parked bike or car (`list` is 'bikes' or 'cars'): the street under it is free, so the bike can
 * ride away, and nothing that nobody sees stays there. Only a thing at its place of the baked plan has own cells. A bike
 * that a crash moved, or a car that the visitor parked, stands on free cells, or on the cells of something else.
 */
export function clearParked(list, x, z) {
  const baked = city?.places?.[list].find(([bx, bz]) => bx === x && bz === z)
  if (baked) clearThing(city.cells, baked[0], baked[1], baked[2], HALF_SIZES[list])
}

const cellAt = (x, z) => city?.cells[indexAt(x, z)] ?? KIND.building
export const kindAt = (x, z) => cellAt(x, z) & KIND_BITS
/** The middle of the bike can be here. */
export const isFree = (x, z) => kindAt(x, z) === KIND.free
/** Somebody can walk here: also close to a wall or to the water. */
export const isWalkable = (x, z) => {
  const kind = kindAt(x, z)
  return kind === KIND.free || kind === KIND.edge
}
/** Somebody can walk here without a shoulder in a wall. */
export const hasBodyRoom = (x, z) => isWalkable(x, z) && !(cellAt(x, z) & WALL)
/** A tram needs this place. */
export const isOnTrack = (x, z) => (cellAt(x, z) & TRACK) > 0
/** For people on foot only: no tram and no traffic goes here. */
export const isPavement = (x, z) => !(cellAt(x, z) & (TRACK | ASPHALT))
/** The camera can be here: there is no house. */
export const isOpen = (x, z) => kindAt(x, z) !== KIND.building
export const isWater = (x, z) => kindAt(x, z) === KIND.water
export const isAsphalt = (x, z) => (cellAt(x, z) & ASPHALT) > 0
export const isOnRail = (x, z) => (cellAt(x, z) & RAIL) > 0

/** Height of the ground. Only the bridges are higher than the streets. */
export function heightAt(x, z) {
  if (!city) return 0
  const [i, j] = toCell(x, z).map(value => value - 0.5)
  const [i0, j0] = [Math.floor(i), Math.floor(j)]
  const at = (a, b) => city.heights[(j0 + b) * width + i0 + a] ?? 0
  const [a, b, c, d] = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)]
  if (!a && !b && !c && !d) return 0
  const [s, t] = [i - i0, j - j0]
  return (((a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t) * city.rise) / 255
}

/** The streets around a place that `isWanted` accepts, the closest first: { part, at, distance }. `at` is in metres. */
export function streetsAt(x, z, reach, isWanted = () => true) {
  if (!city) return []
  const numbers = new Set()
  for (let a = Math.floor((x - reach) / SQUARE); a <= Math.floor((x + reach) / SQUARE); a++)
    for (let b = Math.floor((z - reach) / SQUARE); b <= Math.floor((z + reach) / SQUARE); b++)
      for (const i of city.squares.get(`${a},${b}`) ?? []) numbers.add(i)
  const found = []
  for (const i of numbers) {
    const part = city.parts[i]
    if (!isWanted(part)) continue
    const { x: ax, z: az } = city.nodes[part.from]
    const along = (x - ax) * part.dx + (z - az) * part.dz
    const at = Math.min(part.length, Math.max(0, along))
    const distance = Math.hypot(x - ax - part.dx * at, z - az - part.dz * at)
    if (distance < reach) found.push({ part, at, distance })
  }
  return found.sort((a, b) => a.distance - b.distance)
}

/** Direction of the street at a place that is closest to `turn`, or null when there is none. */
export function streetTurn(x, z, turn) {
  const options = streetsAt(x, z, 4, ({ isRide }) => isRide).flatMap(({ part: { dx, dz } }) => [
    Math.atan2(dx, dz),
    Math.atan2(-dx, -dz)
  ])
  const distance = option => Math.abs(wrap(option - turn))
  return options.sort((a, b) => distance(a) - distance(b))[0] ?? null
}

/**
 * The closest fence at the end of a street that is less than `reach` metres in front of or behind a place, or null.
 * `room` is the metres to it, and `turn` the direction to its other side.
 */
export function fenceNear(x, z, reach) {
  let found = null
  for (const [endX, endZ, turn, half] of city.ends) {
    const [dx, dz, sin, cos] = [endX - x, endZ - z, Math.sin(turn), Math.cos(turn)]
    const room = dx * sin + dz * cos
    if (room < -1 || room > (found?.room ?? reach)) continue
    if (Math.abs(dx * cos - dz * sin) < half + 3) found = { room, turn }
  }
  return found
}

/** The closest free place on a street, as { x, z, turn }, or null. `turn` goes along the street. */
export function placeNear(x, z) {
  for (const { part, at } of streetsAt(x, z, 120, ({ isRide }) => isRide)) {
    const { x: ax, z: az } = city.nodes[part.from]
    const place = { x: ax + part.dx * at, z: az + part.dz * at, turn: Math.atan2(part.dx, part.dz) }
    if (isFree(place.x, place.z)) return place
  }
  return null
}

/** The stop next to a place, or null. */
export function stopAt(x, z) {
  const found = Object.entries(STOPS).find(([, { front }]) => {
    const [fx, fz, turn] = front
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
    const out = (x - fx) * sin + (z - fz) * cos
    const along = (x - fx) * cos - (z - fz) * sin
    return Math.abs(along) < STOP_REACH[0] && out > 0 && out < STOP_REACH[1]
  })
  return found ? found[0] : null
}

/** For each node, the metres to the door of a stop and the node that comes next. */
function findWays(name) {
  const [x, z] = STOPS[name].door
  const [{ part, at }] = streetsAt(x, z, 20, ({ isRide }) => isRide)
  const metres = new Map([
    [part.from, at],
    [part.to, part.length - at]
  ])
  const next = new Map()
  // Nodes wait in a row of lists, one for each metre
  const waiting = []
  for (const [node, length] of metres) (waiting[Math.floor(length)] ??= []).push(node)
  for (let metre = 0; metre < waiting.length; metre++)
    for (const node of waiting[metre] ?? [])
      for (const i of city.nodes[node].parts) {
        const { from, to, length, isRide } = city.parts[i]
        const other = from === node ? to : from
        const sum = metres.get(node) + length
        if (!isRide || sum >= (metres.get(other) ?? Infinity)) continue
        metres.set(other, sum)
        next.set(other, node)
        ;(waiting[Math.floor(sum)] ??= []).push(other)
      }
  return { metres, next, part }
}

/** Shortest way over the streets from a place to a stop, as a list of [x, z]. */
export function routeTo(name, x, z) {
  const { door } = STOPS[name]
  const [start] = streetsAt(x, z, 40, ({ isRide }) => isRide)
  if (!start) return [[x, z], door]
  if (!city.routes.has(name)) city.routes.set(name, findWays(name))
  const { metres, next, part: last } = city.routes.get(name)
  const points = [[x, z]]
  if (start.part !== last) {
    const { from, to, length, dx, dz } = start.part
    const isBack = metres.get(from) + start.at < metres.get(to) + length - start.at
    const { x: ax, z: az } = city.nodes[from]
    points.push([ax + dx * start.at, az + dz * start.at])
    for (let node = isBack ? from : to; node !== undefined; node = next.get(node))
      points.push([city.nodes[node].x, city.nodes[node].z])
  }
  points.push(door)
  return points.filter(
    ([a, b], i) => i === 0 || Math.hypot(a - points[i - 1][0], b - points[i - 1][1]) > 0.5
  )
}

/** Angle between -PI and PI. */
export const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))

/** Metres to a landmark that is still close. */
const NEAR_LANDMARK = 130
/** Name of the street at a place, and what is next to it. */
export function nameAt(x, z) {
  const [street] = streetsAt(x, z, 30, ({ name }) => name)
  const far = place => Math.hypot(place.x - x, place.z - z)
  // The name of the street is not also the name of the place next to it
  const landmark = LANDMARKS.filter(({ name }) => name !== street?.part.name).reduce((a, b) =>
    far(b) < far(a) ? b : a
  )
  const around =
    heightAt(x, z) > 0.25
      ? 'on the bridge'
      : far(landmark) < NEAR_LANDMARK
      ? `near ${landmark.name}`
      : 'Amsterdam Centrum'
  // The square in front of the station has no name in the data of its small ways
  const isAtStation = far(LANDMARKS[0]) < NEAR_LANDMARK
  return [street?.part.name ?? (isAtStation ? 'Stationsplein' : 'Amsterdam'), around]
}

/** The stop with the shortest way that is not in `visited`: { name, route, metres }, or null after the last one. */
export function closestStop(x, z, visited) {
  return Object.keys(STOPS)
    .filter(name => !visited.includes(name))
    .map(name => {
      const route = routeTo(name, x, z)
      const metres = route
        .slice(1)
        .reduce((sum, [a, b], i) => sum + Math.hypot(a - route[i][0], b - route[i][1]), 0)
      return { name, route, metres }
    })
    .reduce((best, stop) => (best && best.metres <= stop.metres ? best : stop), null)
}
