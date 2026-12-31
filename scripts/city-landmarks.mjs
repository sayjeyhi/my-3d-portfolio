/**
 * The famous buildings with their real look, made from their measured outlines and from photos: Central Station (Pierre
 * Cuypers, 1889), the Royal Palace (Jacob van Campen, 1655), the Nieuwe Kerk, the National Monument (1956), and the
 * large buildings around the Dam. All places are on the plan: x is `a`, z is `b`, and y is the height in metres.
 */
import { createMesher } from '../src/components/3D/city/mesher.js'
import { createRandom } from '../src/components/3D/city/random.js'
import {
  archHeight,
  clock,
  cornice,
  cresting,
  dormer,
  lathe,
  pilaster,
  slopes,
  statue,
  windowBay,
  windowRow
} from './landmark-parts.mjs'

/** Middle of the steps of the National Monument on the plan, and their radius. */
export const MONUMENT = { a: 9, b: 336, radius: 6.5 }

/** Place of the sign above the entrance of the station on the plan. */
export const STATION_SIGN = [76, -398.1]

const SLATE = '#30333a'
const GOLD = '#d9a93a'
const BRONZE = '#5f8a78'

/** Tools for a front from `from` to `to`, seen from the street with `from` at the left side. x is 0 at the left. */
function frontAt(world, [ax, ab], [bx, bb], out = 0) {
  const [dx, db] = [bx - ax, bb - ab]
  const width = Math.hypot(dx, db)
  const [nx, nz] = [-db / width, dx / width]
  return { t: world.at(ax + nx * out, 0, ab + nz * out, Math.atan2(nx, nz)), width }
}

// --- Central Station
const STATION = {
  brick: '#8c3322',
  stone: '#b09a6c',
  pale: '#b8a983',
  base: '#8f8064',
  red: '#95311f'
}

/** Rows of windows between white bands, as on all fronts of the station. */
function stationWall(t, x0, x1, levels, count, random) {
  const { brick, stone, base } = STATION
  const [ground, first, second, top] = levels
  windowRow(
    ...[t, x0, x1, 0],
    {
      ...{
        height: ground,
        count,
        size: [1.7, ground - 1.5],
        sill: 0.4,
        wall: 'stone',
        color: base
      },
      ...{ lights: 2, rows: [0.7], frame: '#39443f' }
    },
    random
  )
  t.box('stone', [x0, ground - 0.25, 0], [x1, ground + 0.15, 0.16], stone, 'flr')
  for (const [low, high] of [
    [ground, first],
    [first, second]
  ]) {
    const size = [1.75, (high - low) * 0.62]
    windowRow(
      ...[t, x0, x1, low],
      {
        ...{ height: high - low, count, size, sill: (high - low) * 0.2, color: brick, trim: stone },
        ...{ lights: 2, rows: [0.62], frame: '#cbbd98' }
      },
      random
    )
    t.box('stone', [x0, high - 0.3, 0], [x1, high - 0.08, 0.1], stone, 'flr')
    t.box(
      'stone',
      [x0, low + (high - low) * 0.52, 0],
      [x1, low + (high - low) * 0.52 + 0.1, 0.02],
      stone,
      'flrtb'
    )
  }
  // Small arches under the gutter
  const steps = Math.round((x1 - x0) / 0.9)
  for (let i = 0; i < steps; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / steps
    t.box('stone', [x - 0.14, second, 0], [x + 0.14, second + 0.5, 0.22], stone, 'ft')
  }
  t.panel('brick', [x0, x1, second, top], 0, brick)
  cornice(
    t,
    x0,
    x1,
    top - 0.4,
    [
      [0.2, 0.25],
      [0.2, 0.42]
    ],
    stone
  )
}

/** A gable with steps of white stone and a small tower on its top. */
function stationGable(t, x, y, width, height, hasWindow = true) {
  const { brick, stone, red } = STATION
  const half = width / 2
  const outline = [
    [x - half, y],
    [x + half, y],
    [x + half, y + height * 0.16],
    [x + half * 0.16, y + height * 0.86],
    [x + half * 0.16, y + height],
    [x - half * 0.16, y + height],
    [x - half * 0.16, y + height * 0.86],
    [x - half, y + height * 0.16]
  ]
  t.face('brick', outline, 0.12, brick)
  t.face('brick', outline, -0.4, brick, true)
  // White stones on the slope
  const steps = 7
  for (const side of [-1, 1])
    for (let i = 0; i < steps; i++) {
      const [from, to] = [i / steps, (i + 1) / steps].map(part => half * (1 - 0.84 * part))
      const high = y + height * (0.16 + 0.7 * ((i + 1) / steps))
      const xs = [x + side * from, x + side * to].sort((a, b) => a - b)
      t.box(
        'stone',
        [xs[0], high - (height * 0.7) / steps - 0.1, -0.45],
        [xs[1], high + 0.06, 0.24],
        stone
      )
    }
  if (hasWindow) {
    t.panel('stone', [x - 0.95, x + 0.95, y + 0.3, y + height * 0.52], 0.15, stone)
    for (const side of [-0.42, 0.42])
      t.panel(
        'glass',
        [x + side - 0.32, x + side + 0.32, y + 0.5, y + height * 0.46],
        0.17,
        '#1c2429'
      )
  }
  t.box('stone', [x - 0.5, y + height, -0.5], [x + 0.5, y + height + 0.35, 0.4], stone)
  lathe(
    t,
    x,
    -0.05,
    8,
    [
      [0.34, 0],
      [0.34, 1.1],
      [0.5, 1.2],
      [0.05, 2.7]
    ].map(([r, h]) => [r, y + height + 0.35 + h]),
    'stone',
    stone
  )
  t.box('stone', [x - 0.03, y + height + 3, -0.08], [x + 0.03, y + height + 4, -0.02], red)
}

/** One of the two towers next to the entrance. The left one shows the wind, the right one has a clock. */
function stationTower(t, x, isWind, random) {
  const { brick, stone, pale, base, red } = STATION
  const half = 4
  const side = [
    t.at(x, 0, 0.6),
    t.at(x + half, 0, 0.6 - half, Math.PI / 2),
    t.at(x, 0, 0.6 - half * 2, Math.PI),
    t.at(x - half, 0, 0.6 - half, -Math.PI / 2)
  ]
  for (const [i, face] of side.entries()) {
    face.panel('stone', [-half, half, 0, 5.2], 0, base)
    face.box('stone', [-half, 5, 0], [half, 5.4, 0.2], stone, 'f')
    // Pictures in stone
    face.panel('stone', [-half, half, 5.4, 11.2], 0, stone)
    for (const [row, y] of [5.9, 8.5].entries())
      for (const at of [-2.4, -0.8, 0.8, 2.4]) {
        const hole = [at - 0.62, at + 0.62, y, y + 1.4]
        windowBay(face.at(0, 0, 0.05), [at - 0.78, at + 0.78, y - 0.2, y + 2.35], hole, {
          wall: 'stone',
          color: pale,
          arch: 'round',
          deep: 0.18,
          glass: row ? '#8a794f' : '#7a6a48',
          lights: 1,
          rows: [],
          frame: '#a08e64'
        })
        if (i === 0) statue(face, at, y + 0.02, -0.02, 1.7, '#ab9868')
      }
    face.box('stone', [-half, 11, 0], [half, 11.4, 0.25], stone, 'f')
    // Two windows in the bricks, with an arch above them
    const look = { color: brick, trim: stone, lights: 2, rows: [0.6], frame: '#cbbd98' }
    for (const at of [-1, 1])
      windowBay(
        face,
        [Math.min(at * half, 0), Math.max(at * half, 0), 11.4, 18],
        [at * 1.35 - 0.85, at * 1.35 + 0.85, 12.4, 15.6],
        { ...look, arch: 'round' },
        random.next()
      )
    face.panel('stone', [-half, half, 18, 20.4], 0, stone)
    for (let k = 0; k < 7; k++)
      face.panel(
        'stone',
        [-3.55 + k * 1.05, -2.75 + k * 1.05, 18.4, 20],
        0.04,
        k % 2 ? red : '#c9b27a'
      )
    for (const y of [18, 20.2]) face.box('stone', [-half, y, 0], [half, y + 0.25, 0.22], pale, 'f')
    // The storey with the clock
    face.panel('stone', [-half, half, 20.4, 26.6], 0, stone)
    face.box('stone', [-2.45, 21, 0], [2.45, 25.9, 0.12], pale, 'f')
    clock(face, 0, 23.45, 0.15, 2.05, [GOLD, '#8c2f22', '#f2dfa2'], isWind ? [0.9] : [5.24, 0.3])
    for (const y of [21.2, 25.4])
      for (const at of [-2.15, 2.15])
        face.box('stone', [at - 0.18, y - 0.1, 0.1], [at + 0.18, y + 0.35, 0.2], GOLD, 'f')
    cornice(
      face,
      -half,
      half,
      26.4,
      [
        [0.3, 0.2],
        [0.35, 0.45],
        [0.2, 0.65]
      ],
      pale
    )
    // White stones at the corners
    for (const at of [-half, half])
      for (let y = 11.6; y < 26; y += 0.9)
        face.box(
          'stone',
          [Math.min(at, at - Math.sign(at) * 0.55), y, 0],
          [Math.max(at, at - Math.sign(at) * 0.55), y + 0.5, 0.07],
          pale,
          'f'
        )
    dormer(face, 0, 28, -0.5, 1.3, 1.3, 2, [red, SLATE, stone])
  }
  const z = 0.6 - half
  const around = (r, y) => [x - r, x + r, z - r, z + r, y]
  slopes(t, around(4.5, 27.25), around(3.7, 28.4), 'roof', SLATE)
  slopes(t, around(3.7, 28.4), around(2.35, 34), 'roof', SLATE)
  t.box('stone', [x - 2.6, 34, z - 2.6], [x + 2.6, 34.4, z + 2.6], pale)
  for (const [k, turn] of [0, 0.5, 1, 1.5].entries()) {
    const face = t.at(x, 0, z, turn * Math.PI)
    cresting(face, -2.5, 2.5, 34.4, 2.5, 1.1, '#a79f88', 0.45)
    if (k < 4) face.box('stone', [-0.55, 34.4, 1.2], [0.55, 36, 1.9], red)
  }
  slopes(t, around(2, 34.4), around(0.75, 38), 'roof', SLATE)
  lathe(
    t,
    x,
    z,
    8,
    [
      [0.95, 38],
      [0.95, 38.3],
      [0.6, 38.5],
      [0.6, 41],
      [0.95, 41.3],
      [0.95, 41.6],
      [0.4, 42],
      [0.4, 43.4],
      [0.05, 45]
    ],
    'stone',
    '#b98a4a'
  )
  lathe(
    t,
    x,
    z,
    8,
    [
      [0, 44.9],
      [0.2, 45.1],
      [0, 45.3]
    ],
    'metal',
    GOLD
  )
  for (const dx of [-1, 1])
    for (const dz of [-1, 1])
      lathe(
        t,
        x + dx * 3.9,
        z + dz * 3.9,
        6,
        [
          [0.32, 27.2],
          [0.32, 28.8],
          [0.42, 28.9],
          [0.03, 30.6]
        ],
        'stone',
        pale
      )
}

