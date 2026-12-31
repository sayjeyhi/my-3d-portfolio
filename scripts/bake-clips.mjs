/**
 * Writes the animations of the avatar into one small file: `node scripts/bake-clips.mjs <folder with the FBX files>`.
 * The page then needs no FBX loader. Keys that a straight line between their neighbours can replace are left out.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'

/** Name of the clip, its file, and the seconds of the file that it uses. Without them it is the whole file. */
const CLIPS = {
  Typing: ['typing.fbx'],
  Running: ['running.fbx'],
  // The end of this file is a calm person who stands. `Idle.fbx` stands like a boxer, with bent knees and wide arms
  Idle: ['Thoughtful Head Shake.fbx', 2.8, 4.5]
}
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

/** The keys between two times, moved to the start. */
function cut({ times, values }, size, from, to) {
  const kept = [...times.keys()].filter(key => times[key] >= from && times[key] <= to)
  return {
    times: kept.map(key => times[key] - times[kept[0]]),
    values: kept.flatMap(key => Array.from(values.slice(key * size, (key + 1) * size)))
  }
}

const clips = Object.entries(CLIPS).map(([name, [file, from = 0, to = Infinity]]) => {
  const { buffer, byteOffset, byteLength } = readFileSync(join(folder, file))
  const data = buffer.slice(byteOffset, byteOffset + byteLength)
  const [clip] = new FBXLoader().parse(data, '').animations
  const tracks = clip.tracks
    .filter(track => !/^Armature|scale$/.test(track.name))
    .map(track => {
      const size = track.getValueSize()
      const { times, values } = cut(track, size, from, to)
      const kept = thin({ times, values }, size, ALLOWED[track.name.split('.').pop()])
      return {
        name: track.name,
        type: track.ValueTypeName,
        times: kept.map(key => round(times[key])),
        values: kept.flatMap(key => values.slice(key * size, (key + 1) * size).map(round))
      }
    })
  return { name, duration: Math.min(clip.duration, to) - from, tracks }
})
writeFileSync('public/animations/avatar.json', JSON.stringify(clips))
