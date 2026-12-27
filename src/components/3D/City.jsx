import { useMemo } from 'react'
import { CircleGeometry, Matrix4 } from 'three'
import { createBlocks } from './blocks'
import { CanalWaterMaterial } from './Canal'
import { onPlanet, standOnPlanet, toMap } from './geography'
import { ASSENDELFT } from './timeline'
import { createToonMaterial } from './toon'

/**
 * Low-detail Amsterdam around the detailed street scene, and small towns in the rest of the country.
 * The street scene fills the rectangle x -24 to 3.2, z -12.1 to 14.1. Its canals continue in this city.
 */
const CENTER = [-10.4, 1]
const STREET = 1.2
const WATER = 0.24
const INNER_RADIUS = 19.6
// Belts of land around the centre: [inner radius, outer radius, height of the street]
const BELTS = [
  [21.9, 29.9, STREET],
  [32.2, 40, 1]
]
const PARK = [40, 45, 0.7]
// Directions in which a canal leaves the centre. Three of them continue a canal of the street scene.
const CANALS = [-1.8, -0.95, -0.05, 0.9, 1.8, 2.65, 3.6]

const WHITE = '#fffaf0'
const GLASS = '#4d6c7c'
const PAVEMENT = '#c9c6bf'
const GRASS = '#b7dc8f'
const WALLS = [
  '#b5645a',
  '#8f7960',
  '#a97fae',
  '#e58a6a',
  '#f0d268',
  '#7480a6',
  '#f0a552',
  '#6fa57a',
  '#eadfca',
  '#c9936c',
  '#7fb0c4',
  '#e6a9a0'
]
const ROOFS = ['#b98c8c', '#d9906e', '#a08494', '#8197a6', '#c97f66']
const LEAVES = ['#86bf78', '#9ccc7c', '#6fae6c']
const TULIPS = ['#ff9f45', '#ffd34d', '#ff8fb1', '#fff3e0', '#c58be0', '#f2716b']

const [TOWN_X, , TOWN_Z] = onPlanet(ASSENDELFT).toArray()
/** Is this point on the meadow of Assendelft, or close to it? */
const isNearAssendelft = (x, z) =>
  Math.hypot((x - TOWN_X + 5) / 37, (z - TOWN_Z - 9.4) / (z - TOWN_Z > 9.4 ? 22 : 37)) < 1

/** The same city on each visit. */
function createRandom(seed) {
  let value = seed
  return () => {
    value = (value * 16807) % 2147483647
    return value / 2147483647
  }
}

export function City() {
  const { city, country } = useMemo(() => {
    const random = createRandom(11)
    return { city: buildCity(random), country: buildCountry(random) }
  }, [])
  const material = useMemo(() => createToonMaterial({ vertexColors: true }), [])
  const water = useMemo(() => new CircleGeometry(41, 40).rotateX(-Math.PI / 2), [])

  return (
    <>
      <mesh geometry={city} material={material} />
      <mesh geometry={country} material={material} />
      <mesh geometry={water} position={[CENTER[0], WATER, CENTER[1]]}>
        <CanalWaterMaterial />
      </mesh>
    </>
  )
}

/** Narrow canal house. It looks along +z and stands on the origin of `tools`. */
function addHouse({ box, gable, pane }, random, width, depth = 2.3) {
  const pick = list => list[Math.floor(random() * list.length)]
  const wall = pick(WALLS)
  const height = 1.75 + random() * 0.85
  const rise = 0.6 + random() * 0.35
  const front = depth / 2
  box([width, height, depth], [0, height / 2, 0], wall)
  gable(width, rise, depth, height, pick(ROOFS))
  // White front with the step or the triangle of the gable
  if (random() > 0.5) {
    box([width * 0.62, rise * 0.62, 0.12], [0, height + rise * 0.31, front], wall)
    box([width * 0.36, rise * 1.1, 0.12], [0, height + rise * 0.55, front], wall)
    box([width * 0.4, 0.07, 0.16], [0, height + rise * 1.12, front], WHITE)
  } else {
    box([width, 0.3, 0.12], [0, height + 0.12, front], WHITE)
  }
  box([width, 0.07, 0.1], [0, height * 0.34, front], WHITE)
  const floors = [0.52, 0.8]
  for (const floor of floors) {
    for (const x of [-0.3, 0, 0.3]) {
      pane(width * 0.2, height * 0.17, [x * width, height * floor, front + 0.012], WHITE)
      pane(width * 0.13, height * 0.13, [x * width, height * floor, front + 0.024], GLASS)
    }
  }
  pane(width * 0.24, height * 0.27, [-width * 0.26, height * 0.135, front + 0.012], GLASS)
  pane(width * 0.42, height * 0.17, [width * 0.18, height * 0.17, front + 0.012], GLASS)
}

