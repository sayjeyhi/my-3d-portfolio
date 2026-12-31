import { createRandom } from '../city/random'
import { ROOM } from '../room'
import { addBook, addBookRow } from './books'
import { disc, profile, softBox, tilt } from './shapes'

const WALNUT = '#6b4326'
const OAK = '#b98a58'
const BRASS = '#c9a24a'
const { left, right, back, front, top } = ROOM

/** Bookcase on the right side. `floor` is the height of the floor. */
function addBookcase(world, floor) {
  const random = createRandom(9)
  const side = world.at(right, floor, -2.9, -Math.PI / 2)
  const [half, high, deep] = [0.95, 2.14, 0.31]
  const board = (x, y, z, size, tone = WALNUT) =>
    softBox(side.at(x, y, z), 'wood', size, tone, {
      radius: 0.004,
      edge: 1,
      shift: random.next() * 9
    })
  for (const x of [-half, 0, half]) board(x, high / 2, deep / 2 + 0.01, [0.032, high, deep])
  side.box('wood', [-half, 0, 0.004], [half, high, 0.014], '#4f301b', 'fblr')
  const LEVELS = 6
  const step = (high - 0.1) / (LEVELS - 1)
  for (let level = 0; level < LEVELS; level++) {
    const y = 0.07 + level * step
    for (const from of [-half, 0]) {
      board(from + half / 2, y, deep / 2 + 0.01, [half - 0.034, 0.026, deep - 0.012])
      if (level === LEVELS - 1) continue
      const shelf = side.at(from + 0.02, y + 0.0135, 0.075)
      // Some shelves are not full: the rest has books that lie
      const isShort = random.chance(0.4)
      addBookRow(shelf, random, isShort ? 0.6 : half - 0.05, step - 0.05)
      if (isShort)
        for (let i = 0; i < 3; i++) {
          const thick = random.between(0.024, 0.04)
          const lying = shelf.at(0.76, 0.02 + i * 0.041, 0.09, random.between(-0.12, 0.12))
          addBook(tilt(lying.at(-0.115, 0, 0), 'z', -Math.PI / 2), i * 5 + level, [
            thick,
            0.23 - i * 0.012,
            0.165
          ])
        }
    }
  }
  // Skirting under the lowest board
  board(0, 0.03, deep - 0.01, [half * 2 - 0.03, 0.06, 0.014], '#5a371f')
}

/** Record player on the sideboard. */
function addRecordPlayer(tools) {
  softBox(tools.at(0, 0.055, 0), 'wood', [0.46, 0.075, 0.36], WALNUT, { radius: 0.012, edge: 3 })
  softBox(tools.at(0, 0.094, 0), 'enamel', [0.445, 0.006, 0.345], '#1c1d20', {
    radius: 0.003,
    edge: 1
  })
  for (const x of [-0.18, 0.18])
    for (const z of [-0.13, 0.13])
      tools.at(x, 0, z).pipe(
        'enamel',
        [
          [0, 0, 0],
          [0, 0.02, 0]
        ],
        [0.018, 0.022],
        '#141416',
        16
      )
  const plate = tools.at(-0.05, 0.097, 0)
  plate.pipe(
    'metal',
    [
      [0, 0, 0],
      [0, 0.014, 0],
      [0, 0.017, 0]
    ],
    [0.157, 0.157, 0.153],
    '#b9bcc0',
    56
  )
  disc(plate, 'metal', 0.153, 0.017, '#8c8f94', 56)
  plate.pipe(
    'vinyl',
    [
      [0, 0.017, 0],
      [0, 0.021, 0]
    ],
    0.149,
    '#0c0c0e',
    56
  )
  disc(plate, 'vinyl', 0.149, 0.021, '#0c0c0e', 56)
  disc(plate, 'enamel', 0.05, 0.0215, '#c8402f', 40)
  disc(plate, 'enamel', 0.021, 0.0218, '#efe0bd', 24)
  plate.pipe(
    'metal',
    [
      [0, 0.02, 0],
      [0, 0.032, 0]
    ],
    [0.0035, 0.002],
    '#e8e8ea',
    10
  )
  // The arm turns on a round foot, with a weight behind it and the needle on the record
  const arm = tools.at(0.165, 0.097, -0.105)
  arm.pipe(
    'metal',
    [
      [0, 0, 0],
      [0, 0.012, 0],
      [0, 0.014, 0]
    ],
    [0.034, 0.034, 0.03],
    '#2a2b2e',
    28
  )
  disc(arm, 'metal', 0.03, 0.014, '#2a2b2e', 28)
  arm.pipe(
    'metal',
    [
      [0, 0.012, 0],
      [0, 0.046, 0],
      [0, 0.049, 0]
    ],
    [0.011, 0.011, 0.004],
    '#c4c7cb',
    18
  )
  arm.pipe(
    'metal',
    [
      [0.012, 0.043, -0.05],
      [0, 0.043, 0],
      [-0.008, 0.042, 0.08],
      [-0.024, 0.039, 0.15],
      [-0.066, 0.033, 0.198]
    ],
    0.0042,
    '#dfe1e4',
    12
  )
  arm.pipe(
    'metal',
    [
      [0.016, 0.043, -0.068],
      [0.014, 0.043, -0.064],
      [0.009, 0.043, -0.036],
      [0.008, 0.043, -0.033]
    ],
    [0.002, 0.0145, 0.0145, 0.002],
    '#6f7276',
    20
  )
  softBox(arm.at(-0.079, 0.031, 0.209, -0.86), 'enamel', [0.016, 0.011, 0.034], '#16171a', {
    radius: 0.003,
    edge: 1
  })
  for (const [x, size] of [
    [0.16, 0.013],
    [0.195, 0.009]
  ])
    tools.at(x, 0.097, 0.14).pipe(
      'metal',
      [
        [0, 0, 0],
        [0, 0.012, 0],
        [0, 0.0125, 0]
      ],
      [size, size * 0.92, 0.001],
      '#c4c7cb',
      20
    )
}

