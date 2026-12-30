/** A line of points as a way: its length, and the place and the direction after some metres. */
export function createLine(points) {
  const lengths = [0]
  for (let i = 2; i < points.length; i += 2)
    lengths.push(
      lengths[lengths.length - 1] +
        Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1])
    )
  const length = lengths[lengths.length - 1]
  /** The place [x, z] after `at` metres. Before and after the line it goes straight on. */
  const pointAt = at => {
    let [low, high] = [0, lengths.length - 2]
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if (lengths[middle] <= at) low = middle
      else high = middle - 1
    }
    const t = (at - lengths[low]) / (lengths[low + 1] - lengths[low] || 1)
    const i = low * 2
    return [
      points[i] + (points[i + 2] - points[i]) * t,
      points[i + 1] + (points[i + 3] - points[i + 1]) * t
    ]
  }
  /** Middle and heading of something that touches the line at two points, `size` metres apart. */
  const placeAt = (at, size) => {
    const [[ax, az], [bx, bz]] = [pointAt(at - size / 2), pointAt(at + size / 2)]
    return { x: (ax + bx) / 2, z: (az + bz) / 2, turn: Math.atan2(bx - ax, bz - az) }
  }
  return { length, pointAt, placeAt }
}