/** The curved roof of steel and glass above the trains, along x. `span` is [z0, z1]. */
function trainShed(t, [x0, x1], [z0, z1], [low, high]) {
  const [middle, half] = [(z0 + z1) / 2, (z1 - z0) / 2]
  const sides = 14
  const points = Array.from({ length: sides + 1 }, (_, i) => {
    const angle = (i / sides) * Math.PI
    return [middle + half * Math.cos(angle), low + (high - low) * Math.sin(angle) ** 0.8]
  })
  const parts = Math.round((x1 - x0) / 14)
  for (let i = 0; i < sides; i++) {
    const [[za, ya], [zb, yb]] = [points[i], points[i + 1]]
    const isGlass = [2, 3, 6, 7, 10, 11].includes(i)
    t.quad(
      isGlass ? 'glass' : 'stone',
      [
        [x0, ya, za],
        [x1, ya, za],
        [x1, yb, zb],
        [x0, yb, zb]
      ],
      isGlass ? '#5d6d72' : '#5a6367'
    )
    for (let k = 0; k <= parts; k++) {
      const x = x0 + ((x1 - x0) * k) / parts
      t.quad(
        'stone',
        [
          [x - 0.2, ya + 0.12, za],
          [x + 0.2, ya + 0.12, za],
          [x + 0.2, yb + 0.12, zb],
          [x - 0.2, yb + 0.12, zb]
        ],
        '#8b9396'
      )
    }
  }
  t.box('stone', [x0, high, middle - 2.2], [x1, high + 1.1, middle + 2.2], '#6d777b')
  for (const [x, turn] of [
    [x1, Math.PI / 2],
    [x0, -Math.PI / 2]
  ]) {
    const end = t.at(x, 0, middle, turn)
    const outline = points.map(([z, y]) => [z - middle, y])
    end.face('glass', outline, -0.1, '#4d5d63')
    for (let at = -half + 2; at < half - 1; at += 2.2) {
      const y = low + (high - low) * Math.sqrt(1 - (at / half) ** 2) ** 0.8
      end.panel('paint', [at - 0.08, at + 0.08, low, y], 0, '#aeb6b6')
    }
    for (const y of [low + 3, low + 7]) {
      const wide = half * Math.sqrt(1 - ((y - low) / (high - low)) ** 2.5)
      end.panel('paint', [-wide, wide, y - 0.08, y + 0.08], 0.02, '#aeb6b6')
    }
  }
}