function addTree({ tube, ball }, random, x, z, size = 1) {
  const color = LEAVES[Math.floor(random() * LEAVES.length)]
  const height = (0.8 + random() * 0.4) * size
  tube(0.05 * size, 0.07 * size, height, [x, 0, z], '#a9825c', 5)
  ball(0.5 * size, [x, height + 0.25 * size, z], color, 0)
  ball(0.36 * size, [x + 0.26 * size, height + 0.02, z + 0.12 * size], color, 0)
}

function addBoat({ box }, color) {
  box([1.7, 0.28, 0.6], [0, 0.1, 0], color)
  box([1.76, 0.06, 0.66], [0, 0.25, 0], WHITE)
  box([0.85, 0.3, 0.44], [-0.2, 0.42, 0], '#cfe6ea')
  box([0.95, 0.05, 0.52], [-0.2, 0.59, 0], WHITE)
}

/** Part of a polygon that is inside of a rectangle. */
function clip(outline, [left, right, back, front]) {
  const sides = [
    [0, left, 1],
    [0, right, -1],
    [1, back, 1],
    [1, front, -1]
  ]
  return sides.reduce(
    (points, [axis, limit, sign]) =>
      points.flatMap((point, i) => {
        const next = points[(i + 1) % points.length]
        const [a, b] = [point, next].map(p => (p[axis] - limit) * sign)
        const crossing = () => point.map((value, k) => value + ((next[k] - value) * a) / (a - b))
        if (a >= 0) return b >= 0 ? [point] : [point, crossing()]
        return b >= 0 ? [crossing()] : []
      }),
    outline
  )
}

