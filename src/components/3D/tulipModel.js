import { Color, Float32BufferAttribute } from 'three'
import { mergeBufferGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { preloadModel, useModel } from './useModel'

const URL = '/models/tulip.glb'

/** The parts of the tulip, from `scripts/bake-tulip.mjs`. It is one metre high and stands on the ground. */
export const useTulipModel = () => useModel(URL).nodes
preloadModel(URL)

/** One tulip with petals of a colour. `size` is 'near' or 'small', the small one has few triangles. */
export function paintTulip(nodes, size, color) {
  const petals = nodes[`${size}Petals`].geometry.clone()
  const shades = petals.attributes.color
  const tint = new Color(color)
  const colors = Array.from({ length: shades.count }, (_, i) => [
    tint.r * shades.getX(i),
    tint.g * shades.getY(i),
    tint.b * shades.getZ(i)
  ]).flat()
  petals.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return mergeBufferGeometries([petals, nodes[`${size}Green`].geometry])
}