function buildStation() {
  const mesher = createMesher()
  const random = createRandom(1889)
  const { brick, stone, pale, base, red } = STATION
  // The front of the main building, a little turned. x is 0 in the middle of the entrance
  const t = mesher.world.at(76, 0, -401.8, -0.0125)

  // The hall between the towers
  const bay = 5.8
  const middle = t.at(0, 0, 0)
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * bay
    const area = (low, high) => [x - bay / 2, x + bay / 2, low, high]
    windowBay(middle, area(0, 5.2), [x - 2.2, x + 2.2, 0.05, 3.9], {
      wall: 'stone',
      color: base,
      lights: 4,
      rows: [0.72],
      frame: '#2a3032',
      deep: 0.7,
      glass: '#5b4a2c'
    })
    windowBay(
      middle,
      area(5.2, 11.2),
      [x - 1.6, x + 1.6, 6, 10.2],
      { color: brick, trim: stone, lights: 3, rows: [0.6], frame: '#3b3a34', bar: 0.09 },
      random.next()
    )
    const isHigh = Math.abs(i - 2) < 2
    windowBay(
      ...[middle, area(11.2, 20.4)],
      isHigh ? [x - 1.6, x + 1.6, 11.9, 17] : [x - 1.6, x + 1.6, 11.9, 15.8],
      {
        color: brick,
        trim: stone,
        lights: 3,
        rows: [0.33, 0.7],
        frame: '#efe6cc',
        bar: 0.09,
        arch: isHigh ? 'round' : undefined
      },
      random.next()
    )
    if (isHigh) {
      // The ornament in the arch
      middle.face(
        'stone',
        [
          [x + 1.45, 17.1],
          ...Array.from({ length: 9 }, (_, k) => [
            x + 1.45 * Math.cos((k / 8) * Math.PI),
            17.1 + 1.4 * Math.sin((k / 8) * Math.PI)
          ])
        ],
        -0.12,
        '#c9b27a'
      )
      statue(middle, x, 17, 0, 1.5, pale)
    }
    // Reliefs of stone between the windows
    if (!isHigh) middle.box('stone', [x - 1.4, 17, 0], [x + 1.4, 18.6, 0.1], stone, 'f')
  }
  for (let i = 0; i <= 5; i++) {
    const x = (i - 2.5) * bay
    middle.box('brick', [x - 0.42, 5.2, 0], [x + 0.42, 20.4, 0.35], brick, 'fb')
    for (const y of [8, 11.3, 14.5, 17.6, 19.9])
      middle.box('stone', [x - 0.46, y, 0], [x + 0.46, y + 0.35, 0.4], stone, 'f')
  }
  for (const [y, high, out] of [
    [5, 0.45, 0.3],
    [11, 0.4, 0.3],
    [5.75, 0.12, 0.05],
    [16.6, 0.14, 0.03],
    [13.6, 0.14, 0.03]
  ])
    if (out > 0.1) middle.box('stone', [-14.5, y, 0], [14.5, y + high, out], stone, 'f')
  cornice(
    middle,
    -14.5,
    14.5,
    20.4,
    [
      [0.3, 0.2],
      [1.3, 0.12],
      [0.3, 0.4],
      [0.2, 0.6]
    ],
    stone
  )
  // Coloured pictures under the roof
  for (let i = 0; i < 20; i++)
    middle.panel(
      'stone',
      [-14 + i * 1.42, -13 + i * 1.42, 20.85, 21.85],
      0.16,
      i % 2 ? red : '#7f8f86'
    )
  middle.box('stone', [-14.5, 22.5, -0.3], [14.5, 22.7, 0.2], pale)
  for (let x = -14.2; x < 14.4; x += 0.6)
    if (Math.abs(x) > 4)
      middle.box('stone', [x - 0.12, 22.7, -0.1], [x + 0.12, 23.5, 0.12], pale, 'b')
  for (const side of [-1, 1])
    middle.box(
      'stone',
      [Math.min(side * 4, side * 14.5), 23.5, -0.2],
      [Math.max(side * 4, side * 14.5), 23.7, 0.25],
      pale
    )
  // The gable with the coat of arms of the city
  const gable = middle.at(0, 22.5, 0.1)
  gable.face(
    'stone',
    [
      [-4, 0],
      [4, 0],
      [4, 2.2],
      [3, 2.6],
      [3, 5],
      [2, 5.6],
      [1.1, 7.6],
      [1.1, 9.4],
      [-1.1, 9.4],
      [-1.1, 7.6],
      [-2, 5.6],
      [-3, 5],
      [-3, 2.6],
      [-4, 2.2]
    ],
    0.1,
    stone
  )
  gable.face(
    'brick',
    [
      [-3.6, 0.2],
      [3.6, 0.2],
      [3.6, 2],
      [2.7, 2.3],
      [2.7, 4.7],
      [1.8, 5.2],
      [0.8, 7.4],
      [-0.8, 7.4],
      [-1.8, 5.2],
      [-2.7, 4.7],
      [-2.7, 2.3],
      [-3.6, 2]
    ],
    0.14,
    brick
  )
  gable.box('stone', [-4, 0, -1.4], [4, 5, 0.08], stone, 'n')
  gable.box('stone', [-1.6, 0.7, 0.1], [1.6, 4.6, 0.24], pale, 'f')
  gable.box('stone', [-0.85, 1, 0.2], [0.85, 3.3, 0.4], GOLD, 'f')
  gable.box('stone', [-0.7, 1.15, 0.3], [0.7, 3.15, 0.44], '#a02a22', 'f')
  gable.panel('stone', [-0.24, 0.24, 1.15, 3.15], 0.46, '#1c1c1c')
  for (const y of [1.45, 2.1, 2.75])
    for (const way of [-1, 1])
      gable.quad(
        'stone',
        [
          [-0.17, y - way * 0.17 - 0.05, 0.48],
          [-0.17 + 0.07, y - way * 0.17 - 0.05, 0.48],
          [0.17, y + way * 0.17, 0.48],
          [0.1, y + way * 0.17 + 0.05, 0.48]
        ],
        pale
      )
  lathe(
    gable,
    0,
    0.35,
    8,
    [
      [0.7, 3.4],
      [0.85, 3.9],
      [0.4, 4.3],
      [0, 4.6]
    ],
    'metal',
    GOLD
  )
  for (const x of [-2.1, 2.1]) statue(gable, x, 0.8, 0.3, 2.6, pale)
  lathe(
    gable,
    0,
    -0.3,
    8,
    [
      [0.7, 9.4],
      [0.7, 10.6],
      [0.95, 10.8],
      [0.05, 13.6]
    ],
    'stone',
    stone
  )
  gable.box('metal', [-0.04, 13.4, -0.34], [0.04, 15.4, -0.26], '#3a3a3a')
  gable.box('metal', [-0.7, 15, -0.32], [0.6, 15.3, -0.28], GOLD)
  for (const side of [-1, 1])
    lathe(
      middle,
      side * 14,
      0,
      6,
      [
        [0.4, 22.6],
        [0.4, 25.4],
        [0.55, 25.5],
        [0.04, 27.8]
      ],
      'stone',
      stone
    )
  // The high roof
  // The roof reaches the back wall, which stands at z = -30, so that nothing hangs in the air
  slopes(t, [-14.5, 14.5, -30, -0.4, 22.6], [-7, 7, -22.9, -7.5, 31.2], 'roof', SLATE)
  for (const z of [-7.5, -22.9]) cresting(t, -7, 7, 31.2, z, 1.2, '#2c2f33')
  for (const x of [-9.6, -6.2, 6.2, 9.6])
    dormer(t, x, 24.2, -1.5, 1.2, 1.3, 2.4, [red, SLATE, stone])
  for (const x of [-5.6, 5.6]) dormer(t, x, 27.3, -4, 1, 1, 2, [red, SLATE, stone])
  t.box('brick', [-14.5, 0, -30], [14.5, 22.6, -1], brick, 'ntb')

  // The entrance has a flat roof of glass and steel. The sign on it is in the game
  t.box('stone', [-15.5, 4.1, 0], [15.5, 5, 3.6], '#30363a')
  for (let x = -14.5; x <= 14.5; x += 5.8)
    t.box('metal', [x - 0.1, 0, 3.2], [x + 0.1, 4.1, 3.4], '#30363a', 'tb')

  stationTower(t, -18.5, true, random)
  stationTower(t, 18.5, false, random)

  // The wings, with a large roof at their ends
  for (const side of [-1, 1]) {
    const wing = t.at(side * 42.25, 0, -11.6)
    stationWall(wing, -19.75, 19.75, [4.6, 10.2, 16, 17], 14, random)
    slopes(wing, [-19.9, 19.9, -19.2, 0.3, 17], [-19.9, 19.9, -13.4, -5.2, 21.8], 'roof', SLATE)
    cresting(wing, -19.75, 19.75, 21.8, -5.2, 0.7, '#2c2f33', 0.7)
    wing.box('brick', [-19.75, 0, -19], [19.75, 17, -1], brick, 'ntb')
    for (const x of [-8.5, 7.5]) {
      stationGable(wing.at(side * x, 0, 0.25), 0, 16.2, 6.2, 6.6)
      for (const edge of [-3.1, 3.1])
        wing.box(
          'stone',
          [side * x + edge - 0.3, 4.6, 0],
          [side * x + edge + 0.3, 17.6, 0.35],
          stone,
          'fb'
        )
      slopes(
        wing,
        [side * x - 2.6, side * x + 2.6, -6, 0.1, 17],
        [side * x - 0.05, side * x + 0.05, -6, 0.1, 21.4],
        'roof',
        SLATE
      )
    }
    for (const x of [-15.5, -12.5, -4, -0.5, 3, 12.5, 16])
      dormer(wing, side * x, 17.8, -0.7, 0.9, 0.9, 1.8, [red, SLATE, stone])

    const end = t.at(side * 76.5, 0, -11.2)
    stationWall(end, -14.5, 14.5, [4.6, 10.2, 16, 18.4], 10, random)
    for (const way of [-1, 1])
      stationWall(
        t.at(side * 76.5 + way * 14.5, 0, -20.7, (way * Math.PI) / 2),
        -9.5,
        9.5,
        [4.6, 10.2, 16, 18.4],
        6,
        random
      )
    slopes(end, [-14.9, 14.9, -19.4, 0.4, 18.4], [-8, 8, -13, -6, 27.5], 'roof', SLATE)
    cresting(end, -8, 8, 27.5, -6, 1.1, '#2c2f33')
    for (const x of [-10, -5.6, 10])
      dormer(end, side * x, 19.6, -0.8, 1.1, 1.2, 2, [red, SLATE, stone])
    // Only the east side has the pavilion of the king, which stands out
    const out = side > 0 ? 9.5 : 1
    const pavilion = end.at(side > 0 ? 5 : 0, 0, out)
    stationWall(pavilion, -4.4, 4.4, [4.6, 10.2, 16, 17], 3, random)
    if (side > 0)
      for (const way of [-1, 1])
        stationWall(
          pavilion.at(way * 4.4, 0, -4.75, (way * Math.PI) / 2),
          -4.75,
          4.75,
          [4.6, 10.2, 16, 17],
          3,
          random
        )
    stationGable(pavilion, 0, 17, 8.8, 9.5)
    slopes(pavilion, [-4.5, 4.5, -out - 5, 0, 17], [-0.05, 0.05, -out - 5, 0, 25.2], 'roof', SLATE)
    for (const x of [-4.4, 4.4])
      lathe(
        pavilion,
        x,
        0,
        8,
        [
          [0.6, 15],
          [0.6, 20.5],
          [0.8, 20.7],
          [0.04, 24.5]
        ],
        'stone',
        stone
      )
  }

  // The longer, lower parts of later years
  for (const [x0, x1, z, deep] of [
    [-154, -91.4, -22.4, 20],
    [91.4, 215.5, -12.2, 24]
  ]) {
    stationWall(t.at(0, 0, z), x0, x1, [4.4, 8.8, 12.8, 13.6], Math.round((x1 - x0) / 2.9), random)
    t.box('brick', [x0, 0, z - deep], [x1, 13.6, z - 1], brick, 'ntb')
    slopes(
      t,
      [x0, x1, z - deep, z + 0.3, 13.6],
      [x0 + 4, x1 - 4, z - deep + 5, z - 5, 16.6],
      'roof',
      SLATE
    )
    for (let x = x0 + 8; x < x1 - 5; x += 15.5) stationGable(t.at(x, 0, z + 0.2), 0, 13.2, 5.4, 5.4)
  }

  // The halls with the trains
  t.box('brick', [-104, 0, -96], [86, 12.6, -31], '#7d4636', 'tb')
  t.box('brick', [-155, 0, -131], [143, 12.6, -95], '#7d4636', 'tb')
  trainShed(t, [-104, 86], [-77, -31], [12.6, 27.6])
  trainShed(t, [-155, 143], [-131.5, -95.5], [12.6, 26.2])
  t.box('stone', [-104, 12.6, -96], [86, 15.6, -76], '#5a6367', 'b')
  return mesher.build()
}

// --- The Royal Palace
const PALACE = { stone: '#a08a68', light: '#b39d78', dark: '#8d7859' }