function buildCity(random) {
  const blocks = createBlocks()
  const around = (angle, radius) => [
    CENTER[0] + Math.cos(angle) * radius,
    CENTER[1] + Math.sin(angle) * radius
  ]

  /**
   * The centre: land between the street scene and the first ring.
   */
  const disc = Array.from({ length: 40 }, (_, i) => around((i / 40) * Math.PI * 2, INNER_RADIUS))
  const far = 99
  for (const area of [
    [-far, -16.4, -far, -12.05],
    [-far, -16.4, 14.05, far],
    [-far, -23.95, -12.1, 14.1],
    [-13.65, far, -far, -9.15],
    [3.15, far, -9.2, -1.65],
    [2.65, far, 1.5, 9],
    [-13.65, far, 8.95, far]
  ]) {
    blocks.slab(clip(disc, area), STREET, 4, PAVEMENT)
  }
  const isInDisc = (x, z) => Math.hypot(x - CENTER[0], z - CENTER[1]) < INNER_RADIUS - 1.4
  // Rows of houses: [x, z, step x, step z, count, turn]
  for (const [x, z, stepX, stepZ, count, turn] of [
    [-19.6, -13.4, 0, -1.6, 4, Math.PI / 2],
    [-19.6, 15.4, 0, 1.6, 3, Math.PI / 2],
    // The alley where the bike comes from is between this row and the street scene
    [-12.2, -11.3, 1.6, 0, 10, 0],
    [-11.4, -14.7, 1.6, 0, 7, Math.PI],
    [5.6, -7.6, 0, 1.6, 4, Math.PI / 2],
    [5.6, 3.6, 0, 1.6, 4, Math.PI / 2],
    [-11.6, 11.6, 1.6, 0, 9, Math.PI],
    [-11.4, 15.6, 1.6, 0, 6, 0],
    [-26, -7, 0, 1.6, 10, -Math.PI / 2]
  ]) {
    for (let i = 0; i < count; i++) {
      const [px, pz] = [x + stepX * i, z + stepZ * i]
      if (isInDisc(px, pz)) addHouse(blocks.at(px, STREET, pz, turn), random, 1.56)
    }
  }

  /**
   * Two rings of canal houses and a green edge, cut by the canals.
   */
  const gapAt = (angle, radius) =>
    CANALS.some(canal => {
      const distance = Math.atan2(Math.sin(angle - canal), Math.cos(angle - canal))
      return Math.abs(distance) * radius < 1.35
    })
  const addArc = ([inner, outer, top], color, isCut) => {
    // Short pieces, so the canals and the meadow of Assendelft can cut the ring
    const count = 180
    let start = null
    for (let i = 0; i <= count; i++) {
      const [from, to] = [i, i + 1].map(k => (k / count) * Math.PI * 2 - Math.PI)
      const middle = (from + to) / 2
      const isLand =
        i < count &&
        !(isCut && gapAt(middle, inner)) &&
        !isNearAssendelft(...around(middle, outer)) &&
        !isNearAssendelft(...around(middle, inner))
      if (isLand && start === null) start = from
      if (start !== null && (!isLand || from - start > 0.2)) {
        const steps = [0, 0.5, 1].map(t => start + (from - start) * t)
        blocks.slab(
          [
            ...steps.map(angle => around(angle, outer)),
            ...steps.reverse().map(angle => around(angle, inner))
          ],
          top,
          4,
          color
        )
        start = isLand ? from : null
      }
    }
  }
  BELTS.forEach(belt => {
    const [inner, outer, top] = belt
    addArc(belt, PAVEMENT, true)
    for (const [radius, side] of [
      [outer - 2.35, 1],
      [inner + 2.35, -1]
    ]) {
      const count = Math.floor((radius * Math.PI * 2) / 1.62)
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2
        const [x, z] = around(angle, radius)
        if (gapAt(angle, radius - 14 / radius) || gapAt(angle, inner + 1)) continue
        if (isNearAssendelft(x, z) || isNearAssendelft(...around(angle, outer))) continue
        const turn = Math.PI / 2 - angle + (side < 0 ? Math.PI : 0)
        const spot = blocks.at(x, top, z, turn)
        // A tree on the quay now and then, and a few open places
        if (i % 3 === 0) addTree(spot, random, 0.4, 2, 0.95)
        if (random() > 0.05) addHouse(spot, random, 1.5)
        else addTree(spot, random, 0, 0, 1.7)
      }
    }
  })
  addArc(PARK, GRASS, false)
  for (let i = 0; i < 90; i++) {
    const [x, z] = around(random() * Math.PI * 2, 41 + random() * 3.2)
    if (!isNearAssendelft(x, z))
      addTree(blocks.at(x, PARK[2], z), random, 0, 0, 1.3 + random() * 0.8)
  }

  /**
   * Bridges over the canals between the rings, and boats.
   */
  CANALS.forEach((canal, i) => {
    for (const [inner, outer, top] of BELTS) {
      for (const radius of [inner + 0.6, outer - 0.6]) {
        const [x, z] = around(canal, radius)
        if (!isNearAssendelft(x, z)) addBridge(blocks.at(x, top, z, Math.PI / 2 - canal))
      }
    }
    const angle = canal + 0.42
    for (const radius of [INNER_RADIUS + 1.15, BELTS[0][1] + 1.15]) {
      const [x, z] = around(angle, radius)
      const boat = blocks.at(x, WATER, z, Math.PI / 2 - angle)
      if (!isNearAssendelft(x, z)) addBoat(boat, TULIPS[(i + Math.round(radius)) % TULIPS.length])
      // Bridge from ring to ring
      const [bx, bz] = around(canal + 0.22, radius)
      if (!isNearAssendelft(bx, bz)) {
        addBridge(blocks.at(bx, STREET - 0.05, bz, -canal - 0.22))
      }
    }
  })

  /**
   * Known buildings that stand above the roofs.
   */
  const stand = (angle, radius, top) => {
    const [x, z] = around(angle, radius)
    return blocks.at(x, top, z, Math.PI / 2 - angle)
  }
  addChurch(stand(-2.2, 25.9, STREET), '#6fa9c4')
  addChurch(stand(0.35, 25.9, STREET), '#7fb8a2')
  addChurch(stand(2.2, 36, 1), '#6fa9c4')
  addMuseum(stand(1.35, 36.1, 1))
  addStation(stand(-1.38, 36.1, 1))
  addGlassTowers(stand(0.62, 42.4, PARK[2]))
  addStadium(stand(0.1, 47.5, 0.2))
  addFerrisWheel(stand(3.1, 42.4, PARK[2]))
  return blocks.merge()
}

