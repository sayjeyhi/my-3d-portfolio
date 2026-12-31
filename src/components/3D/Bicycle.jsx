import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAtomValue } from 'jotai'
import {
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  MathUtils,
  MeshStandardMaterial,
  Object3D,
  sRGBEncoding,
  Vector3
} from 'three'
import { mergeBufferGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { gameAtom } from '@/atoms/game'
import { COLORS, setMovingLights } from './city/lights'
import { addGlow } from './city/materials'
import { createMesher } from './city/mesher'
import { TULIPS } from './ride/game'
import { bike, journey } from './ride/journey'
import { paintTulip, useTulipModel } from './tulipModel'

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
  /** Inner and outer end of the left grip. */
  grip: [
    [0.235, 1.122, 0.34],
    [0.365, 1.104, 0.285]
  ]
}

/** The front wheel, the handlebar and the crate turn around the line through these two points. */
const HEAD = new Vector3(0, 0.76, 0.385)
const HEAD_AXIS = new Vector3(0, 0.98, 0.33).sub(HEAD).normalize()

/**
 * Angle of the handlebar, positive to the left: 40 degrees on a slow bike and 22 on a fast one. A real bike
 * needs less, but then the visitor does not see that it steers.
 */
export const steerAngle = ({ steer, speed, wobble }) =>
  Math.atan((0.84 * steer) / (1 + 0.147 * Math.abs(speed))) + wobble

/** Turns a point of the bike along with the handlebar. */
export const turnWithBar = (point, angle) =>
  point.sub(HEAD).applyAxisAngle(HEAD_AXIS, angle).add(HEAD)

/** The bike leans to the left by this angle on its stand, and on the foot of a rider who waits. */
export const STAND_LEAN = 0.1
export const FOOT_LEAN = 0.13
/** The real lean of a fast turn looks like a fall. The bike shows a third of it, and never more than this. */
const MOST_LEAN = 0.3
export const shownLean = ({ lean }) => MOST_LEAN * Math.tanh((0.36 * lean) / MOST_LEAN)
/** Place of the left ankle on the street next to the bike, for an ankle at this height above the sole. */
export const groundFoot = (ankle, lean) => [0.25, ankle + 0.25 * Math.tan(lean), -0.1]

const BLACK = '#17191b'
const STEEL = '#b9bec2'
const LEATHER = '#6b4226'
/** Colours above 1 burn, see `addGlow`. */
const [FRONT_LIGHT, RED_LIGHT] = [
  [5, 4.7, 4],
  [3.4, 1.02, 1.01]
]
const RUBBER = '#1a1a1b'
const BRASS = '#b98a35'
const CRATE = [0, 0.86, 0.66]
const FLOWERS = 28
/** Flowers in the crate at the start of the game. */
const FIRST_FLOWERS = 4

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
  // With a multiple of 4 parts and of 8 spokes, a wheel looks the same after a quarter of a turn
  const parts = fine ? 64 : 32
  pipe('bike', circle(0.328, parts), 0.022, BLACK, fine ? 10 : 6)
  pipe('bike', circle(0.3, parts), 0.011, STEEL, fine ? 6 : 4)
  // Hub with a wider flange on both sides for the spokes
  pipe(
    'bike',
    [
      [-0.041, 0, 0],
      [-0.04, 0, 0],
      [-0.03, 0, 0],
      [0.03, 0, 0],
      [0.04, 0, 0],
      [0.041, 0, 0]
    ],
    [0, 0.03, 0.02, 0.02, 0.03, 0],
    STEEL,
    fine ? 14 : 7
  )
  const spokes = fine ? 28 : 16
  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * Math.PI * 2
    const side = i % 2 ? 0.035 : -0.035
    pipe(
      'bike',
      [
        [side, Math.sin(angle) * 0.02, Math.cos(angle) * 0.02],
        [0, Math.sin(angle) * 0.3, Math.cos(angle) * 0.3]
      ],
      fine ? 0.0016 : 0.0022,
      STEEL,
      3
    )
  }
}

