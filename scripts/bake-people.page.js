// The part of bake-people.mjs that runs in the browser
import { MeshoptSimplifier } from 'meshoptimizer'
import { AnimationMixer, Quaternion, Vector3 } from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { TGALoader } from 'three/examples/jsm/loaders/TGALoader.js'

/** Bones that stay, parents first. All other bones move with the nearest of these. */
const BONES = [
  'Pelvis',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'MJaw',
  ...['L', 'R'].flatMap(side =>
    [
      'Clavicle',
      'UpperArm',
      'Forearm',
      'Hand',
      'Finger0',
      'Finger01',
      'Finger2',
      'Finger21',
      'Thigh',
      'Calf',
      'Foot',
      'Toe0'
    ].map(name => `${side}_${name}`)
  )
]
/** Clips: [name, file, first second, seconds, frames]. No seconds means the whole loop. */
const CLIPS = {
  m: [
    ['walk', 'm_walk_neutral_01', 0, 0, 24],
    ['stroll', 'm_walk_stroll_01', 0, 0, 24],
    ['run', 'm_run_neutral_01', 0, 0, 20],
    ['talk', 'm_gestic_talk_neutral_04', 1, 8, 96],
    ['tell', 'm_gestic_talk_neutral_05', 1, 7, 84],
    ['listen', 'm_idle_neutral_09', 0, 5, 50],
    ['phone', 'm_cell_phone_talk_02', 3, 5, 50],
    ['sit', 'm_sit_chair_breathe_01', 1, 5, 40]
  ],
  f: [
    ['walk', 'f_walk_neutral_01', 0, 0, 24],
    ['stroll', 'f_walk_stroll_01', 0, 0, 24],
    ['run', 'f_run_neutral_01', 0, 0, 20],
    ['talk', 'f_gestic_talk_neutral_04', 1, 8, 96],
    ['tell', 'f_gestic_talk_neutral_05', 1, 7, 84],
    ['listen', 'f_idle_neutral_01', 0, 5, 50],
    ['phone', 'f_cell_phone_talk_02', 3, 5, 50],
    ['sit', 'f_sit_chair_breathe_01', 1, 5, 40]
  ]
}
const CENTIMETRE = 0.01
/** Metres that the largest 16-bit number stands for. */
const RANGE = 2.2

const load = (Loader, file) =>
  new Promise((done, fail) => new Loader().load(`/source/${file}`, done, undefined, fail))
const short = name => name.replace(/^Bip01_/, '')

/** The bone that stays and that carries this one. */
function keeper(bone) {
  const name = short(bone.name)
  const finger = /^([LR])_Finger(\d)(\d?)$/.exec(name)
  if (finger) {
    const [, side, first, second] = finger
    return `${side}_Finger${first === '0' ? '0' : '2'}${second ? '1' : ''}`
  }
  return BONES.includes(name) ? name : bone.parent?.isBone ? keeper(bone.parent) : 'Pelvis'
}
/** Number of the parent. The pelvis is the root: the bone above it only carries the way of the walk. */
const parentOf = bone => (short(bone.name) === 'Pelvis' ? -1 : BONES.indexOf(keeper(bone.parent)))

/** One file: the length of the description, the description, and the arrays one after the other. */
function pack(description, arrays) {
  const parts = Object.entries(arrays)
  let offset = 0
  description.arrays = Object.fromEntries(
    parts.map(([name, array]) => {
      const entry = [array.constructor.name, offset, array.length]
      offset += Math.ceil(array.byteLength / 4) * 4
      return [name, entry]
    })
  )
  let text = JSON.stringify(description)
  text += ' '.repeat((4 - (text.length % 4)) % 4)
  const bytes = new Uint8Array(4 + text.length + offset)
  new DataView(bytes.buffer).setUint32(0, text.length, true)
  bytes.set(new TextEncoder().encode(text), 4)
  for (const [name, array] of parts)
    bytes.set(
      new Uint8Array(array.buffer, array.byteOffset, array.byteLength),
      4 + text.length + description.arrays[name][1]
    )
  return toText(new Blob([bytes]))
}
const toText = blob =>
  new Promise(done => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result.split(',')[1])
    reader.readAsDataURL(blob)
  })
