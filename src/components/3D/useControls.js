import { useEffect } from 'react'
import { journey } from './ride/journey'
import { playBell, startSound } from './ride/sound'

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
/** A finger moves less than a scroll wheel. */
const SWIPE = 4

const controls = { keys: {}, mouse: { x: 0, y: 0 }, isBlocked: false }

/** Presses or releases a key of the bike. The buttons on a touch screen use it too. */
export function press(key, isDown) {
  controls.keys[key] = isDown && !controls.isBlocked
}
export function changeCamera() {
  if (journey.phase === 'ride') journey.isThirdPerson = !journey.isThirdPerson
}

function scroll(pixels) {
  if (controls.isBlocked) return
  if (journey.phase === 'walk') {
    journey.isAutomatic = false
    journey.walkTarget = Math.min(1, Math.max(0, journey.walkTarget + pixels / WALK_PIXELS))
  } else if (journey.phase === 'ride') journey.push += pixels / RIDE_PIXELS
}

/** Reads the keys, the scroll wheel, the mouse and the finger. `isBlocked` is true while a panel or the menu is open. */
export function useControls(isBlocked) {
  useEffect(() => {
    controls.isBlocked = isBlocked
    if (isBlocked) controls.keys = {}
  }, [isBlocked])

  useEffect(() => {
    const isTyping = ({ target }) => target.closest?.('input, textarea, select, [contenteditable]')
    let finger = null

    const listeners = {
      keydown(event) {
        startSound()
        if (controls.isBlocked || event.metaKey || event.ctrlKey || event.altKey || isTyping(event))
          return
        const key = KEYS[event.code]
        if (event.code === 'KeyB' && !event.repeat && journey.phase === 'ride') playBell()
        if (event.code === 'KeyC' && !event.repeat) changeCamera()
        // The space bar presses a button that has the focus
        if (!key || (key === 'brake' && event.target.closest?.('button, a'))) return
        event.preventDefault()
        press(key, true)
      },
      keyup: event => press(KEYS[event.code], false),
      blur() {
        controls.keys = {}
      },
      wheel(event) {
        if (!event.ctrlKey) scroll(event.deltaY * (event.deltaMode === 1 ? 32 : 1))
      },
      pointerdown: startSound,
      pointermove(event) {
        if (event.pointerType !== 'mouse') return
        controls.mouse.x = event.clientX / window.innerWidth - 0.5
        controls.mouse.y = event.clientY / window.innerHeight - 0.5
      },
      touchstart(event) {
        finger = event.target.closest?.('canvas') ? event.touches[0].clientY : null
      },
      touchmove(event) {
        if (finger === null) return
        const { clientY } = event.touches[0]
        scroll((finger - clientY) * SWIPE)
        finger = clientY
      }
    }
    Object.entries(listeners).forEach(([name, listener]) =>
      window.addEventListener(name, listener, { passive: name !== 'keydown' })
    )
    return () =>
      Object.entries(listeners).forEach(([name, listener]) =>
        window.removeEventListener(name, listener)
      )
  }, [])

  return controls
}