/** Radius of the mudguards. They are curved plates close to the tyre. */
const GUARD = 0.374

/** Mudguard around the middle of a wheel, between two angles. */
function addMudguard({ quad }, middle, [from, to], color, fine) {
  const parts = Math.ceil((to - from) * (fine ? 14 : 7))
  // Half of the profile and its mirror image: [x, distance below the top, how far the normal leans to the side]
  const profile = [
    [-0.034, 0.014, -0.9],
    [-0.02, 0.002, -0.4],
    [0.02, 0.002, 0.4],
    [0.034, 0.014, 0.9]
  ]
  for (let i = 0; i < parts; i++) {
    const [a, b] = [i, i + 1].map(n => from + ((to - from) * n) / parts)
    for (let k = 0; k < profile.length - 1; k++) {
      const corners = [
        [a, profile[k]],
        [a, profile[k + 1]],
        [b, profile[k + 1]],
        [b, profile[k]]
      ]
      const point = ([angle, [x, low]], inside) => {
        const r = GUARD - low - inside
        return [x, middle[1] + Math.sin(angle) * r, middle[2] + Math.cos(angle) * r]
      }
      const normal = ([angle, [, , lean]], sign) => {
        const up = Math.sqrt(1 - lean * lean)
        return [lean, Math.sin(angle) * up, Math.cos(angle) * up].map(value => value * sign)
      }
      const outside = corners.map(corner => point(corner, 0))
      const normals = corners.map(corner => normal(corner, 1))
      quad('bike', outside, color, undefined, normals)
      const under = [...corners].reverse()
      quad(
        'bike',
        under.map(corner => point(corner, 0.002)),
        color,
        undefined,
        under.map(corner => normal(corner, -1))
      )
    }
  }
}

/** Closed case around the chain, on the right side of the bike. */
function addChainCase(tools, fine) {
  const { backWheel, crank } = BIKE
  const [small, large] = [0.045, 0.082]
  const [dz, dy] = [crank[2] - backWheel[2], crank[1] - backWheel[1]]
  // The straight sides touch both circles
  const lean = Math.asin((large - small) / Math.hypot(dz, dy))
  const way = Math.atan2(dy, dz)
  const arc = ([, y, z], radius, from, to, parts) =>
    Array.from({ length: parts + 1 }, (_, i) => {
      const angle = from + ((to - from) * i) / parts
      return { point: [z + Math.cos(angle) * radius, y + Math.sin(angle) * radius], angle }
    })
  const quarter = Math.PI / 2
  const outline = [
    ...arc(crank, large, way - quarter - lean, way + quarter + lean, fine ? 18 : 10),
    ...arc(backWheel, small, way + quarter + lean, way + 3 * quarter - lean, fine ? 12 : 6)
  ]
  // In these tools x is the z of the bike, and z goes to the right side
  const side = tools.at(0, 0, 0, -quarter)
  const [inner, outer] = [0.056, 0.074]
  const points = outline.map(({ point }) => point)
  side.face('bike', points, outer, BLACK)
  side.face('bike', points, inner, BLACK, true)
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]
    const normals = [a, b, b, a].map(({ angle }) => [Math.cos(angle), Math.sin(angle), 0])
    side.quad(
      'bike',
      [
        [...a.point, outer],
        [...b.point, outer],
        [...b.point, inner],
        [...a.point, inner]
      ].reverse(),
      BLACK,
      undefined,
      normals
    )
  })
}

