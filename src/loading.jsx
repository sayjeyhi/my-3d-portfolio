import { useEffect, useState } from 'react'

/** Phones and tablets, also an iPad that says it is a Mac. */
export const isTouchDevice = window.matchMedia('(pointer: coarse)').matches

const FADE = 900

/**
 * The loading view: a picture of the first frame of the 3D globe, at the place and size where the live
 * globe appears. `index.html` has the same markup, so it is there before the scripts are.
 */
export function Arrival({ progress = 0, isReady = false }) {
  const [shown, setShown] = useState(0)
  const [isGone, setIsGone] = useState(false)

  // New files make the total larger, but the bar must never go back
  useEffect(() => setShown(old => Math.max(old, progress)), [progress])
  useEffect(() => {
    if (!isReady) return
    const timer = setTimeout(() => setIsGone(true), FADE)
    return () => clearTimeout(timer)
  }, [isReady])
  if (isGone) return null

  const value = isReady ? 100 : Math.min(96, Math.round(shown))
  return (
    <div className={`arrival ${isReady ? 'arrival--ready' : ''}`}>
      <div
        className="arrival__text"
        role="progressbar"
        aria-label="Loading the ride through Amsterdam"
        aria-valuenow={value}
      >
        <p className="arrival__name">Jafar Rezaei</p>
        <p className="arrival__caption">A bike ride through Amsterdam</p>
        <div className="arrival__bar">
          <i style={{ transform: `scaleX(${value / 100})` }} />
        </div>
      </div>
    </div>
  )
}
