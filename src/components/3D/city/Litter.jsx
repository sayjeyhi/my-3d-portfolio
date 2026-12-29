import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  sRGBEncoding,
  Vector3
} from 'three'
import { bend, angleAt, CANAL, CROSSINGS, heightAt, VIEW_END, WATER_Y } from '../ride/map'
import { bike, journey, shared } from '../ride/journey'
import { Instances } from './Instances'
import { createRandom } from './random'

const COLORS = [
  '#d9a02c',
  '#c9851f',
  '#b5651d',
  '#8f4a1c',
  '#dcb545',
  '#a87a2a',
  '#6f4a22',
  '#cf9a3a'
]
/** Leaves on the ground, and leaves in the air around the camera. */
const [LYING, FALLING, FLOATING] = [15000, 110, 2600]
/** Leaves further away are too small to see. */
const NEAR_END = 105
/** The space in metres around the camera with falling leaves. */
const SPACE = [26, 9, 26]
/** Lines where the wind puts leaves together: [v, side of the street]. */
const GUTTERS = [
  [1.72, 1],
  [6.95, -1],
  [22.05, 1],
  [27.28, -1],
  [52.62, 1],
  [61.38, -1],
  [-28.65, 1],
  [-23.35, -1]
]

/** Four leaves in one picture: an elm, a lime, a maple and a small one. */
function createLeafPicture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  const outlines = [
    t => 0.42 + 0.03 * Math.abs(Math.sin(t * 11)) - 0.2 * Math.abs(Math.sin(t)),
    t => 0.36 + 0.02 * Math.abs(Math.sin(t * 13)) + 0.06 * Math.cos(t),
    t => 0.24 + 0.17 * Math.abs(Math.cos(t * 2.5)) ** 1.6 + 0.02 * Math.sin(t * 17),
    t => 0.4 - 0.24 * Math.abs(Math.sin(t))
  ]
  outlines.forEach((radiusAt, i) => {
    context.save()
    context.translate((i % 2) * 128 + 64, Math.floor(i / 2) * 128 + 64)
    context.beginPath()
    for (let k = 0; k <= 72; k++) {
      const t = (k / 72) * Math.PI * 2
      const r = radiusAt(t) * 128
      context.lineTo(Math.cos(t) * r, Math.sin(t) * r)
    }
    const light = context.createRadialGradient(0, 0, 4, 0, 0, 56)
    light.addColorStop(0, '#ffffff')
    light.addColorStop(1, '#b9a58c')
    context.fillStyle = light
    context.fill()
    context.strokeStyle = 'rgba(90, 55, 25, 0.55)'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(-60, 0)
    context.lineTo(46, 0)
    for (const x of [-22, -4, 14])
      for (const y of [-20, 20]) {
        context.moveTo(x, 0)
        context.lineTo(x + 16, y)
      }
    context.stroke()
    context.restore()
  })
  const texture = new CanvasTexture(canvas)
  texture.encoding = sRGBEncoding
  return texture
}

/** A leaf that lies on the street, a little curled. */
function createLeaf() {
  const geometry = new PlaneGeometry(1, 1, 2, 2).rotateX(-Math.PI / 2)
  const { position } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)]
    position.setY(i, 0.3 * x * x + 0.22 * z * z * (x > 0 ? 1 : 0.4) + 0.02)
  }
  geometry.computeVertexNormals()
  return geometry
}

const uniforms = { uRider: { value: new Vector3() }, uCamera: { value: new Vector3() } }

