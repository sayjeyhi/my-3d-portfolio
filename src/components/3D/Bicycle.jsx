import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, MeshStandardMaterial, sRGBEncoding } from 'three'
import { createMesher } from './city/mesher'
import { bike, journey } from './ride/journey'

/**
 * Dutch city bike in metres. It stands on y = 0 and looks along +z.
 * The riding pose of the avatar uses the same anchors.
 */
export const BIKE = {
  wheelRadius: 0.35,
  frontWheel: [0, 0.35, 0.56],
  backWheel: [0, 0.35, -0.52],
  crank: [0, 0.3, -0.03],
  crankLength: 0.17,
  pedalX: 0.13,
  saddle: [0, 0.92, -0.24],
  grip: [0.31, 1.07, 0.12]
}
/** Turn of the crank for each metre. */
export const PEDAL_RATIO = 1.1
const BLACK = '#17191b'
const STEEL = '#b9bec2'
const LEATHER = '#6b4226'

/** The pedal of one side, for a turn of the crank. `side` is 1 for the left foot and -1 for the right. */
export const pedalPosition = (side, turn) => [
  side * BIKE.pedalX,
  BIKE.crank[1] - Math.cos(turn) * BIKE.crankLength * side,
  BIKE.crank[2] - Math.sin(turn) * BIKE.crankLength * side
]

const circle = (radius, parts, from = 0, to = Math.PI * 2, [x, y, z] = [0, 0, 0]) =>
  Array.from({ length: parts + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / parts
    return [x, y + Math.sin(angle) * radius, z + Math.cos(angle) * radius]
  })

function addWheel({ pipe }, fine) {
  pipe('bike', circle(0.328, fine ? 40 : 16), 0.022, BLACK, fine ? 10 : 4)
  pipe('bike', circle(0.3, fine ? 40 : 16), 0.011, STEEL, fine ? 6 : 3)
  pipe(
    'bike',
    [
      [-0.05, 0, 0],
      [0.05, 0, 0]
    ],
    0.028,
    STEEL,
    fine ? 12 : 5
  )
  const spokes = fine ? 28 : 8
  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * Math.PI * 2
    const side = i % 2 ? 0.03 : -0.03
    pipe(
      'bike',
      [
        [side, 0, 0],
        [0, Math.sin(angle) * 0.3, Math.cos(angle) * 0.3]
      ],
      fine ? 0.0016 : 0.003,
      STEEL,
      3
    )
  }
}

