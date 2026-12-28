import { BufferGeometry, Color, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three'
import { angleAt, bend } from '../ride/map'

const colors = new Map()
const toColor = value => {
  if (!colors.has(value)) colors.set(value, new Color(value).toArray())
  return colors.get(value)
}
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]

/**
 * Collects flat faces in one buffer for each material, so a block of houses costs one draw call per material.
 * Texture coordinates are in metres. All corner lists are counter-clockwise when you look at the front.
 */
export function createMesher() {
  const buffers = {}

  const triangle = (material, points, uvs, color, normals) => {
    const buffer = (buffers[material] ??= { position: [], normal: [], uv: [], color: [] })
    const normal = cross(subtract(points[1], points[0]), subtract(points[2], points[0]))
    const length = Math.hypot(...normal) || 1
    for (let i = 0; i < 3; i++) {
      buffer.position.push(...points[i])
      if (normals) buffer.normal.push(...normals[i])
      else buffer.normal.push(normal[0] / length, normal[1] / length, normal[2] / length)
      buffer.uv.push(...uvs[i])
      buffer.color.push(...color)
    }
  }

  /** Drawing tools that send each local point through `place`. */
  const tools = place => {
    /** `normals` give a round look, one for each corner. */
    const quad = (material, corners, color, uvs, normals) => {
      const p = corners.map(corner => place(...corner))
      const tint = toColor(color)
      let map = uvs
      if (!map) {
        const width = Math.hypot(...subtract(corners[1], corners[0]))
        const height = Math.hypot(...subtract(corners[3], corners[0]))
        map = [
          [0, 0],
          [width, 0],
          [width, height],
          [0, height]
        ]
      }
      const round = normals?.map((normal, i) =>
        subtract(place(...corners[i].map((value, axis) => value + normal[axis])), p[i])
      )
      for (const order of [
        [0, 1, 2],
        [0, 2, 3]
      ]) {
        const pick = list => order.map(i => list[i])
        triangle(material, pick(p), pick(map), tint, round && pick(round))
      }
    }

    /** Upright rectangle in the xy plane that faces +z. The bricks of neighbours line up. */
    const panel = (material, [x0, x1, y0, y1], z, color) => {
      if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4) return
      const uvs = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1]
      ]
      quad(
        material,
        [
          [x0, y0, z],
          [x1, y0, z],
          [x1, y1, z],
          [x0, y1, z]
        ],
        color,
        uvs
      )
    }

    /** Box between two corners. `skip` lists the sides that nobody sees: l r b t n f (near is +z). */
    const box = (material, [x0, y0, z0], [x1, y1, z1], color, skip = '') => {
      const side = (name, ...corners) => skip.includes(name) || quad(material, corners, color)
      side('n', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1])
      side('f', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0])
      side('r', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1])
      side('l', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0])
      side('t', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0])
      side('b', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1])
    }

    /** Filled outline [x, y] in the xy plane that faces +z, or -z when `back` is set. */
    const face = (material, outline, z, color, back = false) => {
      const contour = outline.map(([x, y]) => new Vector2(x, y))
      const clockwise = ShapeUtils.isClockWise(contour)
      if (clockwise) contour.reverse()
      const tint = toColor(color)
      ShapeUtils.triangulateShape(contour, []).forEach(indices => {
        const order = back ? [indices[0], indices[2], indices[1]] : indices
        const points = order.map(i => place(contour[i].x, contour[i].y, z))
        triangle(
          material,
          points,
          order.map(i => [contour[i].x, contour[i].y]),
          tint
        )
      })
    }

    /** Round bar through a list of points. */
    const pipe = (material, points, radius, color, sides = 6) => {
      let last = null
      const rings = points.map((point, i) => {
        const along = subtract(
          points[Math.min(i + 1, points.length - 1)],
          points[Math.max(i - 1, 0)]
        )
        const helper = Math.abs(along[1]) > 0.9 * Math.hypot(...along) ? [1, 0, 0] : [0, 1, 0]
        const unit = vector => vector.map(value => value / Math.hypot(...vector))
        const way = unit(along)
        // Each ring starts at the same side as the ring before, or the pipe between them would be twisted
        const lean = last && last[0] * way[0] + last[1] * way[1] + last[2] * way[2]
        const isUsable = last && Math.abs(lean) < 0.95
        const side = unit(
          isUsable ? last.map((value, axis) => value - lean * way[axis]) : cross(helper, along)
        )
        last = side
        const up = unit(cross(along, side))
        const size = Array.isArray(radius) ? radius[i] : radius
        // Where the pipe gets thinner its side looks along the pipe, so a dome is round in the light
        const [before, after] = [Math.max(i - 1, 0), Math.min(i + 1, points.length - 1)]
        const rise = Array.isArray(radius) ? radius[after] - radius[before] : 0
        const tilt = Math.atan2(rise, Math.hypot(...along))
        return Array.from({ length: sides + 1 }, (_, k) => {
          const angle = (k / sides) * Math.PI * 2
          const away = side.map(
            (value, axis) => value * Math.cos(angle) + up[axis] * Math.sin(angle)
          )
          const normal = away.map(
            (value, axis) => value * Math.cos(tilt) - way[axis] * Math.sin(tilt)
          )
          const ring = point.map((value, axis) => value + size * away[axis])
          const corner = place(...ring)
          const outside = place(...ring.map((value, axis) => value + normal[axis]))
          return { corner, normal: subtract(outside, corner) }
        })
      })
      // Distance along the bar, for the texture
      const lengths = [0]
      for (let i = 1; i < points.length; i++) {
        lengths.push(lengths[i - 1] + Math.hypot(...subtract(points[i], points[i - 1])))
      }
      const tint = toColor(color)
      for (let i = 0; i < rings.length - 1; i++) {
        for (let k = 0; k < sides; k++) {
          const corners = [
            [i, k],
            [i, k + 1],
            [i + 1, k + 1],
            [i + 1, k]
          ]
          for (const order of [
            [0, 1, 2],
            [0, 2, 3]
          ]) {
            const used = order.map(n => rings[corners[n][0]][corners[n][1]])
            triangle(
              material,
              used.map(({ corner }) => corner),
              order.map(n => [(corners[n][1] / sides) * 1.2, lengths[corners[n][0]]]),
              tint,
              used.map(({ normal }) => normal)
            )
          }
        }
      }
    }

    return {
      quad,
      panel,
      box,
      face,
      pipe,
      /** The same tools with a moved and turned origin. */
      at: (x, y, z, turn = 0) => {
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
        return tools((a, b, c) => place(x + a * cos + c * sin, y + b, z - a * sin + c * cos))
      }
    }
  }

  return {
    /** Tools in world space. */
    world: tools((x, y, z) => [x, y, z]),
    /** Tools in the street plan: x is u, z is v. Long faces need cuts to follow the curve. */
    plan: tools((u, y, v) => {
      const [x, z] = bend(u, v)
      return [x, y, z]
    }),
    /** Tools for a straight model that stands at a point of the plan. */
    standing: (u, v, turn = 0, y = 0) => {
      const [x, z] = bend(u, v)
      return tools((a, b, c) => [a, b, c]).at(x, y, z, turn + angleAt(u))
    },
    build: () =>
      Object.fromEntries(
        Object.entries(buffers).map(([name, buffer]) => {
          const geometry = new BufferGeometry()
          for (const [key, size] of [
            ['position', 3],
            ['normal', 3],
            ['uv', 2],
            ['color', 3]
          ]) {
            geometry.setAttribute(key, new Float32BufferAttribute(buffer[key], size))
          }
          geometry.computeBoundingSphere()
          return [name, geometry]
        })
      )
  }
}
