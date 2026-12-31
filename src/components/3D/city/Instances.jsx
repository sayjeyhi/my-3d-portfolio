import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, Object3D } from 'three'
import { heightAt } from '../ride/map'
import { journey } from '../ride/journey'

const dummy = new Object3D()
const color = new Color()
/** Metres from `journey.focus` up to which the copies are drawn, and metres that it moves between two updates. */
const REACH = 125
const STEP = 10

/** Many copies of one mesh, only the ones near `journey.focus`. `places` are [x, z, turn, size, height above the street],
 * `moving` are more copies that change their place in each frame: { matrix, tint, isNear }.
 * Only copies between `from` and `reach` metres are drawn, so a model can have a simple form for the distance.
 * `matrix` moves the part inside of its model. With `isOnSlope` it follows the slope of the bridges. */
export function Instances({
  places,
  geometry,
  material,
  matrix,
  tints,
  lift = 0,
  isOnSlope,
  reach = REACH,
  from = 0,
  moving,
  ...props
}) {
  const mesh = useRef()
  const last = useRef(null)
  const fixed = useRef(0)
  const matrices = useMemo(() => {
    const all = new Float32Array(places.length * 16)
    places.forEach(([x, z, turn, size, raised = 0], i) => {
      // A bike on a bridge has both wheels on the slope
      const [dx, dz] = isOnSlope ? [Math.sin(turn) / 2, Math.cos(turn) / 2] : [0, 0]
      const [front, back] = [heightAt(x + dx, z + dz), heightAt(x - dx, z - dz)]
      dummy.position.set(x, (front + back) / 2 + raised + lift, z)
      dummy.rotation.set(-Math.atan(front - back), turn, 0, 'YXZ')
      dummy.scale.setScalar(size)
      dummy.updateMatrix()
      if (matrix) dummy.matrix.multiply(matrix)
      dummy.matrix.toArray(all, i * 16)
    })
    return all
  }, [places, matrix, lift, isOnSlope])

  const updateMoving = () => {
    let count = fixed.current
    const { focus } = journey
    for (const { matrix, tint, isNear } of moving) {
      if (!isNear) continue
      const { elements } = matrix
      const away = Math.hypot(elements[12] - focus.x, elements[14] - focus.z)
      if (away > reach || away <= from) continue
      mesh.current.setMatrixAt(count, matrix)
      if (tints) mesh.current.setColorAt(count, color.set(tint))
      count++
    }
    mesh.current.count = count
    mesh.current.instanceMatrix.needsUpdate = true
    if (tints && count) mesh.current.instanceColor.needsUpdate = true
  }
  const update = () => {
    const { focus } = journey
    if (last.current && Math.hypot(last.current[0] - focus.x, last.current[1] - focus.z) < STEP) {
      if (moving) updateMoving()
      return
    }
    last.current = [focus.x, focus.z]
    let count = 0
    places.forEach(([x, z], i) => {
      const away = Math.hypot(x - focus.x, z - focus.z)
      if (away > reach || (from && away <= from)) return
      mesh.current.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), count * 16)
      if (tints) mesh.current.setColorAt(count, color.set(tints[i % tints.length]))
      count++
    })
    mesh.current.count = count
    mesh.current.instanceMatrix.needsUpdate = true
    if (tints && count) mesh.current.instanceColor.needsUpdate = true
    fixed.current = count
    if (moving) updateMoving()
  }
  useLayoutEffect(() => {
    last.current = null
    update()
  }, [matrices])
  useFrame(update)

  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, places.length + (moving?.length ?? 0)]}
      frustumCulled={false}
      castShadow
      receiveShadow
      {...props}
    />
  )
}
