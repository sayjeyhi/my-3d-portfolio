import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MeshStandardMaterial } from 'three'
import { angleAt, bend, CROSSINGS, HORIZON, RADIUS, VIEW_END } from '../ride/map'
import { shared } from '../ride/journey'
import { isRiver } from './FarCity'
import { Instances } from './Instances'
import { useCityMaterials } from './materials'
import { createMesher } from './mesher'
import { createRandom } from './random'
import { CLOSING_HALF, ROWS as STREET_ROWS } from './streets'

const WALLS = ['#7a3b2a', '#8a4632', '#5e3328', '#94563c', '#c9bfa9', '#a36a4a', '#6b4a3a']
/** Front lines of the simple houses behind the streets: [v, turn]. */
const ROWS = [-52, -94, -136, 87, 129, 171, 213, 255].flatMap(v => [
  [v, 0],
  [v + 2, Math.PI]
])
const MILL = [96, 86]

function buildSimpleHouse() {
  const mesher = createMesher()
  const { box, quad, face, panel } = mesher.world
  box('stone', [-3.2, -2, -9], [3.2, 11, 0], '#ffffff', 'tb')
  face(
    'stone',
    [
      [-3.2, 11],
      [3.2, 11],
      [0, 14.4]
    ],
    0,
    '#ffffff'
  )
  face(
    'stone',
    [
      [-3.2, 11],
      [3.2, 11],
      [0, 14.4]
    ],
    -9,
    '#ffffff',
    true
  )
  quad(
    'stone',
    [
      [3.2, 11, 0.1],
      [3.2, 11, -9],
      [0, 14.5, -9],
      [0, 14.5, 0.1]
    ],
    '#b8a49a'
  )
  quad(
    'stone',
    [
      [-3.2, 11, -9],
      [-3.2, 11, 0.1],
      [0, 14.5, 0.1],
      [0, 14.5, -9]
    ],
    '#b8a49a'
  )
  const back = mesher.world.at(0, 0, -9, Math.PI)
  for (const y of [1, 4.4, 7.6])
    for (const x of [-2, 0, 2]) {
      panel('stone', [x - 0.55, x + 0.55, y, y + 1.9], 0.03, '#3b4046')
      back.panel('stone', [x - 0.55, x + 0.55, y, y + 1.9], 0.03, '#3b4046')
    }
  return mesher.build().stone
}

/** Church tower with a blue crown, after the Westertoren. */
function addTower(tools) {
  const { box, pipe } = tools
  const [brick, white] = ['#7d4a38', '#e4dfd2']
  box('brick', [-5, 0, -5], [5, 34, 5], brick, 'b')
  for (const y of [12, 23, 34]) box('stone', [-5.4, y, -5.4], [5.4, y + 0.9, 5.4], white)
  for (let i = 0; i < 4; i++) {
    const wall = tools.at(0, 0, 0, (i * Math.PI) / 2)
    for (const y of [4, 15, 26]) wall.box('stone', [-1.3, y, 5], [1.3, y + 6, 5.12], '#33383d', 'f')
    wall.pipe(
      'metal',
      [
        [0, 31, 5.05],
        [0, 31, 5.35]
      ],
      1.7,
      '#17304f',
      24
    )
    wall.quad(
      'metal',
      [
        [-1.4, 29.6, 5.37],
        [1.4, 29.6, 5.37],
        [1.4, 32.4, 5.37],
        [-1.4, 32.4, 5.37]
      ],
      '#17304f'
    )
    wall.box('metal', [-0.08, 31, 5.38], [0.08, 32.2, 5.42], '#d8b04a')
    wall.box('metal', [0, 30.92, 5.38], [0.85, 31.08, 5.42], '#d8b04a')
  }
  box('stone', [-3.7, 34.9, -3.7], [3.7, 44, 3.7], white)
  box('stone', [-4, 44, -4], [4, 44.7, 4], white)
  box('stone', [-2.7, 44.7, -2.7], [2.7, 51, 2.7], '#5f7f86')
  box('stone', [-3, 51, -3], [3, 51.6, 3], white)
  pipe(
    'stone',
    [
      [0, 51.6, 0],
      [0, 56, 0],
      [0, 60, 0]
    ],
    [2, 1.7, 1.1],
    '#5f7f86',
    8
  )
  pipe(
    'metal',
    [
      [0, 60, 0],
      [0, 61.2, 0],
      [0, 62.4, 0],
      [0, 63.4, 0]
    ],
    [1.2, 1.9, 1.7, 0.3],
    '#2f64b5',
    14
  )
  pipe(
    'metal',
    [
      [0, 63.4, 0],
      [0, 68, 0]
    ],
    0.09,
    '#d8b04a'
  )
}

