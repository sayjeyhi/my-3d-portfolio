import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, InstancedBufferAttribute, Object3D } from 'three'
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
 * `matrix` moves the part inside of its model. With `isOnSlope` it follows the slope of the bridges.
 * `rollOf` gives the angle to the side for one of the `places`. With `dentsOf` the copies have the attribute `aDents`, and
 * `moving` copies have their own `dents`. */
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
  rollOf,
  dentsOf,
  ...props
}) {
  const mesh = useRef()
  const last = useRef(null)
  const fixed = useRef(0)
  const matrices = useMemo(() => {
    const all = new Float32Array(places.length * 16)
    places.forEach((place, i) => {
      const [x, z, turn, size, raised = 0] = place
      // A bike on a bridge has both wheels on the slope
      const [dx, dz] = isOnSlope ? [Math.sin(turn) / 2, Math.cos(turn) / 2] : [0, 0]
      const [front, back] = [heightAt(x + dx, z + dz), heightAt(x - dx, z - dz)]
      dummy.position.set(x, (front + back) / 2 + raised + lift, z)
      dummy.rotation.set(-Math.atan(front - back), turn, rollOf?.(place) ?? 0, 'YXZ')
      dummy.scale.setScalar(size)
      dummy.updateMatrix()
      if (matrix) dummy.matrix.multiply(matrix)
      dummy.matrix.toArray(all, i * 16)
    })
    return all
  }, [places, matrix, lift, isOnSlope])

  /** Writes the dents of the copy `i`, and zeros for a car without damage. */
  const setDents = (i, dents = []) => {
    const { array } = geometry.attributes.aDents
    array.fill(0, i * 16, i * 16 + 16)
    dents.forEach((dent, k) => array.set(dent, i * 16 + k * 4))
  }
  const sendDents = () => {
    const { aDents } = geometry.attributes
    aDents.updateRange.count = mesh.current.count * 16
    aDents.needsUpdate = true
  }

  const updateMoving = () => {
    let count = fixed.current
    const { focus } = journey
    for (const { matrix, tint, isNear, dents } of moving) {
      if (!isNear) continue
      const { elements } = matrix
      const away = Math.hypot(elements[12] - focus.x, elements[14] - focus.z)
      // A car that stands is exactly at the focus: its distance of 0 is not too close
      if (away > reach || (from && away <= from)) continue
      mesh.current.setMatrixAt(count, matrix)
      if (tints) mesh.current.setColorAt(count, color.set(tint))
      if (dentsOf) setDents(count, dents)
      count++
    }
    mesh.current.count = count
    mesh.current.instanceMatrix.needsUpdate = true
    if (tints && count) mesh.current.instanceColor.needsUpdate = true
    if (dentsOf) sendDents()
  }
  const update = () => {
    const { focus } = journey
    if (last.current && Math.hypot(last.current[0] - focus.x, last.current[1] - focus.z) < STEP) {
      if (moving) updateMoving()
      return
    }
    last.current = [focus.x, focus.z]
    let count = 0
    places.forEach((place, i) => {
      const [x, z] = place
      const away = Math.hypot(x - focus.x, z - focus.z)
      if (away > reach || (from && away <= from)) return
      mesh.current.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), count * 16)
      if (tints) mesh.current.setColorAt(count, color.set(tints[i % tints.length]))
      if (dentsOf) setDents(count, dentsOf(place))
      count++
    })
    mesh.current.count = count
    mesh.current.instanceMatrix.needsUpdate = true
    if (tints && count) mesh.current.instanceColor.needsUpdate = true
    fixed.current = count
    if (dentsOf) sendDents()
    if (moving) updateMoving()
  }
  useLayoutEffect(() => {
    const count = places.length + (moving?.length ?? 0)
    if (dentsOf && !(geometry.attributes.aDents?.count >= count))
      geometry.setAttribute(
        'aDents',
        // Some more, so not each car that the visitor leaves needs a new list
        new InstancedBufferAttribute(new Float32Array((count + 16) * 16), 16)
      )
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
