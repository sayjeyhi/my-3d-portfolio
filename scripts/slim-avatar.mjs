// Keeps the mouth and eye shapes of a Ready Player Me avatar and drops the other morph targets, which are most of
// its size. It also stores the PNG pictures as lossless WebP: the same pixels in less than half of the size.
// It needs `cwebp` (brew install webp). Run: node scripts/slim-avatar.mjs in.glb out.glb
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const KEEP = new Set([
  'mouthOpen',
  'mouthSmile',
  'jawOpen',
  'mouthFunnel',
  'mouthPucker',
  'eyeBlinkLeft',
  'eyeBlinkRight',
  ...['PP', 'FF', 'aa', 'E', 'I', 'O', 'U'].map(name => `viseme_${name}`)
])

const [input, output] = process.argv.slice(2)
const file = readFileSync(input)
const jsonLength = file.readUInt32LE(12)
const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString())
const bin = file.subarray(20 + jsonLength + 8)

for (const mesh of json.meshes) {
  const names = mesh.extras?.targetNames
  if (!names) continue
  const keep = names.map((name, i) => [name, i]).filter(([name]) => KEEP.has(name))
  for (const primitive of mesh.primitives)
    if (primitive.targets) primitive.targets = keep.map(([, i]) => primitive.targets[i])
  mesh.extras.targetNames = keep.map(([name]) => name)
  if (mesh.weights) mesh.weights = keep.map(([, i]) => mesh.weights[i])
}

// Copies only the parts of the binary that an accessor or an image still uses
const usedAccessors = new Set()
for (const mesh of json.meshes)
  for (const primitive of mesh.primitives) {
    for (const index of Object.values(primitive.attributes)) usedAccessors.add(index)
    if (primitive.indices !== undefined) usedAccessors.add(primitive.indices)
    for (const target of primitive.targets ?? [])
      for (const index of Object.values(target)) usedAccessors.add(index)
  }
for (const skin of json.skins ?? []) usedAccessors.add(skin.inverseBindMatrices)
for (const animation of json.animations ?? [])
  for (const { input, output } of animation.samplers)
    [input, output].forEach(i => usedAccessors.add(i))

const accessorMap = new Map()
const views = []
const chunks = []
let offset = 0
const addView = view => {
  const start = view.byteOffset ?? 0
  const data = bin.subarray(start, start + view.byteLength)
  const { byteOffset, ...rest } = view
  views.push({ ...rest, byteOffset: offset })
  chunks.push(data, Buffer.alloc((4 - (data.length % 4)) % 4))
  offset += data.length + ((4 - (data.length % 4)) % 4)
  return views.length - 1
}
const viewMap = new Map()
const viewOf = index => {
  if (!viewMap.has(index)) viewMap.set(index, addView(json.bufferViews[index]))
  return viewMap.get(index)
}
const accessors = []
for (const index of [...usedAccessors].sort((a, b) => a - b)) {
  const accessor = { ...json.accessors[index] }
  if (accessor.bufferView !== undefined) accessor.bufferView = viewOf(accessor.bufferView)
  accessorMap.set(index, accessors.push(accessor) - 1)
}
for (const image of json.images ?? []) {
  image.bufferView = viewOf(image.bufferView)
  if (image.mimeType !== 'image/png') continue
  // Each view has its data and its padding in `chunks`
  const at = image.bufferView * 2
  chunks[at] = execFileSync(
    'cwebp',
    ['-quiet', '-lossless', '-exact', '-z', '9', '-o', '-', '--', '-'],
    { input: chunks[at], maxBuffer: 2 ** 26 }
  )
  image.mimeType = 'image/webp'
}
for (const texture of json.textures ?? []) {
  if (json.images[texture.source]?.mimeType !== 'image/webp') continue
  texture.extensions = { ...texture.extensions, EXT_texture_webp: { source: texture.source } }
  delete texture.source
  for (const list of ['extensionsUsed', 'extensionsRequired'])
    json[list] = [...new Set([...(json[list] ?? []), 'EXT_texture_webp'])]
}
// The pictures have another length now, so all views get their places again
offset = 0
views.forEach((view, i) => {
  const data = chunks[i * 2]
  chunks[i * 2 + 1] = Buffer.alloc((4 - (data.length % 4)) % 4)
  Object.assign(view, { byteOffset: offset, byteLength: data.length })
  offset += data.length + chunks[i * 2 + 1].length
})
const remap = object => {
  for (const key of Object.keys(object)) object[key] = accessorMap.get(object[key])
}
for (const mesh of json.meshes)
  for (const primitive of mesh.primitives) {
    remap(primitive.attributes)
    if (primitive.indices !== undefined) primitive.indices = accessorMap.get(primitive.indices)
    for (const target of primitive.targets ?? []) remap(target)
  }
for (const skin of json.skins ?? [])
  skin.inverseBindMatrices = accessorMap.get(skin.inverseBindMatrices)
for (const animation of json.animations ?? [])
  for (const sampler of animation.samplers) {
    sampler.input = accessorMap.get(sampler.input)
    sampler.output = accessorMap.get(sampler.output)
  }
json.accessors = accessors
json.bufferViews = views
json.buffers = [{ byteLength: offset }]

const pad = (buffer, byte) =>
  Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4, byte)])
const jsonChunk = pad(Buffer.from(JSON.stringify(json)), 0x20)
const binChunk = pad(Buffer.concat(chunks), 0)
const header = Buffer.alloc(12)
header.write('glTF', 0)
header.writeUInt32LE(2, 4)
header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8)
const chunkHeader = (length, type) => {
  const buffer = Buffer.alloc(8)
  buffer.writeUInt32LE(length, 0)
  buffer.write(type, 4, 'latin1')
  return buffer
}
writeFileSync(
  output,
  Buffer.concat([
    header,
    chunkHeader(jsonChunk.length, 'JSON'),
    jsonChunk,
    chunkHeader(binChunk.length, 'BIN\0'),
    binChunk
  ])
)
console.log(
  output,
  header.readUInt32LE(8),
  'bytes',
  json.meshes[0].extras?.targetNames?.length,
  'shapes'
)
