import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  BackSide,
  CanvasTexture,
  Color,
  MathUtils,
  Matrix4,
  sRGBEncoding,
  Vector3
} from 'three'
import { createBlocks } from './blocks'
import { addCountries, COUNTRY_LANDMARKS } from './countries'
import { FIELDS, GLOBE, onPlanet, PLANET_RADIUS, standOnPlanet, toMap } from './geography'
import { Clouds } from './Sky'
import { isHigh, journey } from './ride/journey'
import { createMaterial } from './material'
import { preloadModel, useModel } from './useModel'

const WHITE = '#fffaf0'
const STEEL = '#8fa3b5'
const STONE = '#e6cfa2'

/**
 * [longitude, latitude, turn, lean, size, builder]
 * Landmarks close to the camera lean to the north, so it sees their side and not only their top.
 */
const LANDMARKS = [
  [-0.9, 51.9, 0.5, 0.35, 1.3, bigBen],
  [0.8, 47.2, 0.5, 0.85, 1.4, eiffelTower],
  [4.6, 50.45, 0.5, 0.5, 0.9, atomium],
  [13.2, 52.3, 0.4, 0.35, 1.3, brandenburgGate],
  [38, 56, 0.2, 0, 1.9, cathedral],
  [15, 60, 0.5, 0, 1.6, dalaHorse],
  [2.5, 57.2, 0.6, 0.1, 1.4, vikingShip],
  [-6, 63, -0.4, 0, 1.5, sailingShip],
  ...COUNTRY_LANDMARKS
]
// Turning around this axis moves the top of a landmark to the north
const LEAN_AXIS = new Vector3(-0.866, 0, 0.5)

/** [longitude, latitude, size] of the large clouds. The sky above the Netherlands stays clear. */
const CLOUDS = [
  [-12, 57, 22],
  [-9, 47.5, 20],
  [24, 63, 26],
  [28, 50, 22],
  [-24, 69, 30],
  [16, 72, 28],
  [48, 62, 30],
  [15, 47, 17]
].map(([longitude, latitude, size]) => [
  ...onPlanet(toMap(longitude, latitude), 95).toArray(),
  size
])

/** Below this height of the camera, in metres, the trees, towns and landmarks of the planet are hidden. */
const THINGS_FROM = FIELDS

/** The land of the planet lies this many metres deeper under the city and its fields. */
const LOWER = 40

/** The low-poly planet that carries the city, with landmarks, clouds and a rim of air. */
export function Planet() {
  const { nodes } = useModel('models/planet.glb')
  const material = useMemo(() => createMaterial({ vertexColors: true }), [])
  const ground = useMemo(createGround, [])
  const globe = useRef()
  const things = useRef()

  // The globe never turns: it is one solid body with the city on it, and only the camera moves.
  // Hide it before the city gains enough scale for its surface to read as a map behind the streets.
  // The trees, towns and landmarks are as large as hills, so they go earlier: low over the city they would stand
  // like giants on the horizon.
  useFrame(({ camera }) => {
    globe.current.visible = isHigh(camera)
    things.current.visible = camera.position.y > THINGS_FROM
  })
  const { geometry, position, scale } = nodes.Planet
  const [land, landmarks] = useMemo(() => {
    // A copy, because React can run this more than once. The trees and ships follow the colours of the land, so a
    // second run on the same model would put them at other places than in the loading picture.
    const land = geometry.clone()
    lowerUnderCity(land, position, scale.x)
    // The triangles share no corners, so this gives each one a flat side. Then the land gets soft hills,
    // but the sides of mountains and trees keep their edges.
    land.computeVertexNormals()
    smoothNormals(land, 0.5)
    smoothColors(land, 0.12)
    return [land, buildLandmarks(land, position, scale.x)]
  }, [geometry, position, scale])

  return (
    <group
      ref={globe}
      position-y={GLOBE.top - GLOBE.radius}
      rotation-y={GLOBE.turn}
      scale={GLOBE.scale}
    >
      <group position-y={PLANET_RADIUS}>
        <mesh geometry={land} position={position} scale={scale} material={ground} />
        <mesh ref={things} geometry={landmarks} material={material} />
        <Clouds places={CLOUDS} />
        <Pin name="Amsterdam" position={onPlanet([0, 0], 14)} color="#c8402f" />
        {/* The model is only the upper part of the globe */}
        <mesh position-y={-PLANET_RADIUS}>
          <sphereGeometry args={[PLANET_RADIUS * 0.99, 96, 64]} />
          <meshStandardMaterial color="#2f77a8" roughness={0.6} />
        </mesh>
      </group>
      <Atmosphere />
    </group>
  )
}