function palaceBays(t, x0, x1, count, hasDoors) {
  const { stone, light, dark } = PALACE
  const wide = (x1 - x0) / count
  const plain = { wall: 'stone', color: stone, frame: '#e9e4d6' }
  for (let i = 0; i < count; i++) {
    const x = x0 + wide * (i + 0.5)
    const area = (low, high) => [x - wide / 2, x + wide / 2, low, high]
    const luck = (i * 0.37) % 1
    // Seven small doors, because the town hall had no large one
    if (hasDoors)
      windowBay(t, area(0, 4.4), [x - 0.8, x + 0.8, 0.02, 2.5], {
        ...plain,
        color: dark,
        arch: 'round',
        deep: 0.6,
        glass: '#17130f',
        lights: 2,
        frame: '#2d251b'
      })
    else
      windowBay(t, area(0, 4.4), [x - 0.72, x + 0.72, 1.5, 3.3], {
        ...plain,
        color: dark,
        lights: 5,
        rows: [0.25, 0.5, 0.75],
        frame: '#26231f',
        bar: 0.035
      })
    for (const [low, big, small, high] of [
      [4.4, 5.6, 11.2, 14.6],
      [15.8, 16.8, 21.4, 24.2]
    ]) {
      const top = big + 3.9
      windowBay(
        t,
        area(low, small - 0.5),
        [x - 0.78, x + 0.78, big, top],
        { ...plain, lights: 2, rows: [0.25, 0.5, 0.75] },
        luck
      )
      windowBay(
        t,
        area(small - 0.5, high),
        [x - 0.74, x + 0.74, small, small + 1.45],
        { ...plain, lights: 2, rows: [0.5] },
        luck + 0.2
      )
      // Garlands of stone under the small window
      t.pipe(
        'stone',
        [
          [x - 0.8, top + 0.75, 0.06],
          [x - 0.4, top + 0.38, 0.12],
          [x, top + 0.28, 0.14],
          [x + 0.4, top + 0.38, 0.12],
          [x + 0.8, top + 0.75, 0.06]
        ],
        0.11,
        light,
        5
      )
      t.box('stone', [x - 0.9, big - 0.2, 0], [x + 0.9, big, 0.1], light, 'f')
    }
  }
  for (let i = 0; i <= count; i++) {
    const x = Math.min(x1 - 0.45, Math.max(x0 + 0.45, x0 + wide * i))
    for (const [low, high] of [
      [4.6, 14.6],
      [16, 24.2]
    ])
      pilaster(t, x, [low, high], 0.82, 0.3, stone, light)
  }
}

/** The bands of stone that go around the whole palace. */
function palaceBands(t, x0, x1) {
  const { light, stone, dark } = PALACE
  cornice(t, x0, x1, 0, [[0.5, 0.18]], dark)
  cornice(
    t,
    x0,
    x1,
    4.1,
    [
      [0.25, 0.2],
      [0.25, 0.32]
    ],
    light
  )
  cornice(
    t,
    x0,
    x1,
    14.6,
    [
      [0.35, 0.34],
      [0.4, 0.3],
      [0.2, 0.55],
      [0.2, 0.75]
    ],
    light
  )
  cornice(
    t,
    x0,
    x1,
    24.2,
    [
      [0.35, 0.34],
      [0.45, 0.3]
    ],
    stone
  )
  for (let x = x0 + 0.3; x < x1; x += 0.75)
    t.box('stone', [x - 0.13, 24.65, 0.3], [x + 0.13, 25, 0.75], light, 'f')
  cornice(
    t,
    x0,
    x1,
    25,
    [
      [0.22, 0.95],
      [0.2, 1.15]
    ],
    light
  )
}

function palaceFront(t, half, inner, pediment) {
  const pavilion = 12.1
  for (const side of [-1, 1]) {
    const [near, far] = [half - pavilion, half]
    palaceBays(t, Math.min(side * near, side * far), Math.max(side * near, side * far), 3)
    palaceBands(t, Math.min(side * near, side * far), Math.max(side * near, side * far))
    for (const [x, way] of [[near, -1]]) {
      const cheek = t.at(side * x, 0, -0.55, (side * way * Math.PI) / 2)
      cheek.panel('stone', [-0.55, 0.55, 0, 25], 0, PALACE.stone)
    }
  }
  const back = t.at(0, 0, -1.1)
  if (!pediment) {
    palaceBays(back, -(half - pavilion), half - pavilion, inner)
    palaceBands(back, -(half - pavilion), half - pavilion)
    return
  }
  const wide = 12.65
  for (const side of [-1, 1]) {
    const xs = [side * wide, side * (half - pavilion)].sort((a, b) => a - b)
    palaceBays(back, ...xs, inner)
    palaceBands(back, ...xs)
  }
  const out = 3.9
  const front = t.at(0, 0, out)
  palaceBays(front, -wide, wide, 7, pediment === 'front')
  palaceBands(front, -wide, wide)
  for (const side of [-1, 1]) {
    const cheek = t.at(side * wide, 0, out - 2.5, (side * Math.PI) / 2)
    palaceBays(cheek, -2.5, 2.5, 1)
    palaceBands(cheek, -2.5, 2.5)
  }
  // The pediment, with white marble: Amsterdam and the seas of the world
  const { light } = PALACE
  const [low, high] = [25.42, 31.9]
  front.face(
    'stone',
    [
      [-wide, low],
      [wide, low],
      [0, high]
    ],
    -0.1,
    '#c4b697'
  )
  const random = createRandom(1655)
  for (let i = 0; i < 64; i++) {
    const x = ((i + 0.5) / 64 - 0.5) * 2 * (wide - 2.6) + random.between(-0.15, 0.15)
    const room = (1 - Math.abs(x) / wide) * (high - low) - 0.7
    const tall = Math.min(room, i === 31 || i === 32 ? 4.4 : random.between(1.4, 2.9))
    if (tall > 0.5)
      statue(
        front,
        x,
        low + 0.1 + random.between(0, Math.max(0, room - tall) * 0.7),
        0.05,
        tall,
        random.pick(['#e2dac6', '#d6cdb6', '#cbc1a8']),
        i % 5 === 0 && tall < room - 0.5
      )
  }
  const long = Math.hypot(wide + 1, high - low)
  for (const side of [-1, 1]) {
    const dir = [(side * (wide + 1)) / long, -(high - low) / long]
    const at = (along, up, z) => [
      dir[0] * along + side * -dir[1] * up * side,
      high + 0.35 + dir[1] * along + Math.abs(dir[0]) * up,
      z
    ]
    const corners = [
      at(0, -0.6, 0.95),
      at(long, -0.6, 0.95),
      at(long, 0.05, 0.95),
      at(0, 0.05, 0.95)
    ]
    const under = [at(0, -0.6, -0.1), at(long, -0.6, -0.1), at(long, -0.6, 0.95), at(0, -0.6, 0.95)]
    front.quad('stone', side > 0 ? corners : [...corners].reverse(), light)
    front.quad('stone', side > 0 ? under : [...under].reverse(), light)
    const roof = [at(0, 0.05, 0.95), at(long, 0.05, 0.95), at(long, 0.05, -9), at(0, 0.05, -9)]
    front.quad('roof', side > 0 ? roof : [...roof].reverse(), SLATE)
    statue(front, side * (wide - 0.4), 26.6, 0, 3.3, BRONZE, true)
    front.box(
      'stone',
      [side * (wide - 0.4) - 0.6, 25.3, -0.6],
      [side * (wide - 0.4) + 0.6, 26.6, 0.6],
      light
    )
  }
  front.box('stone', [-0.7, high - 0.2, -0.7], [0.7, high + 1.2, 0.7], light)
  statue(front, 0, high + 1.2, 0, 4.2, BRONZE, true)
  if (pediment !== 'front') return
  // The balcony above the doors
  front.box('stone', [-6.2, 4.3, 0], [6.2, 4.7, 1.3], light, 'f')
  cresting(front, -6.1, 6.1, 4.7, 1.2, 1, '#8d7440', 0.3)
}

