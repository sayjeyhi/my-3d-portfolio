import { CELL } from '../src/components/3D/ride/grid.js'

/** Metres that stay free on both sides of the middle of a street, for each kind. */
const ROOM = {
  footway: 1.8,
  path: 1.8,
  service: 2.2,
  pedestrian: 2.5,
  cycleway: 1.9,
  tram: 2.6,
  busway: 3
}
const ROAD = 3.5
/** These ways are the middle of a street. A footway next to one of them is its pavement. */
const isMain = kind => !['footway', 'path', 'service', 'pedestrian'].includes(kind)
/** The houses come at most this far forward, so the streets are smaller than the real ones. */
const FORWARD = 6
/** Metres of the quay that stay free between a house and the water. */
const QUAY = 6
/** Metres that a wall can be away from the measured one after its line is straight. */
const TOLERANCE = 0.9
/** Widths of the houses, and metres from their front to their back. */
const WIDTH = { least: 3.3, usual: 5.7, most: 7.6 }
const DEPTH = { least: 3, most: 9 }
/** The house of the visitor has its own model: half of its width, and its depth. */
export const HOME_BOX = [2.9, 9]

/**
 * Makes blocks of houses from the measured buildings: closed blocks without courtyards, with straight walls that come
 * forward to the streets. `measured` and `kept` are cells with buildings, and the `kept` ones do not change. Buildings on
 * the tracks of the trams lose that part: the moved city has some there. Returns the
 * outlines of the blocks, and the houses along them: { x, z, nx, nz, turn, width, depth, isCorner, isAtWater }.
 */
