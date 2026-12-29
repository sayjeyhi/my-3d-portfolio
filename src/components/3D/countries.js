import { Matrix4, Quaternion, Vector3 } from 'three'
import { createRandom } from './city/random'
import { onPlanet, PLANET_RADIUS, toMap } from './geography'

const WHITE = '#fffaf0'
const SNOW = '#ffffff'
const ROCK = '#8d8f96'
const WOOD = '#8a5a3c'
const [PINE, LEAF, TRUNK] = [
  ['#2c7440', '#357f46', '#276a4a'],
  ['#5aa04a', '#6fb152', '#4b9450'],
  '#7a5537'
]

function windTurbines({ at }) {
  for (const [x, z, turn] of [
    [0, 0, 0.3],
    [34, 16, 1.2],
    [-8, 38, 2.1]
  ]) {
    const { tube, ball, rod } = at(x, 0, z)
    tube(1, 2, 50, [0, 0, 0], WHITE)
    ball(2.4, [0, 50, 2], WHITE)
    for (let i = 0; i < 3; i++) {
      const angle = turn + (i / 3) * Math.PI * 2
      rod(0.9, [0, 50, 3], [Math.sin(angle) * 25, 50 + Math.cos(angle) * 25, 3], WHITE)
    }
  }
}

function stonehenge({ at }) {
  for (let i = 0; i < 9; i++) {
    const { box } = at(0, 0, 0, (i / 9) * Math.PI * 2)
    for (const x of [-4.5, 4.5]) box([4, 17, 4], [x, 8, 25], '#a9aaa4')
    if (i % 4 !== 3) box([15, 4, 5], [0, 18, 25], '#bcbdb6')
  }
}

/** The monster of Loch Ness, in a small lake. */
function nessie({ tube, ball, rod }) {
  const skin = '#4f9a7d'
  tube(36, 36, 1.4, [0, 0, 0], '#4f9fd0', 18)
  ball(9, [-9, 1, 0], skin)
  ball(6.5, [-23, 0, 0], skin)
  rod(3, [2, 0, 0], [9, 22, 0], skin)
  ball(4.6, [11, 24, 0], skin)
  rod(2.4, [11, 24, 0], [18, 22.5, 0], skin)
}

function staveChurch({ box, gable, tube }) {
  box([30, 14, 22], [0, 6, 0], WOOD)
  gable(36, 15, 28, 12, '#4a3023')
  box([17, 16, 13], [0, 26, 0], WOOD)
  gable(22, 13, 18, 33, '#4a3023')
  box([7, 9, 7], [0, 47, 0], WOOD)
  tube(0.2, 6.5, 22, [0, 51, 0], '#4a3023', 4)
}

function matterhorn({ tube }) {
  for (const [x, z, size] of [
    [0, 0, 1],
    [-34, 12, 0.62],
    [33, -8, 0.7],
    [12, 30, 0.5]
  ]) {
    tube(9 * size, 27 * size, 42 * size, [x, 0, z], ROCK, 5)
    tube(0.5, 9.4 * size, 27 * size, [x, 41.5 * size, z], SNOW, 5)
  }
}

function ferrisWheel({ rod, box }) {
  const point = i => {
    const angle = (i / 12) * Math.PI * 2
    return [Math.sin(angle) * 27, 34 + Math.cos(angle) * 27, 0]
  }
  for (let i = 0; i < 12; i++) {
    rod(0.9, point(i), point(i + 1), '#d8dde2')
    rod(0.5, [0, 34, 0], point(i), '#aab3bb')
    const [x, y] = point(i)
    box([6, 5, 6], [x, y - 3, 0], '#c8402f')
  }
  for (const z of [-7, 7])
    for (const x of [-15, 15]) rod(1.2, [x, 0, z], [0, 34, z * 0.4], '#8fa3b5')
}

function leaningTower({ on }) {
  const { tube } = on(new Matrix4().makeRotationZ(-0.11))
  for (let i = 0; i < 6; i++) {
    tube(9, 9, 6.4, [0, i * 8, 0], '#e9e2d2', 12)
    tube(10.4, 10.4, 1.6, [0, 6.4 + i * 8, 0], WHITE, 12)
  }
  tube(6.6, 6.6, 8, [0, 48, 0], '#e9e2d2', 12)
}

