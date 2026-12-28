/**
 * The walk from the desk to the bike. Each row is [progress, ...values]. The space is the street plan:
 * the front wall of the house is z = 0, the quay is on the +z side.
 */
const TRACKS = {
  position: [
    [0, -1.755, 0.12, -3.3],
    [0.09, -1.755, 0.12, -3.3],
    [0.18, -1.2, 0.12, -2.75],
    [0.36, 0.55, 0.12, -1.65],
    [0.45, 1.12, 0.12, -0.9],
    [0.54, 1.12, 0.12, -0.92],
    [0.63, 1.2, 0.12, -1.42],
    [0.72, 1.5, 0.12, -0.55],
    [0.78, 1.52, 0.02, 0.45],
    [0.9, 2.3, 0, 3.3],
    [0.96, 2.66, 0, 4.05],
    [1, 2.7, 0, 4.4]
  ],
  turn: [
    [0, 2.868],
    [0.09, 2.868],
    [0.19, 1.5],
    [0.32, 0.9],
    [0.44, 0.34],
    [0.56, 0.32],
    [0.63, 0.2],
    [0.7, 0.2],
    [0.76, 0.05],
    [0.88, 0.4],
    [0.93, 0.7],
    [1, Math.PI / 2]
  ],
  /** Up and down look of the camera. */
  pitch: [
    [0.28, -0.12],
    [0.42, -0.1],
    [0.49, -0.3],
    [0.56, -0.24],
    [0.66, -0.02],
    [0.84, -0.03],
    [0.93, -0.42],
    [1, -0.33]
  ],
  /** 0 is the view of the desk, 1 is the view that follows the avatar. */
  follow: [
    [0.06, 0],
    [0.27, 1]
  ],
  /** Metres between the camera and the head: first behind the back, then in the eyes. */
  behind: [
    [0.29, 1.75],
    [0.42, 0]
  ],
  reach: [
    [0.41, 0],
    [0.48, 1],
    [0.575, 1],
    [0.63, 0]
  ],
  door: [
    [0.495, 0],
    [0.65, 1]
  ],
  ride: [
    [0.94, 0],
    [1, 1]
  ]
}

/** Smooth curve through the keys that never overshoots a key (monotone cubic). */
function interpolate(keys, x, column) {
  const last = keys.length - 1
  if (x <= keys[0][0]) return keys[0][column]
  if (x >= keys[last][0]) return keys[last][column]

  const i = keys.findIndex(key => key[0] > x) - 1
  const slope = k => (keys[k + 1][column] - keys[k][column]) / (keys[k + 1][0] - keys[k][0])
  const tangent = k => {
    if (k === 0 || k === last) return 0
    const [a, b] = [slope(k - 1), slope(k)]
    return a * b > 0 ? (2 * a * b) / (a + b) : 0
  }
  const span = keys[i + 1][0] - keys[i][0]
  const t = (x - keys[i][0]) / span
  const [t2, t3] = [t * t, t * t * t]
  return (
    (2 * t3 - 3 * t2 + 1) * keys[i][column] +
    (t3 - 2 * t2 + t) * span * tangent(i) +
    (3 * t2 - 2 * t3) * keys[i + 1][column] +
    (t3 - t2) * span * tangent(i + 1)
  )
}

/** Values of a track at one moment of the walk. */
export const sampleWalk = (name, progress) =>
  TRACKS[name][0].slice(1).map((_, column) => interpolate(TRACKS[name], progress, column + 1))

/** Front door: hinge, width and the angle when it is open. It turns into the room. */
export const DOOR = { x: 2, z: -0.18, width: 0.96, height: 2.35, open: 1.72, handle: 1.08 }