function addFrame({ pipe, box, at }, color, fine) {
  const { frontWheel, backWheel, crank, saddle } = BIKE
  const sides = fine ? 14 : 5
  const tube = (points, radius, paint = color) => pipe('bike', points, radius, paint, sides)
  const head = [0, 0.84, 0.36]
  const seat = [0, 0.78, -0.2]
  tube([crank, seat], 0.018)
  tube([seat, [saddle[0], saddle[1] - 0.03, saddle[2]]], 0.013, STEEL)
  // Low, curved tube of a Dutch grandma bike
  tube([crank, [0, 0.36, 0.14], [0, 0.55, 0.28], head], 0.021)
  tube(
    [
      [0, 0.5, -0.1],
      [0, 0.52, 0.12],
      [0, 0.68, 0.28],
      [0, 0.9, 0.34]
    ],
    0.015
  )
  tube(
    [
      [0, 0.76, 0.385],
      [0, 0.98, 0.33]
    ],
    0.024
  )
  tube(
    [
      [0, 0.98, 0.33],
      [0, 1.13, 0.3]
    ],
    0.014,
    STEEL
  )
  for (const x of [-0.055, 0.055]) {
    tube(
      [
        [x, 0.76, 0.39],
        [x, 0.55, 0.46],
        [x, frontWheel[1], frontWheel[2]]
      ],
      0.012
    )
    tube(
      [
        [x, crank[1], crank[2]],
        [x, backWheel[1], backWheel[2]]
      ],
      0.011
    )
    tube(
      [
        [x, seat[1] - 0.05, seat[2]],
        [x, backWheel[1], backWheel[2]]
      ],
      0.009
    )
    // Luggage rack
    tube(
      [
        [x * 1.2, 0.76, -0.3],
        [x * 1.2, 0.76, -0.86]
      ],
      0.006,
      BLACK
    )
    tube(
      [
        [x, backWheel[1], backWheel[2]],
        [x * 1.2, 0.76, -0.74]
      ],
      0.005,
      BLACK
    )
  }
  for (const z of [-0.36, -0.5, -0.64, -0.78])
    tube(
      [
        [-0.066, 0.76, z],
        [0.066, 0.76, z]
      ],
      0.005,
      BLACK
    )
  // Handlebar that bends back to the rider
  for (const side of [-1, 1]) {
    tube(
      [
        [0, 1.13, 0.3],
        [side * 0.1, 1.145, 0.335],
        [side * 0.2, 1.14, 0.33],
        [side * 0.28, 1.11, 0.26],
        [side * 0.31, 1.07, 0.14]
      ],
      0.011,
      STEEL
    )
    tube(
      [
        [side * 0.309, 1.075, 0.16],
        [side * 0.312, 1.065, 0.1],
        [side * 0.314, 1.055, 0.03]
      ],
      [0.017, 0.019, 0.017],
      LEATHER
    )
    // Brake lever
    tube(
      [
        [side * 0.27, 1.11, 0.27],
        [side * 0.33, 1.085, 0.21],
        [side * 0.345, 1.06, 0.09]
      ],
      0.005,
      STEEL
    )
  }
  // Mudguards, chain case, stand
  tube(circle(0.375, fine ? 18 : 6, 0.5, 2.5, frontWheel), 0.018, color)
  tube(circle(0.375, fine ? 22 : 7, 0.6, 3.5, backWheel), 0.018, color)
  box('bike', [-0.085, 0.26, -0.56], [-0.06, 0.37, 0.05], BLACK)
  tube(
    [
      [0.07, 0.3, -0.4],
      [0.16, 0.3, -0.5]
    ],
    0.008,
    STEEL
  )
  // Saddle
  tube(
    [
      [0, 0.905, -0.37],
      [0, 0.91, -0.36],
      [0, 0.94, -0.3],
      [0, 0.93, -0.18],
      [0, 0.92, -0.08],
      [0, 0.919, -0.07]
    ],
    // Closed at both ends
    [0, 0.03, 0.085, 0.05, 0.022, 0],
    LEATHER
  )
  // Lights
  tube(
    [
      [0, 0.93, 0.4],
      [0, 0.93, 0.44],
      [0, 0.93, 0.475]
    ],
    [0.02, 0.045, 0.048],
    BLACK
  )
  tube(
    [
      [0, 0.93, 0.476],
      [0, 0.93, 0.482]
    ],
    [0.044, 0.001],
    '#fff4cf'
  )
  tube(
    [
      [0, 0.68, -0.885],
      [0, 0.68, -0.91]
    ],
    [0.03, 0.005],
    '#c22a22'
  )

  if (!fine) return
  // Crate with flowers on the front rack
  const crate = at(0, 0.86, 0.66)
  const [wide, deep, high] = [0.2, 0.15, 0.2]
  crate.box('bike', [-wide, 0, -deep], [wide, 0.015, deep], '#7a5230')
  for (const side of [-1, 1]) {
    for (const y of [0.02, 0.085, 0.15]) {
      crate.box(
        'bike',
        [-wide, y, side * deep - 0.007],
        [wide, y + 0.05, side * deep + 0.007],
        '#8a5f38'
      )
      crate.box(
        'bike',
        [side * wide - 0.007, y, -deep],
        [side * wide + 0.007, y + 0.05, deep],
        '#80572f'
      )
    }
  }
  const flowers = ['#e8743c', '#e9b43f', '#d9536b', '#f0e6d2', '#b6578f', '#e8743c', '#e9b43f']
  for (let i = 0; i < 22; i++) {
    const [x, z] = [
      Math.sin(i * 2.4) * 0.155 * Math.sqrt((i + 1) / 22),
      Math.cos(i * 2.4) * 0.115 * Math.sqrt((i + 1) / 22)
    ]
    const y = high + 0.02 + 0.05 * Math.abs(Math.sin(i * 1.7))
    crate.pipe(
      'bike',
      [
        [x * 0.7, 0.03, z * 0.7],
        [x, y, z]
      ],
      0.004,
      '#4d7a3a',
      4
    )
    crate.pipe(
      'bike',
      [
        [x, y - 0.016, z],
        [x, y + 0.004, z],
        [x, y + 0.022, z],
        [x, y + 0.026, z]
      ],
      [0.008, 0.026, 0.02, 0.002],
      flowers[i % 7],
      8
    )
    crate.pipe(
      'bike',
      [
        [x * 0.9, y - 0.09, z],
        [x * 1.15, y - 0.02, z * 1.2]
      ],
      [0.016, 0.002],
      '#55853f',
      4
    )
  }
  tube(
    [
      [0, 0.85, 0.5],
      [0, 0.85, 0.8]
    ],
    0.01,
    BLACK
  )
  tube(
    [
      [0, 0.85, 0.78],
      [0, 0.4, 0.58]
    ],
    0.007,
    BLACK
  )
  // Bell
  tube(
    [
      [0.13, 1.155, 0.335],
      [0.13, 1.172, 0.33]
    ],
    0.012,
    STEEL
  )
  tube(
    [
      [0.13, 1.17, 0.33],
      [0.13, 1.18, 0.33],
      [0.13, 1.196, 0.33],
      [0.13, 1.203, 0.33]
    ],
    [0.031, 0.031, 0.02, 0.001],
    '#c9973c'
  )
  // Case of the display
  at(0, 1.165, 0.3).box('bike', [-0.05, -0.02, -0.032], [0.05, 0.004, 0.032], BLACK)
}

