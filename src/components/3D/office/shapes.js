/** Shapes for furniture, on top of the drawing tools of `city/mesher.js`. All sizes are in metres. */

/** The same tools, turned around the x or the z axis. For a thing that leans or lies down. */
export function tilt(tools, axis, angle) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const turn =
    axis === 'x'
      ? ([x, y, z]) => [x, y * cos - z * sin, y * sin + z * cos]
      : ([x, y, z]) => [x * cos - y * sin, x * sin + y * cos, z]
  return {
    quad: (material, corners, color, uvs, normals) =>
      tools.quad(material, corners.map(turn), color, uvs, normals?.map(turn)),
    pipe: (material, points, ...rest) => tools.pipe(material, points.map(turn), ...rest)
  }
}

/** Lines of a grid from -half to half: some in the round edges, and some between them. */
function linesOf(half, radius, edge, inner) {
  const flat = half - radius
  const low = Array.from({ length: edge }, (_, i) => -half + (radius * i) / edge)
  const middle = Array.from({ length: inner + 1 }, (_, i) => -flat + (2 * flat * i) / inner)
  return [...low, ...middle, ...low.map(value => -value).reverse()]
}

/**
 * Box with round edges, with its middle at the origin. With `puff` the top and the bottom are filled like a cushion:
 * they are that much higher in the middle. The texture runs along the longest side.
 */
export function softBox(tools, material, size, color, { radius, puff = 0, edge = 2, shift = 0 }) {
  const half = size.map(value => value / 2)
  const inner = puff ? 5 : 1
  const longest = size.indexOf(Math.max(...size))
  const lines = half.map(value => linesOf(value, Math.min(radius, value * 0.98), edge, inner))
  const corner = point => {
    const core = point.map((value, axis) => {
      const flat = Math.max(half[axis] - radius, half[axis] * 0.02)
      return Math.min(flat, Math.max(-flat, value))
    })
    const away = point.map((value, axis) => value - core[axis])
    const length = Math.hypot(...away) || 1
    const normal = away.map(value => value / length)
    const place = core.map((value, axis) => value + normal[axis] * Math.min(radius, half[axis]))
    if (puff) {
      const [u, w] = [point[0] / half[0], point[2] / half[2]]
      const up = place[1] / half[1]
      place[1] += puff * up * (1 - u * u) * (1 - w * w)
      normal[0] += (Math.abs(up) * 2 * u * (1 - w * w) * puff) / half[0]
      normal[2] += (Math.abs(up) * 2 * w * (1 - u * u) * puff) / half[2]
      const long = Math.hypot(...normal)
      normal.forEach((value, axis) => (normal[axis] = value / long))
    }
    return [place, normal]
  }
  for (let axis = 0; axis < 3; axis++) {
    const [a, b] = [(axis + 1) % 3, (axis + 2) % 3]
    const isAlongA = b !== longest
    for (const side of [-1, 1]) {
      const at = (i, j) => {
        const point = []
        point[axis] = side * half[axis]
        point[a] = lines[a][i]
        point[b] = lines[b][j]
        return point
      }
      for (let i = 0; i < lines[a].length - 1; i++)
        for (let j = 0; j < lines[b].length - 1; j++) {
          const points = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
          if (side < 0) points.reverse()
          const corners = points.map(corner)
          tools.quad(
            material,
            corners.map(([place]) => place),
            color,
            points.map(point => {
              const uv = isAlongA ? [point[a], point[b]] : [point[b], point[a]]
              return [uv[0] + shift, uv[1] + shift * 1.7 + axis * 0.31]
            }),
            corners.map(([, normal]) => normal)
          )
        }
    }
  }
}

/** Round plate that looks up, with a texture that does not turn with it. */
export function disc(tools, material, radius, y, color, sides = 40) {
  const at = i => {
    const angle = (i / sides) * Math.PI * 2
    return [Math.sin(angle) * radius, Math.cos(angle) * radius]
  }
  for (let i = 0; i < sides; i += 2) {
    const flat = [[0, 0], at(i), at(i + 1), at(i + 2)]
    tools.quad(
      material,
      flat.map(([x, z]) => [x, y, z]),
      color,
      flat
    )
  }
}

/** Follows an outline of [z, y] points along the x axis, with a soft light over its corners. */
export function profile(tools, material, outline, from, to, color) {
  const normals = outline.map((_, i) => {
    const [a, b] = [outline[Math.max(i - 1, 0)], outline[Math.min(i + 1, outline.length - 1)]]
    const [dz, dy] = [b[0] - a[0], b[1] - a[1]]
    const length = Math.hypot(dz, dy)
    return [0, -dz / length, dy / length]
  })
  for (let i = 0; i < outline.length - 1; i++) {
    const [[z0, y0], [z1, y1]] = [outline[i], outline[i + 1]]
    tools.quad(
      material,
      [
        [from, y0, z0],
        [to, y0, z0],
        [to, y1, z1],
        [from, y1, z1]
      ],
      color,
      undefined,
      [normals[i], normals[i], normals[i + 1], normals[i + 1]]
    )
  }
}