const round = value => Math.round(value * 1e5) / 1e5

/** Turns of all bones against their parents for each frame, and the way that one loop walks. */
async function clips(sex) {
  const all = []
  const description = { range: RANGE, clips: {} }
  let start = 0
  for (const [name, file, from, seconds, frames] of CLIPS[sex]) {
    const scene = await load(FBXLoader, `${file}.max.fbx`)
    const [clip] = scene.animations
    const mixer = new AnimationMixer(scene)
    mixer.clipAction(clip).play()
    const bones = BONES.map(bone => scene.getObjectByName(`Bip01_${bone}`))
    const length = seconds || clip.duration
    const read = time => {
      mixer.setTime(Math.min(time, clip.duration - 1e-4))
      scene.updateMatrixWorld(true)
      const turns = bones.map(bone => bone.getWorldQuaternion(new Quaternion()))
      return {
        place: bones[0].getWorldPosition(new Vector3()).multiplyScalar(CENTIMETRE),
        turns: bones.map((bone, i) => {
          const parent = parentOf(bone)
          return parent < 0 ? turns[i] : turns[parent].clone().invert().multiply(turns[i])
        })
      }
    }
    const [first, last] = [read(from), read(from + length)]
    const stride = seconds ? 0 : last.place.z - first.place.z
    for (let i = 0; i < frames; i++) {
      const part = i / frames
      const { place, turns } = read(from + length * part)
      if (seconds && part > 0.85) {
        // The end goes over into the time before the start, so the loop has no jump
        const mix = (part - 0.85) / 0.15
        const before = read(from - (1 - part) * length)
        const weight = mix * mix * (3 - 2 * mix)
        place.lerp(before.place, weight)
        turns.forEach((turn, k) => turn.slerp(before.turns[k], weight))
      }
      place.z -= first.place.z + stride * part
      place.x -= first.place.x
      all.push(...place.toArray().map(value => (value / RANGE) * 32767), 0)
      for (const turn of turns) all.push(...turn.toArray().map(value => value * 32767))
    }
    description.clips[name] = { start, frames, seconds: round(length), stride: round(stride) }
    start += frames
  }
  return {
    [`clips-${sex}.bin`]: await pack(description, { frames: Int16Array.from(all, Math.round) })
  }
}

const [WIDTH, HEIGHT, SMALL] = [1536, 1024, 512]
/** Places in the picture: [x, y, size]. */
const TILES = { body: [0, 0, HEIGHT], head: [HEIGHT, 0, SMALL], opacity: [HEIGHT, SMALL, SMALL] }
const tileOf = material => Object.keys(TILES).find(tile => material.name.includes(tile))