preloadModel('models/planet.glb')

/**
 * Averages the normals of corners at the same place, if their triangles turn less than `crease`
 * radians to each other. It makes low hills round and keeps sharp edges sharp.
 */
function smoothNormals({ attributes }, crease) {
  const { position, normal } = attributes
  const limit = Math.cos(crease)
  const places = new Map()
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)]
      .map(value => Math.round(value * 1e4))
      .join(',')
    if (!places.has(key)) places.set(key, [])
    places.get(key).push(i)
  }
  const faces = Float32Array.from(normal.array)
  const [own, other, sum] = [new Vector3(), new Vector3(), new Vector3()]
  for (const corners of places.values()) {
    if (corners.length < 2) continue
    for (const i of corners) {
      own.fromArray(faces, i * 3)
      sum.set(0, 0, 0)
      for (const k of corners) {
        other.fromArray(faces, k * 3)
        if (own.dot(other) >= limit) sum.add(other)
      }
      sum.normalize()
      normal.setXYZ(i, sum.x, sum.y, sum.z)
    }
  }
  normal.needsUpdate = true
}

/**
 * Gives each corner the mean colour of the triangles around it that have a similar colour. The sea and
 * the fields get soft gradients, while coasts and borders, which have other colours, stay sharp.
 */
function smoothColors({ attributes }, difference) {
  const { position, color } = attributes
  const places = new Map()
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)]
      .map(value => Math.round(value * 1e4))
      .join(',')
    if (!places.has(key)) places.set(key, [])
    places.get(key).push(i)
  }
  const flat = Array.from({ length: color.count }, (_, i) => [
    color.getX(i),
    color.getY(i),
    color.getZ(i)
  ])
  for (const corners of places.values()) {
    if (corners.length < 2) continue
    for (const i of corners) {
      const own = flat[i]
      const sum = [0, 0, 0]
      let count = 0
      for (const k of corners) {
        const other = flat[k]
        const gap =
          Math.abs(own[0] - other[0]) + Math.abs(own[1] - other[1]) + Math.abs(own[2] - other[2])
        if (gap > difference) continue
        for (let c = 0; c < 3; c++) sum[c] += other[c]
        count++
      }
      color.setXYZ(i, sum[0] / count, sum[1] / count, sum[2] / count)
    }
  }
  color.needsUpdate = true
}

