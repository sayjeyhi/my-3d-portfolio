import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  ShapeUtils,
  sRGBEncoding,
  Uint8BufferAttribute,
  Vector2
} from 'three'
import { isHigh } from '../ride/journey'
import { frame } from '../ride/map'
import { useAround } from './cityData'
import { createRandom } from './random'

/** The city and its fields, seen from the air. It gives the dive one world from space to the front door. */
export const FIELDS = 2500
const PLANET = { radius: 8000, top: -12 }

const [HALF_A, HALF_B] = frame.half.map(value => value + frame.margin)

/** Height of the land. Under the real map it is flat, the land around it follows the globe. */
export function landAt(x, z) {
  const globe = PLANET.top + 7 - (PLANET.radius - Math.sqrt(PLANET.radius ** 2 - x * x - z * z))
  const [a, b] = frame.toFrame(x, z)
  const away = Math.hypot(Math.max(0, Math.abs(a) - HALF_A), Math.max(0, Math.abs(b) - HALF_B))
  const t = Math.min(1, away / 900)
  return -1.8 + (globe + 1.8) * t * t * (3 - 2 * t)
}

const COLORS = {
  water: '#244644',
  park: '#5f7f42',
  yard: '#5f7040',
  town: '#7d6c5f',
  street: '#8f8074',
  road: '#7f7a76',
  rail: '#6d6560',
  hedge: '#63804a',
  fields: ['#8ba457', '#9bb062', '#a9b46a', '#93a85c', '#b9b377']
}
/** Pixels on each side of the picture of the land. */
const PICTURE = 2048
/** Long and short side of a field, and the direction of its long side. */
const FIELD = [150, 46]
const FIELD_WAY = [0.92, 0.39]

/** The land from above: fields with ditches, and on them the real streets, parks and water. */
function drawLand({ water, parks, streets, rails, blocks }) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PICTURE
  const context = canvas.getContext('2d')
  const scale = PICTURE / (2 * FIELDS)
  const random = createRandom(29)

  context.setTransform(
    ...[scale * FIELD_WAY[0], scale * FIELD_WAY[1], -scale * FIELD_WAY[1], scale * FIELD_WAY[0]],
    ...[PICTURE / 2, PICTURE / 2]
  )
  context.fillStyle = COLORS.water
  context.fillRect(-2 * FIELDS, -2 * FIELDS, 4 * FIELDS, 4 * FIELDS)
  const [columns, rows] = FIELD.map(size => Math.ceil((1.42 * FIELDS) / size))
  for (let i = -columns; i < columns; i++)
    for (let j = -rows; j < rows; j++) {
      const [x, z] = [i * FIELD[0], j * FIELD[1]]
      context.fillStyle = COLORS.hedge
      context.fillRect(x + 1.5, z + 1.5, FIELD[0] - 3, FIELD[1] - 3)
      context.fillStyle = random.pick(COLORS.fields)
      context.fillRect(x + 4, z + 4, FIELD[0] - 8, FIELD[1] - 8)
    }

  context.setTransform(scale, 0, 0, scale, PICTURE / 2, PICTURE / 2)
  context.lineJoin = context.lineCap = 'round'
  const trace = points =>
    points.forEach(([x, z], i) => (i ? context.lineTo(x, z) : context.moveTo(x, z)))
  const fill = (rings, color) => {
    context.beginPath()
    for (const ring of rings) {
      trace(ring)
      context.closePath()
    }
    context.fillStyle = color
    context.fill('evenodd')
  }
  const stroke = (points, width, color) => {
    context.beginPath()
    trace(points)
    context.lineWidth = width
    context.strokeStyle = color
    context.stroke()
  }
  // The town reaches a little further than its houses
  for (const { outside } of blocks) {
    fill([outside], COLORS.town)
    stroke([...outside, outside[0]], 56, COLORS.town)
  }
  for (const { holes } of blocks) for (const hole of holes) fill([hole], COLORS.yard)
  for (const rings of parks) fill(rings, COLORS.park)
  for (const rings of water) fill(rings, COLORS.water)
  for (const { width, points } of streets)
    stroke(points, width, width > 6 ? COLORS.road : COLORS.street)
  for (const points of rails) stroke(points, 4, COLORS.rail)

  const picture = new CanvasTexture(canvas)
  picture.encoding = sRGBEncoding
  picture.flipY = false
  picture.anisotropy = 8
  return picture
}

const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`

function createLand(around) {
  const geometry = new RingGeometry(0.1, FIELDS, 256, 96).rotateX(-Math.PI / 2)
  const { position } = geometry.attributes
  for (let i = 0; i < position.count; i++)
    position.setY(i, landAt(position.getX(i), position.getZ(i)))
  geometry.computeVertexNormals()
  const material = new MeshStandardMaterial({ roughness: 0.95, transparent: true })
  const picture = drawLand(around)
  const [cos, sin] = [Math.cos(frame.turn), Math.sin(frame.turn)].map(value => value.toFixed(5))
  material.onBeforeCompile = shader => {
    shader.uniforms.uLand = { value: picture }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position.xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vPlace;
        uniform sampler2D uLand;
        ${NOISE}`
      )
      .replace(
        '#include <color_fragment>',
        `// The real map lies here
        vec2 fromMiddle = vPlace - vec2(${frame.center.map(value => value.toFixed(2))});
        vec2 inFrame = abs(vec2(
          dot(fromMiddle, vec2(${cos}, ${sin})),
          dot(fromMiddle, vec2(-(${sin}), ${cos}))
        ));
        if (inFrame.x < ${(HALF_A - 1).toFixed(1)} && inFrame.y < ${(HALF_B - 1).toFixed(
          1
        )}) discard;
        vec3 color = texture2D(uLand, vPlace / ${2 * FIELDS}.0 + 0.5).rgb;
        color *= 0.88 + 0.24 * noise(vPlace * 0.06);
        // The fields end in patches, so the edge is not a circle
        vec2 field = floor(vec2(
          dot(vPlace, vec2(${FIELD_WAY})) / ${FIELD[0]}.0,
          dot(vPlace, vec2(-${FIELD_WAY[1]}, ${FIELD_WAY[0]})) / ${FIELD[1]}.0
        ));
        float far = length(vPlace);
        float patches = far + 260.0 * (hash(field + 9.0) - 0.5) + 500.0 * (noise(vPlace * 0.004) - 0.5);
        diffuseColor = vec4(color, (1.0 - smoothstep(2080.0, 2120.0, patches)) * (1.0 - smoothstep(${
          FIELDS * 0.9
        }.0, ${FIELDS}.0, far)));`
      )
  }
  return [geometry, material]
}