/** Cloth lamp on a thin brass stem, next to the armchair. */
function addFloorLamp(tools) {
  tools.pipe(
    'metal',
    [
      [0, 0, 0],
      [0, 0.014, 0],
      [0, 0.022, 0],
      [0, 0.024, 0]
    ],
    [0.145, 0.145, 0.13, 0.012],
    '#26282c',
    40
  )
  tools.pipe(
    'metal',
    [
      [0, 0.02, 0],
      [0, 1.6, 0]
    ],
    0.0095,
    BRASS,
    14
  )
  tools.pipe(
    'metal',
    [
      [0, 1.46, 0],
      [0, 1.47, 0],
      [0, 1.5, 0],
      [0, 1.51, 0]
    ],
    [0.01, 0.019, 0.019, 0.01],
    BRASS,
    18
  )
  // The light of the bulb comes through the cloth, most of it at the lower part
  const shade = [
    [1.475, 0.185, 1.5],
    [1.6, 0.16, 1.32],
    [1.77, 0.126, 1.08]
  ]
  tools.pipe(
    'fabric',
    shade.map(([y]) => [0, y, 0]),
    shade.map(([, radius]) => radius),
    [1.32, 1.06, 0.68],
    48
  )
  for (const [y, radius] of [
    [1.475, 0.186],
    [1.77, 0.127]
  ])
    tools.pipe(
      'fabric',
      [
        [0, y - 0.004, 0],
        [0, y + 0.006, 0]
      ],
      radius,
      '#cdb68a',
      48
    )
}

/** Sofa with loose cushions at the back wall. */
function addSofa(sofa) {
  const [cloth, seat] = ['#2f6470', '#397583']
  softBox(sofa.at(0, 0.265, 0.44), 'fabric', [1.62, 0.19, 0.76], cloth, { radius: 0.045, edge: 3 })
  softBox(tilt(sofa.at(0, 0.53, 0.13), 'x', -0.1), 'fabric', [1.6, 0.56, 0.17], cloth, {
    radius: 0.07,
    edge: 4
  })
  for (const side of [-1, 1]) {
    softBox(sofa.at(side * 0.8, 0.385, 0.44), 'fabric', [0.17, 0.43, 0.8], cloth, {
      radius: 0.075,
      edge: 4
    })
    softBox(sofa.at(side * 0.357, 0.42, 0.49), 'fabric', [0.708, 0.15, 0.68], seat, {
      radius: 0.05,
      edge: 3,
      puff: 0.028,
      shift: side
    })
    // A cushion that stands is one that lies, turned to the front
    softBox(
      tilt(sofa.at(side * 0.357, 0.67, 0.27), 'x', Math.PI / 2 - 0.2),
      'fabric',
      [0.7, 0.15, 0.4],
      seat,
      { radius: 0.06, edge: 3, puff: 0.035, shift: side * 2 }
    )
    for (const z of [0.14, 0.74])
      sofa.pipe(
        'wood',
        [
          [side * 0.75, 0, z],
          [side * 0.72, 0.18, z]
        ],
        [0.013, 0.023],
        WALNUT,
        14
      )
  }
  addPillow(sofa.at(-0.5, 0.665, 0.4, 0.22), '#d39a35', 0.42)
  addPillow(sofa.at(0.48, 0.66, 0.4, -0.3), '#e8dcc6', 0.4)
}

/** Pillow that leans to the back, with thin corners. */
function addPillow(tools, color, size) {
  softBox(tilt(tools, 'x', Math.PI / 2 - 0.3), 'fabric', [size, 0.05, size], color, {
    radius: 0.024,
    edge: 2,
    puff: 0.062
  })
}

