// The part of bake-street.mjs that runs in the browser.
import { MeshoptSimplifier } from 'meshoptimizer'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { LOOKS, writePack } from '../src/components/3D/city/pack.js'

/** One picture for all cars. Places of the smaller pictures in it: [x, y, width, height] in pixels. */
const ATLAS = 1024
const TILES = {
  parts: [0, 0, 512, 512],
  lamps: [512, 0, 512, 512],
  hatch: [0, 512, 512, 512],
  tyre: [512, 512, 256, 256],
  smartLamps: [768, 512, 256, 256],
  vanWheel: [512, 768, 256, 256],
  vanParts: [768, 768, 256, 236]
}
/** A white place for the faces that have only a colour. */
const WHITE = [896 / ATLAS, 1014 / ATLAS]

/**
 * `turn` makes the front look to +z, `length` is in metres. `parts` says for each material what it is: a tile of the
 * atlas, or 'flat' for one colour on each face, and a function that finds the look of a face.
 */
const paint = { tile: 'flat', look: () => LOOKS.paint, color: [0.8, 0.8, 0.8] }
const glass = { tile: 'flat', look: () => LOOKS.glass, color: [1, 1, 1] }
const plain = tile => ({ tile, look: () => LOOKS.part })
const isRed = ([r, g, b]) => r > 0.05 && r > 2.2 * g && r > 2.2 * b
const lampsOf = tile => ({
  tile,
  look: (face, color) => (face.z > 0 ? LOOKS.lamp : isRed(color) ? LOOKS.red : LOOKS.part)
})
const between = (value, low, high) => value > low && value < high
const zhabotinsky = (length, extra) => ({
  turn: Math.PI / 2,
  length,
  parts: name => {
    if (/glass$/.test(name)) return glass
    if (/_body$/.test(name)) return paint
    if (/_bottom$/.test(name)) return plain('parts')
    if (/_headlights$/.test(name)) return lampsOf('lamps')
    if (/tier/.test(name)) return plain('tyre')
    return extra?.(name) ?? { tile: 'flat', look: () => LOOKS.part }
  }
})
const CARS = {
  hatch: {
    turn: Math.PI / 2,
    length: 3.95,
    parts: name => {
      if (name === 'GLASS') return glass
      if (name !== 'MODERNHATCH_body') return { tile: 'flat', look: () => LOOKS.part }
      return {
        tile: 'hatch',
        look: ({ u, v }, [r, g, b]) => {
          if (between(u, 0.18, 0.33) && v > 0.93) return LOOKS.lamp
          if (between(u, 0.02, 0.1) && between(v, 0.72, 0.84)) return LOOKS.red
          if (u > 0.77 && v < 0.21) return LOOKS.metal
          return Math.min(r, g, b) > 0.35 ? LOOKS.paint : LOOKS.part
        }
      }
    }
  },
  sedan: zhabotinsky(4.4),
  suv: zhabotinsky(4.2),
  smart: zhabotinsky(2.68, name => (/_lights$/.test(name) ? lampsOf('smartLamps') : null)),
  van: {
    turn: 0,
    length: 5.1,
    parts: name => {
      if (/^Vitre/.test(name)) return glass
      if (/^Carrosserie/.test(name)) return paint
      if (/^Phare/.test(name))
        return { tile: 'flat', look: face => (face.z > 0 ? LOOKS.lamp : LOOKS.red) }
      if (name === 'material') return plain('vanWheel')
      if (/^Autre/.test(name)) return plain('vanParts')
      return {
        tile: 'flat',
        look: (face, color) => (face.z < 0 && isRed(color) ? LOOKS.red : LOOKS.part)
      }
    }
  }
}
/** Triangles of a car close to the eye and far from it. */
const NEAR = 7000
const FAR = 1100

const toLinear = value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
const wrap = value => value - Math.floor(value)

function pixelsOf(image) {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [image.width, image.height]
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(image, 0, 0)
  const { data } = context.getImageData(0, 0, image.width, image.height)
  return (u, v) => {
    const [x, y] = [
      Math.floor(wrap(u) * image.width),
      Math.floor(Math.min(wrap(v), 0.9999) * image.height)
    ]
    const at = 4 * (y * image.width + x)
    return [0, 1, 2].map(k => toLinear(data[at + k] / 255))
  }
}

