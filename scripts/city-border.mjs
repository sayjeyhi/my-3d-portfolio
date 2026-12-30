import { CELL, KIND } from '../src/components/3D/ride/grid.js'

/** The border lies in this many metres outside of the frame. Behind it there is still a part of the city to see. */
export const BORDER_BAND = 40
/** At the top, behind the station, there are no more houses, so the border can also lie this far inside of the frame. */
const TOP_INSIDE = 25
/** What a metre of the border costs. It goes through houses and water when it can, so it crosses few streets. */
const COSTS = {
  [KIND.free]: 1,
  [KIND.edge]: 1,
  [KIND.object]: 0.5,
  [KIND.water]: 0.06,
  [KIND.building]: 0.03
}
/** Extra cost for each metre away from the frame, so the border does not go far out for nothing. */
const AWAY = 0.0006
const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1]
]

/** Numbers in the order of their cost. */
function createQueue() {
  const heap = []
  const swap = (i, j) => ([heap[i], heap[j]] = [heap[j], heap[i]])
  return {
    push(cost, value) {
      let i = heap.push([cost, value]) - 1
      for (let up = (i - 1) >> 1; i && heap[i][0] < heap[up][0]; up = (i - 1) >> 1) {
        swap(i, up)
        i = up
      }
    },
    pop() {
      const first = heap[0]
      const last = heap.pop()
      if (!heap.length) return first
      heap[0] = last
      for (let i = 0; ; ) {
        const [left, right] = [2 * i + 1, 2 * i + 2]
        let least = i
        if (left < heap.length && heap[left][0] < heap[least][0]) least = left
        if (right < heap.length && heap[right][0] < heap[least][0]) least = right
        if (least === i) return first
        swap(i, least)
        i = least
      }
    }
  }
}

/**
 * The border of the ride: a closed line around the frame that is as short as possible on the streets, so it crosses
 * them where they are narrow and never runs along them. Returns its pieces on the streets as { from, to, out }, with
 * `out` as the direction [x, z] to the other side.
 */
export function findBorder({ grid, frame, cells }) {
  const { width, height, placeOf } = grid
  const [left, top] = frame.half.map(value => value + frame.margin)
  /** Metres from a cell to the frame, below 0 inside of it. */
  const awayOf = (i, j) =>
    Math.max(
      Math.abs((i + 0.5) * CELL - left) - frame.half[0],
      Math.abs((j + 0.5) * CELL - top) - frame.half[1]
    )
  const isInBand = (i, j) => {
    const away = awayOf(i, j)
    const isAtTop = (j + 0.5) * CELL < frame.margin + TOP_INSIDE
    return away < BORDER_BAND && (away > 0.3 || isAtTop)
  }

  // The way starts in a building at the top of the frame, and must go all around to the cell next to it
  const isSolid = (i, j) =>
    [-4, 0, 4].every(di =>
      [-4, 0, 4].every(dj => cells[(j + dj) * width + i + di] === KIND.building)
    )
  let start = null
  for (let i = Math.floor(width * 0.3); i < width * 0.7 && !start; i++)
    for (let j = 4; j < height / 4 && !start; j++)
      if (isInBand(i, j) && isSolid(i, j)) start = [i, j]
  if (!start) throw new Error('No building for the start of the border')
  const [cutAt, startRow] = start
  const first = startRow * width + cutAt
  const last = first - 1
  const best = new Float64Array(width * height).fill(Infinity)
  const before = new Int32Array(width * height).fill(-1)
  const queue = createQueue()
  best[first] = 0
  queue.push(0, first)
  for (;;) {
    const next = queue.pop()
    if (!next) throw new Error('The border does not close')
    const [cost, cell] = next
    if (cell === last) break
    if (cost > best[cell]) continue
    const [i, j] = [cell % width, Math.floor(cell / width)]
    for (const [di, dj] of STEPS) {
      const [ni, nj] = [i + di, j + dj]
      if (ni < 0 || nj < 0 || ni >= width || nj >= height || !isInBand(ni, nj)) continue
      // Nobody goes through the cut at the start
      if (j < height / 2 && Math.min(i, ni) === cutAt - 1 && Math.max(i, ni) === cutAt) continue
      const target = nj * width + ni
      const price = (COSTS[cells[target]] + AWAY * Math.max(0, awayOf(ni, nj))) * Math.hypot(di, dj)
      if (cost + price >= best[target]) continue
      best[target] = cost + price
      before[target] = cell
      queue.push(cost + price, target)
    }
  }
  const path = []
  for (let cell = last; cell !== -1; cell = before[cell]) path.unshift(cell)

  // The pieces on the streets, from wall to wall, as straight as things on the street allow
  const isOnStreet = cell => cells[cell] === KIND.free || cells[cell] === KIND.edge
  const isClear = (a, b) => {
    const [from, to] = [placeOf(a), placeOf(b)]
    const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.25)
    const seen = Array.from({ length: steps + 1 }, (_, k) =>
      isOnStreet(
        grid.indexAt(
          from[0] + ((to[0] - from[0]) * k) / steps,
          from[1] + ((to[1] - from[1]) * k) / steps
        )
      )
    )
    // Only the two ends are in a wall
    const [open, close] = [seen.indexOf(true), seen.lastIndexOf(true)]
    return seen.slice(open, close + 1).every(Boolean)
  }
  const pieces = []
  const add = (a, b) => {
    if (b - a > 2 && !isClear(path[a], path[b])) {
      const middle = (a + b) >> 1
      add(a, middle)
      add(middle, b)
      return
    }
    const [from, to] = [placeOf(path[a]), placeOf(path[b])]
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    // The way goes around the frame to the right, so the outside is at its left
    const out = [(to[1] - from[1]) / length, -(to[0] - from[0]) / length]
    pieces.push({ from, to, out, length })
  }
  let entry = null
  path.forEach((cell, k) => {
    if (isOnStreet(cell)) entry ??= Math.max(0, k - 1)
    else if (entry !== null) {
      add(entry, k)
      entry = null
    }
  })
  return pieces
}