function buildPalace() {
  const mesher = createMesher()
  const { stone, light, dark } = PALACE
  const turn = Math.atan2(0.883, -0.469)
  const t = mesher.world.at(-130.4, 0, 375.6, turn)
  const [half, deep] = [40.1, 57.4]
  palaceFront(t, half, 5, 'front')
  palaceFront(t.at(0, 0, -deep, Math.PI), half, 5, 'back')
  for (const side of [-1, 1])
    palaceFront(t.at(side * half, 0, -deep / 2, (side * Math.PI) / 2), deep / 2, 10)

  // Roofs around two courts, and the high hall between them
  const eaves = 25.42
  for (const side of [-1, 1]) {
    const z = side > 0 ? 0 : -deep
    slopes(
      t,
      [-half, half, Math.min(z, z - side * 13), Math.max(z, z - side * 13), eaves],
      [-half + 6, half - 6, z - side * 6.5, z - side * 6.5, 31.6],
      'roof',
      SLATE
    )
    slopes(
      t,
      [
        Math.min(side * half, side * (half - 13)),
        Math.max(side * half, side * (half - 13)),
        -deep,
        0,
        eaves
      ],
      [side * (half - 6.5), side * (half - 6.5), -deep + 6, -6, 31.6],
      'roof',
      SLATE
    )
  }
  t.box('stone', [-10, 18, -deep + 10], [10, 29, -10], stone, 'nfb')
  slopes(t, [-10.4, 10.4, -deep + 8, -8, 29], [-3, 3, -deep + 8, -8, 34], 'roof', SLATE)
  t.box('stone', [-28, 0, -deep + 12.5], [28, 18, -12.5], stone, 'b')
  for (const x of [-1, 1])
    for (const z of [0, -deep]) {
      const way = z ? 1 : -1
      const [cx, cz] = [x * (half - 6), z + way * 6]
      const around = (r, y) => [cx - r, cx + r, cz - r, cz + r, y]
      slopes(t, around(7, eaves), around(0.7, 33.4), 'roof', SLATE)
      t.box('stone', [cx - 0.75, 33.2, cz - 0.75], [cx + 0.75, 34.4, cz + 0.75], light)
      // An eagle and the crown of the city
      lathe(
        t,
        cx,
        cz,
        8,
        [
          [0.3, 34.4],
          [1, 35.3],
          [0.9, 36.2],
          [0.5, 36.6],
          [0.7, 37],
          [0, 37.6]
        ],
        'stone',
        BRONZE
      )
      if (!z) dormer(t, cx, 26.6, -1.4, 1.1, 1.3, 2, ['#d9d0ba', SLATE, '#e9e4d6'])
    }
  for (const x of [-24.2, -17.8, 17.8, 24.2])
    dormer(t, x, 26.4, -2.2, 1.1, 1.3, 2, ['#d9d0ba', SLATE, '#e9e4d6'])
  for (const x of [-30.5, -11.5, 11.5, 30.5])
    for (const z of [-7.5, -deep + 7.5]) {
      t.box('stone', [x - 0.8, 29, z - 0.8], [x + 0.8, 34.6, z + 0.8], dark)
      t.box('stone', [x - 1, 34.6, z - 1], [x + 1, 35.2, z + 1], light)
    }

  // The tower with the dome
  const z = -5.6
  t.box('stone', [-5.9, 25, z - 5.9], [5.9, 35, z + 5.9], stone, 'b')
  for (const k of [0, 1, 2, 3])
    cornice(
      t.at(0, 0, z, (k * Math.PI) / 2).at(0, 0, 5.9),
      -5.9,
      5.9,
      34.4,
      [
        [0.3, 0.2],
        [0.3, 0.4]
      ],
      light
    )
  const radius = 5
  const wide = 2 * radius * Math.tan(Math.PI / 8)
  for (let k = 0; k < 8; k++) {
    const face = t.at(0, 0, z, (k * Math.PI) / 4).at(0, 0, radius)
    face.box('stone', [-wide / 2, 35, 0], [wide / 2, 36.4, 0.15], dark, 'f')
    windowBay(face, [-wide / 2, wide / 2, 36.4, 43.6], [-1.15, 1.15, 36.6, 41], {
      wall: 'stone',
      color: stone,
      arch: 'round',
      deep: 1,
      glass: '#16130f',
      lights: 1,
      rows: [],
      frame: '#16130f'
    })
    for (const x of [-1, 1])
      lathe(
        face,
        x * (wide / 2 - 0.32),
        0.3,
        8,
        [
          [0.36, 36.4],
          [0.3, 37],
          [0.27, 42.4],
          [0.45, 43.2]
        ],
        'stone',
        light
      )
    cornice(
      face,
      -wide / 2 - 0.1,
      wide / 2 + 0.1,
      43.2,
      [
        [0.4, 0.55],
        [0.3, 0.8],
        [0.2, 1.05]
      ],
      light
    )
    face.box('stone', [-1.1, 36.6, -0.1], [1.1, 37.5, 0.05], light, 'f')
    if (k % 2 === 0) clock(face, 0, 40.6, 0.35, 1.25, ['#2b2620', '#15120f', GOLD], [2.1, 5.2])
  }
  const dome = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 8) * 1.3
    return [5.3 * Math.cos(angle), 44.4 + 4.9 * Math.sin(angle)]
  })
  lathe(t, 0, z, 24, [[5.4, 44.1], ...dome], 'stone', '#79b096')
  for (let k = 0; k < 8; k++)
    t.pipe(
      'stone',
      dome.map(([r, y]) => [
        Math.sin((k * Math.PI) / 4) * r,
        y + 0.04,
        z + Math.cos((k * Math.PI) / 4) * r
      ]),
      0.09,
      '#6a9f87',
      4
    )
  lathe(
    t,
    0,
    z,
    12,
    [
      [1.7, 49],
      [1.7, 49.5],
      [1.2, 49.5],
      [1.2, 52],
      [1.6, 52.2],
      [1.6, 52.5],
      [1.1, 53.2],
      [0.3, 54],
      [0.12, 54.4],
      [0.1, 57]
    ],
    'stone',
    '#6a9f87'
  )
  for (let k = 0; k < 8; k++)
    t.at(0, 0, z, (k * Math.PI) / 4).panel('glass', [-0.3, 0.3, 49.8, 51.7], 1.24, '#16130f')
  // The weather vane is a ship
  lathe(
    t,
    0,
    z,
    10,
    [
      [0, 55],
      [0.35, 55.35],
      [0, 55.7]
    ],
    'metal',
    GOLD
  )
  for (const back of [false, true]) {
    const ship = t.at(0, 0, z)
    ship.face(
      'metal',
      [
        [-1.1, 57],
        [-0.8, 56.5],
        [0.7, 56.5],
        [1.2, 57.1]
      ],
      back ? -0.03 : 0.03,
      GOLD,
      back
    )
    ship.face(
      'metal',
      [
        [-0.8, 57.2],
        [0.8, 57.2],
        [0.5, 58.8],
        [-0.6, 58.6]
      ],
      back ? -0.03 : 0.03,
      GOLD,
      back
    )
  }
  return mesher.build()
}

// --- The Nieuwe Kerk
const CHURCH = { brick: '#6b4433', stone: '#7f735a', dark: '#675d49' }

/** A pointed window with thin bars of stone, on the outside of a measured wall. */
function gothicWindow(t, x, low, width, height, lights) {
  const { stone } = CHURCH
  const top = low + height - archHeight(width, 'pointed')
  const half = width / 2
  windowBay(
    t.at(0, 0, 0.3),
    [x - half - 0.35, x + half + 0.35, low - 0.3, low + height + 0.5],
    [x - half, x + half, low, top],
    {
      wall: 'stone',
      color: stone,
      arch: 'pointed',
      lights,
      rows: [0.33, 0.66],
      frame: '#8a7e64',
      deep: 0.26,
      glass: '#20262b',
      bar: 0.08
    }
  )
  // Circles in the arch
  for (const [dx, dy, r] of [
    [-half * 0.45, 0.25, half * 0.36],
    [half * 0.45, 0.25, half * 0.36],
    [0, half * 0.85, half * 0.36]
  ])
    t.pipe(
      'stone',
      Array.from({ length: 11 }, (_, i) => [
        x + dx + r * Math.cos((i / 10) * Math.PI * 2),
        top + dy + r * Math.sin((i / 10) * Math.PI * 2),
        0.14
      ]),
      0.07,
      '#8a7e64',
      4
    )
}

/** A high pier against a wall, with a small spire. */
function buttress(t, x, top, out, color, hasSpire = true) {
  t.box('stone', [x - 0.5, 0, 0], [x + 0.5, top * 0.55, out], color, 'fb')
  t.box('stone', [x - 0.42, top * 0.55, 0], [x + 0.42, top, out * 0.6], color, 'fb')
  t.quad(
    'stone',
    [
      [x - 0.5, top * 0.55, out],
      [x + 0.5, top * 0.55, out],
      [x + 0.5, top * 0.55 + 0.8, out * 0.6],
      [x - 0.5, top * 0.55 + 0.8, out * 0.6]
    ],
    CHURCH.stone
  )
  if (hasSpire)
    lathe(
      t,
      x,
      out * 0.3,
      4,
      [
        [0.5, top],
        [0.5, top + 1.4],
        [0.68, top + 1.5],
        [0.03, top + 3.8]
      ],
      'stone',
      color
    )
}

