// The part of bake-tulip.mjs that runs in the browser.
import { MeshoptSimplifier } from 'meshoptimizer'
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial
} from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'

/** Triangles of the petals and of the green parts, for the tulips on the street and for the ones in the crate. */
const SIZES = { near: [1300, 700], small: [130, 60] }

/** Points with the same place become one point with the mean of their colours. */
function weld(positions, colors) {
  const [keys, points, sums, counts, index] = [new Map(), [], [], [], []]
  for (let i = 0; i < positions.length; i += 3) {
    const place = [...positions.slice(i, i + 3)]
    const key = place.map(value => Math.round(value * 1e5)).join()
    if (!keys.has(key)) {
      keys.set(key, counts.length)
      points.push(...place)
      sums.push(0, 0, 0)
      counts.push(0)
    }
    const at = keys.get(key)
    for (let k = 0; k < 3; k++) sums[at * 3 + k] += colors[i + k]
    counts[at]++
    index.push(at)
  }
  return { points, colors: sums.map((sum, i) => sum / counts[Math.floor(i / 3)]), index }
}

/**
 * How much more red than green each point is. The petals are, the leaves are not. A few rounds of the mean with
 * the points around it take away single wrong points at the edges of the picture.
 */
function findRedness({ colors, index }) {
  let redness = Array.from({ length: colors.length / 3 }, (_, i) =>
    Math.sign(colors[i * 3] - colors[i * 3 + 1])
  )
  for (let round = 0; round < 6; round++) {
    const [sums, counts] = [[...redness], redness.map(() => 1)]
    for (let i = 0; i < index.length; i += 3)
      for (const [a, b] of [
        [0, 1],
        [1, 2],
        [2, 0]
      ]) {
        sums[index[i + a]] += redness[index[i + b]]
        counts[index[i + a]]++
      }
    redness = sums.map((sum, i) => sum / counts[i])
  }
  return redness
}

function build({ points, colors }, index, triangles, isPetal) {
  const [small] = MeshoptSimplifier.simplify(
    new Uint32Array(index),
    new Float32Array(points),
    3,
    Math.min(triangles * 3, index.length),
    1
  )
  const used = [...new Set(small)]
  const order = new Map(used.map((old, i) => [old, i]))
  const pick = list => used.flatMap(i => list.slice(i * 3, i * 3 + 3))
  let tint = pick(colors)
  if (isPetal) {
    // Only light and shade stay, so the game can give each tulip its own colour
    const light = tint.reduce((sum, value, i) => sum + (i % 3 ? 0 : value), 0) / used.length
    tint = tint.map((_, i) => tint[i - (i % 3)] / light / 1.25)
  }
  const geometry = new BufferGeometry().setIndex([...small].map(i => order.get(i)))
  geometry.setAttribute('position', new Float32BufferAttribute(pick(points), 3))
  geometry.setAttribute('color', new Float32BufferAttribute(tint, 3))
  geometry.computeVertexNormals()
  return geometry
}

window.bakeTulip = async url => {
  await MeshoptSimplifier.ready
  const scene = await new FBXLoader().loadAsync(url)
  scene.updateMatrixWorld(true)
  let mesh
  scene.traverse(node => {
    if (node.isMesh) mesh = node
  })
  const { map } = mesh.material
  while (!map.image?.naturalWidth) await new Promise(done => setTimeout(done, 50))
  const canvas = document.createElement('canvas')
  const size = (canvas.width = canvas.height = 512)
  const context = canvas.getContext('2d')
  context.drawImage(map.image, 0, 0, size, size)
  const pixels = context.getImageData(0, 0, size, size).data

  let geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
  geometry.applyMatrix4(mesh.matrixWorld)
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox
  // One metre high, and it stands on the ground
  geometry = geometry.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2)
  const scale = 1 / (max.y - min.y)
  geometry.scale(scale, scale, scale)
  const { position, uv } = geometry.attributes
  const colors = []
  const color = new Color()
  for (let i = 0; i < position.count; i++) {
    const wrap = value => Math.min(size - 1, Math.floor((value - Math.floor(value)) * size))
    const at = 4 * (wrap(1 - uv.getY(i)) * size + wrap(uv.getX(i)))
    color.setRGB(pixels[at] / 255, pixels[at + 1] / 255, pixels[at + 2] / 255)
    colors.push(...color.convertSRGBToLinear().toArray())
  }
  const welded = weld(position.array, colors)
  const redness = findRedness(welded)
  const isPetal = ([a, b, c]) => redness[a] + redness[b] + redness[c] > 0
  const report = []
  const triangles = Array.from({ length: welded.index.length / 3 }, (_, i) =>
    welded.index.slice(i * 3, i * 3 + 3)
  )
  const result = new Group()
  for (const [name, counts] of Object.entries(SIZES))
    for (const [k, part] of ['Petals', 'Green'].entries()) {
      const index = triangles.filter(corners => isPetal(corners) === (k === 0)).flat()
      const made = build(welded, index, counts[k], k === 0)
      const node = new Mesh(made, new MeshStandardMaterial({ vertexColors: true }))
      node.name = name + part
      result.add(node)
      report.push(`${node.name}: ${index.length / 3} -> ${made.index.count / 3} triangles`)
    }
  const glb = await new GLTFExporter().parseAsync(result, { binary: true })
  let text = ''
  for (const byte of new Uint8Array(glb)) text += String.fromCharCode(byte)
  return { data: btoa(text), report }
}
