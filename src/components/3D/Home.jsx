import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, MeshPhysicalMaterial, sRGBEncoding } from 'three'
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
const PLASTER = '#efe3cf'
const OAK = '#a87a4d'
const WALNUT = '#7a5230'
const BRASS = '#c9a24a'
const TEAL = '#7fb0ac'
const FLOOR = 0.12
// Inside of the room
const ROOM = { left: -2.5, right: 2.5, back: -4.34, front: -0.3, top: 3.05 }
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
  // Wooden panels go around the whole room, also behind the desk
  const panels = (tools, x0, x1) => {
    tools.box('paint', [x0, FLOOR, 0], [x1, rail - 0.02, 0.013], TEAL, 'fb')
    tools.box('paint', [x0, rail - 0.02, 0], [x1, rail + 0.01, 0.022], '#ffffff', 'fb')
    tools.box('paint', [x0, FLOOR, 0.01], [x1, FLOOR + 0.1, 0.028], '#ffffff', 'fb')
  }
  panels(world.at(left, 0, 0, Math.PI / 2), -front, -back)
  panels(world.at(right, 0, 0, -Math.PI / 2), back, front)
  panels(world.at(0, 0, back), left, right)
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
  addFurniture(world)
  // Door mat
  world.box('cloth', [1.05, FLOOR, -1.0], [1.95, FLOOR + 0.015, -0.42], '#4a3f33', 'b')
}

/** Leaves of a house plant that bend out of a pot. */
function addPlant(tools, random, { height, leaves, wide, pot }) {
  const { quad, pipe } = tools
  pipe(
    'stone',
    [
      [0, 0, 0],
      [0, pot * 1.5, 0],
      [0, pot * 1.55, 0]
    ],
    [pot * 0.75, pot, pot * 0.86],
    '#c4643f',
    14
  )
  pipe(
    'cloth',
    [
      [0, pot * 1.4, 0],
      [0, pot * 1.42, 0]
    ],
    [pot * 0.9, 0.001],
    '#33261b',
    12
  )
  for (let i = 0; i < leaves; i++) {
    const leaf = tools.at(0, pot * 1.4, 0, i * 2.4)
    const [rise, out] = [height * random.between(0.55, 1), height * random.between(0.18, 0.5)]
    const color = random.pick(['#3f7a3d', '#4f8f48', '#2f6235', '#5e9a4c'])
    const at = t => [out * t * t * 1.3, rise * (t - 0.28 * t * t * t)]
    leaf.pipe(
      'cloth',
      [
        [0, 0, 0],
        [0, at(0.5)[1], at(0.5)[0]]
      ],
      0.006,
      '#4b7a3a',
      4
    )
    const widths = [0, 0.75, 1, 0.65, 0]
    for (let k = 0; k < 4; k++) {
      const [a, b] = [k, k + 1].map(n => at(0.4 + 0.15 * n))
      const [wa, wb] = [widths[k] * wide, widths[k + 1] * wide]
      leaf.quad(
        'cloth',
        [
          [-wa - 0.001, a[1], a[0]],
          [wa + 0.001, a[1], a[0]],
          [wb + 0.001, b[1], b[0]],
          [-wb - 0.001, b[1], b[0]]
        ],
        color
      )
    }
  }
}

