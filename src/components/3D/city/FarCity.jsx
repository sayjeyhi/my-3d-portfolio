import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  RingGeometry
} from 'three'
import { NORTH } from '../geography'
import { journey } from '../ride/journey'
import { RADIUS } from '../ride/map'
import { createMesher } from './mesher'
import { createRandom } from './random'

/** The city and its fields, seen from the air. It gives the dive one world from space to the front door. */
const CITY = 1500
export const FIELDS = 2500
// The rings of canals and houses that the shader and the models share, in metres from the front of quay A
const RING = 42
// Middle of the river IJ, measured to the north of the house, and half of its width
const RIVER = 345
const RIVER_HALF = 88
/** Parks: [x, z, radius]. */
const PARKS = [
  [-560, 430, 120],
  [-430, 330, 75],
  [610, 330, 105],
  [170, 860, 140],
  [-880, -120, 110]
]
const PLANET = { radius: 8000, top: -12 }

/** Distance to the middle of the river. */
const riverAt = (x, z) => {
  const along = x * -NORTH.z + z * NORTH.x
  return Math.abs(x * NORTH.x + z * NORTH.z - RIVER - 55 * Math.sin(along / 330))
}
const isPark = (x, z) => PARKS.some(([px, pz, radius]) => Math.hypot(x - px, z - pz) < radius + 12)

export const isRiver = (x, z) => riverAt(x, z) < RIVER_HALF + 22
/** Edge of the city in one direction. It is not a perfect circle. */
const edgeAt = angle =>
  CITY * (0.84 + 0.07 * Math.sin(angle * 3 + 1) + 0.05 * Math.sin(angle * 7 + 4))
/** Wide roads from the middle to the edge. */
const isAvenue = (angle, radius) =>
  [-2.3, -1.2, -0.42, 0.55, 1.25, 2.2].some(road => Math.abs(angle - road) * radius < 27)

/** Height of the land. The streets are flat, the land around them follows the globe. */
export function landAt(distance) {
  const globe =
    PLANET.top + 7 - (PLANET.radius - Math.sqrt(PLANET.radius ** 2 - distance * distance))
  const t = Math.min(1, Math.max(0, (distance - 430) / 900))
  return -1.8 + (globe + 1.8) * t * t * (3 - 2 * t)
}

