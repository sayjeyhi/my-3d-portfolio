import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  sRGBEncoding
} from 'three'
import { obstacles } from '../ride/chase'
import { bike, isOutside, journey, shared } from '../ride/journey'
import { updateCars } from '../ride/sound'
import { heightAt } from '../ride/map'
import { Instances } from './Instances'
import { createMesher } from './mesher'
import { createCars, moveCars, partsOf } from './traffic'

/** Vans of shops and builders. */
const VAN_PAINTS = ['#c4c3bd', '#7d8287', '#33506e', '#c9c8c3']
/** Colours of the paint, as many as on a real street: mostly grey, black and white. */
const PAINTS = [
  '#23262b',
  '#8d9196',
  '#c9c8c3',
  '#1f2f4a',
  '#4a4e53',
  '#6b1f1c',
  '#2f4238',
  '#a9a294',
  '#15171a',
  '#51677a'
]

/**
 * Shapes in metres. The front looks to +z. `roof` is the line over the middle of the car [z, y] from the front to
 * the back, `belt` the height of the lower edge of the windows, `cabin` where the roof starts and ends.
 */
const KINDS = {
  hatch: {
    half: 2.02,
    width: 0.89,
    wheels: [1.28, -1.27],
    wheel: 0.32,
    belt: 0.93,
    cabin: [0.98, 0.18, -1.32, -1.8],
    pillars: [0.1, -0.86],
    roof: [
      [2.02, 0.5],
      [1.98, 0.66],
      [1.82, 0.77],
      [1.4, 0.88],
      [0.98, 0.95],
      [0.55, 1.24],
      [0.18, 1.42],
      [-0.3, 1.475],
      [-0.9, 1.455],
      [-1.32, 1.39],
      [-1.8, 1.0],
      [-1.94, 0.86],
      [-2.0, 0.6],
      [-2.02, 0.45]
    ]
  },
  small: {
    half: 1.72,
    width: 0.81,
    wheels: [1.1, -1.08],
    wheel: 0.29,
    belt: 0.93,
    cabin: [0.86, 0.24, -1.12, -1.56],
    pillars: [-0.5],
    roof: [
      [1.72, 0.48],
      [1.68, 0.68],
      [1.54, 0.8],
      [1.2, 0.9],
      [0.86, 0.96],
      [0.52, 1.26],
      [0.24, 1.42],
      [-0.2, 1.5],
      [-0.7, 1.48],
      [-1.12, 1.38],
      [-1.56, 0.98],
      [-1.67, 0.84],
      [-1.71, 0.6],
      [-1.72, 0.45]
    ]
  },
  van: {
    half: 2.36,
    width: 0.96,
    wheels: [1.55, -1.45],
    wheel: 0.33,
    belt: 1.12,
    cabin: [1.72, 1.02, -2.26, -2.34],
    pillars: [0.12],
    /** Behind this place the sides are closed. */
    closed: 0.12,
    roof: [
      [2.36, 0.52],
      [2.33, 0.78],
      [2.2, 0.98],
      [1.95, 1.09],
      [1.72, 1.17],
      [1.35, 1.6],
      [1.02, 1.86],
      [0.6, 1.94],
      [-0.8, 1.96],
      [-2.0, 1.94],
      [-2.26, 1.88],
      [-2.33, 1.3],
      [-2.35, 0.8],
      [-2.36, 0.45]
    ]
  }
}
const SILL = 0.2
const STATIONS = 92
const [FLOOR, SIDE_LOW, SIDE_HIGH, SHOULDER, SIDE_GLASS, RAIL, EDGE, TOP] = [0, 1, 2, 3, 4, 5, 6, 7]

