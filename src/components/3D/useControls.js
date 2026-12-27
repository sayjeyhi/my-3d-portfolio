import { useEffect, useMemo } from 'react'
import { journey } from './ride/journey'
import { playBell } from './ride/bell'

const KEYS = {
  ArrowUp: 'forward',
  KeyW: 'forward',
  ArrowDown: 'back',
  KeyS: 'back',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'brake'
}
// Scroll distance in pixels for the whole walk, and for one metre per second on the bike
const WALK_PIXELS = 5200
const RIDE_PIXELS = 420

/** Reads the keys, the scroll wheel and the mouse. `isBlocked` is true while a panel or the menu is open. */
export function useControls(isBlocked) {
  const controls = useMemo(() => ({ keys: {}, mouse: { x: 0, y: 0 }, isBlocked: false }), [])

  useEffect(() => {
    controls.isBlocked = isBlocked
    if (isBlocked) controls.keys = {}
  }, [isBlocked])

  useEffect(() => {
    const isTyping = ({ target }) => target.closest?.('input, textarea, select, [contenteditable]')
    const handleKeyDown = event => {
      if (controls.isBlocked || event.metaKey || event.ctrlKey || event.altKey || isTyping(event))
        return
      const key = KEYS[event.code]
      if (event.code === 'KeyB' && !event.repeat && journey.phase === 'ride') playBell()
      // The space bar presses a button that has the focus
      if (!key || (key === 'brake' && event.target.closest?.('button, a'))) return
      event.preventDefault()
      controls.keys[key] = true
    }
    const handleKeyUp = event => {
      controls.keys[KEYS[event.code]] = false
    }
    const release = () => {
      controls.keys = {}
    }
    const handleWheel = event => {
      if (controls.isBlocked || event.ctrlKey) return
      const pixels = event.deltaY * (event.deltaMode === 1 ? 32 : 1)
      if (journey.phase === 'walk') {
        journey.isAutomatic = false
        journey.walkTarget = Math.min(1, Math.max(0, journey.walkTarget + pixels / WALK_PIXELS))
      } else if (journey.phase === 'ride') journey.push += pixels / RIDE_PIXELS
    }
    const handleMouseMove = event => {
      controls.mouse.x = event.clientX / window.innerWidth - 0.5
      controls.mouse.y = event.clientY / window.innerHeight - 0.5
    }
    const listeners = {
      keydown: handleKeyDown,
      keyup: handleKeyUp,
      blur: release,
      wheel: handleWheel,
      mousemove: handleMouseMove
    }
    Object.entries(listeners).forEach(([name, listener]) =>
      window.addEventListener(name, listener, { passive: name === 'wheel' })
    )
    return () =>
      Object.entries(listeners).forEach(([name, listener]) =>
        window.removeEventListener(name, listener)
      )
  }, [])

  return controls
}