/** `walls` are the measured walls of the church: { from, to, low, high }, seen from the outside. */
function buildChurch(walls) {
  const mesher = createMesher()
  const { brick, stone, dark } = CHURCH
  for (const { from, to, low, high } of walls) {
    const { t, width } = frontAt(mesher.world, from, to, 0.05)
    const tall = high - low
    if (width < 3.6 || tall < 6.5) continue
    // Bricks with bands of white stone
    t.panel('brick', [0, width, low, high], 0, brick)
    for (let y = low + 1.2; y < high - 0.6; y += 1.25)
      t.panel('stone', [0, width, y, y + 0.2], 0.02, stone)
    cornice(
      t,
      0,
      width,
      high - 0.35,
      [
        [0.2, 0.15],
        [0.2, 0.3]
      ],
      stone
    )
    const count = Math.max(1, Math.round(width / 6))
    const wide = width / count
    const size = Math.min(3, wide * 0.55)
    for (let i = 0; i < count; i++)
      gothicWindow(t, wide * (i + 0.5), low + tall * 0.24, size, tall * 0.64, size > 2.2 ? 4 : 2)
    if (low < 1)
      for (let i = 0; i <= count; i++)
        buttress(t, Math.min(width - 0.5, Math.max(0.5, wide * i)), high, 0.9, dark)
  }

  // The south side with its very large window looks to the Dam
  {
    const { t, width } = frontAt(mesher.world, [-157.9, 326.7], [-148.4, 314.5], 0.7)
    const middle = width / 2
    const [eaves, top] = [21.5, 32]
    const size = 8.4
    const [low, high] = [5.2, 15.4]
    windowBay(t, [0, width, 0, 24.5], [middle - size / 2, middle + size / 2, low, high], {
      wall: 'stone',
      color: stone,
      arch: 'pointed',
      lights: 6,
      rows: [0.4, 0.8],
      frame: '#7d725a',
      deep: 0.8,
      glass: '#20262b',
      bar: 0.1
    })
    const slope = (top - eaves) / middle
    t.face(
      'stone',
      [
        [0, 24.5],
        [0, eaves],
        [0, 24.5],
        [(24.5 - eaves) / slope, 24.5],
        [width - (24.5 - eaves) / slope, 24.5],
        [middle, top]
      ].slice(3),
      0,
      stone
    )
    // The side walls and the back
    t.box('brick', [0, 0, -6], [width, eaves, -0.9], brick, 'ntb')
    for (const side of [0, 1]) {
      const [from, to] = side ? [width + 0.4, middle] : [-0.4, middle]
      const roof = [
        [from, eaves - 0.2, 0.3],
        [to, top + 0.3, 0.3],
        [to, top + 0.3, -14],
        [from, eaves - 0.2, -14]
      ]
      t.quad('roof', side ? roof : [...roof].reverse(), SLATE)
      // Stone leaves along the slope
      for (let i = 1; i < 12; i++) {
        const [x, y] = [from + ((to - from) * i) / 12, eaves + ((top - eaves) * i) / 12]
        t.box('stone', [x - 0.16, y, 0], [x + 0.16, y + 0.55, 0.32], dark)
      }
      const x = side ? width - 0.3 : 0.3
      buttress(t, x, eaves - 1, 2.2, dark)
      buttress(t, side ? x - 1.9 : x + 1.9, eaves - 2.5, 0.8, dark, false)
    }
    // Rings in the top of the window, and the sundial above it
    for (const [dx, y, r] of [
      [-1.95, high + 1.3, 1.45],
      [1.95, high + 1.3, 1.45],
      [0, high + 4.1, 1.55]
    ])
      for (const s of [1, 0.55])
        t.pipe(
          'stone',
          Array.from({ length: 17 }, (_, i) => [
            middle + dx + r * s * Math.cos((i / 16) * Math.PI * 2),
            y + r * s * Math.sin((i / 16) * Math.PI * 2),
            -0.55
          ]),
          0.09,
          '#7f735a',
          4
        )
    clock(t, middle, 26.6, 0.05, 1.5, ['#8a7e64', '#b5a98a', '#6d5a35'], [2.6])
    lathe(
      t,
      middle,
      -0.2,
      6,
      [
        [0.3, top],
        [0.3, top + 0.9],
        [0.45, top + 1],
        [0.03, top + 2.4]
      ],
      'stone',
      dark
    )
    // The door with its small spire
    const porch = t.at(middle, 0, 1.6)
    windowBay(porch, [-2.1, 2.1, 0, 4.6], [-1.2, 1.2, 0.02, 2.3], {
      wall: 'stone',
      color: stone,
      arch: 'pointed',
      lights: 2,
      rows: [0.6],
      frame: '#4a3524',
      glass: '#2b1d12',
      deep: 0.7
    })
    porch.box('stone', [-2.1, 0, -1.6], [2.1, 4.6, -0.02], stone, 'nf')
    slopes(porch, [-2.2, 2.2, -1.6, 0.1, 4.6], [-0.05, 0.05, -1.6, -0.6, 7.4], 'roof', SLATE)
  }

  // The west side, with two round towers
  {
    const { t, width } = frontAt(mesher.world, [-211.6, 327.6], [-199.2, 339.4], 0.6)
    const middle = width / 2
    windowBay(t, [0, width, 0, 22], [middle - 3, middle + 3, 8.5, 15], {
      color: brick,
      trim: stone,
      arch: 'pointed',
      lights: 5,
      rows: [0.5],
      frame: '#7d725a',
      deep: 0.6,
      glass: '#20262b',
      bar: 0.09
    })
    t.face(
      'brick',
      [
        [0, 22],
        [width, 22],
        [middle, 32]
      ],
      0,
      brick
    )
    for (let y = 1.4; y < 31; y += 1.3) {
      const half = y < 22 ? middle : middle * (1 - (y - 22) / 10)
      if (y < 7.5 || y > 21)
        t.panel('stone', [middle - half, middle + half, y, y + 0.22], 0.02, stone)
      else
        for (const side of [-1, 1])
          t.panel(
            'stone',
            side < 0 ? [0, middle - 3.4, y, y + 0.22] : [middle + 3.4, width, y, y + 0.22],
            0.02,
            stone
          )
    }
    t.box('brick', [0, 0, -5], [width, 22, -0.8], brick, 'ntb')
    for (const side of [0, 1]) {
      const [from, to] = side ? [width + 0.3, middle] : [-0.3, middle]
      const roof = [
        [from, 21.8, 0.3],
        [to, 32.3, 0.3],
        [to, 32.3, -12],
        [from, 21.8, -12]
      ]
      t.quad('roof', side ? roof : [...roof].reverse(), SLATE)
      const x = side * width
      lathe(
        t,
        x,
        0,
        8,
        [
          [1.35, 0],
          [1.35, 25],
          [1.6, 25.2],
          [1.6, 25.6]
        ],
        'brick',
        brick
      )
      for (let y = 2; y < 25; y += 1.3)
        lathe(
          t,
          x,
          0,
          8,
          [
            [1.38, y],
            [1.38, y + 0.22]
          ],
          'stone',
          stone
        )
      lathe(
        t,
        x,
        0,
        8,
        [
          [1.7, 25.6],
          [0.05, 32.5]
        ],
        'stone',
        '#8f9a98'
      )
    }
    windowBay(t.at(middle, 0, 2.2), [-7.6, 7.6, 0, 6.6], [-2, 2, 0.02, 3], {
      wall: 'stone',
      color: dark,
      arch: 'round',
      lights: 4,
      rows: [0.7],
      frame: '#3b2d20',
      glass: '#1c1610',
      deep: 0.9
    })
    t.box('stone', [middle - 7.6, 0, -0.5], [middle + 7.6, 6.6, 2.18], dark, 'nfb')
    for (const x of [-7.2, -3, 3, 7.2]) buttress(t.at(middle, 0, 2.2), x, 6.4, 0.5, dark)
  }

  // The thin spire on the crossing of the roofs
  const spire = mesher.world.at(-175, 0, 301, Math.PI / 4)
  slopes(spire, [-1.8, 1.8, -1.8, 1.8, 28], [-1.5, 1.5, -1.5, 1.5, 32.5], 'stone', '#59636a')
  for (let k = 0; k < 8; k++) {
    const angle = (k * Math.PI) / 4
    lathe(
      spire,
      Math.sin(angle) * 1.35,
      Math.cos(angle) * 1.35,
      4,
      [
        [0.16, 32.5],
        [0.16, 37],
        [0.26, 37.1],
        [0.02, 39]
      ],
      'stone',
      '#59636a'
    )
  }
  lathe(
    spire,
    0,
    0,
    8,
    [
      [0.8, 32.5],
      [0.8, 36.8],
      [1.45, 37],
      [1.2, 38],
      [0.12, 50],
      [0.03, 53]
    ],
    'stone',
    '#59636a'
  )
  return mesher.build()
}

