import { BufferAttribute, BufferGeometry, FileLoader } from 'three'
import { useLoader } from '@react-three/fiber'

/** What a face of a car is. The number is in the fourth value of `look`, times 255. */
export const LOOKS = { part: 0, paint: 1, glass: 2, lamp: 3, red: 4, metal: 5 }

/**
 * How the numbers of the models are saved in a file of scripts/bake-street.mjs: [list, numbers for one corner, the
 * value of one step]. A place has steps of half a millimetre.
 */
const KINDS = {
  position: [Int16Array, 3, 1 / 2000],
  normal: [Int8Array, 3, 1 / 127],
  uv: [Uint16Array, 2, 1 / 65535],
  look: [Uint8Array, 4, 1 / 255],
  move: [Int16Array, 3, 1 / 2000],
  index: [Uint16Array, 1, 1]
}
const align = value => Math.ceil(value / 4) * 4

/** Many models as one file: the length of the text, a text with the places of the lists, and the lists. */
export function writePack(models, extra) {
  const [parts, lists] = [{}, []]
  let at = 0
  for (const [name, { groups, ...values }] of Object.entries(models)) {
    parts[name] = { groups, lists: {} }
    for (const [key, list] of Object.entries(values)) {
      const [List, , step] = KINDS[key]
      const saved = List.from(list, value => Math.round(value / step))
      parts[name].lists[key] = [at, saved.length]
      lists.push([at, saved])
      at = align(at + saved.byteLength)
    }
  }
  const text = new TextEncoder().encode(JSON.stringify({ ...extra, parts }))
  const start = align(4 + text.length)
  const buffer = new ArrayBuffer(start + at)
  new DataView(buffer).setUint32(0, text.length, true)
  new Uint8Array(buffer).set(text, 4)
  for (const [place, list] of lists)
    new Uint8Array(buffer).set(new Uint8Array(list.buffer), start + place)
  return buffer
}

/** Geometries by name, and the other values of the file. */
export function readPack(buffer) {
  const length = new DataView(buffer).getUint32(0, true)
  const { parts, ...extra } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, length))
  )
  const start = align(4 + length)
  const geometries = {}
  for (const [name, { groups, lists }] of Object.entries(parts)) {
    const geometry = new BufferGeometry()
    for (const [key, [at, count]] of Object.entries(lists)) {
      const [List, size, step] = KINDS[key]
      const list = new List(buffer, start + at, count)
      if (key === 'index') geometry.setIndex(new BufferAttribute(list, 1))
      else if (key === 'look') geometry.setAttribute(key, new BufferAttribute(list, size, true))
      else
        geometry.setAttribute(
          key,
          new BufferAttribute(
            Float32Array.from(list, value => value * step),
            size
          )
        )
    }
    groups?.reduce((from, count, i) => {
      geometry.addGroup(from, count, i)
      return from + count
    }, 0)
    geometries[name] = geometry
  }
  return { ...extra, geometries }
}

const packs = new Map()
/** Models of a file. The same file gives the same geometries. */
export function usePack(url) {
  const buffer = useLoader(FileLoader, url, loader => loader.setResponseType('arraybuffer'))
  if (!packs.has(url)) packs.set(url, readPack(buffer))
  return packs.get(url)
}
