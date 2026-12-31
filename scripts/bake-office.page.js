// Runs in the browser of bake-office.mjs
import { MeshoptSimplifier } from 'meshoptimizer'
import { Matrix3, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { writePack } from '../src/components/3D/city/pack.js'

/** Points of one picture on a side, and how many pictures the atlas has across and down. */
const TILE = 512
const [ACROSS, DOWN] = [3, 2]

/**
 * For each model the number of triangles of its meshes, in the order of the file, and the place of its materials in the
 * atlas. `alpha` is the picture that cuts out the leaves.
 */
const SOURCES = {
  chair: { file: 'mid_century_lounge_chair', triangles: [6000], tiles: [0] },
  cabinet: { file: 'modern_wooden_cabinet', triangles: [3600, 1700, 1700], tiles: [1] },
  plant: {
    file: 'potted_plant_02',
    triangles: [1300, 500, 8000],
    tiles: [2, 3],
    alpha: { 3: 'textures/leaves_alpha.jpg' }
  },
  aloe: { file: 'potted_plant_04', triangles: [2600, 500, 500, 800], tiles: [4] }
}

const loadPicture = async url => createImageBitmap(await (await fetch(url)).blob())

const canvasOf = (width, height) => {
  const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
  context.imageSmoothingQuality = 'high'
  return context
}

function pixelsOf(image) {
  const context = canvasOf(TILE, TILE)
  context.drawImage(image, 0, 0, TILE, TILE)
  return context.getImageData(0, 0, TILE, TILE)
}

/** One vertex for each different corner, and fewer triangles. */
function slim({ geometry, matrixWorld }, triangles) {
  const { position, normal, uv } = geometry.attributes
  const turn = new Matrix3().getNormalMatrix(matrixWorld)
  const [places, normals, uvs, indices, known] = [[], [], [], [], new Map()]
  const [p, n] = [new Vector3(), new Vector3()]
  const { index } = geometry
  for (let i = 0; i < (index ?? position).count; i++) {
    const vertex = index ? index.getX(i) : i
    p.fromBufferAttribute(position, vertex).applyMatrix4(matrixWorld)
    n.fromBufferAttribute(normal, vertex).applyMatrix3(turn).normalize()
    const values = [...p.toArray(), ...n.toArray(), uv.getX(vertex), uv.getY(vertex)]
    const key = values.map(value => Math.round(value * 2000)).join()
    if (!known.has(key)) {
      known.set(key, known.size)
      places.push(...values.slice(0, 3))
      normals.push(...values.slice(3, 6))
      uvs.push(...values.slice(6))
    }
    indices.push(known.get(key))
  }
  const [small, error] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(indices),
    new Float32Array(places),
    3,
    new Float32Array(normals),
    3,
    [0.4, 0.4, 0.4],
    null,
    Math.min(triangles * 3, indices.length),
    0.05
  )
  console.log('  triangles', indices.length / 3, '->', small.length / 3, 'error', error.toFixed(4))
  return { places, normals, uvs, indices: small }
}

async function bake({ file, triangles, tiles, alpha = {} }, colors, bumps) {
  const { scene, parser } = await new GLTFLoader().loadAsync(`/source/${file}/model.gltf`)
  scene.updateMatrixWorld(true)
  const meshes = []
  scene.traverse(object => object.isMesh && meshes.push(object))
  const materials = [...new Set(meshes.map(mesh => mesh.material))].sort(
    (a, b) => parser.associations.get(a).materials - parser.associations.get(b).materials
  )

  for (const [i, { map, normalMap, aoMap, roughnessMap }] of materials.entries()) {
    const [x, y] = [(tiles[i] % ACROSS) * TILE, Math.floor(tiles[i] / ACROSS) * TILE]
    const color = pixelsOf(map.image)
    // The first value of the picture of the roughness is the shade of the corners, when the file has all three in one
    const shade =
      (aoMap ?? /_arm/.test(roughnessMap?.name ?? '')) && pixelsOf((aoMap ?? roughnessMap).image)
    const cut = alpha[tiles[i]] && pixelsOf(await loadPicture(`/source/${file}/${alpha[tiles[i]]}`))
    for (let at = 0; at < color.data.length; at += 4) {
      if (shade)
        for (let k = 0; k < 3; k++) color.data[at + k] *= 0.35 + (0.65 * shade.data[at]) / 255
      if (cut) color.data[at + 3] = cut.data[at]
    }
    colors.putImageData(color, x, y)
    bumps.putImageData(pixelsOf(normalMap.image), x, y)
  }

  const all = { position: [], normal: [], uv: [], index: [] }
  for (const [i, mesh] of meshes.entries()) {
    const tile = tiles[materials.indexOf(mesh.material)]
    const { places, normals, uvs, indices } = slim(mesh, triangles[i])
    const used = new Map()
    const offset = all.position.length / 3
    for (const vertex of indices) {
      if (!used.has(vertex)) {
        used.set(vertex, used.size)
        all.position.push(...places.slice(vertex * 3, vertex * 3 + 3))
        all.normal.push(...normals.slice(vertex * 3, vertex * 3 + 3))
        // Inside of the picture, so the smaller copies do not mix with the next one
        const [u, v] = uvs.slice(vertex * 2, vertex * 2 + 2).map(value => {
          const inside = value >= -0.001 && value <= 1.001 ? value : value - Math.floor(value)
          return Math.min(0.998, Math.max(0.002, inside))
        })
        all.uv.push(((tile % ACROSS) + u) / ACROSS, (Math.floor(tile / ACROSS) + v) / DOWN)
      }
      all.index.push(offset + used.get(vertex))
    }
  }
  const size = [0, 1, 2].map(axis => {
    const list = all.position.filter((_, i) => i % 3 === axis)
    return [list.reduce((a, b) => Math.min(a, b)), list.reduce((a, b) => Math.max(a, b))]
  })
  console.log(
    file,
    all.position.length / 3,
    'corners',
    JSON.stringify(size.map(a => a.map(v => +v.toFixed(3))))
  )
  return all
}

const toBase64 = async blob =>
  new Promise(resolve => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.readAsDataURL(blob)
  })

window.bakeOffice = async () => {
  await MeshoptSimplifier.ready
  const [colors, bumps] = [0, 1].map(() => canvasOf(TILE * ACROSS, TILE * DOWN))
  bumps.fillStyle = '#8080ff'
  bumps.fillRect(0, 0, TILE * ACROSS, TILE * DOWN)
  const models = {}
  for (const [name, source] of Object.entries(SOURCES))
    models[name] = await bake(source, colors, bumps)
  const picture = ({ canvas }, quality) => canvas.convertToBlob({ type: 'image/webp', quality })
  return {
    'furniture.bin': await toBase64(new Blob([writePack(models)])),
    'furniture.webp': await toBase64(await picture(colors, 0.8)),
    'furniture_normal.webp': await toBase64(await picture(bumps, 0.78))
  }
}
