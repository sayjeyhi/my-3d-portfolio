import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei/core/RoundedBox'
import { MathUtils } from 'three'
import { NOISE } from './city/materials'
import { createMaterial } from './material'
import { GRAIN } from './office/materials'
import { ParticleField } from './ParticleField'

/**
 * Floor and small things around the desk. The walls belong to the house, and the furniture to `office/Interior`. All numbers are in the local space
 * of the office model: the floor top is y = 0.131.
 */
const FLOOR_Y = 0.131
const ANCHORS = {
  mug: [0.33, 1.195, -0.47],
  lamp: [-1.53, 1.72, -0.67],
  rug: [-0.45, FLOOR_Y, 0.42]
}

const COLORS = {
  floor: '#e0b585',
  rugOuter: '#f3b95f',
  rugMiddle: '#fff4dd',
  rugInner: '#6fb3b8',
  mug: '#3f8fa0'
}

const STEAM = `
  float life = fract(t * 0.22 + seed.x);
  p = vec3(sin(life * 7.0 + seed.y * 6.28) * 0.025 * life, life * 0.34, cos(life * 6.0 + seed.z * 6.28) * 0.02 * life);
  size *= 0.5 + life * 1.6;
  alpha = 0.06 * sin(life * 3.1416);
`

export function OfficeRoom({ isLampOn }) {
  const lampLight = useRef()
  const lampAmount = useMemo(() => ({ value: 1 }), [])
  const materials = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(COLORS).map(([name, color]) => [name, createMaterial({ color })])
      ),
    []
  )

  useFrame((_, delta) => {
    lampAmount.value = MathUtils.damp(lampAmount.value, isLampOn ? 1 : 0, 6, delta)
    lampLight.current.intensity = 0.55 * lampAmount.value
  })

  return (
    <group>
      <Floor material={materials.floor} />

      <group position={ANCHORS.rug}>
        {[
          ['rugOuter', 0.78],
          ['rugMiddle', 0.64],
          ['rugInner', 0.5]
        ].map(([name, radius], index) => (
          <mesh key={name} position-y={0.006 + index * 0.006} material={materials[name]}>
            <cylinderGeometry args={[radius, radius, 0.012, 40]} />
          </mesh>
        ))}
      </group>

      <group position={ANCHORS.mug}>
        <mesh position-y={0.05} material={materials.mug}>
          <cylinderGeometry args={[0.045, 0.038, 0.1, 16]} />
        </mesh>
        <mesh position={[0.05, 0.05, 0]} material={materials.mug}>
          <torusGeometry args={[0.026, 0.008, 6, 14]} />
        </mesh>
        <group position-y={0.1}>
          <ParticleField count={26} size={0.075} motion={STEAM} colors={['#ffffff', '#ffe3c4']} />
        </group>
      </group>

      <group position={ANCHORS.lamp}>
        <pointLight
          ref={lampLight}
          color="#ffc891"
          distance={4.2}
          decay={1.6}
          position={[0.12, 0, 0.12]}
        />
      </group>
    </group>
  )
}

/** Wooden floor. The plank lines come from the shader, so they cost no geometry. */
function Floor({ material }) {
  useMemo(() => {
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLocal;${NOISE}${GRAIN}`)
        .replace(
          '#include <color_fragment>',
          `float row = floor(vLocal.z * 5.0);
          float along = vLocal.x * 0.9 + fract(sin(row * 12.99) * 43.7) * 3.0;
          float tone = fract(sin(dot(vec2(row, floor(along)), vec2(12.98, 78.23))) * 437.5);
          diffuseColor.rgb *= (0.8 + 0.26 * tone) * mix(vec3(0.72, 0.68, 0.62), vec3(1.14), grainOf(vec2(vLocal.x / 1.5 + row * 3.7, vLocal.z / 1.5)));
          float gap = max(step(0.965, fract(vLocal.z * 5.0)), step(0.988, fract(along)));
          diffuseColor.rgb *= 1.0 - 0.45 * gap;`
        )
    }
    material.customProgramCacheKey = () => 'planks'
  }, [material])

  return (
    <RoundedBox
      args={[7.6, 0.16, 6.2]}
      radius={0.05}
      position={[1.95, FLOOR_Y - 0.08, 1.92]}
      material={material}
    />
  )
}
