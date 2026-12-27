import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, DoubleSide, MathUtils, PlaneGeometry, sRGBEncoding } from 'three'
import { createBlocks } from './blocks'
import { CanalWaterMaterial } from './Canal'
import { addField } from './City'
import { Office } from './Office'
import { Clouds } from './Sky'
import { ASSENDELFT_MATRIX, journey, shared } from './timeline'
import { createToonMaterial } from './toon'

const { smoothstep } = MathUtils

const WHITE = '#fffaf0'
const GLASS = '#a9d8e2'
const ROOF = '#e39a72'
const SLATE = '#8197a6'
const GREENS = ['#5fa08c', '#7fb8a2', '#4c8f86']
const LEAVES = ['#9ccc7c', '#b4d98a', '#86bf78']

/** The house of the office stands on the corner of the quay and a side street. Its rooms open to both. */
const HOUSE = { left: -1.95, right: 1.62, back: -1.28, front: 1.32, height: 3.2, rise: 2.1 }
const HOUSE_X = (HOUSE.left + HOUSE.right) / 2
const HOUSE_Z = (HOUSE.back + HOUSE.front) / 2
const HOUSE_WIDTH = HOUSE.right - HOUSE.left
const HOUSE_DEPTH = HOUSE.front - HOUSE.back

/** [x, z, turn, width, wall, roof] of the other houses. A turn of 0 looks at the quay. */
const NEIGHBOURS = [
  [-5.5, 0, 0, 3.2, '#f3d9a4', SLATE],
  [-9, -0.1, 0, 3.4, GREENS[1], ROOF],
  [-12.5, 0.1, 0, 3.1, '#f0ede2', ROOF],
  [-16, 0, 0, 3.4, GREENS[2], SLATE],
  [-19.5, 0, 0, 3.2, '#e8b793', SLATE],
  // Other side of the side street
  [7.2, -0.4, -Math.PI / 2, 3, '#f0ede2', ROOF],
  [7.2, -4, -Math.PI / 2, 3.2, GREENS[0], SLATE],
  [7.2, -7.6, -Math.PI / 2, 3, '#f3d9a4', ROOF],
  [7.2, -11.2, -Math.PI / 2, 3.2, GREENS[1], SLATE],
  // Behind the office
  [0, -5.2, Math.PI / 2, 3.2, GREENS[1], ROOF],
  [0, -9, Math.PI / 2, 3.2, '#e8b793', SLATE],
  [-6, -7.5, 0, 3.4, '#f0ede2', SLATE],
  [-9.8, -7.2, 0, 3.2, GREENS[0], ROOF],
  [-13.6, -7.6, 0, 3.4, '#f3d9a4', SLATE]
]

/** [x, z, height] */
const TREES = [
  [-5.7, 4.9, 1.5],
  [-9.3, 4.9, 1.7],
  [-13, 4.9, 1.5],
  [7.6, 4.8, 1.6],
  [11, 4.6, 1.8],
  [-3.4, -4.6, 1.9],
  [-12, -12, 2.4],
  [-4, -13, 2.6],
  [3, -15, 2.3],
  [12, -14, 2.6],
  [14, -5, 2.2],
  [-20, -8, 2.4],
  [-22, 2, 2.2],
  [-8, 13, 2],
  [-14, 12, 2.2],
  [16, 13, 2.2]
]

/** [x, z, turn, size] */
const WINDMILLS = [
  [-16, -19.5, 0.6, 1.25],
  [-3, -22, 0.25, 1.35],
  [-28.5, -9, 0.9, 1.3],
  [13, -19.5, -0.1, 1.2]
]

const CLOUDS = [
  [-16, 13, -16, 1.8],
  [3, 14, -20, 2],
  [-28, 15, -4, 2],
  [16, 13, -14, 1.7],
  [-8, 17, -8, 1.3],
  [12, 19, 2, 1.4]
]

/** White frame, glass and cross bars. The window faces +z, its centre is [x, y, z]. */
function addWindow({ box }, [x, y, z], width, height) {
  box([width + 0.14, height + 0.14, 0.06], [x, y, z], WHITE)
  box([width, height, 0.03], [x, y, z + 0.03], GLASS)
  box([0.05, height, 0.03], [x, y, z + 0.05], WHITE)
  box([width, 0.05, 0.03], [x, y + height * 0.18, z + 0.05], WHITE)
  box([width + 0.24, 0.06, 0.14], [x, y - height / 2 - 0.08, z + 0.05], WHITE)
}