// --- The National Monument
function buildMonument() {
  const mesher = createMesher()
  const { a, b, radius } = MONUMENT
  const t = mesher.world.at(a, 0, b, -Math.PI / 2)
  const [travertine, light, shade] = ['#c9bfa9', '#d8cfba', '#b3a88f']
  for (let i = 0; i < 4; i++) {
    const r = radius - i * 0.75
    lathe(
      t,
      0,
      0,
      40,
      [
        [r, i * 0.17],
        [r, (i + 1) * 0.17],
        [r - 0.78, (i + 1) * 0.17]
      ],
      'stone',
      i % 2 ? '#8b8880' : '#97948b'
    )
  }
  lathe(
    t,
    0,
    0,
    40,
    [
      [radius - 3, 0.68],
      [0, 0.69]
    ],
    'stone',
    '#8b8880'
  )
  t.box('stone', [-2.7, 0.6, -2], [2.7, 2.5, 2.2], travertine, 'b')
  t.box('stone', [-2.9, 2.5, -2.1], [2.9, 2.8, 2.4], light)
  // The pillar, 22 metres high
  lathe(
    t,
    0,
    -0.2,
    20,
    [
      [1.55, 2.8],
      [1.5, 8],
      [1.32, 14],
      [1.1, 20],
      [1.02, 21.3],
      [0.8, 21.9],
      [0.4, 22.2],
      [0, 22.3]
    ],
    'stone',
    travertine
  )
  for (let y = 4.4; y < 21; y += 1.55) {
    const r = y < 8 ? 1.55 : 1.55 - (y - 8) * 0.037
    lathe(
      t,
      0,
      -0.2,
      20,
      [
        [r + 0.005, y],
        [r + 0.005, y + 0.05]
      ],
      'stone',
      shade
    )
  }
  // Four men in chains, a woman with a child and doves above them, and one man at each side
  t.box('stone', [-1.7, 2.8, 1.2], [1.7, 3.3, 2.3], light, 'b')
  for (const [x, z, high] of [
    [-1.15, 1.75, 2.7],
    [-0.4, 2, 2.9],
    [0.4, 2, 2.9],
    [1.15, 1.75, 2.7]
  ])
    statue(t, x, 3.3, z, high, light, Math.abs(x) > 1)
  t.box('stone', [-0.7, 7.6, 0.8], [0.7, 8.3, 1.9], light)
  statue(t, 0, 8.3, 1.5, 3.4, light, true)
  statue(t, 0.35, 9.6, 1.85, 1.1, light)
  for (const side of [-1, 1]) statue(t, side * 2.2, 2.8, 0.4, 2.9, light, true)
  // Lions of stone in front
  for (const side of [-1, 1]) {
    const lion = t.at(side * 3.4, 0.68, 2.9)
    lion.box('stone', [-0.6, 0, -1], [0.6, 0.8, 1], travertine, 'b')
    lion.pipe(
      'stone',
      [
        [0, 1.05, -0.9],
        [0, 1.2, 0],
        [0, 1.45, 0.6]
      ],
      [0.32, 0.38, 0.4],
      light,
      8
    )
    lion.pipe(
      'stone',
      [
        [0, 1.5, 0.5],
        [0, 1.85, 0.75],
        [0, 1.8, 1.1]
      ],
      [0.42, 0.42, 0.2],
      light,
      8
    )
    for (const x of [-0.25, 0.25])
      lion.pipe(
        'stone',
        [
          [x, 0.9, 0.4],
          [x, 0.9, 1.05]
        ],
        0.13,
        light,
        6
      )
  }
  // The curved wall behind it, with earth from all provinces
  const steps = 14
  for (let i = 0; i < steps; i++) {
    const angle = Math.PI + ((i + 0.5) / steps - 0.5) * 2.3
    const wall = t.at(0, 0, 0, angle).at(0, 0, 4.9)
    wall.box('stone', [-0.42, 0.3, -0.35], [0.42, 3.3, 0.35], i % 2 ? travertine : light, 'b')
    wall.box('stone', [-0.42, 3.3, -0.45], [0.42, 3.55, 0.45], light)
    wall.panel('stone', [-0.26, 0.26, 1.3, 2.4], -0.36, shade)
  }
  return mesher.build()
}

// --- The large buildings around the Dam
const dark = '#5b3a30'
/** Looks: [wall, colour, trim, height of the ground floor, height of a floor, number of floors, width of a bay, window]. */
const LOOKS = {
  bijenkorf: {
    wall: 'stone',
    color: '#bda27a',
    trim: '#cbb28a',
    ground: 5.4,
    floor: 4.4,
    floors: 3,
    bay: 5.3,
    size: [2.9, 3.1],
    lights: 3,
    piers: '#a9785a',
    attic: 4.6
  },
  office: {
    wall: 'stone',
    color: '#c8ae80',
    ground: 4.6,
    floor: 3.35,
    floors: 6,
    bay: 3,
    size: [1.2, 2],
    lights: 1,
    attic: 0
  },
  hotel: {
    wall: 'brick',
    color: '#8d5a45',
    trim: '#cbbf9f',
    ground: 5,
    floor: 3.7,
    floors: 4,
    bay: 4.25,
    size: [2.8, 2.7],
    lights: 3,
    piers: '#8d5a45',
    attic: 0
  },
  row: {
    wall: 'brick',
    color: '#4b3831',
    trim: '#d5ccb8',
    ground: 4.4,
    floor: 3.4,
    floors: 4,
    bay: 3.2,
    size: [2, 2],
    lights: 3,
    attic: 0
  },
  club: {
    wall: 'brick',
    color: dark,
    trim: '#b7a88a',
    ground: 5.2,
    floor: 4,
    floors: 4,
    bay: 3.6,
    size: [1.9, 2.7],
    lights: 3,
    attic: 0
  },
  store: {
    wall: 'brick',
    color: '#6b4234',
    trim: '#c4b492',
    ground: 5.6,
    floor: 4.3,
    floors: 4,
    bay: 4.4,
    size: [2.9, 3],
    lights: 3,
    piers: '#7a4d3c',
    attic: 0
  }
}

/** A complete front in one of the looks. Returns its tools, width and height. */
function largeFront(world, from, to, name, random) {
  const look = LOOKS[name]
  const { wall, color, trim, ground, floor, floors, bay, size, lights, piers, attic } = look
  const { t, width } = frontAt(world, from, to, 0.5)
  const count = Math.max(1, Math.round(width / bay))
  const wide = width / count
  const fit = Math.min(size[0], wide - 0.7)
  windowRow(
    t,
    0,
    width,
    0,
    {
      height: ground,
      count,
      size: [wide - 1.1, ground - 1.5],
      sill: 0.35,
      wall: 'stone',
      color: trim ?? color,
      lights: 2,
      rows: [0.75],
      frame: '#2a2c2c',
      glass: '#3a3022',
      deep: 0.45
    },
    random
  )
  cornice(t, 0, width, ground - 0.35, [[0.35, 0.25]], trim ?? color)
  for (let i = 0; i < floors; i++) {
    const y = ground + floor * i
    windowRow(
      t,
      0,
      width,
      y,
      {
        height: floor,
        count,
        size: [fit, size[1]],
        sill: (floor - size[1]) * 0.45,
        wall,
        color,
        trim: name === 'office' ? undefined : trim,
        lights,
        rows: [0.62],
        frame: name === 'office' ? '#33383a' : '#e4dcc6'
      },
      random
    )
  }
  const top = ground + floor * floors
  if (piers)
    for (let i = 0; i <= count; i++) {
      const x = Math.min(width - 0.45, Math.max(0.45, wide * i))
      t.box(
        name === 'bijenkorf' ? 'stone' : 'brick',
        [x - 0.42, ground, 0],
        [x + 0.42, top, 0.3],
        name === 'bijenkorf' ? trim : piers,
        'fb'
      )
      t.box('stone', [x - 0.52, top - 0.9, 0], [x + 0.52, top, 0.42], trim, 'f')
    }
  let high = cornice(
    t,
    0,
    width,
    top,
    [
      [0.5, 0.3],
      [0.3, 0.6],
      [0.25, 0.9]
    ],
    trim ?? color
  )
  if (attic) {
    windowRow(
      t.at(0, 0, -0.4),
      0,
      width,
      high,
      {
        height: attic,
        count,
        size: [fit, attic * 0.5],
        sill: attic * 0.22,
        wall,
        color,
        trim,
        lights,
        rows: [0.5]
      },
      random
    )
    high = cornice(
      t,
      0,
      width,
      high + attic,
      [
        [0.25, 0.1],
        [0.25, 0.35]
      ],
      trim
    )
  }
  t.box(wall, [0, 0, -4], [width, high, -0.6], color, 'nb')
  return { t, width, high, top }
}

/** The round pediment of the Bijenkorf over the middle bays. */
function roundPediment(t, x, y, half) {
  const { color, trim } = LOOKS.bijenkorf
  const rise = half * 0.42
  const arc = Array.from({ length: 17 }, (_, i) => {
    const angle = (i / 16) * Math.PI
    return [x + half * Math.cos(angle), y + rise * Math.sin(angle)]
  })
  t.face('stone', arc, 0.2, color)
  arc.slice(1).forEach(([bx, by], i) => {
    const [ax, ay] = arc[i]
    t.quad(
      'stone',
      [
        [ax, ay - 0.5, 0.75],
        [ax, ay + 0.15, 0.75],
        [bx, by + 0.15, 0.75],
        [bx, by - 0.5, 0.75]
      ],
      trim
    )
    t.quad(
      'stone',
      [
        [ax, ay + 0.15, 0.75],
        [ax, ay + 0.15, -4],
        [bx, by + 0.15, -4],
        [bx, by + 0.15, 0.75]
      ],
      trim
    )
    t.quad(
      'stone',
      [
        [bx, by - 0.5, 0.75],
        [bx, by - 0.5, 0.2],
        [ax, ay - 0.5, 0.2],
        [ax, ay - 0.5, 0.75]
      ],
      trim
    )
  })
  clock(t, x, y + rise * 0.45, 0.25, 0.95, [trim, '#e9e2d0', '#3a3226'], [1.1, 4.2])
}