/** Smooth line through points [z, y] that go from the front to the back. */
function lineThrough(points) {
  return z => {
    if (z >= points[0][0]) return points[0][1]
    const i = points.findIndex(([end]) => z >= end)
    if (i < 0) return points[points.length - 1][1]
    const at = k => points[Math.min(points.length - 1, Math.max(0, k))]
    const [[z0, y0], [z1, y1]] = [at(i - 1), at(i)]
    const slope = k => {
      const [before, after] = [at(k - 1), at(k + 1)]
      return (after[1] - before[1]) / (after[0] - before[0])
    }
    const t = (z - z0) / (z1 - z0)
    const [a, b] = [slope(i - 1) * (z1 - z0), slope(i) * (z1 - z0)]
    return (
      (2 * t ** 3 - 3 * t ** 2 + 1) * y0 +
      (t ** 3 - 2 * t ** 2 + t) * a +
      (3 * t ** 2 - 2 * t ** 3) * y1 +
      (t ** 3 - t ** 2) * b
    )
  }
}

/** Half of a section through the car at z: points [x, y] from the sill to the middle of the roof. */
function createSection({ half, width, wheels, wheel, belt, cabin, roof }) {
  const top = lineThrough(roof)
  return z => {
    const end = Math.abs(z) / half
    const w = width * (1 - 0.2 * end ** 7 - 0.035 * end ** 2)
    const y = top(z)
    // The lower edge goes up around the wheels
    const arch = wheels.reduce(
      (most, middle) => {
        const [reach, away] = [wheel + 0.055, Math.abs(z - middle)]
        return away < reach ? Math.max(most, wheel + Math.sqrt(reach ** 2 - away ** 2)) : most
      },
      SILL + 0.1 * end ** 9
    )
    const isCabin = z < cabin[0] && z > cabin[3]
    const shoulder = Math.min(belt + 0.03 * (1 - z / half) * 0.5, y - (isCabin ? 0.004 : 0.035))
    const rise = Math.max(0, y - shoulder)
    const low = Math.max(arch + 0.012, SILL + 0.14)
    const high = Math.max(low + 0.01, Math.min(shoulder - 0.05, 0.66))
    return [
      [w * 0.965, arch],
      [w * 0.995, low],
      [w, high],
      [w * 0.972, Math.max(high + 0.004, shoulder)],
      [w * 0.945 - 0.02 * Math.min(1, rise), shoulder + Math.min(0.016, rise * 0.3)],
      // The windows lean to the inside
      [w * (0.93 - 0.42 * Math.min(0.55, rise)), shoulder + rise * 0.86],
      [w * (0.8 - 0.42 * Math.min(0.55, rise)), shoulder + rise * 0.975],
      [0, y]
    ]
  }
}

/** Body of a car: a skin through all sections, in parts for the paint, the glass, and the lights. */
/** The two doors at the back of a van: windows, a gap, hinges, a handle, a lamp and a bumper. */
function addBackDoors({ quad, box, pipe }, { half, roof }) {
  const line = roof.slice(-4)
  /** Place of the back at a height, a little outside of the paint. */
  const back = (y, out = 0.006) => {
    const i = Math.max(
      1,
      line.findIndex(([, low]) => low <= y)
    )
    const [[z0, y0], [z1, y1]] = [line[i - 1], line[i]]
    return z0 + ((y - y0) / (y1 - y0)) * (z1 - z0) - out
  }
  /** The body gets narrower over the shoulder. */
  const narrow = y => 1 - 0.3 * Math.max(0, y - 1.05)
  const plate = (material, x0, x1, y0, y1, color, out) =>
    quad(
      material,
      [
        [x1 * narrow(y0), y0, back(y0, out)],
        [x0 * narrow(y0), y0, back(y0, out)],
        [x0 * narrow(y1), y1, back(y1, out)],
        [x1 * narrow(y1), y1, back(y1, out)]
      ],
      color
    )
  plate('trim', -0.006, 0.006, 0.7, 1.78, '#050505', 0.008)
  for (const side of [-1, 1]) {
    const [near, far] = [side * 0.05, side * 0.64]
    const [x0, x1] = [Math.min(near, far), Math.max(near, far)]
    plate('trim', x0, x1, 1.14, 1.72, '#0a0b0c', 0.007)
    plate('glass', x0 + 0.03, x1 - 0.03, 1.17, 1.69, '#ffffff', 0.011)
    // Edge of the door
    const outer = side * 0.73
    plate('trim', outer - 0.005, outer + 0.005, 0.46, 1.05, '#050505', 0.008)
    plate('trim', outer - 0.005, outer + 0.005, 1.05, 1.76, '#050505', 0.008)
    for (const y of [0.62, 1.05, 1.62])
      box(
        'trim',
        [outer * narrow(y) - 0.03, y - 0.04, back(y, 0.03)],
        [outer * narrow(y) + 0.03, y + 0.04, back(y)],
        '#17181a'
      )
  }
  box('chrome', [0.05, 0.98, back(1, 0.035)], [0.22, 1.02, back(1)], '#9a9da0')
  box('trim', [-0.3, 0.83, back(0.85, 0.02)], [0.3, 0.87, back(0.85)], '#111214')
  // Third brake light over the doors
  plate('trim', -0.12, 0.12, 1.79, 1.825, '#5a0a0a', 0.012)
  pipe(
    'trim',
    [
      [-0.9, 0.37, -half + 0.03],
      [-0.7, 0.37, -half - 0.045],
      [0.7, 0.37, -half - 0.045],
      [0.9, 0.37, -half + 0.03]
    ],
    0.07,
    '#141517',
    10
  )
}

