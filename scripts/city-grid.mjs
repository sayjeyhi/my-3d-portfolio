import { CELL, createCells } from '../src/components/3D/ride/grid.js'

/** A map of cells over the frame and its margin. */
export function createGrid(frame) {
  const { width, height, toCell, indexAt } = createCells(frame)
  const [left, top] = frame.half.map(value => value + frame.margin)
  const placeOf = index =>
    frame.fromFrame(
      ((index % width) + 0.5) * CELL - left,
      (Math.floor(index / width) + 0.5) * CELL - top
    )

  /** Visits all cells with their middle inside of the rings, by the even-odd rule. */
  function fill(rings, visit) {
    const lines = rings.map(ring =>
      Array.from({ length: ring.length / 2 }, (_, i) => toCell(ring[i * 2], ring[i * 2 + 1]))
    )
    const rows = lines.flat().map(point => point[1])
    if (!rows.length) return
    const from = Math.max(0, Math.floor(Math.min(...rows)))
    const to = Math.min(height - 1, Math.ceil(Math.max(...rows)))
    for (let j = from; j <= to; j++) {
      const y = j + 0.5
      const cuts = []
      for (const points of lines)
        points.forEach(([x0, y0], i) => {
          const [x1, y1] = points[(i + 1) % points.length]
          if (y0 <= y !== y1 <= y) cuts.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0))
        })
      cuts.sort((a, b) => a - b)
      for (let k = 0; k + 1 < cuts.length; k += 2) {
        const end = Math.min(width - 1, Math.ceil(cuts[k + 1] - 0.5) - 1)
        for (let i = Math.max(0, Math.ceil(cuts[k] - 0.5)); i <= end; i++) visit(j * width + i)
      }
    }
  }
  /** Visits all cells closer than `reach` metres to a line [x, z, x, z, ...]. */
  function stroke(points, reach, visit) {
    const size = reach / CELL
    for (let k = 0; k + 3 < points.length; k += 2) {
      const [ax, ay] = toCell(points[k], points[k + 1])
      const [bx, by] = toCell(points[k + 2], points[k + 3])
      const [dx, dy] = [bx - ax, by - ay]
      const length = dx * dx + dy * dy || 1
      const range = (a, b, most) => [
        Math.max(0, Math.floor(Math.min(a, b) - size)),
        Math.min(most - 1, Math.ceil(Math.max(a, b) + size))
      ]
      const [i0, i1] = range(ax, bx, width)
      const [j0, j1] = range(ay, by, height)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const [x, y] = [i + 0.5, j + 0.5]
          const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length))
          if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < size) visit(j * width + i)
        }
    }
  }
  /** Metres from each cell to the closest cell where `isTarget` is true, up to `reach`. */
  function distances(isTarget, reach) {
    const result = new Float32Array(width * height).fill(reach)
    const size = Math.ceil(reach / CELL)
    // First along the rows, then down the columns: the exact distance in two steps
    const across = new Float32Array(width * height).fill(size)
    for (let j = 0; j < height; j++)
      for (const [start, step] of [
        [0, 1],
        [width - 1, -1]
      ]) {
        let gap = size
        for (let n = 0, i = start; n < width; n++, i += step) {
          gap = isTarget(j * width + i) ? 0 : gap + 1
          if (gap < across[j * width + i]) across[j * width + i] = gap
        }
      }
    for (let i = 0; i < width; i++)
      for (let j = 0; j < height; j++) {
        let best = size * size
        for (let k = Math.max(0, j - size); k <= Math.min(height - 1, j + size); k++) {
          const value = across[k * width + i] ** 2 + (k - j) ** 2
          if (value < best) best = value
        }
        result[j * width + i] = Math.sqrt(best) * CELL
      }
    return result
  }
  return { width, height, indexAt, placeOf, fill, stroke, distances }
}