/** Two kinds of leaves use this: `isFalling` ones move around the camera, the others fly up behind the bike. */
function createMaterial(map, isFalling) {
  const material = new MeshStandardMaterial({
    map,
    alphaTest: 0.5,
    side: DoubleSide,
    roughness: 0.75,
    envMapIntensity: 1.3
  })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { uTime: shared.uTime })
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aTile; uniform vec3 uRider, uCamera; uniform float uTime;'
      )
      .replace('#include <uv_vertex>', 'vUv = uv * 0.5 + aTile;')
      .replace(
        '#include <project_vertex>',
        `vec3 seed = instanceMatrix[3].xyz;
        vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
        ${
          isFalling
            ? `const vec3 SPACE = vec3(${SPACE.map(size => size.toFixed(1)).join()});
        float swing = seed.x * 9.0 + uTime * (1.2 + fract(seed.z) * 0.8);
        vec3 way = vec3(0.35 * uTime + 0.5 * sin(swing), -uTime * (0.55 + 0.4 * fract(seed.x * 3.7)), 0.4 * cos(swing * 0.8));
        vec3 place = mod(seed + way - uCamera, SPACE) - SPACE * 0.5;
        vec3 local = mvPosition.xyz - seed;
        float c = cos(swing * 1.7), s = sin(swing * 1.7);
        local = vec3(local.x * c - local.y * s, local.x * s + local.y * c, local.z);
        mvPosition = vec4(uCamera + place + local, 1.0);
        if (mvPosition.y < 0.03) mvPosition.y = -9.0;`
            : `vec2 away = seed.xz - uRider.xy;
        float near = exp(-dot(away, away) * 0.9) * smoothstep(1.5, 6.0, uRider.z);
        float hop = near * (0.35 + 0.65 * fract(seed.x * 17.3));
        float c = cos(hop * 14.0), s = sin(hop * 14.0);
        vec3 local = mvPosition.xyz - seed;
        local = vec3(local.x, local.y * c - local.z * s, local.y * s + local.z * c);
        mvPosition.xyz = seed + local + vec3(away.x * 0.6, 0.5, away.y * 0.6) * hop;`
        }
        mvPosition = viewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`
      )
  }
  material.customProgramCacheKey = () => `leaf-${isFalling}`
  return material
}

function createLeaves(count, isFalling, map, place) {
  const geometry = createLeaf()
  const random = createRandom(isFalling ? 77 : 61)
  const tiles = new Float32Array(count * 2)
  const mesh = new InstancedMesh(geometry, createMaterial(map, isFalling), count)
  const dummy = new Object3D()
  const color = new Color()
  for (let i = 0; i < count; i++) {
    tiles.set([random.chance(0.5) ? 0.5 : 0, random.chance(0.5) ? 0.5 : 0], i * 2)
    place(dummy, random)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    mesh.setColorAt(i, color.set(random.pick(COLORS)).multiplyScalar(random.between(0.55, 1.05)))
  }
  geometry.setAttribute('aTile', new InstancedBufferAttribute(tiles, 2))
  Object.assign(mesh, { frustumCulled: false, receiveShadow: true })
  return mesh
}

const isOnCrossing = u => CROSSINGS.some(crossing => Math.abs(u - crossing) < 4)