function buildCar(kind) {
  const shape = KINDS[kind]
  const { half, wheels, wheel, cabin, pillars, width, closed = -Infinity, belt } = shape
  const section = createSection(shape)
  // More sections at the ends, where the shape turns fast
  const zs = Array.from({ length: STATIONS + 1 }, (_, i) => {
    const t = (i / STATIONS) * 2 - 1
    return -half * (t * 0.86 + 0.14 * Math.sin((t * Math.PI) / 2) ** 3)
  })
  const rings = zs.map(section)
  const parts = {}
  const put = (name, corners, normals) => {
    const part = (parts[name] ??= { position: [], normal: [] })
    for (const k of [0, 1, 2, 0, 2, 3]) {
      part.position.push(...corners[k])
      part.normal.push(...normals[k])
    }
  }
  const point = (i, k, side) => [side * rings[i][k][0], rings[i][k][1], zs[i]]
  /** Direction of the skin at a point, from the points around it. */
  const normalAt = (i, k, side) => {
    const [a, b] = [point(Math.max(0, i - 1), k, 1), point(Math.min(STATIONS, i + 1), k, 1)]
    // The hard edges are at the shoulder and at the glass
    const from = k === SHOULDER || k === SIDE_GLASS ? k : Math.max(0, k - 1)
    const [c, d] = [point(i, from, 1), k === TOP ? point(i, EDGE, -1) : point(i, k + 1, 1)]
    const [u, v] = [
      [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      [d[0] - c[0], d[1] - c[1], d[2] - c[2]]
    ]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const length = Math.hypot(...n) || 1
    const sign = n[0] * 0.4 + n[1] < 0 && k > SIDE_HIGH ? -1 : n[0] < 0 && k <= SIDE_HIGH ? -1 : 1
    return [(side * sign * n[0]) / length, (sign * n[1]) / length, (sign * n[2]) / length]
  }
  const materialAt = (z, k) => {
    const [glassFront, roofFront, roofBack, glassBack] = cabin
    if (k === SIDE_GLASS) {
      const isWindow =
        z < glassFront - 0.2 && z > glassBack + (closed > -9 ? 0 : 0.22) && z > closed
      if (isWindow && pillars.every(pillar => Math.abs(z - pillar) > 0.045)) return 'glass'
      return isWindow ? 'trim' : 'paint'
    }
    if (k === EDGE) {
      if (z < glassFront - 0.03 && z > roofFront + 0.04) return 'glass'
      if (z < roofBack - 0.02 && z > glassBack + 0.03 && closed < -9) return 'glass'
    }
    if (k === FLOOR) return 'trim'
    if (k === SIDE_HIGH) {
      if (z > half - 0.42 && z < half - 0.05) return 'lamp'
      if (z < -half + 0.24) return 'red'
    }
    return 'paint'
  }
  for (let i = 0; i < STATIONS; i++)
    for (let k = 0; k < TOP; k++)
      for (const side of [1, -1]) {
        const corners = [
          [i, k],
          [i + 1, k],
          [i + 1, k + 1],
          [i, k + 1]
        ]
        const order = side > 0 ? corners : [...corners].reverse()
        put(
          materialAt((zs[i] + zs[i + 1]) / 2, k),
          order.map(([a, b]) => point(a, b, side)),
          order.map(([a, b]) => normalAt(a, b, side))
        )
      }
  // The flat ends
  for (const i of [0, STATIONS]) {
    const way = i ? -1 : 1
    for (let k = 0; k < TOP; k++) {
      const corners = [point(i, k, 1), point(i, k + 1, 1), point(i, k + 1, -1), point(i, k, -1)]
      put(
        k < SIDE_HIGH ? 'trim' : 'paint',
        way > 0 ? corners : corners.reverse(),
        corners.map(() => [0, 0, way])
      )
    }
  }

  const mesher = createMesher()
  const { box, pipe } = mesher.world
  // The dark floor, that also closes the space above the wheels
  box(
    'trim',
    [-width + 0.2, 0.17, -half + 0.12],
    [width - 0.2, belt - 0.14, half - 0.12],
    '#08090a'
  )
  /** Thin line on the skin: a gap between two doors. */
  const gap = z => {
    const at = section(z)
    for (const side of [1, -1])
      pipe(
        'trim',
        [SIDE_LOW, SIDE_HIGH, SHOULDER, SIDE_GLASS].map(k => [
          side * (at[k][0] - 0.0015),
          at[k][1],
          z
        ]),
        0.0045,
        '#0a0a0b',
        5
      )
  }
  const doors = [cabin[0] - 0.12, ...pillars, ...(pillars.length > 1 ? [] : [pillars[0] - 0.62])]
  doors.forEach(gap)
  for (const z of doors.slice(1))
    for (const side of [1, -1]) {
      const x = side * (section(z)[SIDE_HIGH][0] + 0.012)
      box(
        'chrome',
        [x - 0.012, belt - 0.13, z + 0.06],
        [x + 0.012, belt - 0.1, z + 0.22],
        '#7d8083'
      )
    }
  // Grille, number plates, mirrors, lights
  box('trim', [-0.44, 0.52, half - 0.06], [0.44, 0.61, half + 0.008], '#0d0e10')
  box('trim', [-0.58, 0.24, half - 0.1], [0.58, 0.36, half + 0.012], '#101113')
  box('chrome', [-0.05, 0.6, half - 0.05], [0.05, 0.68, half + 0.012], '#c4c8cc')
  for (const side of [1, -1]) {
    const z = cabin[0] - 0.42
    const x = side * (width * 0.93)
    pipe(
      'trim',
      [
        [x, belt + 0.02, z],
        [x + side * 0.1, belt + 0.06, z]
      ],
      0.018,
      '#111214',
      6
    )
    pipe(
      'paint',
      [
        [x + side * 0.08, belt + 0.09, z + 0.05],
        [x + side * 0.145, belt + 0.095, z + 0.045],
        [x + side * 0.2, belt + 0.09, z + 0.02]
      ],
      [0.05, 0.075, 0.03],
      '#ffffff',
      10
    )
  }
  if (kind === 'van') addBackDoors(mesher.world, KINDS.van)
  for (const z of wheels) addWheel(mesher.world, wheel, width, z)
  const built = mesher.build()
  const plates = createPlates(half)

  const geometries = {}
  for (const name of new Set([...Object.keys(parts), ...Object.keys(built)])) {
    const geometry = new BufferGeometry()
    const [skin, solid] = [parts[name], built[name]]
    for (const key of ['position', 'normal'])
      geometry.setAttribute(
        key,
        new Float32BufferAttribute(
          [...(skin?.[key] ?? []), ...(solid?.attributes[key].array ?? [])],
          3
        )
      )
    const white = Array(skin?.position.length ?? 0).fill(1)
    const colors = name === 'trim' ? white.map(() => 0.012) : white
    geometry.setAttribute(
      'color',
      new Float32BufferAttribute([...colors, ...(solid?.attributes.color.array ?? [])], 3)
    )
    geometries[name] = geometry
  }
  return { ...geometries, plates }
}

function addWheel({ pipe }, radius, width, z) {
  for (const side of [1, -1]) {
    const x = side * (width - 0.115)
    const across = [
      [-0.1, 0.93],
      [-0.085, 1],
      [0.075, 1],
      [0.092, 0.94],
      [0.096, 0.8],
      [0.085, 0.7]
    ]
    pipe(
      'tyre',
      across.map(([a]) => [x + side * a, radius, z]),
      across.map(([, share]) => share * radius),
      '#141415',
      28
    )
    pipe(
      'chrome',
      [0.086, 0.07, 0.02].map(a => [x + side * a, radius, z]),
      [0.71, 0.66, 0.64].map(share => share * radius),
      '#8b8f93',
      28
    )
    // Dark space behind the spokes
    pipe(
      'tyre',
      [
        [x, radius, z],
        [x + side * 0.03, radius, z]
      ],
      [radius * 0.66, radius * 0.001],
      '#060607',
      20
    )
    const spokes = 5
    for (let i = 0; i < spokes; i++) {
      const angle = (i / spokes) * Math.PI * 2 + 0.3
      for (const [turn, thick] of [
        [-0.13, 0.016],
        [0.13, 0.016]
      ]) {
        const at = (share, extra, out) => [
          x + side * out,
          radius + Math.cos(angle + extra) * radius * share,
          z + Math.sin(angle + extra) * radius * share
        ]
        pipe(
          'chrome',
          [at(0.1, turn * 2, 0.082), at(0.4, turn * 1.3, 0.08), at(0.69, turn * 1.7, 0.072)],
          thick,
          '#a3a7ab',
          6
        )
      }
    }
    pipe(
      'chrome',
      [
        [x + side * 0.06, radius, z],
        [x + side * 0.094, radius, z]
      ],
      [0.05, 0.03],
      '#9a9ea2',
      14
    )
  }
}

/** Yellow Dutch number plates at the front and at the back. */
function createPlates(half) {
  const geometry = new BufferGeometry()
  const [w, h] = [0.26, 0.055]
  const sides = [
    [1, 0.43],
    [-1, 0.62]
  ].map(([way, y]) =>
    [
      [-w, -h],
      [w, -h],
      [w, h],
      [-w, -h],
      [w, h],
      [-w, h]
    ].map(([x, up]) => ({
      position: [x * way, y + up, way * (half + 0.016)],
      normal: [0, 0, way],
      uv: [x > 0 ? 1 : 0, up > 0 ? 1 : 0]
    }))
  )
  for (const [key, size] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2]
  ])
    geometry.setAttribute(
      key,
      new Float32BufferAttribute(
        sides.flat().flatMap(corner => corner[key]),
        size
      )
    )
  return geometry
}