export function planBlocks({
  grid,
  frame,
  ways,
  tracks,
  measured,
  kept,
  isWater,
  isBridge,
  start,
  random
}) {
  const { width, height, indexAt, placeOf, stroke, distances, fill } = grid
  const count = width * height
  const corridor = findCorridors(ways, grid)
  const isRail = new Uint8Array(count)
  for (const { points } of tracks) stroke(points, ROOM.tram, i => (isRail[i] = 1))
  const solid = measured.map((value, i) => (value && !isRail[i] ? 1 : 0))
  const toWater = distances(i => isWater[i] && !solid[i], QUAY)
  const isHome = (x, z) => Math.abs(x) < 16 && z > -1.4 && z < 14
  const canGrow = i =>
    !kept[i] &&
    !corridor[i] &&
    !isRail[i] &&
    !isWater[i] &&
    !isBridge[i] &&
    toWater[i] >= QUAY &&
    !isHome(...placeOf(i))

  // Forward to the street
  const toSolid = distances(i => solid[i] && !kept[i], FORWARD)
  let cells = solid.map((value, i) => (value || (toSolid[i] < FORWARD && canGrow(i)) ? 1 : 0))
  fillYards(cells, i => kept[i] || isWater[i], grid, indexAt(...start))
  // Without small gaps, and then without thin walls
  const near = distances(i => cells[i], 2)
  const inside = distances(i => near[i] >= 1.5, 2)
  cells = cells.map((value, i) => (value || (inside[i] >= 1.5 && canGrow(i)) ? 1 : 0))
  const toOpen = distances(i => !cells[i], 2)
  const toCore = distances(i => toOpen[i] >= 1.7, 2)
  cells = cells.map((value, i) => (value && toCore[i] < 1.7 ? 1 : 0))
  removeSmall(cells, grid, 90)
  for (let i = 0; i < count; i++) {
    const [x, z] = placeOf(i)
    if (kept[i] || isHome(x, z) || (Math.abs(x) < HOME_BOX[0] + 0.3 && z > -HOME_BOX[1] && z < 0))
      cells[i] = 0
  }

  const corner = (i, j) =>
    frame.fromFrame(
      i * CELL - frame.half[0] - frame.margin,
      j * CELL - frame.half[1] - frame.margin
    )
  const rings = traceRings(cells, width)
    .map(ring => straighten(ring.map(([i, j]) => corner(i, j))))
    .filter(ring => ring.length > 2)
  const blocks = new Uint8Array(count)
  fill(
    rings.map(ring => ring.flat()),
    i => (blocks[i] = 1)
  )

  const isWall = (x, z) => {
    const i = indexAt(x, z)
    return i < 0 || blocks[i] || kept[i]
  }
  const houses = []
  // The two neighbours of the house stand in line with it
  for (const side of [-1, 1])
    houses.push({
      ...{ x: side * (HOME_BOX[0] + 2.95), z: -0.3, nx: 0, nz: 1, turn: 0, width: 5.9 },
      ...{ depth: DEPTH.most, isCorner: side > 0, isAtWater: false }
    })
  const isNearHome = (x, z) => Math.abs(x) < HOME_BOX[0] + 6.4 && z > -HOME_BOX[1] && z < 6
  for (const ring of rings)
    ring.forEach(([ax, az], n) => {
      const [bx, bz] = ring[(n + 1) % ring.length]
      const length = Math.hypot(bx - ax, bz - az)
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length]
      const [nx, nz] = [dz, -dx]
      const at = (along, out) => [ax + dx * along + nx * out, az + dz * along + nz * out]
      const isOpen = along =>
        !isNearHome(...at(along, 0)) && [0.9, 1.7].every(out => !isWall(...at(along, out)))
      const depthAt = along => {
        let depth = 0.6
        while (depth < 2 * DEPTH.most && blocks[indexAt(...at(along, -depth))]) depth += 0.4
        // A house on the other side of a small block gets its half
        return depth >= 2 * DEPTH.most ? DEPTH.most : Math.min(DEPTH.most, depth / 2 + 0.4)
      }
      const add = (from, to) => {
        while (to - from >= WIDTH.least) {
          const ends = [depthAt(from + 0.15), depthAt(to - 0.15)]
          const depth = Math.min(...ends, depthAt((from + to) / 2))
          if (depth < DEPTH.least) {
            if (ends[0] <= ends[1]) from += 0.5
            else to -= 0.5
            continue
          }
          const middle = (from + to) / 2
          const [x, z] = at(middle, 0)
          const isCorner = [from - 1, to + 1].some(along => !isWall(...at(along, -depth / 2)))
          const isAtWater = [1, 1.8].some(out => {
            const i = indexAt(...at(middle, out))
            return isWater[i] && !isBridge[i]
          })
          houses.push({
            ...{ x, z, nx, nz, turn: Math.atan2(nx, nz) },
            ...{ width: to - from, depth, isCorner, isAtWater }
          })
          return
        }
      }
      let first = null
      for (let along = 0.05; along <= length + 0.25; along += 0.25) {
        const isFree = along < length && isOpen(along)
        if (isFree) first ??= along - 0.05
        if (isFree || first === null) continue
        const last = Math.min(length, along - 0.2)
        let number = Math.max(1, Math.round((last - first) / WIDTH.usual))
        if ((last - first) / number > WIDTH.most) number++
        const shares = Array.from({ length: number }, () => random.between(0.82, 1.18))
        const sum = shares.reduce((a, b) => a + b, 0)
        let from = first
        for (const share of shares) {
          const wide = ((last - first) * share) / sum
          add(from, from + wide)
          from += wide
        }
        first = null
      }
    })
  return { rings, houses }
}

/** Cells that stay free for the streets. */
function findCorridors(ways, { width, height, stroke }) {
  const corridor = new Uint8Array(width * height)
  const pieces = ways
    .filter(({ area }) => !area)
    .flatMap(({ kind, points }) =>
      Array.from({ length: points.length / 2 - 1 }, (_, i) => {
        const [ax, az, bx, bz] = points.slice(i * 2, i * 2 + 4)
        const length = Math.hypot(bx - ax, bz - az) || 1
        const [dx, dz] = [(bx - ax) / length, (bz - az) / length]
        return { kind, ax, az, bx, bz, length, dx, dz }
      })
    )
  const mains = pieces.filter(({ kind }) => isMain(kind))
  const isPavement = ({ ax, az, bx, bz, dx, dz }) => {
    const [x, z] = [(ax + bx) / 2, (az + bz) / 2]
    return mains.some(main => {
      if (Math.abs(main.dx * dx + main.dz * dz) < 0.9) return false
      const along = (x - main.ax) * main.dx + (z - main.az) * main.dz
      const aside = Math.abs((x - main.ax) * main.dz - (z - main.az) * main.dx)
      return along > -3 && along < main.length + 3 && aside < 11
    })
  }
  for (const piece of pieces) {
    if (['footway', 'path'].includes(piece.kind) && isPavement(piece)) continue
    const { ax, az, bx, bz, kind } = piece
    stroke([ax, az, bx, bz], ROOM[kind] ?? ROAD, i => (corridor[i] = 1))
  }
  return corridor
}