const WALLS = ['#9a5a44', '#7d4536', '#b0745a', '#c9b79c', '#6d4a40', '#a4654b', '#d8cbb2']

/** All blocks as one mesh. `roof` says where a point is on the roof: metres along the longest wall and away from it. */
function buildBlocks(blocks) {
  const random = createRandom(17)
  const color = new Color()
  const [places, normals, colors, roofs, index] = [[], [], [], [], []]
  const add = (x, y, z, normal, roof) => {
    places.push(x, y, z)
    normals.push(...normal)
    colors.push(color.r * 255, color.g * 255, color.b * 255)
    roofs.push(...roof)
    return places.length / 3 - 1
  }
  for (const { height, outside, holes } of blocks) {
    const top = landAt(...outside[0]) + 1.8 + height
    color.set(random.pick(WALLS)).convertSRGBToLinear()
    let along = [0, 1, 0]
    for (const ring of [outside, ...holes])
      ring.forEach(([x0, z0], i) => {
        const [x1, z1] = ring[(i + 1) % ring.length]
        const length = Math.hypot(x1 - x0, z1 - z0)
        const [dx, dz] = [(x1 - x0) / length, (z1 - z0) / length]
        if (length > along[0]) along = [length, dx, dz]
        // The block is at the right of its rings
        const normal = [dz, 0, -dx]
        const at = add(x0, top, z0, normal, [0, 0])
        add(x1, top, z1, normal, [0, 0])
        add(x1, top - height - 4, z1, normal, [0, 0])
        add(x0, top - height - 4, z0, normal, [0, 0])
        index.push(at, at + 1, at + 2, at, at + 2, at + 3)
      })
    const [, dx, dz] = along
    const first = places.length / 3
    for (const [x, z] of [outside, ...holes].flat())
      add(x, top, z, [0, 1, 0], [x * dx + z * dz, z * dx - x * dz])
    const [shape, ...yards] = [outside, ...holes].map(ring => ring.map(p => new Vector2(...p)))
    // Seen from above, x and z turn the other way around than x and y
    for (const [a, b, c] of ShapeUtils.triangulateShape(shape, yards))
      index.push(first + a, first + c, first + b)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new Uint8BufferAttribute(colors, 3, true))
  geometry.setAttribute('roof', new Float32BufferAttribute(roofs, 2))
  geometry.setIndex(index)
  return geometry
}

/** Roofs of single houses, painted on the flat top of a block: each has its own tiles, a light and a dark side. */
function createRoofs() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 roof; varying vec2 vRoof; varying float vTop;'
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoof = roof; vTop = normal.y;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vRoof; varying float vTop;
        ${NOISE}`
      )
      .replace(
        '#include <color_fragment>',
        `if (vTop > 0.5) {
          vec2 house = vRoof / vec2(6.5, 12.0);
          float tone = hash(floor(house));
          vec3 tiles = tone < 0.4 ? vec3(0.2, 0.085, 0.055) : tone < 0.7 ? vec3(0.13, 0.075, 0.06) : tone < 0.88 ? vec3(0.085, 0.08, 0.085) : vec3(0.27, 0.23, 0.18);
          // From far away a house is smaller than a pixel, and only the mean colour is left
          float detail = 1.0 - smoothstep(0.35, 1.0, max(fwidth(house.x), fwidth(house.y)));
          tiles *= fract(house.x) < 0.5 ? 1.2 : 0.8;
          diffuseColor.rgb = mix(vec3(0.165, 0.1, 0.075), tiles, detail);
        } else diffuseColor.rgb *= vColor;`
      )
  }
  return material
}

const dummy = new Object3D()

function plantTrees(places) {
  const leaves = new MeshStandardMaterial({ color: '#5d7f3a', roughness: 1, flatShading: true })
  const mesh = new InstancedMesh(new IcosahedronGeometry(4.2, 0), leaves, places.length)
  places.forEach(([x, z], i) => {
    dummy.position.set(x, landAt(x, z) + 6, z)
    dummy.rotation.set(i, i * 2, 0)
    dummy.scale.setScalar(0.8 + (i % 7) * 0.07)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  })
  mesh.frustumCulled = false
  return mesh
}

export function FarCity() {
  const city = useRef()
  const around = useAround()
  const [land, blocks, roofs, trees] = useMemo(
    () => [createLand(around), buildBlocks(around.blocks), createRoofs(), plantTrees(around.trees)],
    [around]
  )

  useFrame(({ camera }) => {
    city.current.visible = isHigh(camera)
  })

  return (
    <group ref={city}>
      <mesh geometry={land[0]} material={land[1]} receiveShadow />
      <mesh geometry={blocks} material={roofs} />
      <primitive object={trees} />
    </group>
  )
}
