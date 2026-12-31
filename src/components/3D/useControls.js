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
  ShiftLeft: 'run',
  ShiftRight: 'run',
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

export const controls = {
  keys: {},
  /** Steering from tilting the phone, from -1 (right) to 1 (left). */
  tilt: 0,
  /** The stick on the screen. `x` is the steering from -1 (right) to 1 (left), `y` the pedals from -1 (back) to 1 (forward). */
  stick: { x: 0, y: 0 },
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

/** Angle of the phone, in degrees, where nothing happens, and where the steering is full. */
const TILT_DEAD = 6
const TILT_FULL = 30
let tiltListener = null

/** Steering from the gravity on the phone, as the picture on the screen sees it. It works in portrait and landscape. */
function readTilt({ accelerationIncludingGravity: g }) {
  if (!g || g.x == null || g.y == null) return
  const angle = window.screen.orientation?.angle ?? window.orientation ?? 0
  const [sx, sy] = { 90: [-g.y, g.x], 180: [-g.x, -g.y], 270: [g.y, -g.x] }[
    (angle + 360) % 360
  ] ?? [g.x, g.y]
  // Android and iOS give the gravity with opposite signs, so the side with "up" decides
  const sign = sy < 0 ? -1 : 1
  const degrees = (Math.atan2(sx * sign, Math.abs(sy)) * 180) / Math.PI
  const size = Math.max(0, Math.abs(degrees) - TILT_DEAD) / (TILT_FULL - TILT_DEAD)
  controls.tilt = Math.sign(degrees) * Math.min(1, size)
}

export const isTilting = () => tiltListener !== null

/** Starts or stops the steering with the phone. A phone from Apple asks the visitor first. Returns true when it works. */
export async function setTilt(isOn) {
  if (isOn && !window.isSecureContext) throw new Error('insecure')
  if (tiltListener) window.removeEventListener('devicemotion', tiltListener)
  tiltListener = null
  controls.tilt = 0
  if (!isOn || !window.DeviceMotionEvent) return false
  const ask = window.DeviceMotionEvent.requestPermission
  if (ask && (await ask.call(window.DeviceMotionEvent)) !== 'granted') throw new Error('denied')
  tiltListener = event => !controls.isBlocked && readTilt(event)
  window.addEventListener('devicemotion', tiltListener)
  return true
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
    if (isBlocked) Object.assign(controls, { keys: {}, stick: { x: 0, y: 0 } })
  }, [isBlocked])

  useEffect(() => {
    const isTyping = ({ target }) => target.closest?.('input, textarea, select, [contenteditable]')
    let finger = null
    let hand = null
    let pair = null

    const letGo = () => {
      hand = null
      pair = null
      finger = null
      controls.drag.isActive = false
    }
    const onScene = list => [...list].filter(({ target }) => target.closest?.('canvas'))
    const middle = ([first, second]) => ({
      x: (first.clientX + second.clientX) / 2,
      y: (first.clientY + second.clientY) / 2
    })
    const liftFinger = event => {
      if (pair && onScene(event.touches).length < 2) {
        pair = null
        controls.drag.isActive = false
      }
      if ([...event.changedTouches].some(({ identifier }) => identifier === finger?.identifier))
        finger = null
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
        if (controls.isBlocked) return
        const touches = onScene(event.touches)
        if (touches.length >= 2) {
          // Two fingers turn the view. A single finger only walks.
          finger = null
          pair = middle(touches)
          controls.drag.isActive = true
          return
        }
        if (finger || pair || !event.target.closest?.('canvas')) return
        const { identifier, clientX, clientY } = event.changedTouches[0]
        finger = { identifier, clientX, clientY }
      },
      touchmove(event) {
        if (controls.isBlocked) return
        if (pair) {
          const touches = onScene(event.touches)
          if (touches.length < 2) return
          const next = middle(touches)
          look(next.x - pair.x, next.y - pair.y)
          pair = next
          return
        }
        // The other thumb can be on a button
        const touch = [...event.changedTouches].find(
          ({ identifier }) => identifier === finger?.identifier
        )
        if (!touch) return
        const dy = touch.clientY - finger.clientY
        // On the bike there are buttons for the speed. On foot, up and down is the way to the bike.
        if (journey.phase === 'walk') scroll(-dy * SWIPE)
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