/** Gable roof with white boards on both ends. The ridge runs along z. */
function addRoof({ box, gable }, walls, { width, depth, height, rise, wall, roof }) {
  walls.gable(width, rise, depth, height, wall)
  const over = 0.22
  const angle = Math.atan2(rise, width / 2)
  const length = Math.hypot(width / 2, rise) + over
  for (const side of [-1, 1]) {
    // Middle of the slope, moved out by half of the thickness of the roof
    const along = length / 2
    const x = side * (Math.cos(angle) * along + Math.sin(angle) * 0.06)
    const y = height + rise - Math.sin(angle) * along + Math.cos(angle) * 0.06
    box([length, 0.12, depth + 0.4], [x, y, 0], roof, -side * angle)
    for (const end of [-1, 1]) {
      box([length, 0.2, 0.06], [x, y - 0.02, end * (depth / 2 + 0.22)], WHITE, -side * angle)
    }
  }
  box([0.16, 0.14, depth + 0.46], [0, height + rise + 0.14, 0], WHITE)
  // The post on the top of the gable is typical for the houses along the Zaan
  box([0.1, 0.8, 0.1], [0, height + rise + 0.12, depth / 2 + 0.24], WHITE)
}

function addHouse(plain, walls, { width, wall, roof, door }) {
  const [depth, height, rise] = [2.6, 3, 1.9]
  walls.box([width, height, depth], [0, height / 2, 0], wall)
  addRoof(plain, walls, { width, depth, height, rise, wall, roof })
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      plain.box([0.12, height, 0.12], [(x * width) / 2, height / 2, (z * depth) / 2], WHITE)
    }
    const side = plain.at((x * width) / 2, 0, 0, (x * Math.PI) / 2)
    addWindow(side, [0, 1.6, 0.01], 0.8, 1.1)
  }
  const front = depth / 2 + 0.01
  addWindow(plain, [-width * 0.2, 1.5, front], 1.15, 1.35)
  addWindow(plain, [0, height + rise * 0.3, front], 0.6, 0.7)
  plain.box([0.95, 2.25, 0.06], [width * 0.28, 1.12, front], WHITE)
  plain.box([0.75, 2.05, 0.06], [width * 0.28, 1.05, front + 0.03], door)
  plain.box([1, 0.12, 0.4], [width * 0.28, 0.06, front + 0.2], '#cfd4d2')
}

function addTree({ tube, ball }, [x, z, height], index) {
  tube(0.07, 0.11, height, [x, 0, z], '#a9825c', 6)
  const color = LEAVES[index % LEAVES.length]
  ball(height * 0.42, [x, height * 1.15, z], color)
  ball(height * 0.3, [x + height * 0.26, height * 0.98, z + 0.1], color)
  ball(height * 0.28, [x - height * 0.24, height, z - 0.12], color)
}