function createLand() {
  const geometry = new RingGeometry(0.1, FIELDS, 128, 48).rotateX(-Math.PI / 2)
  const { position } = geometry.attributes
  for (let i = 0; i < position.count; i++)
    position.setY(i, landAt(Math.hypot(position.getX(i), position.getZ(i))))
  geometry.computeVertexNormals()
  const material = new MeshStandardMaterial({ roughness: 0.95, transparent: true })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position.xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vPlace;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `float far = length(vPlace);
        float v = length(vPlace - vec2(0.0, ${-RADIUS}.0)) - ${RADIUS}.0;
        const vec3 WATER = vec3(0.045, 0.115, 0.145);
        const vec3 GREEN = vec3(0.105, 0.17, 0.05);
        // Streets of brick with gardens behind the houses
        vec3 town = mix(vec3(0.17, 0.125, 0.1), vec3(0.24, 0.2, 0.165), noise(vPlace * 0.09));
        town = mix(town, GREEN * 0.9, 0.6 * smoothstep(0.55, 0.75, noise(vPlace * 0.05 + 7.0)));
        // A loose canal lattice with bends, diagonals, and waterfront branches.
        // It reads as a lived-in city from above instead of a stack of repeated rings.
        float canalA = abs(vPlace.y + 0.16 * vPlace.x + 48.0 * sin(vPlace.x / 310.0) - 42.0);
        float canalB = abs(vPlace.y - 0.43 * vPlace.x + 36.0 * sin(vPlace.x / 240.0 + 1.1) - 175.0);
        float canalC = abs(vPlace.x + 0.28 * vPlace.y + 31.0 * sin(vPlace.y / 210.0) + 280.0);
        float canalD = abs(vPlace.y + 0.06 * vPlace.x - 315.0);
        float canalDistance = min(min(canalA, canalB), min(canalC, canalD));
        float canal = 1.0 - smoothstep(5.8, 8.4, canalDistance);
        // Fields with ditches between them
        vec2 field = vec2(dot(vPlace, vec2(0.92, 0.39)) / 150.0, dot(vPlace, vec2(-0.39, 0.92)) / 46.0);
        vec3 land = mix(GREEN, vec3(0.2, 0.235, 0.075), hash(floor(field)));
        land = mix(land, vec3(0.27, 0.22, 0.1), step(0.86, hash(floor(field) + 4.0)));
        vec2 edge = min(fract(field), 1.0 - fract(field)) * vec2(150.0, 46.0);
        land = mix(WATER * 1.6, land, smoothstep(1.2, 2.6, min(edge.x, edge.y)));
        float angle = atan(vPlace.x, vPlace.y);
        float border = ${CITY}.0 * (0.84 + 0.07 * sin(angle * 3.0 + 1.0) + 0.05 * sin(angle * 7.0 + 4.0));
        float rim = smoothstep(border - 10.0, border + 70.0, far);
        vec3 color = mix(mix(town, WATER, canal), land, rim);
        ${PARKS.map(
          ([x, z, radius]) =>
            `color = mix(color, GREEN * (0.9 + 0.35 * noise(vPlace * 0.06)), 1.0 - smoothstep(${radius}.0, ${
              radius + 5
            }.0, distance(vPlace, vec2(${x}.0, ${z}.0))));`
        ).join('\n')}
        const vec2 NORTH = vec2(${NORTH.x.toFixed(3)}, ${NORTH.z.toFixed(3)});
        float along = dot(vPlace, vec2(-NORTH.y, NORTH.x));
        float river = abs(dot(vPlace, NORTH) - ${RIVER}.0 - 55.0 * sin(along / 330.0));
        color = mix(WATER, color, smoothstep(${RIVER_HALF}.0, ${RIVER_HALF + 3}.0, river));
        // The fields end in patches, so the edge is not a circle
        float patches = far + 220.0 * (hash(floor(field / vec2(1.0, 3.0)) + 9.0) - 0.5) + 500.0 * (noise(vPlace * 0.004) - 0.5);
        diffuseColor = vec4(color, (1.0 - smoothstep(1650.0, 2050.0, patches)) * (1.0 - smoothstep(${
          FIELDS * 0.9
        }.0, ${FIELDS}.0, far)));`
      )
  }
  return [geometry, material]
}

const BRICKS = ['#9a5a44', '#7d4536', '#b0745a', '#c9b79c', '#6d4a40', '#a4654b', '#d8cbb2']
const ROOFS = ['#7a4a3c', '#5f4a46', '#8f5641', '#4f4b4d']

/** Block of 39 x 20 metres: two rows of canal houses, back to back. The fronts look to -z and +z. */
function buildTerrace(seed) {
  const random = createRandom(seed)
  const mesher = createMesher()
  for (const row of [mesher.world, mesher.world.at(0, 0, 0, Math.PI)]) {
    for (let i = 0; i < 6; i++) {
      const [left, right] = [-19.5 + i * 6.5, -13 + i * 6.5]
      const middle = (left + right) / 2
      const height = random.between(9.5, 13.5)
      const top = height + random.between(2.6, 3.8)
      const [brick, roof] = [random.pick(BRICKS), random.pick(ROOFS)]
      const depth = random.between(8.6, 10)
      row.box('stone', [left, -2, 0.4], [right, height, depth], brick, 'tb')
      row.face(
        'stone',
        [
          [left, height],
          [right, height],
          [middle + 0.9, top],
          [middle - 0.9, top]
        ],
        depth,
        '#ddd3c0'
      )
      row.quad(
        'stone',
        [
          [right, height, depth],
          [right, height, 0],
          [middle, top, 0],
          [middle, top, depth]
        ],
        roof
      )
      row.quad(
        'stone',
        [
          [left, height, 0],
          [left, height, depth],
          [middle, top, depth],
          [middle, top, 0]
        ],
        roof
      )
      for (const y of [1.2, 4.6, 7.4])
        row.panel('stone', [left + 1, right - 1, y, y + 1.7], depth + 0.05, '#3f454c')
    }
  }
  return mesher.build().stone
}

