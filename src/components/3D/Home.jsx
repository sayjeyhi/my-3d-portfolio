import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, MeshPhysicalMaterial, sRGBEncoding } from 'three'
import { useCityMaterials } from './city/materials'
import { addWall, addHouse } from './city/houses'
import { createMesher } from './city/mesher'
import { createRandom } from './city/random'
import { HOME_WIDTH } from './ride/map'
import { Interior } from './office/Interior'
import { Office } from './Office'
import { journey } from './ride/journey'
import { DOOR } from './ride/walk'
import { ROOM } from './room'

/** Place and size of the office model in the house. Its avatar was 1.5 times as large as a person. */
export const OFFICE = { position: [-1.3, 0.033, -3.6], scale: 1 / 1.5 }

const WHITE = '#eeeae0'
const PLASTER = '#efe3cf'
const TEAL = '#7fb0ac'
const FLOOR = 0.12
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

/** Walls that look into the room, with panels, and coats next to the door. */
function addWalls(world) {
  const { left, right, back, front, top } = ROOM
  const rail = 0.7
  const wall = (tools, x0, x1, holes = []) => {
    addWall(tools, 'plaster', PLASTER, [x0, x1, 0, top], holes)
  }
  wall(world.at(left, 0, 0, Math.PI / 2), -front, 0.1 - back)
  wall(world.at(right, 0, 0, -Math.PI / 2), back - 0.1, front)
  wall(world.at(0, 0, back), left - 0.1, right + 0.1)
  const mirror = ([a, b, c, d]) => [-b, -a, c, d]
  wall(
    world.at(0, 0, front, Math.PI),
    -right,
    -left,
    [WINDOW, [DOORWAY[0], DOORWAY[1], FLOOR, LIGHT[3]]].map(mirror)
  )
  // Wooden panels go around the whole room, also behind the desk
  const panels = (tools, x0, x1) => {
    tools.box('enamel', [x0, FLOOR, 0], [x1, rail - 0.02, 0.013], TEAL, 'fb')
    tools.box('enamel', [x0, rail - 0.02, 0], [x1, rail + 0.01, 0.022], '#ffffff', 'fb')
    tools.box('enamel', [x0, FLOOR, 0.01], [x1, FLOOR + 0.1, 0.028], '#ffffff', 'fb')
  }
  panels(world.at(left, 0, 0, Math.PI / 2), -front, -back)
  panels(world.at(right, 0, 0, -Math.PI / 2), back, front)
  panels(world.at(0, 0, back), left, right)
  panels(world.at(0, 0, front, Math.PI), -DOORWAY[0] + 0.02, -left)

  const hall = world.at(right, 0, -1.1, -Math.PI / 2)
  hall.box('wood', [-0.5, 1.62, 0], [0.5, 1.72, 0.03], '#8f6440', 'f')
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
    'fabric',
    [
      [-0.37, 1.66, 0.09],
      [-0.37, 1.5, 0.1],
      [-0.38, 1.05, 0.11],
      [-0.38, 0.8, 0.11]
    ],
    [0.03, 0.12, 0.13, 0.15],
    '#2b3f52',
    24
  )
  hall.pipe(
    'fabric',
    [
      [0.13, 1.66, 0.09],
      [0.12, 1.52, 0.09],
      [0.12, 1.12, 0.1]
    ],
    [0.03, 0.1, 0.12],
    '#a88a4a',
    24
  )
}