function buildTown() {
  const plain = createBlocks()
  const walls = createBlocks()
  const { box } = plain

  // Two halves of a round meadow with the canal between them
  const [far, near] = [[], []]
  for (let i = 0; i <= 16; i++) {
    const angle = (i / 16) * Math.PI
    const radius = 31 + 2.5 * Math.sin(i * 2.7)
    const x = -5 + Math.cos(angle) * radius
    far.push([x, Math.min(5.3 - Math.sin(angle) * radius, 5.3)])
    near.push([x, 9.4 + Math.sin(angle) * radius * 0.55])
  }
  plain.slab(far, -0.04, 4, '#b7dc8f')
  plain.slab(near, -0.04, 4, '#b7dc8f')
  // Tulip fields on the other side of the canal
  let seed = 0.37
  const random = () => (seed = (seed * 7.13) % 1)
  for (const [x, z, turn, strips] of [
    [-19, 14.5, 0.1, 9],
    [-7, 20.5, -0.08, 11],
    [8, 20, 0.12, 9],
    [16, 13.8, -0.05, 6]
  ]) {
    addField(plain.at(x, 0, z, turn), random, strips)
  }
  // Quay, side street, back street and their pavements
  box([44, 0.06, 2.4], [-3, -0.03, 3.5], '#d9cdbb')
  box([44, 0.1, 0.95], [-3, -0.05, 1.82], '#efe6d6')
  box([44, 0.12, 0.6], [-3, -0.04, 5], '#efe6d6')
  box([2.6, 0.07, 19], [3.75, -0.03, -7.2], '#d9cdbb')
  box([0.85, 0.1, 15], [2.05, -0.05, -6.2], '#efe6d6')
  box([0.85, 0.1, 15], [5.45, -0.05, -6.2], '#efe6d6')
  box([44, 0.9, 0.16], [-3, -0.44, 5.34], '#c98f6d')
  box([44, 0.9, 0.16], [-3, -0.44, 9.36], '#c98f6d')
  // Ditches between the meadows
  for (const x of [-23, 15]) box([0.8, 0.02, 12], [x, -0.03, -11], '#7cc7d8')
  box([39, 0.02, 0.8], [-4, -0.028, -16.6], '#7cc7d8')

  NEIGHBOURS.forEach(([x, z, turn, width, wall, roof], i) =>
    addHouse(plain.at(x, 0, z, turn), walls.at(x, 0, z, turn), {
      width,
      wall,
      roof,
      door: ['#3f7f8c', '#d9824a', '#4c8f86'][i % 3]
    })
  )
  TREES.forEach((tree, i) => addTree(plain, tree, i))

  WINDMILLS.forEach(([x, z, turn, size]) => {
    const mill = plain.at(x, 0, z, turn)
    mill.tube(1.3 * size, 1.5 * size, 1.6 * size, [0, 0, 0], '#cf9a76', 8)
    mill.tube(1.9 * size, 1.9 * size, 0.1 * size, [0, 1.6 * size, 0], WHITE, 8)
    mill.tube(0.75 * size, 1.25 * size, 3.4 * size, [0, 1.7 * size, 0], GREENS[2], 8)
    mill.tube(0.3 * size, 0.85 * size, 0.8 * size, [0, 5.1 * size, 0], '#b98d68', 8)
    mill.box([0.18 * size, 0.18 * size, 1.3 * size], [0, 5.3 * size, 0.6 * size], WHITE)
  })

  // White drawbridge over the canal
  const bridge = plain.at(-11.2, 0, 0)
  for (const x of [-1, 1]) {
    bridge.box([0.14, 2.6, 0.14], [x, 1.3, 5.5], WHITE)
    bridge.box([0.1, 0.1, 3.4], [x, 2.6, 6.6], WHITE)
    bridge.box([0.05, 2.5, 0.05], [x, 1.35, 8.1], WHITE)
    bridge.box([0.07, 0.07, 4.2], [x, 0.75, 7.35], WHITE)
  }
  bridge.box([2.2, 0.14, 0.14], [0, 2.6, 5.5], WHITE)
  bridge.box([2.1, 0.12, 4.3], [0, 0, 7.35], '#d3a97c')

  // Boxes and a fence in the alley, where the avatar hides
  box([0.8, 0.8, 0.8], [-3.3, 0.4, 0.4], '#d9a870')
  box([0.6, 0.6, 0.6], [-3.4, 1.1, 0.35], '#c99461', 0.05)
  plain.tube(0.32, 0.28, 0.9, [-2.3, 0, -0.5], '#4c8f86')
  for (let i = 0; i < 6; i++) {
    box([0.26, 1.7 + (i % 2) * 0.12, 0.07], [-3.62 + i * 0.3, 0.85, -3.4], '#c99461')
  }

  return { plain: plain.merge(), walls: walls.merge() }
}