/** All triangles of a scene in the world: { points: [3 x Vector3], normals, uvs: [3 x [u, v]], material }. */
function facesOf(scene) {
  scene.updateMatrixWorld(true)
  const faces = []
  scene.traverse(node => {
    if (!node.isMesh) return
    const geometry = (
      node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone()
    ).applyMatrix4(node.matrixWorld)
    const { position, normal, uv } = geometry.attributes
    for (let i = 0; i < position.count; i += 3) {
      const corners = [i, i + 1, i + 2]
      faces.push({
        points: corners.map(k => new Vector3().fromBufferAttribute(position, k)),
        normals: corners.map(k => new Vector3().fromBufferAttribute(normal, k).normalize()),
        uvs: corners.map(k => (uv ? [uv.getX(k), uv.getY(k)] : [0, 0])),
        material: node.material
      })
    }
  })
  return faces
}

function boundsOf(faces) {
  const [min, max] = [new Vector3(9e9, 9e9, 9e9), new Vector3(-9e9, -9e9, -9e9)]
  for (const { points } of faces)
    for (const point of points) {
      min.min(point)
      max.max(point)
    }
  return { min, max }
}

const transform = (faces, matrix) => {
  for (const face of faces) {
    for (const point of face.points) point.applyMatrix4(matrix)
    for (const normal of face.normals) normal.transformDirection(matrix)
  }
}

/** Corners that are the same in all their values become one. `extra` gives more numbers for a corner. */
function index(faces, look) {
  const [keys, vertices, indices] = [new Map(), [], []]
  for (const face of faces) {
    const corners = [0, 1, 2].map(k => {
      const vertex = [
        ...face.points[k].toArray().map(value => Math.round(value * 2000) / 2000),
        ...face.normals[k].toArray().map(value => Math.round(value * 40) / 40),
        ...face.at[k].map(value => Math.round(value * 8192) / 8192),
        ...look(face, k)
      ]
      const key = vertex.join()
      if (!keys.has(key)) {
        keys.set(key, vertices.length)
        vertices.push(vertex)
      }
      return keys.get(key)
    })
    if (new Set(corners).size === 3) indices.push(...corners)
  }
  return { vertices, indices }
}

function simplify({ vertices, indices }, triangles, error) {
  const [small] = MeshoptSimplifier.simplify(
    new Uint32Array(indices),
    new Float32Array(vertices.flatMap(vertex => vertex.slice(0, 3))),
    3,
    Math.min(triangles * 3, indices.length),
    error,
    ['Prune']
  )
  return { vertices, indices: [...small] }
}

/** From far a car has one colour on each face and soft edges, so more corners become one. */
function roughen(faces) {
  const sums = new Map()
  const keyOf = point =>
    point
      .toArray()
      .map(value => Math.round(value * 50))
      .join()
  for (const { points, normals } of faces)
    points.forEach((point, k) => {
      const key = keyOf(point)
      if (!sums.has(key)) sums.set(key, new Vector3())
      sums.get(key).add(normals[k])
    })
  return faces.map(face => ({
    ...face,
    points: face.points.map(point =>
      new Vector3().fromArray(
        keyOf(point)
          .split(',')
          .map(value => value / 50)
      )
    ),
    normals: face.points.map(point => sums.get(keyOf(point)).clone().normalize()),
    color:
      face.code === LOOKS.paint
        ? [0.8, 0.8, 0.8]
        : face.seen.map(value => Math.round(value * 5) / 5),
    at: [WHITE, WHITE, WHITE]
  }))
}

/** Only the corners in use, as lists for the file. The colours are linear, and saved as a square root. */
function finish({ vertices, indices }, groups) {
  const used = [...new Set(indices)]
  const order = new Map(used.map((old, i) => [old, i]))
  const pick = (from, to) => used.flatMap(i => vertices[i].slice(from, to))
  return {
    position: pick(0, 3),
    normal: pick(3, 6),
    uv: pick(6, 8),
    look: pick(8, 12),
    index: indices.map(i => order.get(i)),
    groups
  }
}