/** Material of the land of the globe: the colours of the model, with grass, fields and waves in them. */
function createGround() {
  const material = createMaterial({ vertexColors: true })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSpot;
        float hash3(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.71))) * 43758.5); }
        float noise3(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
            f.z);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Water is the colour that is much more blue than red
        float water = smoothstep(0.08, 0.2, diffuseColor.b - diffuseColor.r);
        // The model is about 2 units wide
        vec3 spot = vSpot * 16.0;
        float large = noise3(spot) * 0.6 + noise3(spot * 2.7 + 3.1) * 0.4;
        float small = noise3(spot * 6.0) * 0.5 + noise3(spot * 13.0 + 1.7) * 0.5;
        // Meadows and woods of other greens, and a fine grain of grass and crops
        vec3 land = diffuseColor.rgb * (0.86 + 0.26 * large) * (0.93 + 0.14 * small);
        land = mix(land, land * vec3(0.92, 1.04, 0.86), smoothstep(0.55, 0.75, large) * 0.6);
        // Waves, and deeper water away from the coast
        vec3 sea = diffuseColor.rgb * (0.94 + 0.1 * noise3(spot * 9.0 + 7.0));
        diffuseColor.rgb = mix(land, sea, water);`
      )
  }
  return material
}

/** The land of the city replaces the globe around Amsterdam. No hill or coast may stick out of it. */
function lowerUnderCity({ attributes }, offset, scale) {
  const point = new Vector3()
  for (let i = 0; i < attributes.position.count; i++) {
    point.fromBufferAttribute(attributes.position, i).multiplyScalar(scale).add(offset)
    const distance = Math.hypot(point.x, point.z) * GLOBE.scale
    if (distance > FIELDS) continue
    point.y += PLANET_RADIUS
    const lower = LOWER * (1 - MathUtils.smoothstep(distance, FIELDS * 0.86, FIELDS))
    const limit = PLANET_RADIUS - lower / GLOBE.scale
    if (point.length() < limit) continue
    point.setLength(limit).setY(point.y - PLANET_RADIUS)
    point.sub(offset).divideScalar(scale)
    attributes.position.setXYZ(i, point.x, point.y, point.z)
  }
  attributes.position.needsUpdate = true
}

/** The landmarks, and the trees and towns between them. The last three values are the globe, its place and its size. */
function buildLandmarks(globe, offset, scale) {
  const blocks = createBlocks()
  const taken = []
  LANDMARKS.forEach(([longitude, latitude, turn, lean, size, build]) => {
    const matrix = standOnPlanet(toMap(longitude, latitude), 1)
      .multiply(new Matrix4().makeRotationAxis(LEAN_AXIS, lean))
      .multiply(new Matrix4().makeRotationY(turn))
      .multiply(new Matrix4().makeScale(size, size, size))
    build(blocks.on(matrix))
    taken.push({ place: new Vector3().setFromMatrixPosition(matrix), radius: 30 * size })
  })
  const isFree = (point, space) =>
    Math.hypot(point.x, point.z) * GLOBE.scale > FIELDS &&
    taken.every(({ place, radius }) => place.distanceTo(point) > radius + space)
  addCountries(blocks, globe, offset, scale, isFree)
  const geometry = blocks.merge()
  geometry.computeVertexNormals()
  return geometry
}

function bigBen({ box, tube }) {
  box([34, 5, 34], [0, 2, 0], '#cfd4d2')
  box([18, 62, 18], [0, 33, 0], STONE)
  for (const x of [-9, 9]) for (const z of [-9, 9]) box([3, 66, 3], [x, 34, z], '#c9a873')
  box([24, 22, 24], [0, 74, 0], STONE)
  box([17, 17, 25], [0, 74, 0], WHITE)
  box([25, 17, 17], [0, 74, 0], WHITE)
  box([1.6, 7, 26], [0, 77, 0], '#38506b')
  box([6, 1.6, 26], [2.4, 74, 0], '#38506b')
  box([26, 7, 1.6], [0, 77, 0], '#38506b')
  box([26, 3, 26], [0, 86.5, 0], '#c9a873')
  tube(5, 16, 14, [0, 88, 0], '#5d8fa3', 4)
  tube(0.3, 5, 18, [0, 102, 0], '#5d8fa3', 4)
}

function eiffelTower({ box, tube }) {
  // Four legs that lean to the middle, two platforms and the spire
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const spread = 21 - i * 3 + i * i * 0.1
        box([8 - i * 0.6, 7, 8 - i * 0.6], [x * spread, 3.5 + i * 6.4, z * spread], STEEL)
      }
    }
  }
  box([32, 4, 32], [0, 33, 0], '#73889c')
  tube(6.5, 13, 28, [0, 35, 0], STEEL, 4)
  box([15, 3.5, 15], [0, 63, 0], '#73889c')
  tube(1.6, 6.5, 44, [0, 64, 0], STEEL, 4)
  box([6, 3, 6], [0, 106, 0], '#73889c')
  tube(0.2, 1.4, 14, [0, 107, 0], STEEL, 4)
}

function atomium({ ball, rod }) {
  const corners = [
    [0, 16, 0],
    [24, 34, 0],
    [-12, 34, 21],
    [-12, 34, -21],
    [12, 58, 21],
    [12, 58, -21],
    [-24, 58, 0],
    [0, 78, 0]
  ]
  const links = [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 4],
    [1, 5],
    [2, 4],
    [2, 6],
    [3, 5],
    [3, 6],
    [4, 7],
    [5, 7],
    [6, 7]
  ]
  links.forEach(([a, b]) => rod(1.6, corners[a], corners[b], STEEL))
  rod(2, [0, 0, 0], [0, 78, 0], STEEL)
  corners.concat([[0, 46, 0]]).forEach(corner => ball(8, corner, '#d5dfe8'))
}

function brandenburgGate({ box, tube, ball }) {
  box([78, 5, 24], [0, 2, 0], '#d9c7a0')
  for (let i = 0; i < 6; i++) {
    for (const z of [-7, 7]) tube(2.8, 3.3, 32, [-33 + i * 13.2, 4, z], STONE)
  }
  box([78, 9, 23], [0, 40, 0], STONE)
  box([50, 6, 19], [0, 47, 0], '#d9c7a0')
  // Chariot
  for (const x of [-6, -2, 2, 6]) box([2.4, 5, 8], [x, 53, 3], '#5fa08c')
  box([7, 5, 6], [0, 53, -5], '#5fa08c')
  box([2.4, 11, 2.4], [0, 57, -5], '#5fa08c')
  ball(2, [0, 64, -5], '#5fa08c')
}

function cathedral({ box, tube, ball }) {
  const GOLD = '#f2c14e'
  const tower = (x, z, height, color) => {
    tube(7, 8, height, [x, 6, z], '#d98263')
    tube(8.6, 8.6, 3, [x, 6 + height * 0.62, z], WHITE)
    ball(9.4, [x, height + 11, z], color)
    tube(0.3, 5.5, 12, [x, height + 17, z], color)
    ball(1.8, [x, height + 30, z], GOLD)
  }
  box([52, 8, 52], [0, 3, 0], '#f0ddc4')
  tube(9, 12, 46, [0, 6, 0], '#d98263')
  tube(2, 10, 26, [0, 52, 0], '#f0ddc4')
  ball(4.4, [0, 80, 0], GOLD)
  tower(-17, 15, 28, '#6fb3d8')
  tower(17, 15, 32, '#f0a35e')
  tower(-17, -15, 36, '#c58be0')
  tower(17, -15, 38, '#59b5a8')
}

function dalaHorse({ box, tube }) {
  const body = '#e8743c'
  for (const x of [-13, 13]) for (const z of [-5, 5]) tube(3.6, 4.4, 20, [x, 0, z], body)
  box([40, 18, 17], [0, 27, 0], body)
  box([13, 26, 13], [16, 42, 0], body, -0.3)
  box([20, 11, 11], [25, 52, 0], body, -0.35)
  box([5, 24, 5], [10, 46, 0], '#ffd34d', -0.3)
  box([13, 20, 18], [-2, 28, 0], '#5a9fd4')
  box([4, 20, 18.6], [-2, 28, 0], '#ffd34d')
  box([4, 16, 5], [-21, 28, 0], '#ffd34d', -0.2)
}

function vikingShip({ box, tube, ball }) {
  const wood = '#a9744c'
  box([52, 9, 17], [0, 4, 0], wood)
  box([14, 9, 11], [29, 8, 0], wood, 0.55)
  box([14, 9, 11], [-29, 8, 0], wood, -0.55)
  box([4, 20, 4], [37, 20, 0], wood)
  box([10, 5, 5], [40, 30, 0], '#f2c14e')
  tube(1.2, 1.4, 48, [0, 6, 0], '#7d5638')
  for (let i = 0; i < 5; i++) {
    box([1.6, 27, 7], [2, 34, -14 + i * 7], i % 2 ? WHITE : '#e8743c')
  }
  for (let i = 0; i < 5; i++) {
    for (const z of [-9, 9]) ball(3.2, [-20 + i * 10, 9, z], i % 2 ? '#ffd34d' : '#5a9fd4')
  }
}

function sailingShip({ box, tube }) {
  box([46, 10, 15], [0, 4, 0], '#3f7f8c')
  box([48, 2, 16], [0, 9.5, 0], WHITE)
  for (const [x, height] of [
    [-13, 34],
    [2, 42],
    [15, 32]
  ]) {
    tube(1, 1.2, height + 8, [x, 9, 0], '#a9825c')
    box([1.4, height * 0.45, 24], [x + 2, 16 + height * 0.25, 0], WHITE)
    box([1.4, height * 0.36, 17], [x + 2, 18 + height * 0.7, 0], WHITE)
  }
}

/** Name label that keeps its size on the screen. */
function Pin({ name, position, color }) {
  const material = useRef()
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 128
    const context = canvas.getContext('2d')
    context.fillStyle = color
    context.beginPath()
    context.roundRect(4, 8, 504, 112, 34)
    context.fill()
    context.fillStyle = '#ffffff'
    context.font = '600 68px Inter, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(name, 256, 68)
    const label = new CanvasTexture(canvas)
    label.encoding = sRGBEncoding
    return label
  }, [])

  useFrame(() => {
    const { dive, altitude } = journey
    material.current.opacity =
      MathUtils.smoothstep(dive, 0.2, 0.3) * MathUtils.smoothstep(altitude, 0.15, 0.4)
    material.current.visible = material.current.opacity > 0
  })

  return (
    <sprite
      position={position}
      center={[-0.12, 0.5]}
      scale={[0.15 / GLOBE.scale, 0.0375 / GLOBE.scale, 1]}
      renderOrder={10}
    >
      <spriteMaterial
        ref={material}
        map={texture}
        transparent
        depthTest={false}
        depthWrite={false}
        sizeAttenuation={false}
        fog={false}
      />
    </sprite>
  )
}

/** Light rim of air above the horizon. It appears when the camera leaves the ground. */
function Atmosphere() {
  const uniforms = useMemo(
    () => ({ uColor: { value: new Color('#9fe6ff') }, uAmount: { value: 0 } }),
    []
  )
  const mesh = useRef()
  useFrame(() => {
    uniforms.uAmount.value = journey.altitude
    mesh.current.visible = journey.altitude > 0.01
  })
  return (
    <mesh ref={mesh}>
      <sphereGeometry args={[PLANET_RADIUS * 1.35, 96, 64]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        side={BackSide}
        blending={AdditiveBlending}
        uniforms={uniforms}
        vertexShader={`
          varying vec3 vWorld;
          void main() {
            vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
          }
        `}
        fragmentShader={`
          uniform vec3 uColor;
          uniform float uAmount;
          varying vec3 vWorld;
          void main() {
            // Lowest height of this line of sight above the ground, as a part of the radius
            vec3 ray = normalize(vWorld - cameraPosition);
            vec3 center = vec3(0.0, ${(GLOBE.top - GLOBE.radius).toFixed(1)}, 0.0) - cameraPosition;
            float height = length(cross(ray, center)) / ${GLOBE.radius.toFixed(1)} - 1.0;
            float glow = exp(-max(height, 0.0) * 26.0) * 0.6 + exp(-max(height, 0.0) * 130.0) * 0.4;
            gl_FragColor = vec4(uColor, glow * uAmount);
            #include <encodings_fragment>
          }
        `}
      />
    </mesh>
  )
}
