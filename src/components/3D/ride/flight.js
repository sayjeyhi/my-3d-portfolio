import { CatmullRomCurve3, Vector3 } from 'three'

/** Seconds of the zoom from space to Central Station, before the flight through the streets. */
export const ZOOM_SECONDS = 4.8
/**
 * The way of the camera after the zoom, as [x, height, z, second, metres in a second]: over the station, down the
 * Damrak, around the Dam, and through the alley to the window of the office. Points without a time are on the way.
 */
const STATIONS = [
  [780, 95, 146, 0, 62],
  [715, 67, 138],
  [650, 50, 126],
  [628, 44, 120.5],
  [585, 28, 109, 1.7, 150],
  [520, 14, 101],
  [434, 9.5, 95.5],
  [324, 9, 84.5],
  [211, 9, 75],
  [111, 9, 68, 4.9, 130],
  [30, 9, 62],
  [-21, 9, 57, 6.1, 52],
  [-41, 8.6, 42],
  [-44.5, 8.4, 20, 7.3, 27],
  [-35, 5.6, 5.4],
  [-20, 4, 3.9, 8.6, 19],
  [-8, 3, 4.6],
  [-2.2, 2.3, 3.9, 9.9, 7],
  [-0.9, 1.75, 1.2],
  [-0.86, 1.6, -0.6]
]
/** Second in which the camera stands still at the desk. */
const END = 12.2
export const DIVE_SECONDS = ZOOM_SECONDS + END
/** Progress of the zoom, 0 to 1, from the progress of the whole dive. */
export const zoomAt = dive => Math.min(1, (dive * DIVE_SECONDS) / ZOOM_SECONDS)
/** The camera looks this far ahead on its way, in metres. Close to the end it looks at the house. */
const LOOK = { near: 7, far: 45, part: 0.35 }
/** Pieces of the curve between two points, for its length. */
const PIECES = 40

/** The flight that ends at `desk`. */
export function createFlight(desk) {
  const points = [...STATIONS.map(([x, y, z]) => new Vector3(x, y, z)), desk]
  const curve = new CatmullRomCurve3(points, false, 'centripetal')
  curve.arcLengthDivisions = (points.length - 1) * PIECES
  const lengths = curve.getLengths()
  const length = lengths[lengths.length - 1]
  const keys = [
    ...STATIONS.map(([, , , second, speed], i) => ({ second, speed, at: lengths[i * PIECES] })),
    { second: END, speed: 0, at: length }
  ].filter(({ second }) => second !== undefined)

  /** Metres of the way after some seconds. The speed changes softly from key to key. */
  const metresAt = second => {
    if (second >= END) return length
    const i = keys.findIndex(key => key.second > second)
    const [a, b] = [keys[i - 1], keys[i]]
    const time = b.second - a.second
    const t = (second - a.second) / time
    return (
      a.at * (1 + 2 * t) * (1 - t) ** 2 +
      b.at * t * t * (3 - 2 * t) +
      time * (a.speed * t * (1 - t) ** 2 - b.speed * t * t * (1 - t))
    )
  }
  const pointAt = (metres, target) => curve.getPointAt(Math.min(1, metres / length), target)
  return {
    start: points[0],
    length,
    metresAt,
    pointAt,
    /** The point on the way that the camera looks at. */
    lookAt: (metres, target) => {
      const ahead = Math.min(LOOK.far, Math.max(LOOK.near, LOOK.part * (length - metres)))
      return pointAt(metres + ahead, target)
    }
  }
}
