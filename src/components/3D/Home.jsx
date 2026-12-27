import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MeshPhysicalMaterial } from 'three'
import { useCityMaterials } from './city/materials'
import { addWall, addHouse } from './city/houses'
import { createMesher } from './city/mesher'
import { createRandom } from './city/random'
import { HOME_WIDTH } from './city/streets'
import { Office } from './Office'
import { journey } from './ride/journey'
import { DOOR } from './ride/walk'

/** Place and size of the office model in the house. Its avatar was 1.5 times as large as a person. */
export const OFFICE = { position: [-1.3, 0.033, -3.6], scale: 1 / 1.5 }

const WHITE = '#eeeae0'
const PLASTER = '#efe5d5'
const TEAL = '#7fb0ac'
const FLOOR = 0.12
// Inside of the room
const ROOM = { left: -2.5, right: 2.5, back: -4.36, front: -0.3, top: 3.05 }
// [left, right, bottom, top]
const WINDOW = [-1.95, 0.15, 0.85, 2.75]
const DOORWAY = [DOOR.x - DOOR.width - 0.02, DOOR.x + 0.02, FLOOR, FLOOR + DOOR.height]
const LIGHT = [DOORWAY[0], DOORWAY[1], DOORWAY[3], 3.05]

/** Front of the ground floor: a large window and the door that the visitor opens. */
function drawFront(tools, { half, height, tint }) {
  const { box, quad } = tools
  const hole = [DOORWAY[0], DOORWAY[1], FLOOR, LIGHT[3]]
  addWall(tools, 'brick', tint, [-half, half, 0, height], [WINDOW, hole])
  box('stone', [-half, 0, 0], [DOORWAY[0] - 0.2, 0.42, 0.04], '#8d8a83', 'fb')
  box('stone', [DOORWAY[1] + 0.2, 0, 0], [half, 0.42, 0.04], '#8d8a83', 'fb')
  for (const [left, right, bottom, top] of [WINDOW, hole]) {
    const [near, far] = [0, ROOM.front]
    quad(
      'paint',
      [
        [left, bottom, near],
        [left, bottom, far],
        [left, top, far],
        [left, top, near]
      ],
      WHITE
    )
    quad(
      'paint',
      [
        [right, bottom, far],
        [right, bottom, near],
        [right, top, near],
        [right, top, far]
      ],
      WHITE
    )
    quad(
      'paint',
      [
        [left, top, far],
        [right, top, far],
        [right, top, near],
        [left, top, near]
      ],
      WHITE
    )
    quad(
      'paint',
      [
        [left, bottom, near],
        [right, bottom, near],
        [right, bottom, far],
        [left, bottom, far]
      ],
      WHITE
    )
  }
  // Window frame
  const [left, right, bottom, top] = WINDOW
  for (const x of [left + 0.04, -1.25, -0.55, right - 0.04])
    box('paint', [x - 0.035, bottom, -0.2], [x + 0.035, top, -0.12], WHITE)
  for (const y of [bottom + 0.04, 2.22, top - 0.04])
    box('paint', [left, y - 0.035, -0.2], [right, y + 0.035, -0.12], WHITE)
  box('stone', [left - 0.1, bottom - 0.1, -0.05], [right + 0.1, bottom, 0.1], WHITE, 'f')
  box('paint', [left - 0.1, bottom - 0.05, -0.5], [right + 0.1, bottom, -0.3], WHITE)
  // Door frame, window above the door, step, house number
  for (const side of [0, 1]) {
    const x = DOORWAY[side] + (side ? 0.1 : -0.1)
    box('stone', [x - 0.1, 0, -0.02], [x + 0.1, LIGHT[3] + 0.12, 0.07], WHITE, 'f')
  }
  box(
    'stone',
    [DOORWAY[0] - 0.3, LIGHT[3] + 0.12, -0.02],
    [DOORWAY[1] + 0.3, LIGHT[3] + 0.3, 0.18],
    WHITE,
    'f'
  )
  box('paint', [LIGHT[0], LIGHT[2], -0.22], [LIGHT[1], LIGHT[2] + 0.07, -0.1], WHITE)
  box('stone', [DOORWAY[0] - 0.2, 0, -0.05], [DOORWAY[1] + 0.2, FLOOR, 0.42], '#7f7d78', 'b')
  box('metal', [DOORWAY[1] + 0.27, 1.62, 0], [DOORWAY[1] + 0.47, 1.76, 0.02], '#1f3f7a', 'f')
  // Wall lamp
  box('metal', [DOORWAY[0] - 0.42, 2.2, 0], [DOORWAY[0] - 0.3, 2.26, 0.2], '#17191b', 'f')
  box('sign', [DOORWAY[0] - 0.43, 1.94, 0.1], [DOORWAY[0] - 0.29, 2.18, 0.24], '#ffffff')
}