function addMill(tools) {
  const { pipe, box } = tools
  pipe(
    'brick',
    [
      [0, 0, 0],
      [0, 9, 0]
    ],
    [6, 5.4],
    '#7d4a38',
    8
  )
  pipe(
    'paint',
    [
      [0, 9, 0],
      [0, 9.2, 0],
      [0, 9.4, 0]
    ],
    [8, 8.1, 5.2],
    '#e4dfd2',
    8
  )
  pipe(
    'cloth',
    [
      [0, 9.3, 0],
      [0, 22, 0]
    ],
    [5, 2.9],
    '#5b4a38',
    8
  )
  pipe(
    'cloth',
    [
      [0, 22, 0],
      [0, 24, 0],
      [0, 25.4, 0]
    ],
    [3.2, 2.8, 0.4],
    '#3f3429',
    8
  )
  box('paint', [-0.4, 22.8, 0], [0.4, 23.6, 4.4], '#2a221b')
}

function buildSails() {
  const mesher = createMesher()
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + 0.4
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const at = (x, y, z) => [x * cos - y * sin, x * sin + y * cos, z]
    mesher.world.pipe('paint', [at(0, 0, 0), at(0, 12, 0)], 0.16, '#5c2320', 5)
    mesher.world.quad(
      'cloth',
      [at(0.1, 2, 0), at(2, 2, 0.2), at(2, 11.8, 0.1), at(0.1, 11.8, 0)],
      '#d9cfb8'
    )
  }
  return mesher.build()
}

/** Everything behind the streets: simple houses, a church, a mill and flat land. */
export function Skyline() {
  const materials = useCityMaterials()
  const sails = useRef()
  const { house, places, solid, mill, wall } = useMemo(() => {
    const random = createRandom(61)
    const found = []
    for (const [v, turn] of ROWS) {
      for (let u = -330; u < 330; u += (6.5 * RADIUS) / (RADIUS + v)) {
        // Keep a street open now and then
        if (Math.abs((u + 1000) % 92) < 8) continue
        // Here are the houses that close the streets across the canal
        const isNear = v > -60 && v < 100
        if (isNear && CROSSINGS.some(crossing => Math.abs(u - crossing) < CLOSING_HALF + 3.5))
          continue
        const [x, z] = bend(u, v)
        if (Math.hypot(x, z) < 430 && !isRiver(x, z))
          found.push([u, v, turn, random.between(0.85, 1.12)])
      }
    }
    // The rows of the streets go on in the haze
    for (const [v, turn] of STREET_ROWS) {
      const width = (6.4 * RADIUS) / (RADIUS + v)
      for (let u = VIEW_END + width / 2; u < HORIZON; u += width)
        found.push([u, v, turn, random.between(1, 1.12)], [-u, v, turn, random.between(1, 1.12)])
    }
    const mesher = createMesher()
    addTower(mesher.standing(-34, -74))
    addMill(mesher.standing(...MILL, Math.PI + 0.6))
    return {
      house: buildSimpleHouse(),
      places: found,
      solid: mesher.build(),
      mill: buildSails(),
      wall: new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
    }
  }, [])
  useFrame(() => {
    sails.current.rotation.z = shared.uTime.value * 0.35
  })
  const [x, z] = bend(...MILL)
  return (
    <>
      <Instances
        places={places}
        geometry={house}
        material={wall}
        tints={WALLS}
        castShadow={false}
      />
      {Object.entries(solid).map(([name, geometry]) => (
        <mesh key={name} geometry={geometry} material={materials[name]} />
      ))}
      <group position={[x, 0, z]} rotation-y={angleAt(MILL[0]) + Math.PI + 0.6}>
        <group ref={sails} position={[0, 23.2, 4.6]}>
          {Object.entries(mill).map(([name, geometry]) => (
            <mesh key={name} geometry={geometry} material={materials[name]} />
          ))}
        </group>
      </group>
    </>
  )
}
