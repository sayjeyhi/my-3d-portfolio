import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, MeshStandardMaterial, Shape } from 'three'
import { angleAt, bend, STOPS, STOP_WIDTH } from '../ride/map'
import { shared } from '../ride/journey'
import { createMesher } from './mesher'
import { ROWS } from './streets'

const WHITE = '#ffffff'
const DARK = '#1d2126'

/** Laptop with code on its screen. All models are about 2.4 m wide, stand around the origin and look to +z. */
function laptop({ box, at }, color) {
  box('model', [-1.2, -0.85, -0.7], [1.2, -0.75, 0.75], '#cfd6dc')
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 9; i++)
      box(
        'model',
        [-1.02 + i * 0.23, -0.75, -0.5 + row * 0.2],
        [-0.84 + i * 0.23, -0.72, -0.35 + row * 0.2],
        DARK,
        'b'
      )
  box('model', [-0.3, -0.75, 0.36], [0.3, -0.735, 0.66], '#aab3bb', 'b')
  box('model', [-1.2, -0.75, -0.76], [1.2, 0.85, -0.68], '#cfd6dc')
  box('model', [-1.12, -0.66, -0.69], [1.12, 0.77, -0.665], DARK, 'f')
  // </>
  const bar = (x, y, length, turn) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const [dx, dy] = [(cos * length) / 2, (sin * length) / 2]
    at(0, 0, 0).pipe(
      'glow',
      [
        [x - dx, y - dy, -0.62],
        [x + dx, y + dy, -0.62]
      ],
      0.055,
      color,
      8
    )
  }
  for (const side of [-1, 1]) {
    bar(side * 0.62, 0.2, 0.44, -side * 0.75)
    bar(side * 0.62, -0.09, 0.44, side * 0.75)
  }
  bar(0, 0.055, 0.78, 1.25)
}

/** Microphone of a speaker. */
function microphone({ pipe }, color) {
  const ball = Array.from({ length: 11 }, (_, i) => (i / 10) * Math.PI)
  pipe(
    'model',
    ball.map(a => [0, 0.55 - Math.cos(a) * 0.56, 0]),
    ball.map(a => 0.03 + 0.5 * Math.sin(a)),
    '#aeb6bd',
    20
  )
  for (const y of [0.35, 0.55, 0.75])
    pipe(
      'glow',
      [
        [0, y - 0.03, 0],
        [0, y + 0.03, 0]
      ],
      y === 0.55 ? 0.55 : 0.52,
      color,
      24
    )
  pipe(
    'model',
    [
      [0, 0.1, 0],
      [0, -0.05, 0]
    ],
    [0.36, 0.3],
    DARK,
    20
  )
  pipe(
    'model',
    [
      [0, -0.05, 0],
      [0, -1.15, 0]
    ],
    [0.27, 0.17],
    DARK,
    20
  )
  pipe(
    'model',
    [
      [0, -1.15, 0],
      [0, -1.151, 0]
    ],
    [0.17, 0.001],
    DARK,
    20
  )
  // Sound
  for (const side of [-1, 1])
    for (const radius of [0.85, 1.15])
      pipe(
        'glow',
        Array.from({ length: 9 }, (_, i) => {
          const angle = (i / 8 - 0.5) * 1.3
          return [side * Math.cos(angle) * radius, 0.55 + Math.sin(angle) * radius, 0]
        }),
        0.05,
        color,
        8
      )
}

/** Letter with a seal. */
function envelope({ box, pipe, face }, color) {
  box('model', [-1.2, -0.8, -0.12], [1.2, 0.8, 0.12], WHITE)
  for (const z of [0.13, -0.13]) {
    pipe(
      'glow',
      [
        [-1.14, 0.74, z],
        [0, -0.12, z],
        [1.14, 0.74, z]
      ],
      0.05,
      color,
      8
    )
    for (const side of [-1, 1])
      pipe(
        'model',
        [
          [side * 1.14, -0.74, z],
          [side * 0.3, 0.06, z]
        ],
        0.028,
        '#c3ccd6',
        6
      )
  }
  const seal = Array.from({ length: 24 }, (_, i) => [
    Math.cos(i * 0.2618) * 0.24,
    -0.1 + Math.sin(i * 0.2618) * 0.24
  ])
  face('glow', seal, 0.2, color)
  face('glow', seal, -0.2, color, true)
}

const MODELS = { projects: laptop, talks: microphone, contact: envelope }

/** Flags, lamps and a carpet that show from far away that this house is special. */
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
  // Carpet over the pavement
  box('model', [-1.7, 0.02, 0.1], [1.7, 0.135, 2], color, 'b')
  for (const x of [-1.55, 1.45]) box('model', [x, 0.03, 0.12], [x + 0.1, 0.142, 1.98], WHITE, 'b')
  // Letters of light around the sign
  for (let i = 0; i <= 16; i++) {
    const x = -half + 0.25 + ((STOP_WIDTH - 0.5) * i) / 16
    for (const y of [3.13, 4.34])
      box('glow', [x - 0.04, y - 0.04, 0.1], [x + 0.04, y + 0.04, 0.18], '#fff1c4', 'f')
  }
}

/** Middle of the turning models, and how much larger than life they are. */
const HEIGHT = 6.1
const SIZE = 1.25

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

/** The three shops with the content: a large turning model, banners, and a light on the street. */
export function Shops() {
  const spinners = useRef([])
  const [shops, materials] = useMemo(() => {
    const found = Object.entries(STOPS).map(([name, { shop, color, v }]) => {
      const [front, turn] = ROWS.find(row => row[2] === name)
      const mesher = createMesher()
      buildFront(mesher.standing(shop, front, turn), color)
      const model = createMesher()
      MODELS[name](model.world, color)
      const out = turn ? -1.9 : 1.9
      return {
        name,
        color,
        front: mesher.build(),
        model: model.build(),
        turn: turn + angleAt(shop),
        place: bend(shop, front + out),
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

  useFrame(() => {
    const time = shared.uTime.value
    spinners.current.forEach((spinner, i) => {
      spinner.rotation.y = shops[i].turn + 0.65 * Math.sin(time * 0.7 + i)
      spinner.position.y = HEIGHT + 0.12 * Math.sin(time * 1.4 + i)
    })
  })

  return shops.map(({ name, color, front, model, place, stop }, i) => (
    <group key={name}>
      {Object.entries(front).map(([part, geometry]) => (
        <mesh key={part} geometry={geometry} material={materials[part]} castShadow receiveShadow />
      ))}
      <group
        ref={item => (spinners.current[i] = item)}
        position={[place[0], HEIGHT, place[1]]}
        scale={SIZE}
      >
        {Object.entries(model).map(([part, geometry]) => (
          <mesh key={part} geometry={geometry} material={materials[part]} castShadow />
        ))}
      </group>
      <PlaceBeacon position={stop} phase={i * 1.8} />
    </group>
  ))
}