function addCoffeeTable(table) {
  table.pipe(
    'wood',
    [
      [0, 0.355, 0],
      [0, 0.36, 0],
      [0, 0.375, 0],
      [0, 0.386, 0],
      [0, 0.39, 0]
    ],
    [0.3, 0.345, 0.36, 0.36, 0.355],
    OAK,
    56
  )
  disc(table, 'wood', 0.355, 0.39, OAK, 56)
  for (let i = 0; i < 3; i++) {
    const angle = i * 2.094 + 0.3
    const [x, z] = [Math.cos(angle), Math.sin(angle)]
    table.pipe(
      'wood',
      [
        [x * 0.31, 0, z * 0.31],
        [x * 0.2, 0.365, z * 0.2]
      ],
      [0.011, 0.019],
      WALNUT,
      14
    )
  }
  ;[
    [0.036, 0.25, 1],
    [0.028, 0.22, 7]
  ].forEach(([thick, high, number], i) => {
    const place = table.at(0.08, 0.392 + thick / 2 + i * 0.037, 0.04, 0.5 - i * 0.35)
    addBook(tilt(place.at(-high / 2, 0, 0), 'z', -Math.PI / 2), number, [thick, high, 0.17])
  })
  // Cup of coffee
  const cup = table.at(-0.16, 0.39, 0.1)
  cup.pipe(
    'enamel',
    [
      [0, 0, 0],
      [0, 0.004, 0],
      [0, 0.008, 0]
    ],
    [0.04, 0.062, 0.066],
    '#f1ece2',
    32
  )
  disc(cup, 'enamel', 0.064, 0.007, '#f1ece2', 32)
  cup.pipe(
    'enamel',
    [
      [0, 0.008, 0],
      [0, 0.022, 0],
      [0, 0.06, 0]
    ],
    [0.022, 0.034, 0.039],
    '#f1ece2',
    32
  )
  cup.pipe(
    'enamel',
    [
      [0, 0.06, 0],
      [0, 0.05, 0]
    ],
    [0.037, 0.035],
    '#e4ddd0',
    32
  )
  disc(cup, 'enamel', 0.0355, 0.051, '#2b170d', 28)
  cup.pipe(
    'enamel',
    [
      [0.035, 0.05, 0],
      [0.056, 0.047, 0],
      [0.056, 0.028, 0],
      [0.032, 0.022, 0]
    ],
    0.0042,
    '#f1ece2',
    10
  )
}

/** A curtain that hangs in round folds. */
function addCurtain(world, from, to, low, high) {
  const FOLDS = 6
  const PARTS = FOLDS * 8
  const at = i => {
    const t = i / PARTS
    const angle = t * FOLDS * Math.PI * 2
    const deep = 0.034 + 0.008 * Math.sin(t * 9)
    const slope = (Math.cos(angle) * deep * FOLDS * Math.PI * 2) / (to - from)
    const length = Math.hypot(slope, 1)
    return {
      x: from + (to - from) * t,
      z: front - 0.095 + deep * Math.sin(angle),
      normal: [slope / length, 0, -1 / length]
    }
  }
  for (let i = 0; i < PARTS; i++) {
    const [a, b] = [at(i), at(i + 1)]
    world.quad(
      'fabric',
      [
        [b.x, low, b.z],
        [a.x, low, a.z],
        [a.x, high, a.z],
        [b.x, high, b.z]
      ],
      '#e2d0aa',
      undefined,
      [b.normal, a.normal, a.normal, b.normal]
    )
  }
}

/** Plaster edge between the walls and the ceiling, and a round one above each lamp. */
function addCeiling(world, lamps) {
  const color = '#f6f2e9'
  world.quad(
    'plaster',
    [
      [left, top, back],
      [right, top, back],
      [right, top, front],
      [left, top, front]
    ],
    '#f3efe6'
  )
  const outline = [
    [0, -0.115],
    [0.014, -0.115],
    [0.014, -0.095]
  ]
  for (let i = 0; i <= 6; i++) {
    const angle = (i / 6) * (Math.PI / 2)
    outline.push([0.095 - 0.075 * Math.cos(angle), -0.095 + 0.075 * Math.sin(angle)])
  }
  outline.push([0.11, -0.02], [0.11, 0])
  const [wide, long] = [right - left, front - back]
  for (const [x, z, turn, length] of [
    [0, back, 0, wide],
    [0, front, Math.PI, wide],
    [left, (back + front) / 2, Math.PI / 2, long],
    [right, (back + front) / 2, -Math.PI / 2, long]
  ])
    profile(world.at(x, top, z, turn), 'plaster', outline, -length / 2, length / 2, color)
  for (const [x, z] of lamps) {
    const rings = [
      [0, 0.17],
      [0.01, 0.168],
      [0.014, 0.15],
      [0.014, 0.125],
      [0.026, 0.115],
      [0.03, 0.05],
      [0.05, 0.04],
      [0.054, 0.002]
    ]
    world.at(x, top, z).pipe(
      'plaster',
      rings.map(([y]) => [0, -y, 0]),
      rings.map(([, radius]) => radius),
      color,
      40
    )
  }
}

