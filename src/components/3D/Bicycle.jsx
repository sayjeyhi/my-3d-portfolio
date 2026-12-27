import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { createBlocks } from './blocks'
import { journey } from './timeline'
import { createToonMaterial } from './toon'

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
  grip: [0.27, 1.1, 0.24]
}
const BLACK = '#3c444c'
const STEEL = '#c3ccd0'

/** The pedal of one side, for a turn of the crank. `side` is 1 for the left foot and -1 for the right. */
export const pedalPosition = (side, turn) => [
  side * BIKE.pedalX,
  BIKE.crank[1] - Math.cos(turn) * BIKE.crankLength * side,
  BIKE.crank[2] - Math.sin(turn) * BIKE.crankLength * side
]

function buildWheel() {
  const { rod, merge } = createBlocks()
  const point = (i, count, radius) => {
    const angle = (i / count) * Math.PI * 2
    return [0, Math.sin(angle) * radius, Math.cos(angle) * radius]
  }
  for (let i = 0; i < 18; i++) {
    rod(0.026, point(i, 18, 0.325), point(i + 1, 18, 0.325), BLACK)
    if (i % 2) rod(0.006, [0, 0, 0], point(i, 18, 0.32), STEEL)
  }
  rod(0.03, [-0.05, 0, 0], [0.05, 0, 0], STEEL)
  return merge()
}

function buildFrame(color) {
  const { box, rod, ball, merge } = createBlocks()
  const { frontWheel, backWheel, crank, saddle, grip } = BIKE
  const head = [0, 0.86, 0.34]
  const seat = [0, 0.8, -0.2]
  rod(0.024, crank, seat, color)
  rod(0.026, crank, head, color)
  rod(0.022, [0, 0.62, -0.13], [0, 0.92, 0.32], color)
  rod(0.02, seat, saddle, STEEL)
  rod(0.022, head, [0, 1.1, 0.25], color)
  for (const x of [-0.05, 0.05]) {
    rod(0.014, [x, 0.8, 0.36], [x, frontWheel[1], frontWheel[2]], color)
    rod(0.013, [x, crank[1], crank[2]], [x, backWheel[1], backWheel[2]], color)
    rod(0.013, [x, seat[1] - 0.06, seat[2]], [x, backWheel[1], backWheel[2]], color)
  }
  // Handlebar that bends to the rider
  rod(0.014, [-0.2, 1.12, 0.32], [0.2, 1.12, 0.32], STEEL)
  for (const side of [-1, 1]) {
    rod(0.014, [side * 0.2, 1.12, 0.32], [side * grip[0], grip[1], grip[2]], STEEL)
    rod(0.02, [side * grip[0], grip[1], grip[2] + 0.02], [side * 0.28, 1.09, 0.13], '#8a5a3c')
  }
  box([0.17, 0.06, 0.26], saddle, '#8a5a3c')
  // Mudguards, chain case, luggage rack, lights
  for (const [, y, z] of [frontWheel, backWheel]) {
    for (let i = 0; i < 5; i++) {
      const [a, b] = [i, i + 1].map(k => {
        const angle = 0.35 + (k / 5) * 2.3
        return [0, y + Math.sin(angle) * 0.385, z - Math.cos(angle) * 0.385]
      })
      rod(0.03, a, b, color)
    }
  }
  box([0.03, 0.12, 0.5], [-0.07, 0.32, -0.26], color)
  box([0.17, 0.025, 0.4], [0, 0.78, -0.55], BLACK)
  ball(0.05, [0, 0.95, 0.42], '#fff1b8')
  ball(0.03, [0, 0.72, -0.76], '#f2716b')
  // Crate with flowers on the front
  box([0.36, 0.2, 0.26], [0, 0.98, 0.58], '#d9a870')
  ;['#ff9f45', '#ff8fb1', '#ffd34d', '#c58be0', '#ff8fb1'].forEach((flower, i) =>
    ball(0.06, [-0.13 + i * 0.065, 1.11 + (i % 2) * 0.03, 0.55 + (i % 3) * 0.04], flower)
  )
  return merge()
}

function buildCrank() {
  const { box, rod, merge } = createBlocks()
  for (const side of [-1, 1]) {
    const y = -side * BIKE.crankLength
    rod(0.013, [side * 0.07, 0, 0], [side * 0.07, y, 0], STEEL)
    box([0.1, 0.025, 0.09], [side * BIKE.pedalX, y, 0], BLACK)
  }
  return merge()
}

const useBikeModels = color =>
  useMemo(() => ({ frame: buildFrame(color), wheel: buildWheel(), crank: buildCrank() }), [color])

/** The bike of the avatar. The wheels and the pedals follow the ride. */
export function Bicycle() {
  const models = useBikeModels('#3f8fa0')
  const material = useMemo(() => createToonMaterial({ vertexColors: true }), [])
  const front = useRef()
  const back = useRef()
  const crank = useRef()

  useFrame(() => {
    front.current.rotation.x = back.current.rotation.x = journey.ridden / BIKE.wheelRadius
    crank.current.rotation.x = journey.ridden * PEDAL_RATIO
  })

  return (
    <>
      <mesh castShadow geometry={models.frame} material={material} />
      <mesh
        ref={front}
        castShadow
        geometry={models.wheel}
        material={material}
        position={BIKE.frontWheel}
      />
      <mesh
        ref={back}
        castShadow
        geometry={models.wheel}
        material={material}
        position={BIKE.backWheel}
      />
      <mesh
        ref={crank}
        castShadow
        geometry={models.crank}
        material={material}
        position={BIKE.crank}
      />
    </>
  )
}
/** Turn of the crank for each metre. */
export const PEDAL_RATIO = 1.1

/** Bikes that other people parked along the canal. */
const PARKED = [
  [-10.15, 0.1, '#e2794f'],
  [-9.75, -0.05, '#6b7a86'],
  [-9.3, 0.12, '#7fb8a2'],
  [-8.9, 0, '#f0b94f']
]
export function ParkedBicycles() {
  return PARKED.map(([x, turn, color]) => <ParkedBicycle key={x} x={x} turn={turn} color={color} />)
}

function ParkedBicycle({ x, turn, color }) {
  const models = useBikeModels(color)
  const material = useMemo(() => createToonMaterial({ vertexColors: true }), [])
  return (
    <group position={[x, 1.27, -2.32]} rotation={[0, turn, 0.12]} scale={0.5}>
      <mesh castShadow geometry={models.frame} material={material} />
      <mesh castShadow geometry={models.wheel} material={material} position={BIKE.frontWheel} />
      <mesh castShadow geometry={models.wheel} material={material} position={BIKE.backWheel} />
      <mesh geometry={models.crank} material={material} position={BIKE.crank} />
    </group>
  )
}
