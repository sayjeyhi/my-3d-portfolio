/**
 * Writes the animations of the avatar into one small file: `node scripts/bake-clips.mjs <folder with the FBX files>`.
 * The page then needs no FBX loader. Keys that a straight line between their neighbours can replace are left out.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'

const CLIPS = { Typing: 'typing.fbx', Running: 'running.fbx', Idle: 'Idle.fbx' }
const ALLOWED = { quaternion: 0.0012, position: 0.002 }
const [folder] = process.argv.slice(2)
globalThis.window ??= globalThis

const round = value => Math.round(value * 1e4) / 1e4

/** Longest steps between keys that keep all keys between them close to the original. */
function thin({ times, values }, size, allowed) {
  const kept = [0]
  let start = 0
  while (start < times.length - 1) {
    let end = start + 1
    const fits = next => {
      for (let key = start + 1; key < next; key++) {
        const t = (times[key] - times[start]) / (times[next] - times[start])
        for (let i = 0; i < size; i++) {
          const line = values[start * size + i] * (1 - t) + values[next * size + i] * t
          if (Math.abs(line - values[key * size + i]) > allowed) return false
        }
      }
      return true
    }
    while (end + 1 < times.length && fits(end + 1)) end++
    kept.push(end)
    start = end
  }
  return kept
}

const clips = Object.entries(CLIPS).map(([name, file]) => {
  const { buffer, byteOffset, byteLength } = readFileSync(join(folder, file))
  const data = buffer.slice(byteOffset, byteOffset + byteLength)
  const [clip] = new FBXLoader().parse(data, '').animations
  const tracks = clip.tracks
    .filter(track => !/^Armature|scale$/.test(track.name))
    .map(track => {
      const size = track.getValueSize()
      const kept = thin(track, size, ALLOWED[track.name.split('.').pop()])
      return {
        name: track.name,
        type: track.ValueTypeName,
        times: kept.map(key => round(track.times[key])),
        values: kept.flatMap(key =>
          Array.from(track.values.slice(key * size, (key + 1) * size), round)
        )
      }
    })
  return { name, duration: clip.duration, tracks }
})
writeFileSync('public/animations/avatar.json', JSON.stringify(clips))