/** Lamp on a wire: green outside, white inside, with a bulb. */
function addPendant(world, x, y, z) {
  const lamp = world.at(x, y, z)
  lamp.pipe(
    'enamel',
    [
      [0, 0.2, 0],
      [0, top - y, 0]
    ],
    0.0035,
    '#17191b',
    6
  )
  const outside = [
    [0, 0.19],
    [0.02, 0.187],
    [0.06, 0.165],
    [0.1, 0.125],
    [0.135, 0.07],
    [0.15, 0.036],
    [0.19, 0.026],
    [0.2, 0.004]
  ]
  lamp.pipe(
    'enamel',
    outside.map(([h]) => [0, h, 0]),
    outside.map(([, radius]) => radius),
    '#174a3b',
    44
  )
  const inside = outside.slice(0, 6).reverse()
  lamp.pipe(
    'enamel',
    inside.map(([h]) => [0, h - 0.002, 0]),
    inside.map(([, radius]) => radius - 0.004),
    '#efe9da',
    44
  )
  lamp.pipe(
    'fabric',
    [
      [0, 0.018, 0],
      [0, 0.024, 0],
      [0, 0.05, 0],
      [0, 0.085, 0],
      [0, 0.12, 0]
    ],
    [0.002, 0.018, 0.034, 0.03, 0.014],
    [3.2, 2.5, 1.6],
    20
  )
}

/** Everything in the room that is not a baked model. */
export function addFurniture(world, floor, [windowLeft, windowRight, , windowTop]) {
  const lamps = [
    [1.2, 1.95, -2.95],
    [-0.9, 2.2, -2.2]
  ]
  addCeiling(
    world,
    lamps.map(([x, , z]) => [x, z])
  )
  for (const lamp of lamps) addPendant(world, ...lamp)
  addBookcase(world, floor)
  addSofa(world.at(1.22, floor, back + 0.03))
  addCoffeeTable(world.at(1.2, floor, -2.95))
  addFloorLamp(world.at(-2.31, floor, -0.62))

  // On the sideboard, see `Interior`
  const board = world.at(left + 0.24, floor + SIDEBOARD, -2, Math.PI / 2)
  addRecordPlayer(board.at(-0.5, 0, 0.0))
  const random = createRandom(4)
  addBookRow(board.at(0, 0, -0.08), random, 0.36, 0.25)

  // Books on the shelf over the desk
  softBox(world.at(-1.52, 1.58, back + 0.075), 'wood', [0.6, 0.024, 0.15], OAK, {
    radius: 0.004,
    edge: 1
  })
  addBookRow(world.at(-1.79, 1.592, back + 0.005), createRandom(33), 0.36, 0.2)

  // Rug that joins the desk, the sofa and the door
  const [x, z] = [1.075, -2.45]
  ;[
    [1.95, 1.8, '#d8c7a3'],
    [1.77, 1.62, '#2f6f73'],
    [1.65, 1.5, '#d8c7a3'],
    [1.57, 1.42, '#b8623e'],
    [1.49, 1.34, '#e4d7ba']
  ].forEach(([wide, long, color], i) =>
    softBox(world.at(x, floor + 0.006 + i * 0.0012, z), 'fabric', [wide, 0.012, long], color, {
      radius: 0.005,
      edge: 1
    })
  )
  softBox(world.at(1.5, floor + 0.007, -0.71), 'fabric', [0.9, 0.014, 0.58], '#43392e', {
    radius: 0.006,
    edge: 1
  })

  // Curtains at the large window
  const rail = windowTop + 0.12
  world.pipe(
    'metal',
    [
      [windowLeft - 0.42, rail, front - 0.09],
      [windowRight + 0.42, rail, front - 0.09]
    ],
    0.012,
    BRASS,
    14
  )
  for (const end of [windowLeft - 0.42, windowRight + 0.42])
    world.at(end, rail, front - 0.09).pipe(
      'metal',
      [
        [0, -0.022, 0],
        [0, -0.016, 0],
        [0, 0, 0],
        [0, 0.016, 0],
        [0, 0.022, 0]
      ],
      [0.002, 0.016, 0.023, 0.016, 0.002],
      BRASS,
      18
    )
  addCurtain(world, windowLeft - 0.38, windowLeft + 0.02, floor + 0.02, rail)
  addCurtain(world, windowRight - 0.02, windowRight + 0.38, floor + 0.02, rail)
}

/** Height of the sideboard. */
export const SIDEBOARD = 0.6
