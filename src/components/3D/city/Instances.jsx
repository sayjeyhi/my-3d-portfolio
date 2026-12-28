import { useLayoutEffect, useRef } from 'react'
import { Color, Object3D } from 'three'
import { angleAt, bend, heightAt } from '../ride/map'

const dummy = new Object3D()
const color = new Color()

/** Many copies of one mesh. `places` are [u, v, turn, size, height above the street], `matrix` moves the part inside of its model.
 * With `isOnSlope` it follows the slope of the bridges. */
export function Instances({
  places,
  geometry,
  material,
  matrix,
  tints,
  lift = 0,
  isOnSlope,
  ...props
}) {
  const mesh = useRef()
  useLayoutEffect(() => {
    places.forEach(([u, v, turn, size, raised = 0], i) => {
      const [x, z] = bend(u, v)
      // A bike on a bridge has both wheels on the slope
      const [du, dv] = isOnSlope ? [Math.sin(turn) / 2, Math.cos(turn) / 2] : [0, 0]
      const [front, back] = [heightAt(u + du, v + dv), heightAt(u - du, v - dv)]
      dummy.position.set(x, (front + back) / 2 + raised + lift, z)
      dummy.rotation.set(-Math.atan(front - back), turn + angleAt(u), 0, 'YXZ')
      dummy.scale.setScalar(size)
      dummy.updateMatrix()
      if (matrix) dummy.matrix.multiply(matrix)
      mesh.current.setMatrixAt(i, dummy.matrix)
      if (tints) mesh.current.setColorAt(i, color.set(tints[i % tints.length]))
    })
    mesh.current.instanceMatrix.needsUpdate = true
  }, [places])
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, places.length]}
      frustumCulled={false}
      castShadow
      receiveShadow
      {...props}
    />
  )
}