const PRINTS = {
  /** Canal belt of Amsterdam, seen from above. */
  map(context, width, height) {
    context.fillStyle = '#e9dfc8'
    context.fillRect(0, 0, width, height)
    context.strokeStyle = '#2f6f86'
    context.lineCap = 'round'
    for (let i = 0; i < 6; i++) {
      context.lineWidth = i === 0 ? 10 : 15 - i
      context.beginPath()
      context.arc(
        width * 0.5,
        height * 0.3,
        width * (0.09 + i * 0.066),
        0.05 - i * 0.02,
        Math.PI - 0.05 + i * 0.02
      )
      context.stroke()
    }
    context.lineWidth = 5
    for (let i = 1; i < 8; i++) {
      const angle = (i / 8) * Math.PI
      context.beginPath()
      context.moveTo(
        width * 0.5 + Math.cos(angle) * width * 0.1,
        height * 0.3 + Math.sin(angle) * width * 0.1
      )
      context.lineTo(
        width * 0.5 + Math.cos(angle) * width * 0.43,
        height * 0.3 + Math.sin(angle) * width * 0.43
      )
      context.stroke()
    }
    context.fillStyle = '#2f6f86'
    context.beginPath()
    context.moveTo(0, height * 0.13)
    context.bezierCurveTo(
      width * 0.3,
      height * 0.26,
      width * 0.7,
      height * 0.2,
      width,
      height * 0.1
    )
    context.lineTo(width, height * 0.19)
    context.bezierCurveTo(width * 0.7, height * 0.3, width * 0.3, height * 0.33, 0, height * 0.22)
    context.fill()
    context.fillStyle = '#c8402f'
    context.beginPath()
    context.arc(width * 0.62, height * 0.52, 11, 0, 7)
    context.fill()
    context.fillStyle = '#1f2f3a'
    context.textAlign = 'center'
    context.font = `600 ${width * 0.115}px Georgia, serif`
    context.fillText('AMSTERDAM', width / 2, height * 0.87)
  },
  /** Three tulips. */
  tulips(context, width, height) {
    context.fillStyle = '#f3ead8'
    context.fillRect(0, 0, width, height)
    ;[
      [0.3, 0.42, '#d9482f'],
      [0.52, 0.3, '#e5a02e'],
      [0.73, 0.46, '#b2456e']
    ].forEach(([x, y, color]) => {
      const [cx, cy, size] = [x * width, y * height, width * 0.1]
      context.strokeStyle = '#3f7a4a'
      context.lineWidth = 9
      context.beginPath()
      context.moveTo(cx, cy + size)
      context.quadraticCurveTo(cx, height * 0.7, width * 0.5, height * 0.92)
      context.stroke()
      context.fillStyle = color
      context.beginPath()
      context.moveTo(cx - size, cy - size * 1.1)
      context.lineTo(cx - size * 0.42, cy - size * 0.35)
      context.lineTo(cx, cy - size * 1.35)
      context.lineTo(cx + size * 0.42, cy - size * 0.35)
      context.lineTo(cx + size, cy - size * 1.1)
      context.bezierCurveTo(
        cx + size * 1.2,
        cy + size * 1.5,
        cx - size * 1.2,
        cy + size * 1.5,
        cx - size,
        cy - size * 1.1
      )
      context.fill()
    })
  },
  /** Row of canal houses. */
  houses(context, width, height) {
    context.fillStyle = '#bfd9dc'
    context.fillRect(0, 0, width, height)
    context.fillStyle = '#f5d98b'
    context.beginPath()
    context.arc(width * 0.76, height * 0.24, width * 0.09, 0, 7)
    context.fill()
    ;['#8f3f2e', '#2f4a57', '#c98a4a', '#5a2f2a', '#7f9a8c'].forEach((color, i) => {
      const [x, size] = [width * (0.06 + i * 0.178), width * 0.17]
      const y = height * (0.42 - (i % 3) * 0.045)
      context.fillStyle = color
      context.fillRect(x, y, size, height * 0.82 - y)
      for (let k = 0; k < 4; k++)
        context.fillRect(
          x + (size * k) / 8,
          y - ((k + 1) * size) / 7,
          size - (size * k) / 4,
          size / 6
        )
      context.fillStyle = '#f6ecd2'
      for (let row = 0; row < 4; row++)
        for (const c of [0.16, 0.58])
          context.fillRect(x + size * c, y + size * (0.2 + row * 0.5), size * 0.24, size * 0.32)
    })
    context.fillStyle = '#3f7f8c'
    context.fillRect(0, height * 0.82, width, height * 0.18)
  },
  /** The three crosses of the city. */
  crosses(context, width, height) {
    context.fillStyle = '#b5302a'
    context.fillRect(0, 0, width, height)
    context.fillStyle = '#17191b'
    context.fillRect(width * 0.3, 0, width * 0.4, height)
    context.strokeStyle = '#ffffff'
    context.lineWidth = width * 0.07
    for (const y of [0.24, 0.5, 0.76]) {
      const [cx, cy, size] = [width / 2, y * height, width * 0.11]
      context.beginPath()
      context.moveTo(cx - size, cy - size)
      context.lineTo(cx + size, cy + size)
      context.moveTo(cx + size, cy - size)
      context.lineTo(cx - size, cy + size)
      context.stroke()
    }
  }
}

/** Framed prints: [print, x, y, z, turn, width, height]. */
const PICTURES = [
  ['map', ROOM.left, 1.55, -3.2, Math.PI / 2, 0.78, 1.04],
  ['houses', ROOM.left, 1.75, -2.3, Math.PI / 2, 0.56, 0.42],
  ['tulips', ROOM.left, 1.68, -1.62, Math.PI / 2, 0.42, 0.56],
  ['crosses', ROOM.left, 1.28, -2.3, Math.PI / 2, 0.24, 0.32],
  ['tulips', 0.85, 1.62, ROOM.back, 0, 0.5, 0.66],
  ['houses', 1.55, 1.62, ROOM.back, 0, 0.7, 0.52]
]

function Pictures() {
  const textures = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(PRINTS).map(([name, draw]) => {
          const [, , , , , width, height] = PICTURES.find(([print]) => print === name)
          const canvas = document.createElement('canvas')
          canvas.width = 512
          canvas.height = Math.round((512 * height) / width)
          draw(canvas.getContext('2d'), canvas.width, canvas.height)
          const texture = new CanvasTexture(canvas)
          texture.encoding = sRGBEncoding
          texture.anisotropy = 8
          return [name, texture]
        })
      ),
    []
  )
  return PICTURES.map(([name, x, y, z, turn, width, height]) => (
    <group key={`${name}${x}${z}`} position={[x, y, z]} rotation-y={turn}>
      <mesh position-z={0.014} castShadow>
        <boxGeometry args={[width + 0.05, height + 0.05, 0.026]} />
        <meshStandardMaterial color="#5b3d26" roughness={0.5} />
      </mesh>
      <mesh position-z={0.0285}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial map={textures[name]} roughness={0.7} />
      </mesh>
    </group>
  ))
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
      <Interior addWalls={addWalls} opening={WINDOW} />
      <Pictures />
      <group {...OFFICE}>
        <Office />
      </group>
      {/* Next to the armchair: it draws a bright edge around Jafar in the talk */}
      <pointLight
        position={[-2.05, 1.75, -0.95]}
        color="#ffdcb0"
        intensity={0.7}
        distance={5}
        decay={1.6}
      />
      {/* From the side of the visitor and a little above the eyes, so the face of Jafar has no black shade */}
      <pointLight
        position={[1.35, 2.15, -0.95]}
        color="#ffeedb"
        intensity={0.7}
        distance={8}
        decay={1.5}
      />
    </>
  )
}
