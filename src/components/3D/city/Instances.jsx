import { useLayoutEffect, useRef } from 'react'
import { Color, Object3D } from 'three'
import { angleAt, bend, heightAt } from '../ride/map'

const dummy = new Object3D()
const color = new Color()

/** Many copies of one mesh. `places` are [u, v, turn, size], `matrix` moves the part inside of its model. */
export function Instances({ places, geometry, material, matrix, tints, lift = 0, ...props }) {
  const mesh = useRef()
  useLayoutEffect(() => {
    places.forEach(([u, v, turn, size], i) => {
      const [x, z] = bend(u, v)
      dummy.position.set(x, heightAt(u, v) + lift, z)
      dummy.rotation.set(0, turn + angleAt(u), 0)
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