function buildRoom(mesher) {
  const { world } = mesher
  const { left, right, back, front, top } = ROOM
  const rail = 0.7
  // Walls that look into the room
  const wall = (tools, x0, x1, holes = []) => {
    addWall(tools, 'stone', PLASTER, [x0, x1, 0, top], holes)
  }
  wall(world.at(left - 0.03, 0, 0, Math.PI / 2), -front, 0.1 - back)
  wall(world.at(right, 0, 0, -Math.PI / 2), back - 0.1, front)
  wall(world.at(0, 0, back - 0.02), left - 0.1, right + 0.1)
  const mirror = ([a, b, c, d]) => [-b, -a, c, d]
  wall(
    world.at(0, 0, front, Math.PI),
    -right,
    -left,
    [WINDOW, [DOORWAY[0], DOORWAY[1], FLOOR, LIGHT[3]]].map(mirror)
  )
  world.quad(
    'stone',
    [
      [left, top, back],
      [right, top, back],
      [right, top, front],
      [left, top, front]
    ],
    '#f3efe6'
  )
  for (let x = left + 0.6; x < right; x += 0.95)
    world.box('paint', [x - 0.07, top - 0.16, back], [x + 0.07, top, front], '#9a724c', 't')
  // Lower panels go on from the office
  const panels = (tools, x0, x1) => {
    tools.box('paint', [x0, FLOOR, 0], [x1, rail - 0.02, 0.013], TEAL, 'fb')
    tools.box('paint', [x0, rail - 0.02, 0], [x1, rail + 0.01, 0.022], '#ffffff', 'fb')
    tools.box('paint', [x0, FLOOR, 0.01], [x1, FLOOR + 0.1, 0.028], '#ffffff', 'fb')
  }
  panels(world.at(left - 0.03, 0, 0, Math.PI / 2), 0.3, 2.83)
  panels(world.at(right, 0, 0, -Math.PI / 2), back, front)
  panels(world.at(0, 0, back - 0.005), -0.35, right)
  panels(world.at(0, 0, front, Math.PI), -DOORWAY[0] + 0.02, -left)
  // Bookcase, coats and a mirror on the right side
  const side = world.at(right, 0, -2.9, -Math.PI / 2)
  side.box('paint', [-0.95, FLOOR, 0.02], [0.95, 2.25, 0.05], '#7a5230', 'f')
  for (const x of [-0.95, 0, 0.92])
    side.box('paint', [x, FLOOR, 0.03], [x + 0.035, 2.25, 0.33], '#8f6440')
  const random = createRandom(9)
  for (let level = 0; level < 6; level++) {
    const y = FLOOR + 0.05 + level * 0.41
    side.box('paint', [-0.95, y - 0.035, 0.03], [0.95, y, 0.33], '#8f6440')
    if (level === 5) break
    for (let x = -0.89; x < 0.86; ) {
      const width = random.between(0.025, 0.055)
      if (Math.abs(x) < 0.07) x = 0.07
      if (random.chance(0.86))
        side.box(
          'paint',
          [x, y, 0.06],
          [x + width, y + random.between(0.2, 0.32), 0.26],
          random.pick([
            '#7a2f28',
            '#294a63',
            '#c9a24a',
            '#e4dcc8',
            '#3f5a42',
            '#1f2226',
            '#a8603a'
          ]),
          'fb'
        )
      x += width + 0.003
    }
  }
  const hall = world.at(right, 0, -1.1, -Math.PI / 2)
  hall.box('paint', [-0.5, 1.62, 0], [0.5, 1.72, 0.03], '#8f6440', 'f')
  for (const x of [-0.38, -0.13, 0.12, 0.37])
    hall.pipe(
      'metal',
      [
        [x, 1.67, 0.03],
        [x, 1.66, 0.09],
        [x, 1.7, 0.11]
      ],
      0.008,
      '#2a2d30'
    )
  hall.pipe(
    'cloth',
    [
      [-0.37, 1.66, 0.09],
      [-0.37, 1.5, 0.1],
      [-0.38, 1.05, 0.11],
      [-0.38, 0.8, 0.11]
    ],
    [0.03, 0.12, 0.13, 0.15],
    '#2b3f52',
    12
  )
  hall.pipe(
    'cloth',
    [
      [0.13, 1.66, 0.09],
      [0.12, 1.52, 0.09],
      [0.12, 1.12, 0.1]
    ],
    [0.03, 0.1, 0.12],
    '#a88a4a',
    12
  )
  // Door mat
  world.box('cloth', [1.05, FLOOR, -1.0], [1.95, FLOOR + 0.015, -0.42], '#4a3f33', 'b')
}

