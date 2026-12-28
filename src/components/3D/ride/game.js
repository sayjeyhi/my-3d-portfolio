import { STOPS } from './map.js'

/** Places of the tulips in the street plan, as [u, v]. Together they show all streets and bridges. */
export const TULIPS = [
  [13, 4.2],
  [22, 14],
  [34, 25],
  [74, 40],
  [48, 57],
  [8, 57],
  [-36, 57],
  [-70, 38],
  [-46, 25],
  [-70, 14],
  [-24, 4.2],
  [22, -14]
]
const REACH = 1.9

export const newGame = () => ({ tulips: [], stops: [], seconds: 0, isFinished: false })

/** Saved text can be old or damaged, so only known values come back. */
export function readGame(saved) {
  const game = newGame()
  if (!saved || typeof saved !== 'object') return game
  const { tulips, stops, seconds, isFinished } = saved
  if (Array.isArray(tulips))
    game.tulips = [...new Set(tulips.filter(i => Number.isInteger(i) && i in TULIPS))]
  if (Array.isArray(stops))
    game.stops = [...new Set(stops.filter(name => Object.keys(STOPS).includes(name)))]
  if (Number.isFinite(seconds) && seconds > 0) game.seconds = seconds
  game.isFinished = Boolean(isFinished) && isComplete(game)
  return game
}

/** Number of the tulip at a point of the plan that is not in the crate yet, or -1. */
export const tulipAt = (u, v, collected) =>
  TULIPS.findIndex(
    ([tulipU, tulipV], i) => !collected.includes(i) && Math.hypot(tulipU - u, tulipV - v) < REACH
  )

export const isComplete = ({ tulips, stops }) =>
  tulips.length === TULIPS.length && stops.length === Object.keys(STOPS).length

export const formatTime = seconds =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