/** Whole bike as one simple geometry, for the bikes of other people. */
export function buildStreetBike() {
  const mesher = createMesher()
  addFrame(mesher.world, '#2f3438', false)
  for (const wheel of [BIKE.frontWheel, BIKE.backWheel]) addWheel(mesher.world.at(...wheel), false)
  addCrank(mesher.world.at(...BIKE.crank), false)
  return mesher.build().bike
}

function addCrank({ pipe, box }, fine) {
  pipe(
    'bike',
    [
      [-0.08, 0, 0],
      [0.08, 0, 0]
    ],
    0.014,
    STEEL,
    fine ? 10 : 4
  )
  for (const side of [-1, 1]) {
    const y = -side * BIKE.crankLength
    pipe(
      'bike',
      [
        [side * 0.08, 0, 0],
        [side * 0.08, y, 0]
      ],
      0.01,
      STEEL,
      fine ? 8 : 4
    )
    box(
      'bike',
      [side * BIKE.pedalX - 0.05, y - 0.012, -0.04],
      [side * BIKE.pedalX + 0.05, y + 0.012, 0.04],
      BLACK
    )
  }
}

function buildParts() {
  const [frame, wheel, crank] = [createMesher(), createMesher(), createMesher()]
  addFrame(frame.world, '#1f4a45', true)
  addWheel(wheel.world, true)
  addCrank(crank.world, true)
  return [frame, wheel, crank].map(mesher => mesher.build().bike)
}

/** The bike of the visitor. The wheels and the pedals follow the ride, a display shows the speed. */
export function Bicycle() {
  const [frame, wheel, crank] = useMemo(buildParts, [])
  const material = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.35 }),
    []
  )
  const display = useMemo(createDisplay, [])
  const front = useRef()
  const back = useRef()
  const pedals = useRef()

  useFrame(() => {
    front.current.rotation.x = back.current.rotation.x = bike.ridden / BIKE.wheelRadius
    pedals.current.rotation.x = bike.ridden * PEDAL_RATIO
    display.show(journey.phase === 'ride' ? Math.round(Math.abs(bike.speed) * 3.6) : 0)
  })

  return (
    <>
      <mesh castShadow receiveShadow geometry={frame} material={material} />
      <mesh
        ref={front}
        castShadow
        geometry={wheel}
        material={material}
        position={BIKE.frontWheel}
      />
      <mesh ref={back} castShadow geometry={wheel} material={material} position={BIKE.backWheel} />
      <mesh ref={pedals} castShadow geometry={crank} material={material} position={BIKE.crank} />
      <mesh position={[0, 1.17, 0.3]} rotation={[-Math.PI / 2, 0, Math.PI]}>
        <planeGeometry args={[0.092, 0.056]} />
        <meshBasicMaterial map={display.texture} toneMapped={false} />
      </mesh>
    </>
  )
}

function createDisplay() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 156
  const context = canvas.getContext('2d')
  const texture = new CanvasTexture(canvas)
  texture.encoding = sRGBEncoding
  let shown = -1
  return {
    texture,
    show(speed) {
      if (speed === shown) return
      shown = speed
      context.fillStyle = '#0b1210'
      context.fillRect(0, 0, 256, 156)
      context.fillStyle = '#e8fff4'
      context.textAlign = 'right'
      context.font = '700 118px Inter, Arial, sans-serif'
      context.fillText(speed, 160, 118)
      context.textAlign = 'left'
      context.font = '600 34px Inter, Arial, sans-serif'
      context.fillStyle = '#7fd6b0'
      context.fillText('km/h', 170, 116)
      texture.needsUpdate = true
    }
  }
}