/** Everything that stays in line with the saddle. */
function addFrame(tools, color, fine) {
  const { pipe, quad } = tools
  const { backWheel, crank, saddle } = BIKE
  const sides = fine ? 14 : 7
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
  // Case of the crank axle, and the nuts of the back axle
  tube(
    [
      [-0.056, crank[1], crank[2]],
      [-0.055, crank[1], crank[2]],
      [0.055, crank[1], crank[2]],
      [0.056, crank[1], crank[2]]
    ],
    [0, 0.026, 0.026, 0]
  )
  const [, axleY, axleZ] = backWheel
  /** Point on the back mudguard, `lower` metres under its top. */
  const onGuard = (angle, x = 0, lower = 0) => [
    x,
    axleY + Math.sin(angle) * (GUARD - lower),
    axleZ + Math.cos(angle) * (GUARD - lower)
  ]
  const [rackY, rackX, rackEnd] = [0.765, 0.062, -0.88]
  for (const side of [-1, 1]) {
    const x = side * 0.05
    tube(
      [
        [side * 0.036, axleY, axleZ],
        [side * 0.078, axleY, axleZ],
        [side * 0.079, axleY, axleZ]
      ],
      [0.012, 0.012, 0],
      STEEL
    )
    // From the axle to the crank, and from the axle to the seat tube
    tube(
      [
        [x, axleY, axleZ - 0.012],
        [x, axleY, axleZ],
        [side * 0.042, crank[1], crank[2]]
      ],
      0.01
    )
    tube(
      [
        [x, axleY - 0.012, axleZ],
        [x, axleY, axleZ],
        [x, 0.67, -0.262],
        [side * 0.01, 0.745, -0.188]
      ],
      0.009
    )
    // Luggage rack: two rails from the seat tube to the back, with legs to the axle
    tube(
      [
        [side * 0.01, rackY - 0.005, -0.193],
        [side * rackX, rackY, -0.29],
        [side * rackX, rackY, rackEnd]
      ],
      0.0065,
      BLACK
    )
    for (const z of [-0.6, -0.82])
      tube(
        [
          [side * 0.066, axleY, axleZ],
          [side * rackX, rackY, z]
        ],
        0.005,
        BLACK
      )
    // Bar that holds the end of the mudguard
    tube([[side * 0.066, axleY, axleZ], onGuard(3.25, side * 0.033, 0.012)], 0.003, STEEL)
  }
  for (const z of [-0.32, -0.46, -0.6, -0.74, rackEnd])
    tube(
      [
        [-rackX - 0.006, rackY, z],
        [rackX + 0.006, rackY, z]
      ],
      0.006,
      BLACK
    )
  addMudguard({ quad }, backWheel, [0.35, 3.5], color, fine)
  // The mudguard hangs on the seat tube and on the rack
  tube([onGuard(0.75, 0, 0.004), [0, 0.61, -0.14]], 0.007)
  tube([onGuard(1.8, 0, 0.004), [0, rackY, -0.6]], 0.006, BLACK)
  addChainCase(tools, fine)
  const round = (points, radius, paint) => pipe('bike', points, radius, paint, fine ? 20 : 12)
  // Saddle
  round(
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
  // Light on the end of the rack
  round(
    [
      [0, 0.745, -0.871],
      [0, 0.745, -0.872],
      [0, 0.745, -0.9],
      [0, 0.745, -0.91],
      [0, 0.745, -0.912]
    ],
    [0, 0.026, 0.028, 0.018, 0],
    RED_LIGHT
  )
}

/** Rubber grip with rings, between two points. */
function addGrip(tube, inner, outer) {
  const rings = 34
  const points = Array.from({ length: rings + 1 }, (_, i) =>
    inner.map((value, axis) => value + ((outer[axis] - value) * i) / rings)
  )
  const isEnd = i => i < 3 || i > rings - 3
  tube(
    points,
    points.map((_, i) => (isEnd(i) ? 0.021 : i % 2 ? 0.0168 : 0.0185)),
    RUBBER
  )
}

/** Clamps of the brakes and the shifter, and the cables that go down to the wheels. */
function addControls(tube, mirror) {
  const clamp = (x, wide, radius, paint) =>
    tube(
      [
        [x, 1.139, 0.361],
        [x + wide, 1.1365, 0.357]
      ].map(mirror),
      radius,
      paint
    )
  clamp(0.166, 0.02, 0.019, '#232527')
  clamp(0.196, 0.012, 0.0165, '#3a3d40')
  clamp(0.216, 0.014, 0.0195, '#1b1c1e')
  tube(
    [
      [0.176, 1.137, 0.368],
      [0.178, 1.13, 0.392]
    ].map(mirror),
    [0.012, 0.009],
    '#232527'
  )
  // The outer cable is for the brake, the inner one for the gears
  tube(
    [
      [0.178, 1.13, 0.39],
      [0.15, 1.155, 0.445],
      [0.09, 1.15, 0.475],
      [0.045, 1.08, 0.462],
      [0.028, 0.98, 0.43],
      [0.02, 0.86, 0.41]
    ].map(mirror),
    0.0036,
    BLACK
  )
  tube(
    [
      [0.2, 1.14, 0.372],
      [0.165, 1.172, 0.425],
      [0.1, 1.168, 0.45],
      [0.05, 1.1, 0.44],
      [0.034, 0.98, 0.415]
    ].map(mirror),
    0.003,
    '#26282a'
  )
}

/** Everything that turns with the handlebar, without the wheel. */
function addFront({ pipe, quad, at }, color, fine) {
  const { frontWheel, grip } = BIKE
  const sides = fine ? 14 : 7
  const tube = (points, radius, paint = color) => pipe('bike', points, radius, paint, sides)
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
  }
  addMudguard({ quad }, frontWheel, [0.5, 2.6], color, fine)
  // Handlebar that bends back to the rider
  for (const side of [-1, 1]) {
    const mirror = ([x, y, z]) => [side * x, y, z]
    const [inner, outer] = grip.map(mirror)
    const middle = inner.map((value, i) => (value + outer[i]) / 2)
    tube(
      [[0, 1.13, 0.3], [0.05, 1.146, 0.335], [0.15, 1.142, 0.365], grip[0]].map(mirror),
      0.011,
      STEEL
    )
    if (fine) addGrip(tube, inner, outer)
    else tube([inner, middle, outer], [0.017, 0.019, 0.018], LEATHER)
    // Brake lever
    tube(
      [
        [0.18, 1.13, 0.375],
        [0.26, 1.106, 0.395],
        [0.35, 1.09, 0.355]
      ].map(mirror),
      fine ? [0.008, 0.0065, 0.005] : 0.005,
      fine ? '#2b2d2f' : STEEL
    )
    if (fine) addControls(tube, mirror)
  }
  // Light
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
    FRONT_LIGHT
  )

  if (!fine) return
  // Crate with flowers on the front rack
  const crate = at(...CRATE)
  const [wide, deep] = [0.2, 0.15]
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
  const dome = Array.from({ length: 9 }, (_, i) => (i / 8) * (Math.PI / 2))
  tube(
    [[0.13, 1.166, 0.33], ...dome.map(angle => [0.13, 1.17 + 0.026 * Math.sin(angle), 0.33])],
    [0.027, ...dome.map(angle => 0.0005 + 0.031 * Math.cos(angle))],
    BRASS
  )
  tube(
    [
      [0.1, 1.166, 0.318],
      [0.088, 1.172, 0.306]
    ],
    [0.005, 0.008],
    STEEL
  )
}

