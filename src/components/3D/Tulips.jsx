import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, Object3D } from 'three'
import { shared } from './timeline'
import { createToonMaterial } from './toon'

// Grass strips along the canal: [first x, last x, middle z]. They are 0.15 wide.
const BEDS = [
  [-12.9, -1.95, -1.775],
  [1.95, 3, -1.775],
  [-12.9, -1.95, 1.675]
]
const GRASS_Y = 1.253
const COLORS = ['#ff9f45', '#ffd34d', '#ff8fb1', '#fff3e0', '#c58be0']
const SPACING = 0.085

/** Beds of tulips. They bend in the wind, in the vertex shader. */
export function Tulips() {
  const stems = useRef()
  const flowers = useRef()
  const places = useMemo(
    () =>
      BEDS.flatMap(([from, to, z]) =>
        Array.from({ length: Math.floor((to - from) / SPACING) * 2 }, (_, i) => {
          const x = from + Math.floor(i / 2) * SPACING + (Math.random() - 0.5) * 0.04
          // One colour for each metre, as in a real tulip field
          const color = COLORS[Math.abs(Math.floor(x)) % COLORS.length]
          return {
            position: [x, GRASS_Y, z + (i % 2 ? 0.032 : -0.032) + (Math.random() - 0.5) * 0.02],
            height: 0.8 + Math.random() * 0.45,
            color
          }
        })
      ),
    []
  )
  const materials = useMemo(
    () => ({ stem: swaying({ color: '#7dbb6a' }), flower: swaying({ color: '#ffffff' }) }),
    []
  )

  useLayoutEffect(() => {
    const dummy = new Object3D()
    const color = new Color()
    places.forEach(({ position, height, color: name }, i) => {
      dummy.position.set(...position)
      dummy.scale.set(1, height, 1)
      dummy.updateMatrix()
      stems.current.setMatrixAt(i, dummy.matrix)
      flowers.current.setMatrixAt(i, dummy.matrix)
      flowers.current.setColorAt(i, color.set(name))
    })
    stems.current.instanceMatrix.needsUpdate = true
    flowers.current.instanceMatrix.needsUpdate = true
    flowers.current.instanceColor.needsUpdate = true
  }, [places])

  return (
    <group>
      <instancedMesh
        ref={stems}
        args={[undefined, undefined, places.length]}
        material={materials.stem}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.004, 0.009, 0.12, 4]} onUpdate={standOnGround} />
      </instancedMesh>
      <instancedMesh
        ref={flowers}
        args={[undefined, undefined, places.length]}
        material={materials.flower}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.024, 0.014, 0.042, 6]} onUpdate={putOnStem} />
      </instancedMesh>
    </group>
  )
}

const moveOnce = height => geometry => {
  if (geometry.userData.moved) return
  geometry.translate(0, height, 0)
  geometry.userData.moved = true
}
const standOnGround = moveOnce(0.06)
const putOnStem = moveOnce(0.135)

function swaying(parameters) {
  const material = createToonMaterial(parameters)
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = shared.uTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wind = sin(uTime * 1.6 + instanceMatrix[3].x * 2.0) + 0.4 * sin(uTime * 3.1 + instanceMatrix[3].x * 7.0);
        transformed.x += wind * position.y * position.y * 0.9;`
      )
  }
  material.customProgramCacheKey = () => 'tulip'
  return material
}