function addFurniture(world) {
  const { left, back, front, top } = ROOM
  const random = createRandom(21)
  const { box, pipe, at } = world

  // Sideboard at the left wall, with a record player, books and a plant
  const board = at(left, FLOOR, -1.95, Math.PI / 2)
  board.box('paint', [-0.8, 0.16, 0.03], [0.8, 0.66, 0.44], OAK)
  for (let i = 0; i < 4; i++) {
    const x = -0.79 + i * 0.395
    board.box('paint', [x + 0.01, 0.18, 0.44], [x + 0.385, 0.64, 0.455], '#b98a5b', 'f')
    board.box('metal', [x + 0.17, 0.57, 0.455], [x + 0.225, 0.58, 0.475], BRASS, 'f')
  }
  for (const x of [-0.72, 0.72])
    for (const z of [0.08, 0.38])
      board.pipe(
        'paint',
        [
          [x, 0, z],
          [x * 0.97, 0.17, z]
        ],
        [0.012, 0.02],
        WALNUT
      )
  board.box('paint', [-0.62, 0.66, 0.08], [-0.2, 0.74, 0.4], WALNUT)
  board.pipe(
    'metal',
    [
      [-0.45, 0.74, 0.24],
      [-0.45, 0.752, 0.24],
      [-0.45, 0.753, 0.24]
    ],
    [0.14, 0.14, 0.001],
    '#141414',
    28
  )
  board.pipe(
    'metal',
    [
      [-0.45, 0.752, 0.24],
      [-0.45, 0.756, 0.24],
      [-0.45, 0.757, 0.24]
    ],
    [0.045, 0.045, 0.001],
    '#c8402f',
    20
  )
  board.pipe(
    'metal',
    [
      [-0.25, 0.77, 0.13],
      [-0.27, 0.775, 0.28],
      [-0.36, 0.765, 0.3]
    ],
    0.006,
    '#d5d5d5'
  )
  let x = 0.05
  for (const [width, height, color] of [
    [0.04, 0.24, '#294a63'],
    [0.03, 0.2, '#c9a24a'],
    [0.045, 0.26, '#7a2f28'],
    [0.035, 0.22, '#e4dcc8'],
    [0.04, 0.25, '#3f5a42']
  ]) {
    board.box('paint', [x, 0.66, 0.1], [x + width, 0.66 + height, 0.29], color)
    x += width + 0.002
  }
  addPlant(board.at(0.55, 0.66, 0.24), random, { height: 0.42, leaves: 11, wide: 0.05, pot: 0.09 })

  // Reading corner next to the front window
  const chair = at(-1.98, FLOOR, -0.86, 2.35)
  const cloth = '#c26a43'
  chair.box('cloth', [-0.36, 0.2, -0.32], [0.36, 0.42, 0.34], cloth)
  chair.box('cloth', [-0.29, 0.42, -0.2], [0.29, 0.49, 0.35], '#d07d54')
  chair.box('cloth', [-0.36, 0.3, -0.42], [0.36, 0.92, -0.24], cloth)
  for (const side of [-1, 1]) {
    chair.box('cloth', [side * 0.36 - 0.06, 0.2, -0.36], [side * 0.36 + 0.06, 0.6, 0.32], cloth)
    for (const z of [-0.3, 0.28])
      chair.pipe(
        'paint',
        [
          [side * 0.32, 0, z],
          [side * 0.3, 0.21, z]
        ],
        [0.012, 0.022],
        WALNUT
      )
  }
  chair.box('cloth', [-0.2, 0.49, -0.22], [0.2, 0.78, -0.12], '#e9d9b4')
  pipe(
    'metal',
    [
      [-2.32, FLOOR, -1.0],
      [-2.32, FLOOR + 0.02, -1.0],
      [-2.32, FLOOR + 0.021, -1.0]
    ],
    [0.14, 0.14, 0.01],
    '#23262a',
    20
  )
  pipe(
    'metal',
    [
      [-2.32, FLOOR, -1.0],
      [-2.32, 1.62, -1.0]
    ],
    0.012,
    BRASS,
    8
  )
  pipe(
    'cloth',
    [
      [-2.32, 1.5, -1.0],
      [-2.32, 1.76, -1.0]
    ],
    [0.17, 0.11],
    '#f6e3b8',
    20
  )

  // Sofa, cushions and a low table at the back wall
  const sofa = at(1.22, FLOOR, back + 0.03)
  const blue = '#3f6f78'
  sofa.box('cloth', [-0.8, 0.16, 0.04], [0.8, 0.4, 0.82], blue)
  sofa.box('cloth', [-0.8, 0.4, 0.04], [0.8, 0.84, 0.26], blue)
  for (const side of [-1, 1]) {
    sofa.box('cloth', [side * 0.8 - 0.08, 0.16, 0.04], [side * 0.8 + 0.08, 0.6, 0.82], blue)
    sofa.box('cloth', [side * 0.37 - 0.34, 0.4, 0.27], [side * 0.37 + 0.34, 0.5, 0.84], '#4b7f88')
    for (const z of [0.12, 0.74])
      sofa.pipe(
        'paint',
        [
          [side * 0.74, 0, z],
          [side * 0.74, 0.17, z]
        ],
        0.02,
        WALNUT
      )
  }
  sofa.at(-0.52, 0.5, 0.36, 0.2).box('cloth', [-0.19, 0, -0.06], [0.19, 0.36, 0.06], '#e2a63d')
  sofa.at(0.5, 0.5, 0.36, -0.25).box('cloth', [-0.19, 0, -0.06], [0.19, 0.36, 0.06], '#efe3cf')
  const table = at(1.2, FLOOR, -2.95)
  table.pipe(
    'paint',
    [
      [0, 0.36, 0],
      [0, 0.4, 0],
      [0, 0.401, 0]
    ],
    [0.36, 0.36, 0.001],
    OAK,
    28
  )
  for (let i = 0; i < 3; i++) {
    const angle = i * 2.09
    table.pipe(
      'paint',
      [
        [Math.cos(angle) * 0.3, 0, Math.sin(angle) * 0.3],
        [Math.cos(angle) * 0.2, 0.37, Math.sin(angle) * 0.2]
      ],
      0.016,
      WALNUT
    )
  }
  table.at(0.08, 0.4, 0.05, 0.5).box('paint', [-0.12, 0, -0.09], [0.12, 0.03, 0.09], '#294a63')
  addPlant(at(0.06, FLOOR, -4.02), random, { height: 1.35, leaves: 15, wide: 0.1, pot: 0.17 })

  // Rug that joins the desk, the sofa and the door
  const [near, far] = [-1.55, -3.35]
  box('cloth', [0.1, FLOOR, far], [2.05, FLOOR + 0.014, near], '#d9c8a4', 'b')
  for (const [edge, color] of [
    [0.09, '#2f6f73'],
    [0.15, '#d9c8a4'],
    [0.19, '#c26a43'],
    [0.23, '#e7dabd']
  ])
    box(
      'cloth',
      [0.1 + edge, FLOOR, far + edge],
      [2.05 - edge, FLOOR + 0.014 + edge * 0.02, near - edge],
      color,
      'b'
    )

  // Curtains at the large window
  const [windowLeft, windowRight, , windowTop] = WINDOW
  pipe(
    'metal',
    [
      [windowLeft - 0.4, windowTop + 0.12, front - 0.09],
      [windowRight + 0.4, windowTop + 0.12, front - 0.09]
    ],
    0.014,
    BRASS,
    8
  )
  for (const [from, to] of [
    [windowLeft - 0.36, windowLeft + 0.02],
    [windowRight - 0.02, windowRight + 0.36]
  ]) {
    const folds = 16
    for (let i = 0; i < folds; i++) {
      const [a, b] = [i, i + 1].map(n => [
        from + ((to - from) * n) / folds,
        front - 0.09 + 0.035 * Math.sin(n * 1.7)
      ])
      world.quad(
        'cloth',
        [
          [b[0], FLOOR + 0.03, b[1]],
          [a[0], FLOOR + 0.03, a[1]],
          [a[0], windowTop + 0.12, a[1]],
          [b[0], windowTop + 0.12, b[1]]
        ],
        i % 2 ? '#e8d6b2' : '#dfcba3'
      )
    }
  }
  // Plants on the window sill
  for (const px of [-1.7, -0.1])
    addPlant(at(px, 0.85, -0.4), random, { height: 0.26, leaves: 9, wide: 0.03, pot: 0.06 })

  // Lamps on wires
  for (const [lx, lz, low] of [
    [1.2, -2.95, 1.95],
    [-0.9, -2.2, 2.2]
  ]) {
    pipe(
      'metal',
      [
        [lx, low + 0.2, lz],
        [lx, top, lz]
      ],
      0.005,
      '#17191b',
      4
    )
    pipe(
      'cloth',
      [
        [lx, low, lz],
        [lx, low + 0.14, lz],
        [lx, low + 0.21, lz]
      ],
      [0.19, 0.12, 0.03],
      '#174a3b',
      24
    )
    pipe(
      'cloth',
      [
        [lx, low + 0.02, lz],
        [lx, low + 0.05, lz]
      ],
      [0.05, 0.03],
      '#fff3cf',
      12
    )
  }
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
      <Pictures />
      <group {...OFFICE}>
        <Office />
      </group>
      <pointLight
        position={[-1.7, 2.1, -1.7]}
        color="#ffe8cf"
        intensity={0.8}
        distance={5}
        decay={1.6}
      />
      <pointLight
        position={[0.9, 2.5, -2]}
        color="#ffe8cf"
        intensity={1.5}
        distance={8}
        decay={1.5}
      />
    </>
  )
}
