import { useMemo } from 'react'
import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  MeshDepthMaterial,
  MeshStandardMaterial,
  RGBADepthPacking,
  sRGBEncoding,
  Vector3
} from 'three'
import { shared } from '../ride/journey'
import { Instances } from './Instances'
import { useCityMaterials } from './materials'
import { createMesher } from './mesher'
import { createRandom } from './random'

/** Early autumn: most trees are yellow, some are still green, and one is nearly red. */
const TINTS = ['#ffffff', '#fff0c0', '#b9d08c', '#ffd9a0', '#dfe0a0', '#ffc08a', '#c5cf8e']

/** Elm: a trunk that splits four times, with cards of leaves on the thin branches. */
function buildTree(seed) {
  const random = createRandom(seed)
  const mesher = createMesher()
  const tips = []
  const grow = (start, direction, length, radius, level) => {
    const points = [start]
    const heading = direction.clone()
    for (let i = 0; i < 3; i++) {
      heading
        .add(new Vector3(random.between(-0.16, 0.16), 0.07, random.between(-0.16, 0.16)))
        .normalize()
      points.push(points[i].clone().addScaledVector(heading, length / 3))
    }
    const radii = points.map((_, i) => radius * (1 - i * 0.13))
    mesher.world.pipe(
      'bark',
      points.map(point => point.toArray()),
      radii,
      '#6b6152',
      level < 2 ? 9 : 5
    )
    if (level >= 2) tips.push(...points.slice(1))
    if (level === 4) return
    const count = level === 0 ? 4 : 3
    const offset = random.between(0, 6)
    for (let i = 0; i < count; i++) {
      const angle = offset + (i / count) * Math.PI * 2
      const spread = level === 0 ? 0.55 : 0.75
      const next = heading
        .clone()
        .add(
          new Vector3(
            Math.cos(angle) * spread,
            random.between(-0.05, 0.25),
            Math.sin(angle) * spread
          )
        )
        .normalize()
      grow(points[3].clone(), next, length * random.between(0.62, 0.8), radii[3] * 0.72, level + 1)
    }
  }
  grow(new Vector3(0, -0.1, 0), new Vector3(0, 1, 0), 3.4, 0.19, 0)

  const center = new Vector3(0, 6.6, 0)
  const buffer = { position: [], normal: [], uv: [] }
  const euler = new Euler()
  for (const tip of tips) {
    for (let i = 0; i < 2; i++) {
      const size = random.between(0.42, 0.78)
      const middle = tip
        .clone()
        .add(
          new Vector3(
            random.between(-0.4, 0.4),
            random.between(-0.3, 0.4),
            random.between(-0.4, 0.4)
          )
        )
      euler.set(random.between(-0.9, 0.9), random.between(0, 6.3), random.between(-0.9, 0.9))
      // Light as on a round crown, not as on flat cards
      const normal = middle
        .clone()
        .sub(center)
        .normalize()
        .add(new Vector3(0, 0.45, 0))
        .normalize()
      const corner = (x, y) =>
        new Vector3(x * size, y * size, 0).applyEuler(euler).add(middle).toArray()
      const corners = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
      const uvs = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ]
      for (const k of [0, 1, 2, 0, 2, 3]) {
        buffer.position.push(...corners[k])
        buffer.normal.push(...normal.toArray())
        buffer.uv.push(...uvs[k])
      }
    }
  }
  const leaves = new BufferGeometry()
  leaves.setAttribute('position', new Float32BufferAttribute(buffer.position, 3))
  leaves.setAttribute('normal', new Float32BufferAttribute(buffer.normal, 3))
  leaves.setAttribute('uv', new Float32BufferAttribute(buffer.uv, 2))
  return { bark: mesher.build().bark, leaves }
}

/** Twigs with leaves on a transparent card. */
function createLeafTexture() {
  const random = createRandom(5)
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  context.translate(size / 2, size / 2)
  for (let i = 0; i < 105; i++) {
    const angle = random.between(0, Math.PI * 2)
    const radius = Math.sqrt(random.next()) * size * 0.42
    const length = random.between(17, 30)
    context.save()
    context.translate(Math.cos(angle) * radius, Math.sin(angle) * radius)
    context.rotate(random.between(0, Math.PI * 2))
    context.fillStyle = `hsl(${random.between(38, 64)}, ${random.between(
      52,
      74
    )}%, ${random.between(28, 48)}%)`
    context.beginPath()
    context.moveTo(-length, 0)
    context.quadraticCurveTo(0, -length * 0.62, length, 0)
    context.quadraticCurveTo(0, length * 0.62, -length, 0)
    context.fill()
    context.strokeStyle = 'rgba(120, 80, 30, 0.35)'
    context.beginPath()
    context.moveTo(-length, 0)
    context.lineTo(length, 0)
    context.stroke()
    context.restore()
  }
  const texture = new CanvasTexture(canvas)
  texture.encoding = sRGBEncoding
  texture.anisotropy = 4
  return texture
}

const addWind = shader => {
  shader.uniforms.uTime = shared.uTime
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTime;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float phase = instanceMatrix[3].x * 0.4 + position.y + position.x * 1.7;
      transformed += 0.05 * vec3(sin(uTime * 1.3 + phase), 0.6 * sin(uTime * 2.1 + phase * 1.3), cos(uTime * 1.1 + phase));`
    )
}

export function Trees({ places }) {
  const { bark } = useCityMaterials()
  const trees = useMemo(() => [buildTree(3), buildTree(41)], [])
  const [leaves, depth] = useMemo(() => {
    const map = createLeafTexture()
    const leaf = new MeshStandardMaterial({
      map,
      alphaTest: 0.45,
      side: DoubleSide,
      roughness: 0.8
    })
    const shadow = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map, alphaTest: 0.45 })
    // Light that shines through the leaves. Both sides of a card use the normal of the crown.
    leaf.onBeforeCompile = shader => {
      addWind(shader)
      shader.fragmentShader = shader.fragmentShader
        .replace(
          'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;',
          'float faceDirection = 1.0;'
        )
        .replace(
          '#include <emissivemap_fragment>',
          'totalEmissiveRadiance += diffuseColor.rgb * 0.2 * uSkyLight.rgb;'
        )
    }
    shadow.onBeforeCompile = addWind
    return [leaf, shadow]
  }, [])
  const groups = useMemo(
    () => trees.map((_, i) => places.filter((_, k) => k % trees.length === i)),
    [places]
  )
  return trees.map((tree, i) => (
    <group key={i}>
      <Instances places={groups[i]} geometry={tree.bark} material={bark} />
      <Instances
        places={groups[i]}
        geometry={tree.leaves}
        material={leaves}
        tints={TINTS}
        customDepthMaterial={depth}
      />
    </group>
  ))
}