/** Places of the blocks and the trees on the rings that the near city does not have. */
function placeFarCity() {
  const random = createRandom(17)
  const [blocks, trees] = [[], []]
  // Amsterdam is read from the sky as districts meeting around waterways, parks,
  // and a broad river. Build the distance city on several rotated local grids rather
  // than extending the close-up canal belt as identical concentric loops.
  const districts = [
    [-690, 50, 0.12, 14, 11],
    [-140, 250, -0.36, 12, 12],
    [450, 80, 0.48, 12, 10],
    [690, 510, -0.12, 10, 9],
    [-410, 690, 0.72, 11, 9],
    [180, -460, -0.48, 12, 8]
  ]
  districts.forEach(([cx, cz, turn, columns, rows], district) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    for (let row = -rows; row <= rows; row++) {
      for (let column = -columns; column <= columns; column++) {
        const localX = column * 42 + (row % 2) * 9
        const localZ = row * 33
        const x = cx + localX * cos - localZ * sin
        const z = cz + localX * sin + localZ * cos
        const distance = Math.hypot(x, z)
        const angle = Math.atan2(x, z)
        const isNear = distance < 455 && Math.abs(x) < 390 && z < 140
        const isFree =
          distance < edgeAt(angle) &&
          !isRiver(x, z) &&
          !isAvenue(angle, distance) &&
          !isPark(x, z) &&
          !random.chance(0.075)
        if (!isNear && isFree)
          blocks.push([
            x + random.between(-2.5, 2.5),
            landAt(distance) + 1.8,
            z + random.between(-2.5, 2.5),
            turn + (random.chance(0.16) ? Math.PI / 2 : 0),
            random.between(0.82, 1.2)
          ])
        if (isNear || !isFree || random.chance(0.42)) continue
        for (const side of [-14, 14]) {
          const tx = x + Math.cos(turn) * side
          const tz = z + Math.sin(turn) * side
          trees.push([tx, landAt(Math.hypot(tx, tz)), tz])
        }
      }
    }
  })
  for (const [x, z, radius] of PARKS) {
    for (let i = 0; i < radius * 1.6; i++) {
      const [angle, r] = [random.between(0, 6.283), radius * Math.sqrt(random.next())]
      const [tx, tz] = [x + Math.cos(angle) * r, z + Math.sin(angle) * r]
      if (Math.hypot(tx, tz) > 440) trees.push([tx, landAt(Math.hypot(tx, tz)), tz])
    }
  }
  return { blocks, trees }
}

const VARIANTS = 3
const dummy = new Object3D()

export function FarCity() {
  const city = useRef()
  const [land, meshes] = useMemo(() => {
    const { blocks, trees } = placeFarCity()
    const wall = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
    const leaves = new MeshStandardMaterial({ color: '#5d7f3a', roughness: 1, flatShading: true })
    const place = (geometry, material, places, set) => {
      const mesh = new InstancedMesh(geometry, material, places.length)
      places.forEach((item, i) => {
        set(item, i)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
      mesh.frustumCulled = false
      return mesh
    }
    return [
      createLand(),
      [
        ...Array.from({ length: VARIANTS }, (_, n) =>
          place(
            buildTerrace(n + 3),
            wall,
            blocks.filter((_, i) => i % VARIANTS === n),
            ([x, y, z, angle, size]) => {
              dummy.position.set(x, y, z)
              dummy.rotation.set(0, angle, 0)
              dummy.scale.set(1, size, 1)
            }
          )
        ),
        place(new IcosahedronGeometry(4.2, 0), leaves, trees, ([x, y, z], i) => {
          dummy.position.set(x, y + 6, z)
          dummy.rotation.set(i, i * 2, 0)
          dummy.scale.setScalar(0.8 + (i % 7) * 0.07)
        })
      ]
    ]
  }, [])

  useFrame(({ camera }) => {
    city.current.visible = journey.phase === 'dive' && camera.position.y > 88
  })

  return (
    <group ref={city}>
      <mesh geometry={land[0]} material={land[1]} receiveShadow />
      {meshes.map(mesh => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </group>
  )
}