/** One picture with the skin and the clothes (`color`), or with their folds and pores (`normal`), in a smaller size. */
async function picture(files, kind, scale, quality) {
  const canvas = new OffscreenCanvas(WIDTH * scale, HEIGHT * scale)
  const context = canvas.getContext('2d')
  if (kind === 'normal') {
    // Flat, for the parts without a file
    context.fillStyle = 'rgb(128, 128, 255)'
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.scale(scale, scale)
  for (const [tile, [x, y, size]] of Object.entries(TILES)) {
    const file = files.find(name => name.endsWith(`${tile}_${kind}.tga`))
    if (!file) continue
    const { image } = await load(TGALoader, file)
    const { width, height } = image
    const data = new ImageData(new Uint8ClampedArray(image.data), width, height)
    const bitmap = await createImageBitmap(data, {
      premultiplyAlpha: 'none',
      resizeWidth: size * scale,
      resizeHeight: size * scale,
      resizeQuality: 'high'
    })
    context.drawImage(bitmap, x, y, size, size)
  }
  return canvas.convertToBlob({ type: 'image/webp', quality })
}

async function avatar(name, files) {
  await MeshoptSimplifier.ready
  const scene = await load(FBXLoader, `${name}__${name}.fbx`)
  scene.updateMatrixWorld(true)
  let mesh
  scene.traverse(object => {
    if (object.isSkinnedMesh) mesh = object
  })
  const { geometry, skeleton } = mesh
  const { position, normal, uv, skinIndex, skinWeight } = geometry.attributes
  const materials = [].concat(mesh.material)
  const carrier = skeleton.bones.map(bone => BONES.indexOf(keeper(bone)))

  // One vertex for all corners that are the same
  const known = new Map()
  const vertices = []
  const index = []
  const point = new Vector3()
  // The model has z as its up axis, the bones have y
  const toWorld = mesh.bindMatrix
  for (const { start, count, materialIndex } of geometry.groups) {
    const [x, y, size] = TILES[tileOf(materials[materialIndex])]
    for (let i = start; i < start + count; i++) {
      const place = point.fromBufferAttribute(position, i).applyMatrix4(toWorld).toArray()
      const out = point.fromBufferAttribute(normal, i).transformDirection(toWorld).toArray()
      const wrap = value => (value < 0 || value > 1 ? value - Math.floor(value) : value)
      const [s, t] = [wrap(uv.getX(i)), wrap(uv.getY(i))]
      const weights = new Map()
      for (const get of ['getX', 'getY', 'getZ', 'getW']) {
        const bone = carrier[skinIndex[get](i)]
        weights.set(bone, (weights.get(bone) ?? 0) + skinWeight[get](i))
      }
      const main = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 3)
      while (main.length < 3) main.push([0, 0])
      const sum = main.reduce((total, [, weight]) => total + weight, 0)
      const shares = main.map(([, weight]) => Math.round((weight / sum) * 255))
      shares[0] += 255 - shares[0] - shares[1] - shares[2]
      const vertex = [
        ...place.map(value => Math.round(((value * CENTIMETRE) / RANGE) * 32767)),
        ...out.map(value => Math.round(value * 127)),
        Math.round(((x + s * size) / WIDTH) * 65535),
        // The picture has its first row at the top
        Math.round(((y + (1 - t) * size) / HEIGHT) * 65535),
        ...main.map(([bone]) => bone),
        ...shares
      ]
      const key = vertex.join()
      if (!known.has(key)) {
        known.set(key, vertices.length)
        vertices.push(vertex)
      }
      index.push(known.get(key))
    }
  }
  const floats = Float32Array.from(vertices.flatMap(vertex => vertex.slice(0, 3)))
  // A model for people who are close, and two simpler ones for people who are further away
  const levels = [5200, 1900, 650].map(
    triangles =>
      MeshoptSimplifier.simplify(Uint32Array.from(index), floats, 3, triangles * 3, 0.2, [])[0]
  )
  // Only the vertices that a model uses
  const used = [...new Set(levels.flatMap(level => [...level]))]
  const order = new Map(used.map((vertex, i) => [vertex, i]))
  const pick = (from, to, Type, extra = []) =>
    Type.from(used.flatMap(vertex => [...vertices[vertex].slice(from, to), ...extra]))
  // The place of each bone against its parent, and its turn in the pose of the model
  const bones = BONES.map(name => skeleton.bones.findIndex(bone => short(bone.name) === name))
  const world = bones.map(i => {
    const [place, turn] = [new Vector3(), new Quaternion()]
    skeleton.boneInverses[i].clone().invert().decompose(place, turn, new Vector3())
    return { place: place.multiplyScalar(CENTIMETRE), turn }
  })
  const description = {
    range: RANGE,
    bones: BONES,
    parents: bones.map(i => parentOf(skeleton.bones[i])),
    places: world.map(({ place }) => place.toArray().map(round)),
    turns: world.map(({ turn }) => turn.toArray().map(round))
  }
  const arrays = {
    position: pick(0, 3, Int16Array, [0]),
    normal: pick(3, 6, Int8Array, [0]),
    uv: pick(6, 8, Uint16Array),
    skinIndex: pick(8, 11, Uint8Array, [0]),
    skinWeight: pick(11, 14, Uint8Array, [0])
  }
  levels.forEach(
    (level, i) => (arrays[`index${i}`] = Uint16Array.from(level, vertex => order.get(vertex)))
  )
  const file = name.toLowerCase().replace('_adult_', '-')
  return {
    [`${file}.bin`]: await pack(description, arrays),
    [`${file}.webp`]: await toText(await picture(files, 'color', 1, 0.6)),
    [`${file}-normal.webp`]: await toText(await picture(files, 'normal', 2 / 3, 0.7))
  }
}

window.bake = { clips, avatar }