function castle({ box, tube }) {
  const blue = '#4d6f96'
  tube(28, 35, 12, [0, 0, 0], ROCK, 7)
  box([34, 24, 17], [0, 23, 0], WHITE)
  box([36, 3, 19], [0, 36, 0], blue)
  for (const [x, z, height] of [
    [-19, 8, 38],
    [19, 8, 30],
    [-15, -9, 48],
    [17, -8, 36]
  ]) {
    tube(4.4, 4.8, height, [x, 10, z], WHITE)
    tube(0.2, 6, 15, [x, 10 + height, z], blue)
  }
}

function lighthouse({ tube, ball }) {
  tube(15, 19, 6, [0, 0, 0], ROCK, 7)
  for (let i = 0; i < 5; i++)
    tube(6 - i * 0.6, 6.6 - i * 0.6, 9, [0, 6 + i * 9, 0], i % 2 ? WHITE : '#d0432f', 10)
  tube(4.6, 4.6, 1.6, [0, 51, 0], '#38506b', 10)
  ball(3.2, [0, 55, 0], '#ffd34d')
  tube(0.2, 4, 5, [0, 57, 0], '#d0432f', 10)
}

function volcano({ tube, ball }) {
  tube(9, 40, 34, [0, 0, 0], '#5b4a48', 8)
  tube(7.5, 8, 1.2, [0, 33.6, 0], '#f2683a', 8)
  for (const [x, y, z, size] of [
    [0, 42, 0, 6],
    [5, 51, 2, 8],
    [12, 62, 3, 10]
  ])
    ball(size, [x, y, z], '#d9dcdf')
}

/** The same rows as in Planet.jsx: [longitude, latitude, turn, lean, size, builder]. */
export const COUNTRY_LANDMARKS = [
  [4.6, 56.3, 0.4, 0.2, 1, windTurbines],
  [-4.2, 50.7, 0.2, 0.5, 0.75, stonehenge],
  [-4.4, 57.6, 0.5, 0.3, 0.9, nessie],
  [8.2, 61.4, 0.5, 0.1, 1.1, staveChurch],
  [7.6, 45.9, 0.3, 0.5, 1.5, matterhorn],
  [17.2, 48, 0.5, 0.4, 1.1, ferrisWheel],
  [10.6, 43.6, 0.3, 0.7, 1.2, leaningTower],
  [12.4, 49.4, 0.5, 0.45, 1, castle],
  [-5.6, 48.3, 0.2, 0.6, 1, lighthouse],
  [-19, 64.2, 0, 0, 1.3, volcano]
]

/** [longitude, latitude, houses, colour of the roofs] of cities. */
const TOWNS = [
  [-6.3, 53.3, 8, '#5d6f80'],
  [-3.4, 55.7, 7, '#5d6f80'],
  [-1.6, 53.6, 9, '#8a4a3a'],
  [-1.2, 44.8, 7, '#c9683f'],
  [4.8, 45.6, 9, '#c9683f'],
  [2.6, 49.1, 7, '#66788c'],
  [-1.7, 47.9, 6, '#66788c'],
  [9.9, 53.6, 9, '#b5503a'],
  [8.6, 50, 8, '#b5503a'],
  [11.6, 48.1, 8, '#c25c3c'],
  [14.6, 51, 7, '#c25c3c'],
  [9.6, 56, 7, '#c8402f'],
  [10.9, 59.8, 7, '#b13a30'],
  [17.6, 59.4, 9, '#b13a30'],
  [13, 56, 6, '#b13a30'],
  [25.2, 61, 7, '#7d8a94'],
  [21, 52.2, 10, '#a94f38'],
  [19.4, 50, 7, '#a94f38'],
  [24.2, 56.6, 7, '#6f8a72'],
  [25.3, 54.3, 6, '#c25c3c'],
  [19.2, 47.4, 8, '#c9683f'],
  [30.4, 50.3, 9, '#6f9a86'],
  [31, 59.2, 8, '#7f93ad'],
  [-3.7, 40.6, 9, '#cf7a45'],
  [12.4, 42.2, 9, '#cf7a45']
]

