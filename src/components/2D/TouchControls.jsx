import { useEffect, useState } from 'react'
import { useAtomValue } from 'jotai'
import { repliesAtom } from '@/atoms/ride'
import { resetRide, ringBell } from '@/components/3D/ride/journey'
import { TOUCH_ICONS } from './touchIcons'
import { controls, press } from '@/components/3D/useControls'

const ROUND =
  'skip-squircle flex touch-none select-none items-center justify-center rounded-full border border-white/40 bg-black/50 font-display font-bold text-white active:bg-black/80'

/**
 * Handlers for a button that works while it is held: with Enter or the space bar. A click without a finger
 * comes from a switch or a voice control. It cannot hold a button, so it turns the button on and off.
 */
const holdWithKeys = (isDown, set) => {
  const onKey = next => event => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    // Not a click, not the brake and not the door of a shop
    event.preventDefault()
    event.stopPropagation()
    set(next)
  }
  return {
    'aria-pressed': isDown,
    onKeyDown: onKey(true),
    onKeyUp: onKey(false),
    onBlur: () => set(false),
    onClick: event => event.detail === 0 && set(!isDown)
  }
}

/** Presses a key of the walk or of the bike while a finger is on the button. */
export function Hold({ name, label, className, children }) {
  const [isDown, setIsDown] = useState(false)
  // The button can go away while a finger is on it
  useEffect(() => () => press(name, false), [name])
  const set = next => {
    setIsDown(next)
    press(name, next)
  }
  return (
    <button
      aria-label={label}
      className={`${ROUND} ${className}`}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        set(true)
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onContextMenu={event => event.preventDefault()}
      {...holdWithKeys(isDown, set)}
    >
      {children}
    </button>
  )
}

const ARROWS = [
  { name: 'forward', label: 'Ride', place: 'top-0 left-1/2 -translate-x-1/2', sign: '▲' },
  { name: 'back', label: 'Go back', place: 'bottom-0 left-1/2 -translate-x-1/2', sign: '▼' },
  { name: 'left', label: 'Steer left', place: 'left-0 top-1/2 -translate-y-1/2', sign: '◀' },
  { name: 'right', label: 'Steer right', place: 'right-0 top-1/2 -translate-y-1/2', sign: '▶' }
]

/** An arrow on the stick. A keyboard or a switch holds it as a button. A finger on it moves the stick around it. */
function Arrow({ name, label, place, sign }) {
  const [isDown, setIsDown] = useState(false)
  useEffect(() => () => press(name, false), [name])
  const set = next => {
    setIsDown(next)
    press(name, next)
  }
  return (
    <button
      aria-label={label}
      className={`skip-squircle absolute flex h-8 w-8 touch-none items-center justify-center rounded-full text-xs ${place} ${
        isDown ? 'bg-white/30 text-white' : 'text-white/40'
      }`}
      {...holdWithKeys(isDown, set)}
    >
      <span aria-hidden="true">{sign}</span>
    </button>
  )
}

/** A stick for the left thumb. Up rides, down goes back, left and right steer. The further it moves, the stronger it works. */
const STICK = 128
const KNOB = 56
const DEAD = 0.12
const strength = value => (Math.abs(value) < DEAD ? 0 : value)
export function Stick() {
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const move = event => {
    const { left, top, width } = event.currentTarget.getBoundingClientRect()
    const reach = (width - KNOB) / 2
    let x = event.clientX - left - width / 2
    let y = event.clientY - top - width / 2
    // The knob stays in the circle
    const length = Math.hypot(x, y)
    if (length > reach) [x, y] = [(x / length) * reach, (y / length) * reach]
    setOffset({ x, y })
    controls.stick = { x: strength(-x / reach), y: Math.min(1, strength(-y / reach) * 1.3) }
  }
  const release = () => {
    setOffset({ x: 0, y: 0 })
    controls.stick = { x: 0, y: 0 }
  }
  return (
    <div
      role="group"
      aria-label="Ride: push up to go, left and right to steer"
      style={{ width: STICK, height: STICK }}
      className="pointer-events-auto absolute bottom-0 left-0 touch-none select-none rounded-full border border-white/30 bg-black/50 backdrop-blur-sm"
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        move(event)
      }}
      onPointerMove={event => event.currentTarget.hasPointerCapture(event.pointerId) && move(event)}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={event => event.preventDefault()}
    >
      {ARROWS.map(arrow => (
        <Arrow key={arrow.name} {...arrow} />
      ))}
      <span
        style={{
          width: KNOB,
          height: KNOB,
          transform: `translate(${offset.x}px, ${offset.y}px)`,
          left: (STICK - KNOB) / 2,
          top: (STICK - KNOB) / 2
        }}
        className="pointer-events-none absolute rounded-full border border-white/40 bg-gray-600/90 shadow-lg"
      />
    </div>
  )
}

const SMALL = 'h-12 w-12'

/** An icon from the list of icons of the phone. The button around it has the name. */
const Icon = ({ name, className = 'h-7 w-7' }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={className}
    // The icons are fixed text of this app
    dangerouslySetInnerHTML={{ __html: TOUCH_ICONS[name] }}
  />
)

/** Controls for two thumbs. The stick rides and steers on the left. The brake, the bell and the tricks are on the right. */
export const TouchControls = () => {
  // The answers to somebody need the room on the right
  const hasReplies = Boolean(useAtomValue(repliesAtom))
  return (
    <>
      <div className="fixed bottom-8 left-4 z-10 h-[11.5rem] w-[11.5rem]">
        <Stick />
        <button
          aria-label="Ring the bell"
          className={`${ROUND} ${SMALL} absolute left-16 top-0`}
          onClick={ringBell}
        >
          <Icon name="bell" />
        </button>
        <button
          aria-label="Start again"
          className={`${ROUND} ${SMALL} absolute left-0 top-0`}
          onClick={resetRide}
        >
          <Icon name="restart" />
        </button>
      </div>
      {!hasReplies && (
        <div className="fixed bottom-8 right-4 z-10 h-44 w-44">
          <Hold name="brake" label="Brake" className="absolute bottom-0 right-0 h-24 w-24">
            <Icon name="brake" className="h-11 w-11" />
          </Hold>
          <Hold
            name="wheelie"
            label="Ride on one wheel"
            className={`${SMALL} absolute right-0 top-0`}
          >
            <Icon name="wheelie" />
          </Hold>
          <Hold
            name="noHands"
            label="Ride with no hands"
            className={`${SMALL} absolute right-16 top-6`}
          >
            <Icon name="noHands" />
          </Hold>
        </div>
      )}
    </>
  )
}