function buildDam() {
  const mesher = createMesher()
  const { world } = mesher
  const random = createRandom(1914)
  const flag = (t, x, y, z, color) => {
    t.pipe(
      'metal',
      [
        [x, y, z],
        [x, y + 5, z]
      ],
      0.05,
      '#d8d8d8',
      5
    )
    t.quad(
      'cloth',
      [
        [x, y + 3.6, z],
        [x + 1.7, y + 3.4, z + 0.3],
        [x + 1.7, y + 4.6, z + 0.3],
        [x, y + 4.9, z]
      ],
      color
    )
  }

  // De Bijenkorf, 1914
  {
    const south = largeFront(world, [-30.1, 297.8], [-3.8, 302.4], 'bijenkorf', random)
    roundPediment(south.t, south.width / 2, south.high, 8.6)
    const west = largeFront(world, [-10.4, 187.9], [-30.1, 297.8], 'bijenkorf', random)
    for (const x of [13.5, 56, 98]) roundPediment(west.t, x, west.high, 8.6)
    const { t, high } = south
    slopes(t, [1.5, 25.2, -24, -1.5, high], [8, 18.6, -17, -7.5, high + 9.5], 'roof', SLATE)
    for (const x of [8, 18.6])
      for (const z of [-7.5, -17]) {
        t.box('stone', [x - 0.7, high + 7.5, z - 0.7], [x + 0.7, high + 11.5, z + 0.7], '#d5d0c2')
        flag(t, x, high + 11.5, z, '#e8c33a')
      }
    // The small white tower at the Damrak
    const tower = west.t.at(56, 0, -9)
    tower.box('stone', [-3, high, -3], [3, high + 6, 3], '#d9d6cc', 'b')
    lathe(
      tower,
      0,
      0,
      8,
      [
        [3, high + 6],
        [2.3, high + 6.6],
        [2.3, high + 11],
        [2.8, high + 11.3],
        [2.8, high + 11.8]
      ],
      'stone',
      '#e2dfd5'
    )
    for (let k = 0; k < 8; k++)
      tower
        .at(0, 0, 0, (k * Math.PI) / 4)
        .panel('glass', [-0.45, 0.45, high + 7.4, high + 10.2], 2.15, '#1c2429')
    lathe(
      tower,
      0,
      0,
      16,
      [
        [2.4, high + 11.8],
        [2.2, high + 13],
        [1.4, high + 14.2],
        [0.2, high + 14.8],
        [0.05, high + 17]
      ],
      'stone',
      '#8a5f47'
    )
  }
  // The office next to it
  {
    const { t, width, high } = largeFront(world, [-3.3, 302.7], [38.6, 308.2], 'office', random)
    largeFront(world, [38.6, 308.2], [42.8, 290.8], 'office', random)
    const top = t.at(0, 0, -2.6)
    windowRow(
      top,
      1,
      width - 1,
      high,
      {
        height: 3.4,
        count: 14,
        size: [2.5, 2.7],
        sill: 0.3,
        wall: 'stone',
        color: '#d7dcd9',
        lights: 2,
        rows: [0.4],
        frame: '#e8ecea',
        glass: '#4c6470'
      },
      random
    )
    top.box('stone', [0, high + 3.4, -11], [width, high + 3.8, 0.8], '#d7dcd9')
    top.box('stone', [1, high, -11], [width - 1, high + 3.4, -0.6], '#b9c0bd', 'nb')
  }
  // Hotel Krasnapolsky and its dark neighbour
  {
    const hotel = largeFront(world, [47, 311.6], [42.5, 340.7], 'hotel', random)
    const { t, width, high } = hotel
    // The top floor has pale stone and balconies
    const attic = t.at(0, 0, -0.3)
    windowRow(
      attic,
      0,
      width,
      high,
      {
        height: 3.7,
        count: 7,
        size: [3, 2.9],
        sill: 0.3,
        wall: 'stone',
        color: '#d9ceb0',
        lights: 4,
        rows: [0.7],
        frame: '#3c4244'
      },
      random
    )
    cornice(
      attic,
      0,
      width,
      high + 3.7,
      [
        [0.25, 0.5],
        [0.3, 1.5]
      ],
      '#d9ceb0'
    )
    cresting(t, 0.5, width - 0.5, high, 0.7, 0.9, '#2c2f33', 0.35)
    attic.box('stone', [0, high, -4], [width, high + 4.2, -0.5], '#cfc4a7', 'nb')
    for (let i = 0; i < 7; i++)
      cresting(
        t,
        (width / 7) * i + 0.7,
        (width / 7) * (i + 1) - 0.7,
        5.1,
        0.65,
        0.9,
        '#2c2f33',
        0.3
      )
    // The canopy above the door
    t.box('stone', [width / 2 - 4.5, 3.9, 0], [width / 2 + 4.5, 4.5, 3], '#5d5a55', 'f')
    flag(t, width * 0.25, high + 4.2, -1, '#b5332f')
    flag(t, width * 0.7, high + 4.2, -1, '#2f4a9a')
    largeFront(world, [42.5, 340.7], [70, 341], 'hotel', random)
    largeFront(world, [50, 292.4], [47, 311.6], 'row', random)
    largeFront(world, [59.7, 255.9], [50, 292.4], 'row', random)
  }
  // Industria, 1916, with its green tower
  {
    const north = largeFront(world, [18.5, 376.6], [-18, 383.7], 'club', random)
    const west = largeFront(world, [-18, 383.7], [-12.8, 403.4], 'club', random)
    largeFront(world, [22.4, 392.2], [18.5, 376.6], 'club', random)
    const { t, width, high } = north
    slopes(t, [0.2, width - 0.2, -15, -0.4, high], [6, width - 7, -9, -6, high + 8], 'roof', SLATE)
    for (const [front, x] of [
      [north, 9],
      [north, 27],
      [west, 10]
    ]) {
      const gable = front.t
      const half = 4.2
      gable.face(
        'brick',
        [
          [x - half, high],
          [x + half, high],
          [x + half, high + 1.5],
          [x + 0.7, high + 7.4],
          [x - 0.7, high + 7.4],
          [x - half, high + 1.5]
        ],
        0.25,
        dark
      )
      slopes(
        gable,
        [x - half, x + half, -6, 0.2, high],
        [x - 0.6, x + 0.6, -6, 0.2, high + 7.2],
        'roof',
        SLATE
      )
      for (const side of [-1.2, 1.2])
        gable.panel('glass', [x + side - 0.6, x + side + 0.6, high + 1, high + 3.4], 0.3, '#1c2429')
      gable.box(
        'stone',
        [x - half - 0.2, high, 0],
        [x + half + 0.2, high + 0.35, 0.45],
        LOOKS.club.trim
      )
    }
    const tower = t.at(18, 0, -2.4)
    tower.box('brick', [-2.5, high - 2, -2.5], [2.5, high + 11, 2.5], dark, 'b')
    for (let k = 0; k < 4; k++) {
      const face = tower.at(0, 0, 0, (k * Math.PI) / 2)
      for (const x of [-1, 1])
        face.panel('glass', [x - 0.55, x + 0.55, high + 6.5, high + 9.6], 2.52, '#1c2429')
      cornice(
        face.at(0, 0, 2.5),
        -2.5,
        2.5,
        high + 10.6,
        [
          [0.3, 0.2],
          [0.3, 0.45]
        ],
        LOOKS.club.trim
      )
    }
    lathe(
      tower,
      0,
      0,
      16,
      [
        [2.8, high + 11.2],
        [2.7, high + 12.6],
        [2.1, high + 14.4],
        [1, high + 15.8],
        [0.35, high + 16.4],
        [0.3, high + 17.4],
        [0.05, high + 19.5]
      ],
      'stone',
      '#6fa68c'
    )
  }
  // The store with the wax figures
  {
    const north = largeFront(world, [-45.9, 391.2], [-83.6, 409.5], 'store', random)
    largeFront(world, [-83.6, 409.5], [-76.7, 424.5], 'store', random)
    largeFront(world, [-31.2, 418], [-45.9, 391.2], 'store', random)
    const { t, width, high } = north
    slopes(
      t,
      [0.2, width - 0.2, -17, -0.4, high],
      [6.5, width - 6.5, -10.5, -6.5, high + 7.6],
      'roof',
      SLATE
    )
    for (let x = 5; x < width - 3; x += 5.4)
      dormer(t, x, high + 0.6, -1, 2, 2, 3, ['#c4b492', SLATE, '#e4dcc6'])
    for (const x of [width * 0.32, width * 0.68]) roundGable(t, x, high)
  }
  return mesher.build()
}

/** A gable of brick and stone with a round top. */
function roundGable(t, x, y) {
  const arc = Array.from({ length: 11 }, (_, i) => [
    x + 2.4 * Math.cos((i / 10) * Math.PI),
    y + 5 + 1.6 * Math.sin((i / 10) * Math.PI)
  ])
  t.face(
    'brick',
    [
      [x - 3.4, y],
      [x + 3.4, y],
      [x + 3.4, y + 2.4],
      [x + 2.4, y + 3],
      ...arc,
      [x - 2.4, y + 3],
      [x - 3.4, y + 2.4]
    ],
    0.3,
    '#6b4234'
  )
  t.box('stone', [x - 2.7, y + 4.7, 0.2], [x + 2.7, y + 5, 0.55], '#c4b492', 'f')
  for (const side of [-1.2, 1.2]) {
    t.panel('stone', [x + side - 0.95, x + side + 0.95, y + 0.9, y + 3.9], 0.34, '#c4b492')
    t.panel('glass', [x + side - 0.72, x + side + 0.72, y + 1.1, y + 3.7], 0.36, '#1c2429')
  }
}

/** All models: { name, build }, where `build` gives a geometry on the plan for each material. */
export const buildLandmarks = churchWalls => ({
  'Central Station': buildStation(),
  'Royal Palace': buildPalace(),
  'Nieuwe Kerk': buildChurch(churchWalls),
  'National Monument': buildMonument(),
  Dam: buildDam()
})