async function bakeCar(name) {
  const { turn, length, parts } = CARS[name]
  const { scene } = await new GLTFLoader().loadAsync(`/source/${name}.glb`)
  const faces = facesOf(scene).filter(({ material }) => !/^Porte/.test(material.name))
  transform(faces, new Matrix4().makeRotationY(turn))
  const { min, max } = boundsOf(faces)
  const size = length / (max.z - min.z)
  transform(
    faces,
    new Matrix4()
      .makeScale(size, size, size)
      .multiply(new Matrix4().makeTranslation(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2))
  )
  const [samplers, images] = [new Map(), {}]
  for (const face of faces) {
    const { material, uvs } = face
    const part = parts(material.name)
    const image = material.map?.image
    if (image && !samplers.has(image)) samplers.set(image, pixelsOf(image))
    if (image && part.tile !== 'flat') images[part.tile] = image
    const [u, v] = [0, 1].map(k => (uvs[0][k] + uvs[1][k] + uvs[2][k]) / 3)
    const color = image ? samplers.get(image)(u, v) : material.color.toArray()
    const z = (face.points[0].z + face.points[1].z + face.points[2].z) / 3
    face.code = part.look({ u: wrap(u), v: wrap(v), z }, color)
    face.seen = color
    face.color = part.tile === 'flat' ? part.color ?? color : [1, 1, 1]
    const tile = TILES[part.tile]
    // A face can use a picture that repeats, so all its corners move by the same whole number
    const [du, dv] = [Math.floor(u), Math.floor(v)]
    const inside = value => Math.min(0.997, Math.max(0.003, value))
    face.at = uvs.map(([u, v]) =>
      tile
        ? [
            (tile[0] + inside(u - du) * tile[2]) / ATLAS,
            (tile[1] + inside(v - dv) * tile[3]) / ATLAS
          ]
        : WHITE
    )
  }
  const look = ({ color, code }) => [
    ...color.map(value => Math.round(Math.sqrt(value) * 16) / 16),
    code / 255
  ]
  const body = index(
    faces.filter(({ code }) => code !== LOOKS.glass),
    look
  )
  const panes = index(
    faces.filter(({ code }) => code === LOOKS.glass),
    look
  )
  const [near, far] = [simplify(body, NEAR, 0.02), simplify(index(roughen(faces), look), FAR, 0.2)]
  // The windows come after the body, so they can have their own material
  const base = near.vertices.length
  const nearAll = {
    vertices: [...near.vertices, ...panes.vertices],
    indices: [...near.indices, ...panes.indices.map(i => i + base)]
  }
  console.log(
    `${name}: ${faces.length} -> ${nearAll.indices.length / 3} and ${
      far.indices.length / 3
    } triangles, ${boundsOf(faces)
      .max.toArray()
      .map(value => value.toFixed(2))}`
  )
  const box = boundsOf(faces)
  const done = [finish(nearAll, [near.indices.length, panes.indices.length]), finish(far)]
  console.log(`  corners: ${done.map(({ position }) => position.length / 3)}`)
  return {
    images,
    size: { half: length / 2, width: box.max.x, height: box.max.y },
    near: done[0],
    far: done[1]
  }
}

const drawAtlas = (width, height, tiles, type = 'image/webp', quality = 0.86) => {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [width, height]
  const context = canvas.getContext('2d')
  context.imageSmoothingQuality = 'high'
  for (const [image, x, y, w, h] of tiles)
    if (image) context.drawImage(image, x, y, w, h)
    else {
      context.fillStyle = '#ffffff'
      context.fillRect(x, y, w, h)
    }
  return canvas.toDataURL(type, quality).split(',')[1]
}

