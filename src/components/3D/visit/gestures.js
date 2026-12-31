/**
 * What the hands of Jafar do while he speaks. No three.js in here, so the tests can use it.
 *
 * A pose of a hand is in the space of the avatar, for the left hand: x to the outside, y up, z to the front, in metres.
 * `hand` is the place of the wrist, `fingers` is where the fingers point, `palm` is where the palm looks, and `curl` is
 * 0 for a flat hand and 1 for a loose fist.
 */
const POSES = {
  /** Between two gestures the hands wait in front of the belt. */
  wait: {
    hand: [0.11, 1.11, 0.25],
    fingers: [-0.72, 0.05, 0.62],
    palm: [-0.42, 0.3, -0.75],
    curl: 0.55
  },
  /** An open hand that shows something. The palm looks up and a little to the visitor, or it would look like a fist. */
  give: {
    hand: [0.25, 1.2, 0.37],
    fingers: [0.75, 0.1, 0.6],
    palm: [-0.1, 0.75, 0.6],
    curl: 0.14
  },
  /** The same, a little higher and more to the side. */
  offer: {
    hand: [0.28, 1.25, 0.35],
    fingers: [0.85, 0.2, 0.45],
    palm: [0, 0.65, 0.75],
    curl: 0.1
  },
  /** The edge of the hand is down, as somebody does who cuts a story into parts. */
  slice: {
    hand: [0.17, 1.25, 0.35],
    fingers: [-0.12, 0.35, 0.93],
    palm: [-0.95, 0.12, 0],
    curl: 0.22
  },
  /** The hand on the heart. */
  self: {
    hand: [0.09, 1.25, 0.18],
    fingers: [-0.88, 0.42, -0.02],
    palm: [-0.1, 0.05, -1],
    curl: 0.3
  },
  /** Fingers together, for a detail. */
  detail: {
    hand: [0.19, 1.24, 0.34],
    fingers: [-0.25, 0.62, 0.74],
    palm: [-0.6, -0.15, 0.6],
    curl: 0.75
  }
}

/** What the right and the left hand do together, and the seconds until the next gesture. He is right-handed. */
const GESTURES = [
  ['give', 'wait', 1.5],
  ['give', 'give', 1.7],
  ['slice', 'wait', 1.4],
  ['self', 'wait', 1.5],
  ['offer', 'wait', 1.6],
  ['detail', 'wait', 1.5],
  ['offer', 'offer', 1.4],
  ['slice', 'slice', 1.5],
  ['wait', 'give', 1.4]
]
const REST = ['wait', 'wait', 0.9]

/** Four steps that follow each other make a movement that starts and ends softly. The wrist and the fingers come last. */
const STEPS = 4
const PACE = 13
/** Height that a loud syllable gives to the hand, in metres. */
const BEAT = 0.035

/** The numbers of a pose in one list. The last one is how much the hand marks the words: one that waits does so less. */
const flat = pose => [
  ...pose.hand,
  ...pose.fingers,
  ...pose.palm,
  pose.curl,
  pose === POSES.wait ? 0.25 : 1
]
const createHand = () => {
  const start = flat(POSES.wait)
  return Array.from({ length: STEPS }, () => [...start])
}

export function createGestures(random = Math.random) {
  const hands = [createHand(), createHand()]
  const state = {
    weights: [0, 0, 0],
    left: 0,
    last: null,
    isResting: true,
    loud: 0,
    beat: 0,
    now: REST
  }

  function pickNext() {
    state.isResting = !state.isResting && random() < 0.55
    if (state.isResting) return REST
    const others = GESTURES.filter(gesture => gesture !== state.last)
    state.last = others[Math.floor(random() * others.length)]
    return state.last
  }

  return {
    /**
     * One frame. `loudness` is how far his mouth is open, 0 to 1. Returns how much the arms leave the pose of the
     * animation, 0 to 1, and the poses of the right and the left hand.
     */
    update(step, isSpeaking, loudness) {
      const share = 1 - Math.exp(-PACE * step)
      if (isSpeaking) {
        // The first gesture comes with the first words
        if (state.weights[0] < 0.02) Object.assign(state, { left: 0, isResting: true })
        state.left -= step
        if (state.left <= 0) {
          state.now = pickNext()
          state.left = state.now[2] * (0.8 + 0.5 * random())
        }
      } else Object.assign(state, { now: REST, left: 0 })

      // After the last word the arms go down slowly
      const pace = 1 - Math.exp(-(isSpeaking ? 7 : 4.5) * step)
      state.weights.forEach((value, i) => {
        const goal = i ? state.weights[i - 1] : isSpeaking ? 1 : 0
        state.weights[i] = value + (goal - value) * pace
      })
      const quick = 1 - Math.exp(-11 * step)
      state.loud += (loudness - state.loud) * quick
      state.beat += (state.loud - state.beat) * quick

      const poses = hands.map((steps, side) => {
        let goal = flat(POSES[state.now[side]])
        for (const values of steps) {
          values.forEach((value, i) => (values[i] = value + (goal[i] - value) * share))
          goal = values
        }
        const [place, turn] = [steps[STEPS - 2], steps[STEPS - 1]]
        const beat = BEAT * state.beat * turn[10]
        return {
          hand: [place[0], place[1] + beat, place[2] + beat * 0.4],
          fingers: turn.slice(3, 6),
          palm: turn.slice(6, 9),
          curl: turn[9]
        }
      })
      const weight = state.weights[2]
      return { weight: weight < 0.001 ? 0 : weight, right: poses[0], left: poses[1] }
    }
  }
}