const [UP, CENTER] = [new Vector3(0, 1, 0), new Vector3(0, -PLANET_RADIUS, 0)]
/** Stands a model upright on a point of the surface. */
function standOn(point, turn) {
  const up = point.clone().sub(CENTER).normalize()
  return new Matrix4()
    .makeTranslation(point.x, point.y, point.z)
    .multiply(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(UP, up)))
    .multiply(new Matrix4().makeRotationY(turn))
}

/** Reads the triangles of the globe: the corners, the middle, the height above the sea and the kind of ground. */
function readGround({ attributes: { position, color } }, offset, scale) {
  return Array.from({ length: position.count / 3 }, (_, i) => {
    const corners = [0, 1, 2].map(k =>
      new Vector3()
        .fromBufferAttribute(position, i * 3 + k)
        .multiplyScalar(scale)
        .add(offset)
    )
    const middle = new Vector3().add(corners[0]).add(corners[1]).add(corners[2]).divideScalar(3)
    const [r, g, b] = [color.getX(i * 3), color.getY(i * 3), color.getZ(i * 3)]
    // The coasts are white lines, and the ice is white too
    const kind =
      Math.min(r, g, b) > 0.55
        ? 'white'
        : b > g
        ? 'sea'
        : r > g
        ? 'dry'
        : g < 0.6
        ? 'wood'
        : 'green'
    const side = corners[1].clone().sub(corners[0])
    const area = side.cross(corners[2].clone().sub(corners[0])).length() / 2
    return { corners, middle, kind, area, height: middle.distanceTo(CENTER) - PLANET_RADIUS }
  })
}

/** The colour a little lighter or darker, so no two trees are the same. */
function shade(color, amount) {
  const value = parseInt(color.slice(1), 16)
  const channel = shift =>
    Math.round(Math.min(255, Math.max(0, ((value >> shift) & 255) * amount)))
      .toString(16)
      .padStart(2, '0')
  return `#${channel(16)}${channel(8)}${channel(0)}`
}

/** Pine of three layers that get smaller to the top. The lower layers are in shade, so darker. */
function addPine({ tube }, random, size) {
  const color = random.pick(PINE)
  const light = random.between(0.9, 1.12)
  tube(0.35 * size, 0.5 * size, 2.4 * size, [0, 0, 0], TRUNK, 5)
  const layers = [
    [3.9, 5.2, 1.6, 0.8],
    [3, 4.4, 4.4, 0.95],
    [2, 3.6, 7.2, 1.12]
  ]
  for (const [width, height, y, tint] of layers)
    tube(0.05, width * size, height * size, [0, y * size, 0], shade(color, light * tint), 7)
}

/** Tree with a trunk and a round crown of some balls of leaves. */
function addLeafTree({ tube, ball }, random, size) {
  const color = random.pick(LEAF)
  const light = random.between(0.9, 1.1)
  tube(0.45 * size, 0.75 * size, 4.6 * size, [0, 0, 0], TRUNK, 6)
  ball(3 * size, [0, 6.3 * size, 0], shade(color, light * 0.88), 1)
  for (let i = 0; i < 3; i++) {
    const angle = i * 2.1 + random.next()
    ball(
      random.between(1.7, 2.2) * size,
      [
        Math.sin(angle) * 1.9 * size,
        (6.8 + random.between(0, 1.4)) * size,
        Math.cos(angle) * 1.9 * size
      ],
      shade(color, light * random.between(0.98, 1.14)),
      0
    )
  }
}

/** Low bush of two or three balls on dry land. */
function addBush({ ball }, random, size) {
  const color = shade(random.pick(LEAF), random.between(0.75, 0.95))
  for (let i = 0; i < 3; i++) {
    const angle = i * 2.4
    ball(
      random.between(1.3, 1.9) * size,
      [Math.sin(angle) * 1.3 * size, 1.1 * size, Math.cos(angle) * 1.3 * size],
      shade(color, random.between(0.92, 1.1)),
      0
    )
  }
}