/** The turn and the step that bring the points `from` as close as possible to `to` (Horn's method). */
function fit(from, to) {
  const mean = list =>
    list.reduce((sum, point) => sum.add(point), new Vector3()).divideScalar(list.length)
  const [a, b] = [mean(from), mean(to)]
  const s = Array.from({ length: 3 }, () => [0, 0, 0])
  from.forEach((point, i) => {
    const [p, q] = [point.clone().sub(a).toArray(), to[i].clone().sub(b).toArray()]
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) s[r][c] += p[r] * q[c]
  })
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = s
  const n = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, yy - xx - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, zz - xx - yy]
  ]
  const shift = n.flat().reduce((sum, value) => sum + Math.abs(value), 0)
  let q = [1, 0.1, 0.2, 0.3]
  for (let round = 0; round < 4000; round++) {
    q = n.map((row, i) => row.reduce((sum, value, k) => sum + value * q[k], shift * q[i]))
    const size = Math.hypot(...q)
    q = q.map(value => value / size)
  }
  const turn = new Quaternion(q[1], q[2], q[3], q[0])
  return new Matrix4().compose(
    b.clone().sub(a.clone().applyQuaternion(turn)),
    turn,
    new Vector3(1, 1, 1)
  )
}

/** Groups of faces that are close to each other: the single birds of the file, the biggest first. */
function split(faces, reach) {
  const groups = []
  for (const face of faces) {
    face.middle = face.points.reduce((sum, point) => sum.add(point), new Vector3()).divideScalar(3)
    const near = groups.filter(group =>
      group.some(({ middle }) => middle.distanceTo(face.middle) < reach)
    )
    if (!near.length) groups.push([face])
    else {
      near[0].push(face)
      for (const group of near.slice(1)) {
        near[0].push(...group)
        groups.splice(groups.indexOf(group), 1)
      }
    }
  }
  return groups.sort((a, b) => b.length - a.length)
}

const BIRD_TILES = {
  Material_12: [0, 0, 512, 512],
  Material_13: [0, 512, 512, 256],
  '14_-_Default': [512, 512, 256, 128]
}
const BIRD_ATLAS = [768, 768]

