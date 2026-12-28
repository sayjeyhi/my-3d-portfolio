import { useState } from 'react'
import { resetRide } from '@/components/3D/ride/journey'
import { press } from '@/components/3D/useControls'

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

/** Presses a key of the bike while a finger is on the button. */
function Hold({ name, className, children }) {
  const [isDown, setIsDown] = useState(false)
  const set = next => {
    setIsDown(next)
    press(name, next)
  }
  return (
    <button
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

/** One bar for the left thumb. The side under the finger is the direction, also when the finger moves. */
function SteeringBar() {
  const [side, setSide] = useState(null)
  const steer = next => {
    setSide(next)
    press('left', next === 'left')
    press('right', next === 'right')
  }
  const follow = event => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const part = (event.clientX - left) / width - 0.5
    steer(Math.abs(part) < 0.06 ? null : part < 0 ? 'left' : 'right')
  }
  return (
    <div
      role="group"
      aria-label="Steer"
      className="pointer-events-auto flex h-16 w-36 touch-none select-none items-center justify-between rounded-full border border-white/40 bg-black/50 text-white"
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        follow(event)
      }}
      onPointerMove={event =>
        event.currentTarget.hasPointerCapture(event.pointerId) && follow(event)
      }
      onPointerUp={() => steer(null)}
      onPointerCancel={() => steer(null)}
      onContextMenu={event => event.preventDefault()}
    >
      {['left', 'right'].map(name => (
        <button
          key={name}
          aria-label={`Steer ${name}`}
          className={`skip-squircle m-1 h-14 w-14 touch-none rounded-full p-4 ${
            side === name ? 'bg-white/30' : ''
          }`}
          {...holdWithKeys(side === name, isDown => steer(isDown ? name : null))}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d={name === 'left' ? 'M16 4L7 12l9 8' : 'M8 4l9 8-9 8'}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ))}
    </div>
  )
}

/** Controls for two thumbs: the direction and the tricks on the left, the pedals and the brake on the right. */
export const TouchControls = () => (
  <>
    <div className="fixed bottom-24 left-4 z-10 flex flex-col gap-3">
      <div className="flex gap-2">
        <Hold name="wheelie" className="h-10 px-3 text-xs">
          One wheel
        </Hold>
        <Hold name="noHands" className="h-10 px-3 text-xs">
          No hands
        </Hold>
        <button className={`${ROUND} h-10 px-3 text-xs`} onClick={resetRide}>
          Restart
        </button>
      </div>
      <SteeringBar />
    </div>
    <div className="fixed bottom-24 right-4 z-10 flex items-end gap-3">
      <Hold name="brake" className="h-14 w-14 text-sm">
        Brake
      </Hold>
      <Hold name="forward" className="h-20 w-20 text-lg">
        Ride
      </Hold>
    </div>
  </>
)
