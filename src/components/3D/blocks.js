import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Shape,
  Vector3
} from 'three'
import { mergeBufferGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Collects simple coloured shapes and merges them into one geometry, so a whole town is one draw call.
 * `at(x, y, z, turn)` returns the same tools with a moved origin.
 */
export function createBlocks() {
  const parts = []

  const tools = frame => {
    const add = (shape, color, matrix) => {
      const geometry = shape.index ? shape.toNonIndexed() : shape
      geometry.deleteAttribute('uv')
      geometry.applyMatrix4(matrix).applyMatrix4(frame)
      const { r, g, b } = new Color(color)
      const colors = new Float32Array(geometry.attributes.position.count * 3)
      for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i)
      geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
      parts.push(geometry)
    }
    const place = (x, y, z) => new Matrix4().makeTranslation(x, y, z)

    return {
      at: (x, y, z, turn = 0) =>
        tools(
          frame
            .clone()
            .multiply(place(x, y, z))
            .multiply(new Matrix4().makeRotationY(turn))
        ),
      on: matrix => tools(frame.clone().multiply(matrix)),
      /** Box around [x, y, z], optionally rolled around the z axis. */
      box: (size, [x, y, z], color, roll = 0) =>
        add(
          new BoxGeometry(...size),
          color,
          place(x, y, z).multiply(new Matrix4().makeRotationZ(roll))
        ),
      /** Flat rectangle around [x, y, z] that faces +z. */
      pane: (width, height, [x, y, z], color) =>
        add(new PlaneGeometry(width, height), color, place(x, y, z)),
      /** Upright tapered cylinder that stands on [x, y, z]. */
      tube: (top, bottom, height, [x, y, z], color, sides = 8) =>
        add(new CylinderGeometry(top, bottom, height, sides), color, place(x, y + height / 2, z)),
      /** Round bar between two points. */
      rod: (radius, from, to, color) => {
        const [start, end] = [new Vector3(...from), new Vector3(...to)]
        const along = end.clone().sub(start)
        const turn = new Quaternion().setFromUnitVectors(
          new Vector3(0, 1, 0),
          along.clone().normalize()
        )
        add(
          new CylinderGeometry(radius, radius, along.length(), 6),
          color,
          new Matrix4().compose(start.add(end).multiplyScalar(0.5), turn, new Vector3(1, 1, 1))
        )
      },
      /** Flat slab with the outline [x, z] and its top at `y`. */
      slab: (outline, y, thickness, color) => {
        const shape = new Shape()
        outline.forEach(([x, z], i) => (i ? shape.lineTo(x, z) : shape.moveTo(x, z)))
        add(
          new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false }),
          color,
          place(0, y, 0).multiply(new Matrix4().makeRotationX(Math.PI / 2))
        )
      },
      ball: (radius, [x, y, z], color, detail = 1) =>
        add(new IcosahedronGeometry(radius, detail), color, place(x, y, z)),
      /** Triangle that stands on [0, y, 0], pulled along z. */
      gable: (width, rise, depth, y, color) => {
        const triangle = new Shape()
        triangle.moveTo(-width / 2, 0)
        triangle.lineTo(width / 2, 0)
        triangle.lineTo(0, rise)
        add(
          new ExtrudeGeometry(triangle, { depth, bevelEnabled: false }),
          color,
          place(0, y, -depth / 2)
        )
      }
    }
  }

  return { ...tools(new Matrix4()), merge: () => mergeBufferGeometries(parts) }
}