async function bakePigeon() {
  const { scene } = await new GLTFLoader().loadAsync('/source/pigeon.glb')
  const images = {}
  const faces = facesOf(scene).filter(({ material }) => {
    if (BIRD_TILES[material.name]) images[material.name] = material.map.image
    return BIRD_TILES[material.name]
  })
  const birds = split(faces, 6)
  const isBody = ({ material }) => material.name === 'Material_12'
  // The nine birds look in all directions. Two of them, one that stands and one that picks, look along the x axis.
  const isAlong = bird => {
    const { min, max } = boundsOf(bird)
    return max.z - min.z < 16
  }
  const flying = birds[0]
  const [pecking, standing] = birds
    .slice(4, 9)
    .filter(isAlong)
    .sort((a, b) => boundsOf(a).max.y - boundsOf(a).min.y - boundsOf(b).max.y + boundsOf(b).min.y)
  /** Corners of the body by their place in the picture. Left and right can share one. */
  const byPicture = bird => {
    const map = new Map()
    for (const { points, uvs } of bird.filter(isBody))
      uvs.forEach((uv, k) => {
        const key = uv.map(value => Math.round(value * 1500)).join()
        if (!map.has(key)) map.set(key, [])
        const list = map.get(key)
        if (!list.some(point => point.distanceTo(points[k]) < 1e-3)) list.push(points[k])
      })
    return map
  }
  const numbers = map => [...map].map(([key, list]) => [key.split(',').map(Number), list])
  const stand = numbers(byPicture(standing))
  /** Corners of the standing bird at a place in the picture. */
  const standAt = ([u, v]) => {
    const [far, list] = stand
      .map(([[a, b], list]) => [Math.hypot(a - u, b - v), list])
      .sort((a, b) => a[0] - b[0])[0]
    return far < 9 ? list : null
  }
  // The feet stay where they are when it picks
  const isFoot = ([u, v]) => u < 500 && v > 900
  const footOf = list =>
    boundsOf([{ points: list.filter(([at]) => isFoot(at)).flatMap(([, points]) => points) }])
  const [feet, others] = [footOf(stand), footOf(numbers(byPicture(pecking)))]
  const step = feet.min.clone().add(feet.max).sub(others.min).sub(others.max).multiplyScalar(0.5)
  transform(pecking, new Matrix4().makeTranslation(step.x, step.y, step.z))
  // The back keeps its place when it flies
  const [from, to] = [[], []]
  for (const [at, list] of numbers(byPicture(flying))) {
    const other = standAt(at)
    if (isFoot(at) || at[0] > 950 || list.length !== 1 || other?.length !== 1) continue
    from.push(list[0])
    to.push(other[0])
  }
  const back = fit(from, to)
  transform(flying, back)
  console.log(
    `pigeon: ${from.length} pairs, distances ${from
      .map((point, i) => point.distanceTo(to[i]).toFixed(1))
      .slice(0, 30)}`
  )

  // From the file to metres: the head looks to +z, and the feet are on the ground
  const { min, max } = boundsOf(standing)
  const size = 0.34 / (max.x - min.x)
  const place = new Matrix4()
    .makeScale(size, size, size)
    .multiply(new Matrix4().makeRotationY(-Math.PI / 2))
    .multiply(new Matrix4().makeTranslation(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2))
  for (const bird of [standing, pecking, flying]) transform(bird, place)

  const downAll = numbers(byPicture(pecking))
  for (const bird of [standing, flying])
    for (const face of bird) {
      const tile = BIRD_TILES[face.material.name]
      face.at = face.uvs.map(([u, v]) => [
        (tile[0] + wrap(u) * tile[2]) / BIRD_ATLAS[0],
        (tile[1] + wrap(v) * tile[3]) / BIRD_ATLAS[1]
      ])
      face.isWing = face.material.name === 'Material_13'
    }
  /** Where a corner of the standing bird goes when it picks. */
  const peckAt = ({ points, uvs }, k) => {
    const [u, v] = uvs[k].map(value => Math.round(value * 1500))
    const near = downAll
      .map(([[a, b], list]) => [Math.hypot(a - u, b - v), list])
      .sort((a, b) => a[0] - b[0])[0]
    if (near[0] > 12) return [0, 0, 0]
    const side = Math.sign(points[k].x)
    const best = near[1].reduce((a, b) =>
      Math.abs(a.x - points[k].x) + (Math.sign(a.x) === side ? 0 : 1) <=
      Math.abs(b.x - points[k].x) + (Math.sign(b.x) === side ? 0 : 1)
        ? a
        : b
    )
    return best.clone().sub(points[k]).toArray()
  }
  const still = index(standing, (face, k) =>
    peckAt(face, k).map(value => Math.round(value * 2000) / 2000)
  )
  const air = index(flying, face => [face.isWing ? 1 : 0, 0, 0, 0])
  const finishBird = ({ vertices, indices }) => ({
    position: vertices.flatMap(vertex => vertex.slice(0, 3)),
    normal: vertices.flatMap(vertex => vertex.slice(3, 6)),
    uv: vertices.flatMap(vertex => vertex.slice(6, 8)),
    move: vertices.flatMap(vertex => vertex.slice(8, 11)),
    index: indices
  })
  const boxes = [standing, pecking, flying].map(bird => {
    const box = boundsOf(bird)
    return [box.min, box.max].map(point => point.toArray().map(value => +value.toFixed(3)))
  })
  console.log(`pigeon: ${JSON.stringify(boxes)}`)
  return {
    pack: { stand: finishBird(still), fly: finishBird(air) },
    picture: drawAtlas(
      ...BIRD_ATLAS,
      Object.entries(BIRD_TILES).map(([name, tile]) => [images[name], ...tile])
    )
  }
}

const toText = buffer => {
  let text = ''
  for (const byte of new Uint8Array(buffer)) text += String.fromCharCode(byte)
  return btoa(text)
}

window.bakeStreet = async () => {
  await MeshoptSimplifier.ready
  const cars = {}
  const images = {}
  const sizes = {}
  for (const name of Object.keys(CARS)) {
    const car = await bakeCar(name)
    Object.assign(images, car.images)
    sizes[name] = car.size
    cars[`${name}Near`] = car.near
    cars[`${name}Far`] = car.far
  }
  const pigeon = await bakePigeon()
  return {
    'cars.bin': toText(writePack(cars, { sizes })),
    'cars.webp': drawAtlas(ATLAS, ATLAS, [
      ...Object.entries(TILES).map(([name, tile]) => [images[name], ...tile]),
      [null, 768, 1006, 256, 18]
    ]),
    'pigeon.bin': toText(writePack(pigeon.pack, {})),
    'pigeon.webp': pigeon.picture
  }
}