/** Outer walls of the office. The front has a door and a large window, the side has a wide window. */
function buildFacade() {
  const plain = createBlocks()
  const walls = createBlocks()
  const { height } = HOUSE
  const wall = GREENS[0]

  // Wall in the xy plane with holes [from x, to x, from y, to y], sorted from left to right
  const addWall = (at, width, holes) => {
    let x = -width / 2
    for (const [from, to, low, high] of holes) {
      at.box([from - x, height, 0.1], [(from + x) / 2, height / 2, 0], wall)
      if (low > 0) at.box([to - from, low, 0.1], [(from + to) / 2, low / 2, 0], wall)
      at.box([to - from, height - high, 0.1], [(from + to) / 2, (height + high) / 2, 0], wall)
      x = to
    }
    at.box([width / 2 - x, height, 0.1], [(width / 2 + x) / 2, height / 2, 0], wall)
  }
  const addFrame = (at, [from, to, low, high], bars) => {
    const [middle, width] = [(from + to) / 2, to - from]
    for (const x of [from, to, ...bars]) {
      at.box([0.08, high - low + 0.08, 0.16], [x, (low + high) / 2, 0.02], WHITE)
    }
    at.box([width + 0.08, 0.08, 0.16], [middle, high, 0.02], WHITE)
    if (low > 0) at.box([width + 0.24, 0.08, 0.26], [middle, low, 0.05], WHITE)
  }

  const window = [-1.5, 0.15, 0.75, 2.7]
  const door = [0.55, 1.6, 0, 2.75]
  addWall(walls.at(HOUSE_X, 0, HOUSE.front), HOUSE_WIDTH, [window, door])
  addFrame(plain.at(HOUSE_X, 0, HOUSE.front), window, [-0.68])
  addFrame(plain.at(HOUSE_X, 0, HOUSE.front), door, [])
  // The door is open, against the wall
  plain.box([0.06, 2.65, 0.95], [HOUSE_X + 1.62, 1.33, HOUSE.front + 0.5], '#e8a04c')
  plain.box([1.2, 0.1, 0.5], [HOUSE_X + 1.07, 0.03, HOUSE.front + 0.25], '#cfd4d2')

  const side = [-0.95, 0.95, 0.75, 2.7]
  addWall(walls.at(HOUSE.right, 0, HOUSE_Z, Math.PI / 2), HOUSE_DEPTH, [side])
  addFrame(plain.at(HOUSE.right, 0, HOUSE_Z, Math.PI / 2), side, [0])
  addWall(walls.at(HOUSE.left, 0, HOUSE_Z, -Math.PI / 2), HOUSE_DEPTH, [])
  addWall(walls.at(HOUSE_X, 0, HOUSE.back, Math.PI), HOUSE_WIDTH, [])

  for (const x of [HOUSE.left, HOUSE.right]) {
    for (const z of [HOUSE.back, HOUSE.front]) {
      plain.box([0.18, height, 0.18], [x, height / 2, z], WHITE)
    }
  }
  return { plain: plain.merge(), walls: walls.merge() }
}

function buildRoof() {
  const plain = createBlocks()
  const walls = createBlocks()
  const options = { height: 0, rise: HOUSE.rise, wall: GREENS[0], roof: ROOF }
  addRoof(plain, walls, { ...options, width: HOUSE_WIDTH + 0.1, depth: HOUSE_DEPTH + 0.1 })
  addWindow(plain, [0, 0.65, HOUSE_DEPTH / 2 + 0.06], 0.75, 0.8)
  plain.box([HOUSE_WIDTH + 0.2, 0.14, HOUSE_DEPTH + 0.2], [0, 0, 0], WHITE)
  plain.box([0.42, 1.1, 0.42], [-1, 1.7, -0.6], '#cf9a76')
  plain.box([0.52, 0.1, 0.52], [-1, 2.25, -0.6], WHITE)
  return { plain: plain.merge(), walls: walls.merge() }
}

function buildSails() {
  const { at, merge } = createBlocks()
  for (let i = 0; i < 4; i++) {
    // Each arm is drawn upright, then turned a quarter further
    const angle = (i * Math.PI) / 2
    const point = (x, y) => [
      x * Math.cos(angle) - y * Math.sin(angle),
      x * Math.sin(angle) + y * Math.cos(angle)
    ]
    const { box } = at(0, 0, 0)
    box([0.1, 3.4, 0.08], [...point(0, 1.7), 0], '#a9825c', angle)
    box([0.55, 2.5, 0.03], [...point(0.3, 2.05), 0.02], '#fff3dc', angle)
  }
  return merge()
}

function buildBoat() {
  const { box, tube, merge } = createBlocks()
  box([2.6, 0.4, 0.9], [0, 0.1, 0], '#d9824a')
  box([2.7, 0.08, 1], [0, 0.32, 0], WHITE)
  box([1.1, 0.5, 0.65], [-0.45, 0.6, 0], '#f3e3c3')
  box([1.25, 0.06, 0.8], [-0.45, 0.88, 0], '#3f7f8c')
  box([0.7, 0.2, 0.67], [-0.45, 0.66, 0], GLASS)
  tube(0.03, 0.03, 0.8, [1.1, 0.3, 0], WHITE, 6)
  return merge()
}

