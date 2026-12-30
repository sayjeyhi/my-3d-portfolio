/**
 * The real city around the ride, in metres. Only the flight from space shows it, and it is simple.
 * `scripts/bake-around.mjs` makes the file from open data.
 */

/** Metres of one step of a place in the file. */
export const AROUND_STEP = 0.5

/** Metres from the door of the office to the end of the town in the direction of a place. The fields begin there. */
export function townEnd(x, z) {
  const a = Math.atan2(x, z)
  return 1740 + 90 * Math.sin(3 * a + 1) + 70 * Math.sin(7 * a) + 45 * Math.sin(13 * a + 2)
}

/** The places [x, z] of a line, from the steps between them. */
function unpack(steps) {
  const points = []
  let [x, z] = [0, 0]
  for (let i = 0; i < steps.length; i += 2) {
    x += steps[i]
    z += steps[i + 1]
    points.push([x * AROUND_STEP, z * AROUND_STEP])
  }
  return points
}

/**
 * Reads the file. `water` and `parks` are lists of rings, where a ring in another one is a hole. `blocks` have a
 * height, an outside and the holes of their yards.
 */
export async function readAround(file) {
  const unpacked = new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))
  const data = await new Response(unpacked).json()
  return {
    water: data.water.map(rings => rings.map(unpack)),
    parks: data.parks.map(rings => rings.map(unpack)),
    streets: data.streets.map(([width, ...steps]) => ({ width, points: unpack(steps) })),
    rails: data.rails.map(unpack),
    blocks: data.blocks.map(([height, outside, ...holes]) => ({
      height,
      outside: unpack(outside),
      holes: holes.map(unpack)
    })),
    trees: unpack(data.trees)
  }
}