/** Drains and covers: dark iron with a pattern. */
function createIronPicture(isDrain) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')
  if (isDrain) {
    context.fillStyle = '#4d4b48'
    context.fillRect(0, 0, 256, 256)
    context.fillStyle = '#050505'
    for (let i = 0; i < 7; i++) context.fillRect(26, 22 + i * 31, 204, 17)
  } else {
    context.clearRect(0, 0, 256, 256)
    context.fillStyle = '#55524e'
    context.beginPath()
    context.arc(128, 128, 126, 0, 7)
    context.fill()
    context.strokeStyle = '#1b1a19'
    context.lineWidth = 6
    for (const radius of [116, 84, 40]) {
      context.beginPath()
      context.arc(128, 128, radius, 0, 7)
      context.stroke()
    }
    context.fillStyle = '#2a2826'
    for (let ring = 0; ring < 4; ring++)
      for (let i = 0; i < 12 + ring * 6; i++) {
        const angle = (i / (12 + ring * 6)) * Math.PI * 2
        const radius = 50 + ring * 9
        context.fillRect(125 + Math.cos(angle) * radius, 125 + Math.sin(angle) * radius, 6, 6)
      }
    context.fillStyle = '#1b1a19'
    context.font = '700 17px Arial, sans-serif'
    context.textAlign = 'center'
    for (const [i, letter] of [...'GEMEENTE AMSTERDAM  '].entries()) {
      context.save()
      context.translate(128, 128)
      context.rotate((i / 20) * Math.PI * 2)
      context.fillText(letter, 0, -93)
      context.restore()
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.encoding = sRGBEncoding
  texture.anisotropy = 8
  return texture
}

function createIron() {
  const random = createRandom(83)
  const [drains, covers] = [[], []]
  for (const [v, side] of GUTTERS.slice(0, 6))
    for (let u = -VIEW_END + 5; u < VIEW_END; u += random.between(13, 19))
      if (!isOnCrossing(u)) drains.push([u, v + side * 0.24, 0, 1, 0.013])
  for (const v of [3.4, 25.3, -26, 57])
    for (let u = -VIEW_END + 9; u < VIEW_END; u += random.between(17, 34))
      covers.push([u, v + random.between(-0.5, 0.5), random.between(0, 6), 1, 0.013])
  const flat = (width, height) => new PlaneGeometry(width, height).rotateX(-Math.PI / 2)
  const iron = isDrain =>
    new MeshStandardMaterial({
      map: createIronPicture(isDrain),
      alphaTest: 0.5,
      roughness: 0.5,
      metalness: 0.65,
      envMapIntensity: 1.5
    })
  return [
    { places: drains, geometry: flat(0.46, 0.34), material: iron(true) },
    { places: covers, geometry: flat(0.68, 0.68), material: iron(false) }
  ]
}

/** What lies on the streets: autumn leaves, drains and covers. */
export function Litter({ trees }) {
  const [lying, falling, floating] = useMemo(() => {
    const map = createLeafPicture()
    const lying = createLeaves(LYING, false, map, (dummy, random) => {
      let [u, v] = [0, 0]
      do {
        if (random.chance(0.8)) {
          const [line, side] = random.pick(GUTTERS)
          // Together in heaps, with less between them
          u = random.between(-NEAR_END, NEAR_END)
          u += Math.sin(u * 0.9) * 1.3
          v = line + side * Math.abs(random.next() + random.next() - 1) * 0.5
        } else {
          const [treeU, treeV] = random.pick(trees)
          const [angle, radius] = [random.between(0, 7), 4.2 * random.next() ** 0.7]
          ;[u, v] = [treeU + Math.cos(angle) * radius, treeV + Math.sin(angle) * radius]
        }
      } while (v > CANAL[0] - 0.05 && v < CANAL[1] + 0.05)
      const [x, z] = bend(u, v)
      const isPavement = [
        [0, 1.7],
        [27.3, 29],
        [51, 52.6],
        [61.4, 63]
      ].some(([from, to]) => v > from && v < to)
      dummy.position.set(x, heightAt(u, v) + (isPavement && !isOnCrossing(u) ? 0.084 : 0.014), z)
      dummy.rotation.set(
        random.between(-0.25, 0.25),
        random.between(0, 6.3) + angleAt(u),
        random.between(-0.25, 0.25)
      )
      dummy.scale.setScalar(random.between(0.055, 0.115))
    })
    const falling = createLeaves(FALLING, true, map, (dummy, random) => {
      dummy.position.set(...SPACE.map(size => random.between(0, size)))
      dummy.rotation.set(random.between(0, 6), random.between(0, 6), random.between(0, 6))
      dummy.scale.setScalar(random.between(0.05, 0.09))
    })
    // The wind puts leaves together on the water along the walls
    const floating = createLeaves(FLOATING, false, map, (dummy, random) => {
      const u = random.between(-VIEW_END, VIEW_END)
      const out = 0.12 + 3.4 * random.next() ** 1.5 * (1 + Math.sin(u * 0.5))
      const v = random.chance(0.5) ? CANAL[0] + out : CANAL[1] - out
      const [x, z] = bend(u, v)
      dummy.position.set(x, WATER_Y + 0.02, z)
      dummy.rotation.set(0, random.between(0, 6.3), 0)
      dummy.scale.setScalar(random.between(0.09, 0.17))
    })
    return [lying, falling, floating]
  }, [trees])
  const iron = useMemo(createIron, [])
  useFrame(({ camera }) => {
    uniforms.uRider.value.set(bike.x, bike.z, Math.abs(bike.speed))
    uniforms.uCamera.value.copy(camera.position)
    // No leaves fall in the office, only on the ride
    falling.visible = journey.phase === 'ride' && camera.position.y < 14 && !shared.isStill
  })
  return (
    <>
      <primitive object={lying} />
      <primitive object={falling} />
      <primitive object={floating} />
      {iron.map((props, i) => (
        <Instances key={i} {...props} isOnSlope castShadow={false} />
      ))}
    </>
  )
}