/** Corner house in Assendelft with the office in it. It is open like a doll's house until the avatar is outside. */
export function Assendelft({ section }) {
  const facade = useRef()
  const roof = useRef()
  const boat = useRef()
  const sails = useRef([])
  const models = useMemo(
    () => ({
      town: buildTown(),
      facade: buildFacade(),
      roof: buildRoof(),
      sails: buildSails(),
      boat: buildBoat(),
      // The ripples run along the z axis of the water
      water: new PlaneGeometry(4, 63).rotateX(-Math.PI / 2)
    }),
    []
  )
  const materials = useMemo(
    () => ({ plain: createToonMaterial({ vertexColors: true }), walls: createPlanks() }),
    []
  )

  useFrame(() => {
    const { page } = journey
    const time = shared.uTime.value

    // The walls grow out of the ground, then the roof lands on them
    const walls = smoothstep(page, 0.74, 0.9)
    facade.current.visible = walls > 0
    facade.current.scale.y = Math.max(walls, 0.001)
    const cover = smoothstep(page, 0.8, 0.97)
    roof.current.visible = cover > 0
    roof.current.scale.setScalar(Math.max(cover, 0.001))
    roof.current.position.y = HOUSE.height + (1 - cover) * 2.5

    sails.current.forEach((mesh, i) => {
      mesh.rotation.z = -time * 0.5 + i
    })
    boat.current.position.x = -4.5 + Math.sin(time * 0.12) * 3.2
    boat.current.position.y = -0.42 + Math.sin(time * 1.4) * 0.025
  })

  const pair = ({ plain, walls }) => (
    <>
      <mesh castShadow receiveShadow geometry={plain} material={materials.plain} />
      <mesh castShadow receiveShadow geometry={walls} material={materials.walls} />
    </>
  )

  return (
    <group matrix={ASSENDELFT_MATRIX} matrixAutoUpdate={false}>
      <Office section={section} />
      <group ref={facade}>{pair(models.facade)}</group>
      <group ref={roof} position={[HOUSE_X, HOUSE.height, HOUSE_Z]}>
        {pair(models.roof)}
      </group>
      {pair(models.town)}

      {WINDMILLS.map(([x, z, turn, size], i) => (
        <group key={x} position={[x, 0, z]} rotation-y={turn} scale={size}>
          <mesh
            ref={mesh => {
              if (mesh) sails.current[i] = mesh
            }}
            position={[0, 5.3, 1.3]}
            geometry={models.sails}
            material={materials.plain}
          />
        </group>
      ))}

      <mesh position={[-5, -0.5, 7.35]} rotation-y={Math.PI / 2} geometry={models.water}>
        <CanalWaterMaterial />
      </mesh>
      <mesh
        ref={boat}
        position-z={7.4}
        geometry={models.boat}
        material={materials.plain}
        castShadow
      />

      <PlaceSign />
      <Clouds places={CLOUDS} />
    </group>
  )
}

/** Toon material with the lines of wooden planks. */
function createPlanks() {
  const material = createToonMaterial({ vertexColors: true })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vHeight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeight = position.y;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHeight;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float plank = fract(vHeight * 4.5);
        float blur = fwidth(vHeight * 4.5);
        // The lines fade out where they get thinner than a pixel
        float line = smoothstep(0.86 - blur, 0.9, plank) * (1.0 - smoothstep(0.25, 0.7, blur));
        diffuseColor.rgb *= 1.0 - 0.22 * line;`
      )
  }
  material.customProgramCacheKey = () => 'facade-planks'
  return material
}

/** Blue sign with the name of the town, as at the border of each Dutch town. */
function PlaceSign() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 288
    const context = canvas.getContext('2d')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, 1024, 288)
    context.fillStyle = '#1f62ae'
    context.beginPath()
    context.roundRect(14, 14, 996, 260, 28)
    context.fill()
    context.fillStyle = '#ffffff'
    context.font = '700 158px Inter, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText('Assendelft', 512, 152)
    const label = new CanvasTexture(canvas)
    label.encoding = sRGBEncoding
    label.anisotropy = 8
    return label
  }, [])
  const post = useMemo(() => createToonMaterial({ color: '#c3ccd0' }), [])

  return (
    <group position={[5.4, 0, 4.95]} rotation-y={0.3}>
      {[-0.85, 0.85].map(x => (
        <mesh key={x} position={[x, 0.7, -0.04]} material={post} castShadow>
          <cylinderGeometry args={[0.035, 0.035, 1.4, 8]} />
        </mesh>
      ))}
      <mesh position-y={1.25} castShadow>
        <planeGeometry args={[2.3, 0.65]} />
        <meshBasicMaterial map={texture} side={DoubleSide} />
      </mesh>
    </group>
  )
}