/** Trees, towns, mountains and ships of the countries around the Netherlands. `isFree` is false at a landmark. */
export function addCountries(blocks, geometry, offset, scale, isFree) {
  const random = createRandom(83)
  const ground = readGround(geometry, offset, scale).filter(
    ({ middle }) => Math.hypot(middle.x, middle.z) < 830
  )
  const pointIn = ([a, b, c]) => {
    let [s, t] = [random.next(), random.next()]
    if (s + t > 1) [s, t] = [1 - s, 1 - t]
    return a.clone().addScaledVector(b.clone().sub(a), s).addScaledVector(c.clone().sub(a), t)
  }

  const towns = []
  for (const [longitude, latitude, count, roof] of TOWNS) {
    const place = onPlanet(toMap(longitude, latitude))
    // On the closest land, also when the coast of the low-poly globe is somewhere else
    const land = ground
      .filter(({ kind, middle }) => !['sea', 'white'].includes(kind) && isFree(middle, 24))
      .reduce((best, other) =>
        other.middle.distanceTo(place) < best.middle.distanceTo(place) ? other : best
      )
    if (land.middle.distanceTo(place) > 60) continue
    towns.push(land.middle)
    const town = blocks.on(standOn(land.middle, random.between(0, 6)))
    for (let i = 0; i < count; i++) {
      const [angle, out] = [i * 2.4, 6.5 * Math.sqrt(i)]
      const house = town.at(Math.sin(angle) * out, -1, Math.cos(angle) * out, random.between(0, 3))
      const high = random.between(5, 8)
      house.box([6, high, 7.5], [0, high / 2, 0], random.pick([WHITE, '#f0dfc0', '#e6cfa2']))
      house.gable(7.2, 4.4, 8.4, high, roof)
    }
    town.box([4, 19, 4], [3, 9, 4], '#e6cfa2')
    town.tube(0.2, 3.6, 10, [3, 18.5, 4], roof, 4)
  }

  const isOpen = (point, space) =>
    isFree(point, space) && towns.every(town => town.distanceTo(point) > 24)
  for (const { corners, kind, area, height } of ground) {
    if (kind === 'white') continue
    const middle = pointIn(corners)
    if (kind === 'sea') {
      if (!random.chance(area / 42000) || !isOpen(middle, 45)) continue
      const { box, tube } = blocks.on(standOn(middle, random.between(0, 6)))
      box([15, 4, 5], [0, 1.5, 0], '#c8573c')
      tube(0.4, 0.5, 18, [0, 3, 0], WOOD, 4)
      tube(0.2, 5.5, 14, [1.4, 5, 0], WHITE, 3)
      continue
    }
    if (height > 9) {
      if (!random.chance(Math.min(0.8, area / 300)) || !isOpen(middle, 30)) continue
      const { tube } = blocks.on(standOn(middle, random.between(0, 6)))
      const size = random.between(0.7, 1.35)
      tube(4.6 * size, 14 * size, 16 * size, [0, -2, 0], ROCK, 5)
      tube(0.3, 4.9 * size, 10 * size, [0, 14 * size - 2, 0], SNOW, 5)
      continue
    }
    // Woods of pines in the dark parts, some round trees on the meadows, and bushes on dry land
    const wanted = area / { wood: 210, green: 620, dry: 900 }[kind]
    const count = Math.min(9, Math.floor(wanted + random.next()))
    for (let i = 0; i < count; i++) {
      const point = pointIn(corners)
      if (!isOpen(point, 26)) continue
      const tools = blocks.on(standOn(point, random.between(0, 6)))
      const size = random.between(0.75, 1.3)
      if (kind === 'wood' || random.chance(0.3)) addPine(tools, random, size)
      else if (kind === 'dry' && random.chance(0.5)) addBush(tools, random, size)
      else addLeafTree(tools, random, size)
    }
  }
}