function createPlatePicture(text) {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [256, 56]
  const context = canvas.getContext('2d')
  context.fillStyle = '#e9b21c'
  context.fillRect(0, 0, 256, 56)
  context.fillStyle = '#1f4fa8'
  context.fillRect(0, 0, 26, 56)
  context.fillStyle = '#ffffff'
  context.font = '700 15px Arial, sans-serif'
  context.fillText('NL', 3, 48)
  context.fillStyle = '#141414'
  context.font = '700 42px Arial, sans-serif'
  context.textAlign = 'center'
  context.fillText(text, 141, 43)
  const texture = new CanvasTexture(canvas)
  texture.encoding = sRGBEncoding
  return texture
}

const PLATES = { hatch: 'JR-314-D', small: '27-KBR-5', van: 'V-846-FX' }

const dummy = new Object3D()
/** Metres from `journey.focus` up to which the moving cars are drawn. */
const SIGHT = 130

/** The cars that drive. Returns lists for `Instances`, one for each model. */
function useMovingCars() {
  const [cars, lists] = useMemo(() => {
    const cars = createCars()
    cars.forEach((car, i) =>
      Object.assign(car, { matrix: new Matrix4(), tint: PAINTS[(i * 5) % PAINTS.length] })
    )
    // Few vans, and many small cars
    const kindOf = i => (i % 7 === 5 ? 2 : i % 2)
    const lists = Object.keys(KINDS).map((_, n) => cars.filter((_, i) => kindOf(i) === n))
    for (const [i, car] of lists[2].entries()) car.tint = VAN_PAINTS[i % VAN_PAINTS.length]
    return [cars, lists]
  }, [])
  useFrame(({ camera }, delta) => {
    const step = shared.isStill ? 0 : Math.min(delta, 0.1)
    const { walkers, cyclists, trams } = obstacles
    moveCars(cars, [bike, ...walkers, ...cyclists], trams, journey.phase === 'ride', step)
    const near = []
    for (const car of cars) {
      const { x, z, turn, matrix } = car
      car.isNear = Math.hypot(x - journey.focus.x, z - journey.focus.z) < SIGHT
      if (!car.isNear) continue
      near.push(...partsOf(car))
      const [dx, dz] = [Math.sin(turn) * 1.2, Math.cos(turn) * 1.2]
      const [front, back] = [heightAt(x + dx, z + dz), heightAt(x - dx, z - dz)]
      dummy.position.set(x, (front + back) / 2, z)
      dummy.rotation.set(-Math.atan((front - back) / 2.4), turn, 0, 'YXZ')
      dummy.updateMatrix()
      matrix.copy(dummy.matrix)
    }
    obstacles.cars = near
    // Cars that stand still for reduced motion are silent
    if (step) updateCars(cars, camera, isOutside())
  })
  return lists
}

