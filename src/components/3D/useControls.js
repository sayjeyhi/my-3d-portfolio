import { useEffect } from 'react'
import { journey, resetRide, ringBell } from './ride/journey'
import { startSound } from './ride/sound'

const KEYS = {
  ArrowUp: 'forward',
  KeyW: 'forward',
  ArrowDown: 'back',
  KeyS: 'back',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'brake',
  KeyX: 'wheelie',
  KeyV: 'noHands'
}
// Scroll distance in pixels for the whole walk, and for one metre per second on the bike
const WALK_PIXELS = 5200
const RIDE_PIXELS = 420
/** A finger moves less than a scroll wheel. */
const SWIPE = 4

/** Turn of the camera in radians for each pixel that the mouse or the finger drags. */
const DRAG = 0.006
const HIGHEST = 0.8

const controls = {
  keys: {},
  mouse: { x: 0, y: 0 },
  /** What the visitor added to the view by dragging, in radians, and the time of the last move. */
  drag: { x: 0, y: 0, isActive: false, time: 0 },
  isBlocked: false
}

/** Turns the view. The visitor can go all the way around, but not over the top. */
function look(dx, dy) {
  const { drag } = controls
  drag.x -= dx * DRAG
  drag.y = Math.min(HIGHEST, Math.max(-HIGHEST, drag.y - dy * DRAG))
  drag.time = performance.now()
}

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
    let hand = null

    const letGo = () => {
      hand = null
      controls.drag.isActive = false
    }
    const liftFinger = event => {
      if (![...event.changedTouches].some(({ identifier }) => identifier === finger?.identifier))
        return
      finger = null
      controls.drag.isActive = false
    }

    const listeners = {
      keydown(event) {
        startSound()
        if (controls.isBlocked || event.metaKey || event.ctrlKey || event.altKey || isTyping(event))
          return
        const key = KEYS[event.code]
        if (event.code === 'KeyB' && !event.repeat && journey.phase === 'ride') ringBell()
        if (event.code === 'KeyC' && !event.repeat) changeCamera()
        if (event.code === 'KeyR' && !event.repeat) resetRide()
        // The space bar presses a button that has the focus
        if (!key || (key === 'brake' && event.target.closest?.('button, a'))) return
        event.preventDefault()
        press(key, true)
      },
      keyup: event => press(KEYS[event.code], false),
      blur() {
        controls.keys = {}
        letGo()
      },
      wheel(event) {
        if (!event.ctrlKey) scroll(event.deltaY * (event.deltaMode === 1 ? 32 : 1))
      },
      pointerdown(event) {
        startSound()
        const isOnScene = event.pointerType === 'mouse' && event.target.closest?.('canvas')
        if (!isOnScene || controls.isBlocked) return
        hand = { x: event.clientX, y: event.clientY }
        controls.drag.isActive = true
      },
      pointerup: letGo,
      pointermove(event) {
        if (event.pointerType !== 'mouse') return
        // The button can go up outside the window
        if (hand && (!event.buttons || controls.isBlocked)) letGo()
        if (hand) {
          look(event.clientX - hand.x, event.clientY - hand.y)
          hand = { x: event.clientX, y: event.clientY }
        }
        controls.mouse.x = event.clientX / window.innerWidth - 0.5
        controls.mouse.y = event.clientY / window.innerHeight - 0.5
      },
      touchstart(event) {
        if (finger || controls.isBlocked || !event.target.closest?.('canvas')) return
        const { identifier, clientX, clientY } = event.changedTouches[0]
        finger = { identifier, clientX, clientY }
        controls.drag.isActive = true
      },
      touchmove(event) {
        // The other thumb can be on a button
        const touch = [...event.changedTouches].find(
          ({ identifier }) => identifier === finger?.identifier
        )
        if (!touch || controls.isBlocked) return
        const [dx, dy] = [touch.clientX - finger.clientX, touch.clientY - finger.clientY]
        // On the bike there are buttons for the speed. On foot, up and down is the way to the bike.
        if (journey.phase === 'ride') look(dx, dy)
        else {
          look(dx, 0)
          scroll(-dy * SWIPE)
        }
        Object.assign(finger, { clientX: touch.clientX, clientY: touch.clientY })
      },
      touchend: liftFinger,
      touchcancel: liftFinger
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
