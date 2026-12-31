/**
 * All lamps of the city: the lanterns of the streets, the windows of the shops, the lamps on the walls and the lights of
 * the bikes, cars and trams. `CityLights` draws them into one picture that every material reads, so a thousand lamps cost
 * the same as one.
 *
 * A light is [x, y, z, color, reach, strength, options]. `reach` is the radius of its light on the ground in metres.
 * Options: `halo`, the size of the glow around it. `turn`, for a light that only shines in one direction, and `cone`, how
 * wide: 0 is half of a circle, 0.9 a small beam. `day`, the share of its strength at noon.
 */
const fixed = new Map()
/** Functions that call `add(light)` for each light that moves, in each frame. */
const moving = new Map()
/** Changes when the list of fixed lights is another one. */
export const lights = { version: 0, fixed, moving }

export const COLORS = {
  lantern: [1, 0.64, 0.28],
  shop: [1, 0.72, 0.42],
  spot: [1, 0.8, 0.56],
  wall: [1, 0.6, 0.28],
  tram: [1, 0.88, 0.7],
  head: [1, 0.93, 0.8],
  led: [0.86, 0.94, 1],
  red: [1, 0.045, 0.02]
}

/** Replaces the fixed lights of a part of the city. The answer takes them away. */
export function setLights(name, list) {
  fixed.set(name, list)
  lights.version++
  return () => {
    if (fixed.get(name) !== list) return
    fixed.delete(name)
    lights.version++
  }
}

export function setMovingLights(name, each) {
  moving.set(name, each)
  return () => moving.get(name) === each && moving.delete(name)
}

/** Numbers of one light in the buffers of `CityLights`. */
export const SIZE = 12
export function writeLight(array, i, [x, y, z, color, reach, strength, options = {}]) {
  const { halo = 0, turn, cone = 0, day = 0.12 } = options
  const at = i * SIZE
  array[at] = x
  array[at + 1] = y
  array[at + 2] = z
  array[at + 3] = halo
  for (let k = 0; k < 3; k++) array[at + 4 + k] = color[k] * strength
  array[at + 7] = reach
  // Without a direction this is 0, 0
  array[at + 8] = turn === undefined ? 0 : Math.sin(turn)
  array[at + 9] = turn === undefined ? 0 : Math.cos(turn)
  array[at + 10] = cone
  array[at + 11] = day
}
