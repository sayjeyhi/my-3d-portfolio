import { atom } from 'jotai'
import { newGame, readGame } from '@/components/3D/ride/game'

const GAME = 'amsterdam-ride'
const MUTED = 'amsterdam-ride-muted'

// A browser can refuse storage. The game then works without saving.
export function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Not saved
  }
}

/** An atom that the browser keeps for the next visit. */
export function savedAtom(key, first) {
  const value = atom(first)
  return atom(
    get => get(value),
    (get, set, update) => {
      const next = typeof update === 'function' ? update(get(value)) : update
      set(value, next)
      write(key, next)
    }
  )
}

/** Collected tulips, visited stops and the time of the ride. */
export const gameAtom = savedAtom(GAME, readGame(read(GAME)))
export const isMutedAtom = savedAtom(MUTED, read(MUTED) === true)
export const restartAtom = atom(null, (get, set) => set(gameAtom, newGame()))