/** Door around its hinge, closed. The room is on the -z side. */
function buildDoor() {
  const mesher = createMesher()
  const { width, height, handle } = DOOR
  const { box, pipe, at } = mesher.world
  const color = '#174a3b'
  box('paint', [-width, 0, -0.025], [0, height, 0.025], color)
  for (const face of [at(-width / 2, 0, 0), at(-width / 2, 0, 0, Math.PI)]) {
    for (const [low, high] of [
      [0.18, 0.92],
      [1.2, 2.18]
    ]) {
      for (const x of [-0.21, 0.21]) {
        face.box('paint', [x - 0.165, low, 0.025], [x + 0.165, high, 0.034], '#113a2e', 'f')
        face.box(
          'paint',
          [x - 0.125, low + 0.04, 0.03],
          [x + 0.125, high - 0.04, 0.046],
          color,
          'f'
        )
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = -width + 0.07
    box(
      'metal',
      [x - 0.025, handle - 0.12, side * 0.028 - 0.004],
      [x + 0.025, handle + 0.1, side * 0.028 + 0.004],
      '#c9a24a'
    )
    pipe(
      'metal',
      [
        [x, handle, side * 0.03],
        [x, handle, side * 0.085],
        [x + 0.05, handle, side * 0.09],
        [x + 0.13, handle, side * 0.085]
      ],
      0.011,
      '#d8b55c',
      10
    )
  }
  box('metal', [-width / 2 - 0.14, 1.03, 0.026], [-width / 2 + 0.14, 1.09, 0.036], '#c9a24a', 'f')
  return mesher.build()
}

/** The house on the canal with the office in it. */
export function Home() {
  const materials = useCityMaterials()
  const door = useRef()
  const [shell, doorParts] = useMemo(() => {
    const mesher = createMesher()
    addHouse(mesher.world, createRandom(4), {
      width: HOME_WIDTH - 0.03,
      ground: drawFront,
      floors: 3,
      gable: 'bell',
      color: '#8a4632'
    })
    buildRoom(mesher)
    return [mesher.build(), buildDoor()]
  }, [])
  const glass = useMemo(
    () =>
      new MeshPhysicalMaterial({
        color: '#dfeaf0',
        transparent: true,
        opacity: 0.13,
        roughness: 0.03,
        depthWrite: false
      }),
    []
  )

  useFrame(() => {
    door.current.rotation.y = -journey.door * DOOR.open
  })

  return (
    <>
      {Object.entries(shell).map(([name, geometry]) => (
        <mesh key={name} geometry={geometry} material={materials[name]} castShadow receiveShadow />
      ))}
      {[WINDOW, LIGHT].map(([left, right, bottom, top]) => (
        <mesh
          key={left}
          material={glass}
          position={[(left + right) / 2, (bottom + top) / 2, -0.16]}
        >
          <planeGeometry args={[right - left, top - bottom]} />
        </mesh>
      ))}
      <group ref={door} position={[DOOR.x, FLOOR, DOOR.z]}>
        {Object.entries(doorParts).map(([name, geometry]) => (
          <mesh
            key={name}
            geometry={geometry}
            material={materials[name]}
            castShadow
            receiveShadow
          />
        ))}
      </group>
      <group {...OFFICE}>
        <Office />
      </group>
      <pointLight
        position={[0.9, 2.5, -2]}
        color="#ffd9a8"
        intensity={1.5}
        distance={8}
        decay={1.5}
      />
    </>
  )
}
