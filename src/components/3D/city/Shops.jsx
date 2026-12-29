import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, MeshStandardMaterial, Shape } from 'three'
import { bend, STOPS, STOP_WIDTH } from '../ride/map'
import { shared } from '../ride/journey'
import { createMesher } from './mesher'
import { BookStand } from './BookStand'
import { ROWS } from './streets'

const WHITE = '#ffffff'
const DARK = '#1d2126'

/** Flags and lamps that show from far away that this house is special. */
function buildFront(tools, color) {
  const { box, pipe, quad } = tools
  const half = STOP_WIDTH / 2
  for (const side of [-1, 1]) {
    // Banner from the first floor to the third floor
    const x = side * (half - 0.12)
    pipe(
      'model',
      [
        [x, 10.3, 0],
        [x, 10.3, 1.35]
      ],
      0.035,
      DARK
    )
    pipe(
      'model',
      [
        [x, 5.4, 0],
        [x, 5.4, 1.35]
      ],
      0.035,
      DARK
    )
    for (let i = 0; i < 8; i++) {
      const [a, b] = [i, i + 1].map(n => 5.4 + n * 0.6125)
      const paint = i % 2 ? WHITE : color
      quad(
        'banner',
        [
          [x, a, 1.3],
          [x, a, 0.15],
          [x, b, 0.15],
          [x, b, 1.3]
        ],
        paint
      )
    }
    // Lamps and flower tubs next to the shop window
    box('glow', [x - 0.12, 2.3, 0.1], [x + 0.12, 2.65, 0.34], '#ffe3a3')
    box('model', [x - 0.3, 0.1, 0.35], [x + 0.3, 0.6, 0.95], color, 'b')
    for (let i = 0; i < 22; i++) {
      const [fx, fz] = [x - 0.24 + ((i * 7) % 11) * 0.048, 0.4 + ((i * 5) % 9) * 0.06]
      pipe(
        'model',
        [
          [fx, 0.58, fz],
          [fx, 0.78 + (i % 3) * 0.05, fz],
          [fx, 0.88 + (i % 3) * 0.05, fz]
        ],
        [0.012, 0.045, 0.02],
        i % 2 ? WHITE : color,
        6
      )
    }
  }
  // Letters of light around the sign
  for (let i = 0; i <= 16; i++) {
    const x = -half + 0.25 + ((STOP_WIDTH - 0.5) * i) / 16
    for (const y of [3.13, 4.34])
      box('glow', [x - 0.04, y - 0.04, 0.1], [x + 0.04, y + 0.04, 0.18], '#fff1c4', 'f')
  }
}

const WAYPOINT_ARROW = new Shape()
  .moveTo(-0.075, 0.32)
  .lineTo(0.075, 0.32)
  .lineTo(0.075, 0.015)
  .lineTo(0.22, 0.015)
  .lineTo(0, -0.28)
  .lineTo(-0.22, 0.015)
  .lineTo(-0.075, 0.015)
  .lineTo(-0.075, 0.32)

/** A quiet waypoint: a blue downward arrow and a slow, dashed compass ring. */
function PlaceBeacon({ position, phase }) {
  const dashes = useRef()
  const arrow = useRef()

  useFrame(({ camera }) => {
    dashes.current.rotation.y = shared.uTime.value * 0.22 + phase
    arrow.current.quaternion.copy(camera.quaternion)
  })

  return (
    <group position={[position[0], 0.035, position[1]]}>
      <group ref={dashes}>
        {Array.from({ length: 24 }, (_, i) => {
          const angle = (i / 24) * Math.PI * 2
          return (
            <mesh
              key={i}
              position={[Math.sin(angle) * 0.92, 0.012, Math.cos(angle) * 0.92]}
              rotation-y={angle}
            >
              <boxGeometry args={[0.035, 0.018, 0.11]} />
              <meshBasicMaterial color="#2f80ed" toneMapped={false} />
            </mesh>
          )
        })}
      </group>
      <mesh ref={arrow} position-y={0.72} renderOrder={2}>
        <shapeGeometry args={[WAYPOINT_ARROW]} />
        <meshBasicMaterial
          color="#2f80ed"
          side={DoubleSide}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}

/** The shops with the content: banners, lamps and a light on the street. */
export function Shops() {
  const [shops, materials] = useMemo(() => {
    const found = Object.entries(STOPS).map(([name, { shop, color, v }]) => {
      const [front, turn] = ROWS.find(row => row[2] === name)
      const mesher = createMesher()
      buildFront(mesher.standing(shop, front, turn), color)
      return {
        name,
        row: [shop, front, turn],
        front: mesher.build(),
        stop: bend(shop, v)
      }
    })
    const paint = options =>
      new MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1.6, ...options })
    const glow = paint({ roughness: 0.4 })
    // The light has the colour of the vertices
    glow.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += vColor * 0.9;'
      )
    }
    return [
      found,
      {
        model: paint({ roughness: 0.35 }),
        glow,
        banner: paint({ roughness: 0.9, side: DoubleSide })
      }
    ]
  }, [])

  return shops.map(({ name, row, front, stop }, i) => (
    <group key={name}>
      {Object.entries(front).map(([part, geometry]) => (
        <mesh key={part} geometry={geometry} material={materials[part]} castShadow receiveShadow />
      ))}
      <PlaceBeacon position={stop} phase={i * 1.8} />
      {/* In front of the shop window, which is left of the door */}
      {name === 'books' && <BookStand place={row} x={-0.65} />}
    </group>
  ))
}