/** Where the stand turns, and its angle when it is down. */
const STAND = [0.05, 0.334, -0.36]
const STAND_DOWN = -1.38

/** Stand on the left side. This is the folded position, along the wheel. The place is against `STAND`. */
function addStand({ pipe }, fine) {
  pipe(
    'bike',
    [
      [0, 0, 0],
      [0.03, -0.004, -0.02],
      [0.062, -0.02, -0.31],
      [0.072, -0.012, -0.345],
      [0.072, -0.011, -0.35]
    ],
    [0.012, 0.009, 0.008, 0.011, 0],
    STEEL,
    fine ? 14 : 7
  )
}

/** The light of the lamps of a bike. `reach` makes the lamp of the visitor stronger than the others. */
export function addBikeLights(add, x, y, z, turn, reach = 1) {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
  add([
    ...[x + sin * 0.52, y + 0.93, z + cos * 0.52, COLORS.head, 8 * reach, 1.15 * reach],
    { halo: 0.42, turn, cone: 0.66, day: 0.05 }
  ])
  add([
    ...[x - sin * 0.92, y + 0.745, z - cos * 0.92, COLORS.red, 2.2, 0.3],
    { halo: 0.3, turn: turn + Math.PI, cone: 0, day: 0.05 }
  ])
}

/** Whole bike as one simple geometry, for the bikes of other people. */
export function buildStreetBike() {
  const build = add => {
    const mesher = createMesher()
    add(mesher.world)
    return mesher.build().bike
  }
  /** `aSpin` is the middle [y, z] of a part that turns, and its turns for each turn of the pedals. */
  const spin = (geometry, [, y, z], turns) => {
    const { count } = geometry.attributes.position
    const values = Array.from({ length: count }, () => [y, z, turns]).flat()
    return geometry.setAttribute('aSpin', new Float32BufferAttribute(values, 3))
  }
  const frame = build(world => {
    addFrame(world, '#2f3438', false)
    addFront(world, '#2f3438', false)
    addStand(world.at(...STAND), false)
  })
  return mergeBufferGeometries([
    spin(frame, [0, 0, 0], 0),
    spin(
      // The same turn as in `pedalPosition`, because the feet follow it
      build(world => addCrank(world.at(...BIKE.crank), false)),
      BIKE.crank,
      1
    ),
    // With 16 spokes a wheel looks the same after each turn of the pedals, so the phase can start again
    ...[BIKE.frontWheel, BIKE.backWheel].map(wheel =>
      spin(
        build(world => addWheel(world.at(...wheel), false)),
        wheel,
        2.25
      )
    )
  ])
}