/** Parked cars and cars that drive. `places` are [x, z, turn, size]. */
export function Cars({ places }) {
  const moving = useMovingCars()
  const models = useMemo(() => Object.keys(KINDS).map(kind => [kind, buildCar(kind)]), [])
  const materials = useMemo(() => {
    const part = options => new MeshStandardMaterial({ vertexColors: true, ...options })
    return {
      paint: part({ roughness: 0.27, metalness: 0.42, envMapIntensity: 1.5 }),
      glass: new MeshStandardMaterial({
        color: '#0b0e10',
        roughness: 0.05,
        metalness: 0.2,
        envMapIntensity: 1.9
      }),
      trim: part({ roughness: 0.6 }),
      tyre: part({ roughness: 0.92 }),
      chrome: part({ roughness: 0.28, metalness: 0.85, envMapIntensity: 1.4 }),
      lamp: new MeshStandardMaterial({
        color: '#c9d0d4',
        roughness: 0.12,
        metalness: 0.5,
        envMapIntensity: 1.7
      }),
      red: new MeshStandardMaterial({
        color: '#7a0b0a',
        roughness: 0.15,
        metalness: 0.2,
        envMapIntensity: 1.5
      })
    }
  }, [])
  const plates = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(PLATES).map(([kind, text]) => [
          kind,
          new MeshStandardMaterial({ map: createPlatePicture(text), roughness: 0.5 })
        ])
      ),
    []
  )
  const groups = useMemo(
    () => models.map((_, i) => places.filter((_, k) => (k % 5 === 4 ? 2 : k % 2) === i)),
    [places]
  )
  return models.flatMap(([kind, parts], i) =>
    Object.entries(parts).map(([name, geometry]) => (
      <Instances
        key={kind + name}
        places={groups[i]}
        moving={moving[i]}
        geometry={geometry}
        material={name === 'plates' ? plates[kind] : materials[name]}
        tints={
          name === 'paint'
            ? kind === 'van'
              ? VAN_PAINTS
              : PAINTS.map((_, k) => PAINTS[(k * 3 + i * 4) % PAINTS.length])
            : undefined
        }
      />
    ))
  )
}