/** Parts of the map that belong together: visits each one as a list of cells. */
function visitParts(isPart, { width, height }, visit) {
  const seen = new Uint8Array(width * height)
  for (let first = 0; first < seen.length; first++) {
    if (seen[first] || !isPart(first)) continue
    seen[first] = 1
    const part = [first]
    for (let k = 0; k < part.length; k++)
      for (const j of [part[k] - 1, part[k] + 1, part[k] - width, part[k] + width])
        if (j >= 0 && j < seen.length && !seen[j] && isPart(j)) {
          seen[j] = 1
          part.push(j)
        }
    visit(part)
  }
}

/** A yard that nobody can reach from the streets becomes a part of its block. */
function fillYards(cells, isOther, grid, start) {
  visitParts(
    i => !cells[i] && !isOther(i),
    grid,
    part => {
      if (part.length * CELL * CELL > 3000 || part.includes(start)) return
      for (const i of part) cells[i] = 1
    }
  )
}

function removeSmall(cells, grid, least) {
  visitParts(
    i => cells[i],
    grid,
    part => {
      if (part.length * CELL * CELL < least) for (const i of part) cells[i] = 0
    }
  )
}

/** The borders of the cells as closed rings of corners [i, j]. The street is at the left side. */
function traceRings(cells, width) {
  const WAYS = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
  ]
  const height = cells.length / width
  const isIn = (i, j) => i >= 0 && j >= 0 && i < width && j < height && cells[j * width + i] === 1
  const ways = new Map()
  const keyOf = (i, j) => j * (width + 1) + i
  const add = (i, j, way) => {
    const key = keyOf(i, j)
    if (!ways.has(key)) ways.set(key, new Set())
    ways.get(key).add(way)
  }
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      if (!isIn(i, j)) continue
      if (!isIn(i, j - 1)) add(i, j, 0)
      if (!isIn(i + 1, j)) add(i + 1, j, 1)
      if (!isIn(i, j + 1)) add(i + 1, j + 1, 2)
      if (!isIn(i - 1, j)) add(i, j + 1, 3)
    }
  const rings = []
  for (const [key, list] of ways)
    while (list.size) {
      let [i, j] = [key % (width + 1), Math.floor(key / (width + 1))]
      let [way] = list
      const ring = []
      for (;;) {
        const options = ways.get(keyOf(i, j))
        const next = [way + 1, way, way + 3].map(k => k % 4).find(k => options?.has(k))
        if (next === undefined) break
        options.delete(next)
        if (next !== way || !ring.length) ring.push([i, j])
        way = next
        i += WAYS[way][0]
        j += WAYS[way][1]
      }
      rings.push(ring)
    }
  return rings
}

/** A ring with only the corners that matter. */
function straighten(ring) {
  if (ring.length < 4) return []
  const far = ([x, z]) => Math.hypot(x - ring[0][0], z - ring[0][1])
  const middle = ring.reduce((best, point, i) => (far(point) > far(ring[best]) ? i : best), 0)
  const simplify = points => {
    const [[ax, az], [bx, bz]] = [points[0], points[points.length - 1]]
    const length = Math.hypot(bx - ax, bz - az) || 1
    let [most, found] = [TOLERANCE, 0]
    points.forEach(([x, z], i) => {
      const gap = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / length
      if (gap > most) [most, found] = [gap, i]
    })
    if (!found) return [points[0]]
    return [...simplify(points.slice(0, found + 1)), ...simplify(points.slice(found))]
  }
  const corners = [
    ...simplify(ring.slice(0, middle + 1)),
    ...simplify([...ring.slice(middle), ring[0]])
  ]
  // Two corners close to each other become one
  return corners.filter(([x, z], i) => {
    const [px, pz] = corners[(i + corners.length - 1) % corners.length]
    return Math.hypot(x - px, z - pz) > 1.3
  })
}
