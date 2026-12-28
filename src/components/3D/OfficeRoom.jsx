import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei/core/RoundedBox'
import { MathUtils } from 'three'
import { createMaterial } from './material'
import { ParticleField } from './ParticleField'

/**
 * Floor and small things around the desk. The walls belong to the house. All numbers are in the local space
 * of the office model: the floor top is y = 0.131 and the back wall faces +z.
 */
const FLOOR_Y = 0.131
const BACK_WALL_Z = -1.11
const ANCHORS = {
  shelf: [-0.33, 2.32, BACK_WALL_Z],
  mug: [0.33, 1.195, -0.47],
  lamp: [-1.53, 1.72, -0.67],
  rug: [-0.45, FLOOR_Y, 0.42],
  breeze: [0.66, 2.5, -0.72]
}

const COLORS = {
  wainscot: '#8fc1bd',
  trim: '#ffffff',
  floor: '#e0b585',
  rugOuter: '#f3b95f',
  rugMiddle: '#fff4dd',
  rugInner: '#6fb3b8',
  wood: '#c99461',
  leaf: '#4fae6d',
  mug: '#3f8fa0'
}

const STEAM = `
  float life = fract(t * 0.22 + seed.x);
  p = vec3(sin(life * 7.0 + seed.y * 6.28) * 0.025 * life, life * 0.34, cos(life * 6.0 + seed.z * 6.28) * 0.02 * life);
  size *= 0.5 + life * 1.6;
  alpha = 0.06 * sin(life * 3.1416);
`

const BREEZE = `
  float life = fract(t * (0.35 + 0.25 * seed.w) + seed.x);
  p = vec3((seed.y - 0.5) * 0.7, -1.1 * life * life - 0.1, 1.3 * life + (seed.z - 0.5) * 0.1);
  p.x += sin(life * 8.0 + seed.y * 9.0) * 0.06;
  alpha = 0.7 * sin(life * 3.1416);
`

export function OfficeRoom({ isLampOn, isFanOn }) {
  const lampLight = useRef()
  const lampAmount = useMemo(() => ({ value: 1 }), [])
  const breezeAmount = useMemo(() => ({ value: 0 }), [])
  const materials = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(COLORS).map(([name, color]) => [name, createMaterial({ color })])
      ),
    []
  )

  useFrame((_, delta) => {
    lampAmount.value = MathUtils.damp(lampAmount.value, isLampOn ? 1 : 0, 6, delta)
    breezeAmount.value = MathUtils.damp(breezeAmount.value, isFanOn ? 1 : 0, 3, delta)
    lampLight.current.intensity = 0.55 * lampAmount.value
  })

  return (
    <group>
      <Floor material={materials.floor} />
      <Shelf materials={materials} />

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
          color="#ffab52"
          distance={4.2}
          decay={1.6}
          position={[0.12, 0, 0.12]}
        />
      </group>

      <group position={ANCHORS.breeze}>
        <ParticleField
          count={90}
          size={0.035}
          motion={BREEZE}
          colors={['#c9f3ff', '#ffffff']}
          amount={breezeAmount}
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
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
        .replace(
          '#include <color_fragment>',
          `float row = floor(vLocal.z * 5.0);
          float along = vLocal.x * 0.9 + fract(sin(row * 12.99) * 43.7) * 3.0;
          float tone = fract(sin(dot(vec2(row, floor(along)), vec2(12.98, 78.23))) * 437.5);
          diffuseColor.rgb *= 0.86 + 0.22 * tone;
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

// [x, width, height, colour] of each book, from the left end of the shelf
const BOOKS = [
  [-0.32, 0.05, 0.2, 'rugInner'],
  [-0.265, 0.045, 0.24, 'mug'],
  [-0.21, 0.055, 0.18, 'trim'],
  [-0.155, 0.045, 0.22, 'wainscot'],
  [-0.1, 0.05, 0.19, 'rugOuter']
]

function Shelf({ materials }) {
  return (
    <group position={ANCHORS.shelf}>
      <mesh position={[0, 0, 0.09]} material={materials.wood}>
        <boxGeometry args={[0.86, 0.035, 0.18]} />
      </mesh>
      {BOOKS.map(([x, width, height, color]) => (
        <mesh key={x} position={[x, height / 2 + 0.018, 0.09]} material={materials[color]}>
          <boxGeometry args={[width, height, 0.13]} />
        </mesh>
      ))}
      <mesh position={[0.24, 0.07, 0.09]} material={materials.trim}>
        <cylinderGeometry args={[0.06, 0.045, 0.1, 12]} />
      </mesh>
      {[
        [0.24, 0.17, 0.09, 0.075],
        [0.2, 0.14, 0.12, 0.05],
        [0.285, 0.14, 0.11, 0.055]
      ].map(([x, y, z, radius]) => (
        <mesh key={x} position={[x, y, z]} material={materials.leaf}>
          <icosahedronGeometry args={[radius, 0]} />
        </mesh>
      ))}
    </group>
  )
}
