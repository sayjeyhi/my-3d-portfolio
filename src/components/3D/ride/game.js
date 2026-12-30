import { TULIP_PLACES } from './cityPlan.js'
import { STOPS } from './map.js'

/** Places of the tulips, as [x, z]. Together they show the canals, the old streets, the Dam and the station. */
export const TULIPS = TULIP_PLACES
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

/** Number of the tulip at a place that is not in the crate yet, or -1. */
export const tulipAt = (x, z, collected) =>
  TULIPS.findIndex(
    ([tulipX, tulipZ], i) => !collected.includes(i) && Math.hypot(tulipX - x, tulipZ - z) < REACH
  )

export const isComplete = ({ tulips, stops }) =>
  tulips.length === TULIPS.length && stops.length === Object.keys(STOPS).length

export const formatTime = seconds =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
