import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { MathUtils, Vector3 } from 'three'
import { createToonMaterial } from './toon'
import { ParticleField } from './ParticleField'

/**
 * Diorama room around the desk. All numbers are in the local space of the office model:
 * the floor top is y = 0.131, the back wall faces +z and the side wall faces +x.
 */
const FLOOR_Y = 0.131
const BACK_WALL_Z = -1.11
const SIDE_WALL_X = -1.79
const ANCHORS = {
  window: [SIDE_WALL_X, 1.92, 0.5],
  shelf: [-0.33, 2.32, BACK_WALL_Z],
  mug: [0.33, 1.195, -0.47],
  lamp: [-1.53, 1.72, -0.67],
  rug: [-0.45, FLOOR_Y, 0.42],
  breeze: [0.66, 2.5, -0.72]
}

const COLORS = {
  wall: '#f4e6d2',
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
  const sideWall = useRef()
  const cameraInRoom = useMemo(() => new Vector3(), [])
  const lampAmount = useMemo(() => ({ value: 1 }), [])
  const breezeAmount = useMemo(() => ({ value: 0 }), [])
  const materials = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(COLORS).map(([name, color]) => [name, createToonMaterial({ color })])
      ),
    []
  )

  useFrame(({ camera }, delta) => {
    lampAmount.value = MathUtils.damp(lampAmount.value, isLampOn ? 1 : 0, 6, delta)
    breezeAmount.value = MathUtils.damp(breezeAmount.value, isFanOn ? 1 : 0, 3, delta)
    lampLight.current.intensity = 0.55 * lampAmount.value

    // The menu moves the camera behind the side wall. Fold the wall down, so it does not hide the desk.
    sideWall.current.parent.worldToLocal(cameraInRoom.copy(camera.position))
    const isBehindWall = cameraInRoom.x < SIDE_WALL_X
    sideWall.current.scale.y = MathUtils.damp(
      sideWall.current.scale.y,
      isBehindWall ? 0.001 : 1,
      7,
      delta
    )
    sideWall.current.visible = sideWall.current.scale.y > 0.01
  })

  return (
    <group>
      <Floor material={materials.floor} />
      <RoundedBox
        args={[3.33, 3, 0.08]}
        radius={0.03}
        position={[-0.205, FLOOR_Y + 1.5, BACK_WALL_Z - 0.04]}
        material={materials.wall}
      />
      {/* Lower wall panels and their rails */}
      <mesh position={[-0.165, FLOOR_Y + 0.42, BACK_WALL_Z + 0.01]} material={materials.wainscot}>
        <boxGeometry args={[3.25, 0.84, 0.02]} />
      </mesh>
      <mesh position={[-0.165, FLOOR_Y + 0.86, BACK_WALL_Z + 0.015]} material={materials.trim}>
        <boxGeometry args={[3.25, 0.04, 0.03]} />
      </mesh>

      {/* Side wall. The outer group sits on the floor, so the wall can fold down into it */}
      <group ref={sideWall} position-y={FLOOR_Y}>
        <group position-y={-FLOOR_Y}>
          <RoundedBox
            args={[0.08, 3, 2.35]}
            radius={0.03}
            position={[SIDE_WALL_X - 0.04, FLOOR_Y + 1.5, -0.015]}
            material={materials.wall}
          />
          <mesh position={[SIDE_WALL_X + 0.01, FLOOR_Y + 0.42, 0.02]} material={materials.wainscot}>
            <boxGeometry args={[0.02, 0.84, 2.26]} />
          </mesh>
          <mesh position={[SIDE_WALL_X + 0.015, FLOOR_Y + 0.86, 0.02]} material={materials.trim}>
            <boxGeometry args={[0.03, 0.04, 2.26]} />
          </mesh>
          <CityWindow frame={materials.trim} />
        </group>
      </group>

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
      args={[3.37, 0.16, 2.39]}
      radius={0.05}
      position={[-0.185, FLOOR_Y - 0.08, 0.005]}
      material={material}
    />
  )
}

/** Window with a painted view of the green houses of Assendelft. */
function CityWindow({ frame }) {
  return (
    <group position={ANCHORS.window} rotation-y={Math.PI / 2}>
      <mesh position-z={0.012}>
        <planeGeometry args={[0.92, 1.12]} />
        <shaderMaterial
          toneMapped={false}
          vertexShader={`
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            varying vec2 vUv;
            float hash(float n) { return fract(sin(n * 91.7) * 437.58); }
            // Row of stepped-gable houses. Returns the roof height at x.
            float roofs(float x, float count, float base) {
              float id = floor(x * count);
              float f = abs(fract(x * count) - 0.5) * 2.0;
              return base + hash(id + count) * 0.1 + 0.1 * floor((1.0 - f) * 4.0) / 4.0;
            }
            void main() {
              vec2 p = vUv;
              vec3 color = mix(vec3(0.72, 0.9, 0.93), vec3(0.16, 0.5, 0.78), smoothstep(0.2, 1.0, p.y));
              color = mix(color, vec3(1.0, 0.93, 0.7), step(length((p - vec2(0.7, 0.8)) * vec2(0.82, 1.0)), 0.07));
              color = mix(color, vec3(0.42, 0.62, 0.68), step(p.y, roofs(p.x + 0.13, 6.0, 0.3)));
              float front = step(p.y, roofs(p.x, 4.0, 0.12));
              color = mix(color, vec3(0.2, 0.42, 0.36), front);
              vec2 grid = vec2(p.x * 12.0, p.y * 16.0);
              vec2 cell = floor(grid);
              vec2 inside = step(0.28, fract(grid)) * step(fract(grid), vec2(0.72, 0.78));
              float on = step(0.3, hash(cell.x + cell.y * 17.0));
              color = mix(color, vec3(0.95, 0.9, 0.78), inside.x * inside.y * on * front * step(cell.y + 1.0, 16.0 * roofs(p.x, 4.0, 0.0) + 1.0));
              gl_FragColor = vec4(color, 1.0);
              #include <encodings_fragment>
            }
          `}
        />
      </mesh>
      {/* Frame: left, right, bottom sill, top, two bars */}
      {[
        [-0.49, 0, 0.07, 1.26, 0.07],
        [0.49, 0, 0.07, 1.26, 0.07],
        [0, -0.6, 1.16, 0.07, 0.15],
        [0, 0.6, 1.05, 0.07, 0.07],
        [0, 0, 0.035, 1.14, 0.04],
        [0, 0.12, 0.94, 0.035, 0.04]
      ].map(([x, y, width, height, depth]) => (
        <mesh key={`${x},${y},${width}`} position={[x, y, depth / 2]} material={frame}>
          <boxGeometry args={[width, height, depth]} />
        </mesh>
      ))}
    </group>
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
