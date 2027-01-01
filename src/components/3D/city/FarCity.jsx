import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  ShapeUtils,
  sRGBEncoding,
  Uint8BufferAttribute,
  Vector2
} from 'three'
import { FIELDS, GLOBE } from '../geography'
import { HIGH, isHigh } from '../ride/journey'
import { isTouchDevice } from '../../../loading'
import { frame } from '../ride/map'
import { useAround } from './cityData'
import { createRandom } from './random'

const [HALF_A, HALF_B] = frame.half.map(value => value + frame.margin)

/** Height of the land. Under the real map it is flat, the land around it follows the globe. */
export function landAt(x, z) {
  const globe = GLOBE.top + 7 - (GLOBE.radius - Math.sqrt(GLOBE.radius ** 2 - x * x - z * z))
  const [a, b] = frame.toFrame(x, z)
  const away = Math.hypot(Math.max(0, Math.abs(a) - HALF_A), Math.max(0, Math.abs(b) - HALF_B))
  const t = Math.min(1, away / 900)
  return -1.8 + (globe + 1.8) * t * t * (3 - 2 * t)
}

const COLORS = {
  water: '#3d6f72',
  park: '#7fa457',
  yard: '#86905e',
  town: '#a39484',
  street: '#b7a999',
  road: '#a39e99',
  rail: '#8d8580',
  hedge: '#86a867',
  fields: ['#aac46c', '#bacd7a', '#c6d08a', '#b0c673', '#d3d495']
}
/** Pixels on each side of the picture of the land. Phones keep the smaller one. */
const PICTURE = isTouchDevice ? 3072 : 4096
/** The colour of the land of the globe around the city, as the land shader sees it (linear). */
const GLOBE_LAND = 'vec3(0.62, 0.8, 0.36)'
/** Metres from the office where the city starts to fade into the globe, and where it is gone. */
const FADE = [FIELDS * 0.3, FIELDS]
/** GLSL: 0 in the city, 1 where it has faded into the globe. `far` is the distance from the office. */
const FADE_GLSL = `
  float cityFade(float far, vec2 place) {
    float edge = far + 420.0 * (noise(place * 0.0045) - 0.5) + 120.0 * (noise(place * 0.02) - 0.5);
    return smoothstep(${FADE[0].toFixed(1)}, ${FADE[1].toFixed(1)}, edge);
  }`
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
  picture.anisotropy = 16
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
  const geometry = new RingGeometry(0.1, FIELDS, 384, 128).rotateX(-Math.PI / 2)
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
        ${NOISE}
        ${FADE_GLSL}`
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
        // Further out the city turns into the light land of the globe, and fades into it slowly
        float gone = cityFade(length(vPlace), vPlace);
        vec3 shown = mix(color * 1.12, ${GLOBE_LAND} * (0.9 + 0.2 * noise(vPlace * 0.01)), smoothstep(0.0, 0.85, gone) * 0.75);
        diffuseColor = vec4(shown, 1.0 - gone);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // The lamps of the streets. The town is grey in the picture, and the fields are not.
        float isTown = smoothstep(0.075, 0.035, max(color.r, max(color.g, color.b)) - min(color.r, min(color.g, color.b)));
        vec2 lampCell = floor(vPlace / 9.0);
        float lampAt = step(0.72, hash(lampCell)) * smoothstep(0.5, 0.1, length(fract(vPlace / 9.0) - 0.5));
        totalEmissiveRadiance += uSkyLight.w * isTown * vec3(1.0, 0.5, 0.17) * (0.035 + 0.55 * lampAt);`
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
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    transparent: true
  })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 roof; varying vec2 vRoof; varying float vTop; varying vec2 vPlace;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRoof = roof; vTop = normal.y; vPlace = position.xz;'
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vRoof; varying float vTop; varying vec2 vPlace;
        ${NOISE}
        ${FADE_GLSL}`
      )
      .replace(
        '#include <color_fragment>',
        `if (vTop > 0.5) {
          vec2 house = vRoof / vec2(6.5, 12.0);
          float tone = hash(floor(house));
          vec3 tiles = tone < 0.4 ? vec3(0.34, 0.15, 0.1) : tone < 0.7 ? vec3(0.24, 0.14, 0.11) : tone < 0.88 ? vec3(0.17, 0.16, 0.17) : vec3(0.4, 0.34, 0.27);
          // From far away a house is smaller than a pixel, and only the mean colour is left
          float detail = 1.0 - smoothstep(0.35, 1.0, max(fwidth(house.x), fwidth(house.y)));
          tiles *= fract(house.x) < 0.5 ? 1.2 : 0.8;
          diffuseColor.rgb = mix(vec3(0.27, 0.165, 0.12), tiles, detail);
        } else diffuseColor.rgb *= vColor * 1.3;
        float gone = cityFade(length(vPlace), vPlace);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${GLOBE_LAND}, smoothstep(0.0, 0.85, gone) * 0.75);
        diffuseColor.a = 1.0 - gone;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nif (vTop < 0.5) totalEmissiveRadiance += uSkyLight.w * vec3(0.16, 0.085, 0.035);'
      )
  }
  return material
}

const dummy = new Object3D()
/** Metres above the height where the far city ends, over which the far trees fade out. */
const TREE_FADE = 45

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

/** The city and its fields, seen from the air. It gives the dive one world from space to the front door. */
export function FarCity() {
  const city = useRef()
  const around = useAround()
  const [land, blocks, roofs, trees] = useMemo(
    () => [createLand(around), buildBlocks(around.blocks), createRoofs(), plantTrees(around.trees)],
    [around]
  )

  useFrame(({ camera }) => {
    city.current.visible = isHigh(camera)
    // The round trees are bigger than the real ones, so they thin out while the camera comes down, and do not pop away
    const { material } = trees
    material.opacity = MathUtils.clamp((camera.position.y - HIGH) / TREE_FADE, 0, 1)
    material.transparent = material.opacity < 1
  })

  return (
    <group ref={city}>
      <mesh geometry={land[0]} material={land[1]} receiveShadow />
      <mesh geometry={blocks} material={roofs} />
      <primitive object={trees} />
    </group>
  )
}