/** Bridge that spans 3.2 units along x. */
function addBridge({ box }) {
  box([3.3, 0.14, 1], [0, 0, 0], '#b9b2a6')
  for (const z of [-0.5, 0.5]) box([3.3, 0.06, 0.05], [0, 0.32, z], '#5d6468')
  for (const x of [-1.5, -0.75, 0, 0.75, 1.5]) {
    for (const z of [-0.5, 0.5]) box([0.05, 0.3, 0.05], [x, 0.18, z], '#5d6468')
  }
}

function addChurch({ box, gable, tube, ball }, crown) {
  box([3, 2.6, 5.6], [0, 1.3, -0.6], '#b5776a')
  gable(3.3, 1.9, 5.8, 2.6, '#8197a6')
  box([1.7, 6, 1.7], [0, 3, 2.6], '#c98f7d')
  box([1.95, 0.2, 1.95], [0, 6, 2.6], WHITE)
  box([1.35, 1.5, 1.35], [0, 6.8, 2.6], WHITE)
  box([1.6, 0.16, 1.6], [0, 7.6, 2.6], '#cfd4d2')
  tube(0.5, 0.66, 1.1, [0, 7.7, 2.6], WHITE, 8)
  ball(0.72, [0, 9.2, 2.6], crown)
  tube(0.03, 0.3, 1.8, [0, 9.6, 2.6], crown, 6)
}

function addMuseum({ box, gable, tube, pane }) {
  const brick = '#c4806c'
  box([13, 3, 4.6], [0, 1.5, 0], brick)
  box([13.2, 0.2, 4.8], [0, 3, 0], WHITE)
  gable(4, 1.6, 5.2, 3.6, '#77878f')
  box([4, 3.7, 5.2], [0, 1.85, 0], brick)
  for (const x of [-6, -2.5, 2.5, 6]) {
    box([1.5, 4.4, 1.5], [x, 2.2, 1.8], '#cf8f7a')
    tube(0.04, 1.1, 2.2, [x, 4.4, 1.8], '#77878f', 4)
  }
  for (let i = 0; i < 9; i++) pane(0.5, 1.3, [-4.9 + i * 1.22, 1.5, 2.62], '#f3e3c3')
}

function addStation({ box, gable, tube, pane }) {
  box([15, 2.8, 3], [0, 1.4, 0.6], '#c4806c')
  box([15.2, 0.18, 3.2], [0, 2.85, 0.6], WHITE)
  box([3.6, 3.8, 3.4], [0, 1.9, 0.7], '#cf8f7a')
  gable(3.8, 1.1, 3.6, 3.8, ROOFS[3])
  for (const x of [-2.5, 2.5]) {
    box([1.3, 5.2, 1.3], [x, 2.6, 1.8], '#cf8f7a')
    tube(0.04, 1, 1.5, [x, 5.2, 1.8], ROOFS[3], 4)
    pane(0.8, 0.8, [x, 4.4, 2.47], WHITE)
  }
  for (let i = 0; i < 12; i++) pane(0.6, 1.1, [-6.9 + i * 1.255, 1.3, 2.12], '#f3e3c3')
}