function addCrank({ pipe, box }, fine) {
  pipe(
    'bike',
    [
      [-0.098, 0, 0],
      [0.098, 0, 0]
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
        [side * 0.09, 0.012 * side, 0],
        [side * 0.09, y, 0]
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

/** Tulips in the crate. They come one after the other in the index, so a part of it shows the first ones. */
function buildFlowers(nodes) {
  const colors = ['#e8743c', '#e9b43f', '#d9536b', '#f0e6d2', '#b6578f']
  const kinds = colors.map(color => paintTulip(nodes, 'small', color))
  const place = new Object3D()
  return mergeBufferGeometries(
    Array.from({ length: FLOWERS }, (_, i) => {
      const [angle, out] = [i * 2.4, Math.sqrt((i + 1) / FLOWERS)]
      const [x, z] = [Math.sin(angle) * out, Math.cos(angle) * out]
      place.position.set(CRATE[0] + x * 0.12, CRATE[1] + 0.02, CRATE[2] + z * 0.085)
      // They lean out of the crate
      place.rotation.set(z * 0.2, i * 1.9, -x * 0.2)
      place.scale.setScalar(0.27 + 0.05 * Math.abs(Math.sin(i * 1.7)))
      place.updateMatrix()
      return kinds[(i * 3) % kinds.length].clone().applyMatrix4(place.matrix)
    })
  )
}

function buildParts() {
  const [frame, bar, wheel, crank, stand] = Array.from({ length: 5 }, createMesher)
  addFrame(frame.world, '#1f4a45', true)
  addFront(bar.world, '#1f4a45', true)
  addWheel(wheel.world, true)
  addCrank(crank.world, true)
  addStand(stand.world, true)
  return [frame, bar, wheel, crank, stand].map(mesher => mesher.build().bike)
}

/** The bike of the visitor. The wheels and the pedals follow the ride, a display shows the speed. */
export function Bicycle() {
  const [frame, bar, wheel, crank, stand] = useMemo(buildParts, [])
  const material = useMemo(
    () =>
      addGlow(new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.35 })),
    []
  )
  const petals = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: DoubleSide }),
    []
  )
  const display = useMemo(createDisplay, [])
  const displayCase = useMemo(() => new RoundedBoxGeometry(0.15, 0.026, 0.1, 5, 0.011), [])
  const plastic = useMemo(() => new MeshStandardMaterial({ color: '#141516', roughness: 0.55 }), [])
  const nodes = useTulipModel()
  const flowers = useMemo(() => buildFlowers(nodes), [nodes])
  const { tulips } = useAtomValue(gameAtom)
  const shown =
    FIRST_FLOWERS + Math.floor(((FLOWERS - FIRST_FLOWERS) * tulips.length) / TULIPS.length)
  flowers.setDrawRange(0, (flowers.index.count / FLOWERS) * shown)
  const steering = useRef()
  const front = useRef()
  const back = useRef()
  const pedals = useRef()
  const leg = useRef()
  // The lamp shines when somebody sits on the bike
  useEffect(
    () =>
      setMovingLights('bike', add => {
        if (journey.ride > 0.5) addBikeLights(add, bike.x, bike.y, bike.z, bike.heading, 1.5)
      }),
    []
  )

  useFrame(() => {
    front.current.rotation.x = back.current.rotation.x = bike.ridden / BIKE.wheelRadius
    pedals.current.rotation.x = bike.crank
    // The foot of the rider is on the street before the stand goes up
    leg.current.rotation.x = STAND_DOWN * (1 - MathUtils.smoothstep(journey.ride, 0.5, 1))
    steering.current.quaternion.setFromAxisAngle(HEAD_AXIS, steerAngle(bike))
    display.show(journey.phase === 'ride' ? Math.round(Math.abs(bike.speed) * 3.6) : 0)
  })

  return (
    <>
      <mesh castShadow receiveShadow geometry={frame} material={material} />
      <mesh ref={back} castShadow geometry={wheel} material={material} position={BIKE.backWheel} />
      <mesh ref={pedals} castShadow geometry={crank} material={material} position={BIKE.crank} />
      <mesh ref={leg} castShadow geometry={stand} material={material} position={STAND} />
      <group ref={steering} position={HEAD}>
        <group position={[-HEAD.x, -HEAD.y, -HEAD.z]}>
          <mesh castShadow receiveShadow geometry={bar} material={material} />
          <mesh castShadow receiveShadow geometry={flowers} material={petals} />
          <mesh
            ref={front}
            castShadow
            geometry={wheel}
            material={material}
            position={BIKE.frontWheel}
          />
          <group position={[0, 1.168, 0.302]} rotation-x={-0.42}>
            <mesh castShadow geometry={displayCase} material={plastic} />
            <mesh position-y={0.0133} rotation={[-Math.PI / 2, 0, Math.PI]}>
              <planeGeometry args={[0.112, 0.066]} />
              <meshStandardMaterial
                map={display.texture}
                emissiveMap={display.texture}
                emissive="#ffffff"
                emissiveIntensity={0.85}
                roughness={0.12}
              />
            </mesh>
          </group>
        </group>
      </group>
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
      context.fillStyle = '#07090a'
      context.fillRect(0, 0, 256, 156)
      context.fillStyle = '#f2f5f4'
      context.textAlign = 'right'
      context.font = '700 112px Inter, Arial, sans-serif'
      context.fillText(speed, 158, 116)
      context.textAlign = 'left'
      context.font = '600 33px Inter, Arial, sans-serif'
      context.fillText('km/h', 168, 114)
      // Battery, and a line that grows with the speed
      context.strokeStyle = '#f2f5f4'
      context.lineWidth = 3
      context.strokeRect(176, 32, 50, 24)
      context.fillRect(228, 38, 5, 12)
      context.fillRect(181, 37, 34, 14)
      context.fillStyle = '#2c3231'
      context.fillRect(18, 134, 220, 6)
      context.fillStyle = '#f2f5f4'
      context.fillRect(18, 134, Math.min(1, speed / 27) * 220, 6)
      texture.needsUpdate = true
    }
  }
}
