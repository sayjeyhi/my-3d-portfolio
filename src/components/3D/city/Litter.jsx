import { useMemo, useRef } from 'react'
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
import { isTouchDevice } from '@/loading'
import { getCity, heightAt, isOnRail, isOpen, isWater, streetsAt, WATER_Y } from '../ride/map'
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
/** Leaves in the air around the camera. */
const FALLING = 110
/** The leaves on the ground lie in squares around the bike: size in metres, distance, leaves in each. */
const SQUARE = { size: 24, reach: 66, leaves: isTouchDevice ? 260 : 700, count: 34 }
/** The space in metres around the camera with falling leaves. */
const SPACE = [26, 9, 26]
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
  const { parts, nodes, quays } = getCity()
  const drains = quays
    .filter(() => random.chance(0.12))
    .map(([x, z, nx, nz]) => [x + nx * 0.7, z + nz * 0.7, Math.atan2(nx, nz), 1, 0.013])
  const covers = parts
    .filter(({ isRide, length }) => isRide && length > 2 && random.chance(0.16))
    .map(({ from, dx, dz, length }) => {
      const side = random.between(-0.6, 0.6)
      const { x, z } = nodes[from]
      return [
        x + (dx * length) / 2 - dz * side,
        z + (dz * length) / 2 + dx * side,
        side * 9,
        1,
        0.013
      ]
    })
    .filter(([x, z]) => !isOnRail(x, z))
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

/** Places of the leaves in one square: at the walls, under the trees, at the canal and on its water. */
function createSquare(a, b, trees) {
  const { size, leaves } = SQUARE
  const random = createRandom((a * 92821 + b * 68917) >>> 0)
  const isHere = ([x, z]) => Math.floor(x / size) === a && Math.floor(z / size) === b
  const [ownTrees, quays] = [trees.filter(isHere), getCity().quays.filter(isHere)]
  const streets = streetsAt((a + 0.5) * size, (b + 0.5) * size, size * 0.6)
  if (!streets.length && !quays.length) return []
  const pick = () => {
    const luck = random.next()
    if (ownTrees.length && luck < 0.3) {
      const [x, z] = random.pick(ownTrees)
      const [angle, radius] = [random.between(0, 7), 4.2 * random.next() ** 0.7]
      return [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius]
    }
    if (quays.length && (luck < 0.65 || !streets.length)) {
      const [x, z, nx, nz] = random.pick(quays)
      const along = random.between(-1.2, 1.2)
      const isFloating = random.chance(0.4)
      const out = isFloating ? -0.12 - 3 * random.next() ** 1.5 : 0.42 + 0.5 * random.next() ** 2
      return [x - nz * along + nx * out, z + nx * along + nz * out]
    }
    if (!streets.length) return null
    const { part } = random.pick(streets)
    const { x, z } = getCity().nodes[part.from]
    const side = random.chance(0.5) ? 1 : -1
    // Together in heaps, with less between them
    let along = random.between(0, part.length)
    along += Math.sin(along * 0.9) * 0.9
    const free = Math.min(5, side > 0 ? part.left : part.right)
    const away =
      side * (random.chance(0.75) ? free - 0.5 * random.next() ** 2 : random.next() * free)
    return [x + part.dx * along + part.dz * away, z + part.dz * along - part.dx * away]
  }
  return Array.from({ length: leaves }, pick).flatMap(place => {
    if (!place || !isOpen(...place)) return []
    const isFloating = isWater(...place) && heightAt(...place) === 0
    return [
      {
        x: place[0],
        y: isFloating ? WATER_Y + 0.02 : heightAt(...place) + 0.014,
        z: place[1],
        lean: isFloating ? [0, 0] : [random.between(-0.25, 0.25), random.between(-0.25, 0.25)],
        turn: random.between(0, 6.3),
        size: random.between(0.055, 0.115) * (isFloating ? 1.5 : 1)
      }
    ]
  })
}

/** What lies on the streets: autumn leaves, drains and covers. */
export function Litter({ trees }) {
  const [lying, falling] = useMemo(() => {
    const map = createLeafPicture()
    const lying = createLeaves(SQUARE.count * SQUARE.leaves, false, map, dummy =>
      dummy.scale.setScalar(0)
    )
    const falling = createLeaves(FALLING, true, map, (dummy, random) => {
      dummy.position.set(...SPACE.map(size => random.between(0, size)))
      dummy.rotation.set(random.between(0, 6), random.between(0, 6), random.between(0, 6))
      dummy.scale.setScalar(random.between(0.05, 0.09))
    })
    return [lying, falling]
  }, [])
  const iron = useMemo(createIron, [])
  /** The square [a, b] in each part of the list of leaves, or null. */
  const slots = useRef(new Array(SQUARE.count).fill(null))

  /** Puts the leaves of one new square around the bike in the place of a square that is far away. */
  const update = () => {
    const { size, reach, leaves } = SQUARE
    const far = ([a, b]) => Math.hypot((a + 0.5) * size - bike.x, (b + 0.5) * size - bike.z)
    const steps = Math.ceil(reach / size)
    const [middleA, middleB] = [Math.floor(bike.x / size), Math.floor(bike.z / size)]
    let next = null
    for (let a = middleA - steps; a <= middleA + steps; a++)
      for (let b = middleB - steps; b <= middleB + steps; b++) {
        if (far([a, b]) > reach || (next && far([a, b]) > far(next))) continue
        if (!slots.current.some(slot => slot && slot[0] === a && slot[1] === b)) next = [a, b]
      }
    if (!next) return
    const slot = slots.current.findIndex(old => !old || far(old) > reach + size / 2)
    if (slot < 0) return
    slots.current[slot] = next
    const places = createSquare(...next, trees)
    const dummy = new Object3D()
    for (let i = 0; i < leaves; i++) {
      const place = places[i]
      if (place) {
        dummy.position.set(place.x, place.y, place.z)
        dummy.rotation.set(place.lean[0], place.turn, place.lean[1])
      }
      dummy.scale.setScalar(place?.size ?? 0)
      dummy.updateMatrix()
      lying.setMatrixAt(slot * leaves + i, dummy.matrix)
    }
    lying.instanceMatrix.needsUpdate = true
  }

  useFrame(({ camera }) => {
    update()
    uniforms.uRider.value.set(bike.x, bike.z, Math.abs(bike.speed))
    uniforms.uCamera.value.copy(camera.position)
    // No leaves fall in the office, only on the ride
    falling.visible = journey.phase === 'ride' && camera.position.y < 14 && !shared.isStill
  })
  return (
    <>
      <primitive object={lying} />
      <primitive object={falling} />
      {iron.map((props, i) => (
        <Instances key={i} {...props} isOnSlope castShadow={false} />
      ))}
    </>
  )
}