function addGlassTowers({ box }) {
  ;[
    [-3.6, 0, 6.5, '#8fb8d0'],
    [-1.2, 0.6, 9, '#a9cfe0'],
    [1.4, -0.4, 7.4, '#7fa6c4'],
    [3.8, 0.3, 5.4, '#b7d6e0']
  ].forEach(([x, z, height, color]) => {
    box([1.8, height, 1.8], [x, height / 2, z], color)
    for (let y = 0.9; y < height; y += 0.9) box([1.86, 0.1, 1.86], [x, y, z], WHITE)
  })
}

function addStadium({ tube }) {
  tube(4.6, 4, 2.2, [0, 0, 0], '#e8edf0', 16)
  tube(3.9, 4.7, 0.8, [0, 2.2, 0], '#c7d2da', 16)
  tube(2.4, 2.4, 0.06, [0, 3, 0], '#7cc25f', 16)
}

function addFerrisWheel({ rod, ball }) {
  const hub = [0, 4.4, 0]
  for (const x of [-1.6, 1.6]) for (const z of [-0.5, 0.5]) rod(0.09, [x, 0, z], hub, WHITE)
  for (let i = 0; i < 12; i++) {
    const [here, next] = [i, i + 1].map(k => {
      const angle = (k / 12) * Math.PI * 2
      return [Math.cos(angle) * 3.6, 4.4 + Math.sin(angle) * 3.6, 0]
    })
    rod(0.07, here, next, WHITE)
    rod(0.03, hub, here, '#c7d2da')
    ball(0.32, here, TULIPS[i % TULIPS.length], 0)
  }
}

/** [longitude, latitude, houses] of the other towns. */
const TOWNS = [
  [4.48, 51.86, 26],
  [5.35, 51.95, 20],
  [4.78, 51.55, 16],
  [5.47, 51.44, 20],
  [5.9, 51.95, 18],
  [5.75, 50.95, 12],
  [6.15, 52.45, 16],
  [6.85, 52.25, 14],
  [6.56, 53.15, 20],
  [5.85, 53.1, 14],
  [6.55, 52.75, 12],
  [5.35, 52.4, 14]
]

/** Small towns with a church, trees and tulip fields. They are larger than in reality, to be visible. */
function buildCountry(random) {
  const blocks = createBlocks()
  const scale = new Matrix4().makeScale(1.7, 1.7, 1.7)
  TOWNS.forEach(([longitude, latitude, count], town) => {
    const place = blocks.on(
      standOnPlanet(toMap(longitude, latitude), 0.1)
        .multiply(new Matrix4().makeRotationY(town * 0.7))
        .multiply(scale)
    )
    addChurch(place.at(0, 0, 0, 0.4), '#6fa9c4')
    for (let i = 0; i < count; i++) {
      // Sunflower pattern: even space between the houses
      const angle = i * 2.4
      const radius = 3 + Math.sqrt(i + 1) * 1.25
      const spot = place.at(
        Math.cos(angle) * radius,
        0,
        Math.sin(angle) * radius,
        0.4 + (i % 2) * 1.57
      )
      addHouse(spot, random, 1.5)
      if (i % 2) addTree(spot, random, 1.3, 0.6, 1.2)
    }
    addField(place.at(12.5, 0, -2, 0.3), random)
    addField(place.at(-3, 0, 12.5, -0.2), random)
    for (let i = 0; i < 10; i++) {
      const angle = random() * Math.PI * 2
      const radius = 11 + random() * 7
      addTree(place.at(Math.cos(angle) * radius, 0, Math.sin(angle) * radius), random, 0, 0, 1.8)
    }
  })
  return blocks.merge()
}

/** Strips of tulips, 8 by 6 units, with the middle on the origin. */
export function addField({ box }, random, strips = 8) {
  const first = Math.floor(random() * TULIPS.length)
  box([strips + 0.4, 0.5, 6.4], [0, -0.17, 0], '#8fc46f')
  for (let i = 0; i < strips; i++) {
    const color = TULIPS[(first + i) % TULIPS.length]
    box([0.66, 0.24, 6], [i - (strips - 1) / 2, 0.12, 0], color)
  }
}
