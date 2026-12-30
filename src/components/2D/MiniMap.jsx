import { useEffect, useRef, useState } from 'react'
import { useSetAtom } from 'jotai'
import { panelAtom } from '@/atoms/ride'
import { TULIPS } from '@/components/3D/ride/game'
import { bike } from '@/components/3D/ride/journey'
import { closestStop, frame, STOPS } from '@/components/3D/ride/map'
import { drawBike, drawCity, drawDot, drawRoute } from './cityPicture'

/** Metres from the middle of the map to its edge, and pixels from side to side. */
const REACH = 85
const SIZE = 352
/** Heading of the real north in the world. The top of the map is 30 degrees away from it. */
const NORTH = (Math.PI * 7) / 6 - frame.turn
/** Milliseconds between two looks for the way to the next shop. */
const PAUSE = 400

/**
 * Round map that turns with the bike: the streets, the shops, the tulips that are left, and the way to the closest
 * shop that is not in `visited`. It opens the large map.
 */
export function MiniMap({ tulips, visited }) {
  const canvas = useRef()
  const setPanel = useSetAtom(panelAtom)
  useEffect(() => {
    const pen = canvas.current.getContext('2d')
    const middle = SIZE / 2
    const scale = middle / REACH
    let frame
    let next = null
    const findNext = () => (next = closestStop(bike.x, bike.z, visited))
    findNext()
    const timer = setInterval(findNext, PAUSE)
    const update = () => {
      pen.setTransform(1, 0, 0, 1, 0, 0)
      pen.fillStyle = '#23282d'
      pen.fillRect(0, 0, SIZE, SIZE)
      pen.translate(middle, middle)
      pen.save()
      // The bike looks up
      pen.rotate(bike.heading - Math.PI)
      pen.scale(scale, scale)
      pen.translate(-bike.x, -bike.z)
      drawCity(pen)
      if (next) drawRoute(pen, [[bike.x, bike.z], ...next.route.slice(1)], STOPS[next.name].color)
      TULIPS.forEach(([x, z], i) => !tulips.includes(i) && drawDot(pen, x, z, 3, '#e0457b', 1))
      for (const { front, color } of Object.values(STOPS))
        drawDot(pen, front[0], front[1], 5, color, 1.8)
      pen.restore()
      const atRim = (turn, space) => [
        Math.sin(turn) * (middle - space),
        -Math.cos(turn) * (middle - space)
      ]
      const [x, y] = atRim(bike.heading - NORTH, 20)
      drawDot(pen, x, y, 15, '#23282d', 0)
      pen.fillStyle = '#fff'
      pen.font = '700 20px system-ui, sans-serif'
      pen.textAlign = 'center'
      pen.textBaseline = 'middle'
      pen.fillText('N', x, y + 1)
      if (next) {
        // The shop is outside of the map: a dot at the rim shows where it is
        const { front, color } = STOPS[next.name]
        const [dx, dz] = [front[0] - bike.x, front[1] - bike.z]
        if (Math.hypot(dx, dz) > REACH - 4)
          drawDot(pen, ...atRim(bike.heading - Math.atan2(dx, dz), 22), 14, color, 5)
      }
      drawBike(pen, 19)
      frame = requestAnimationFrame(update)
    }
    update()
    return () => {
      cancelAnimationFrame(frame)
      clearInterval(timer)
    }
  }, [tulips, visited])
  return (
    <button
      type="button"
      aria-label="Open the large map (N)"
      onClick={event => {
        // The keys go back to the bike
        event.currentTarget.blur()
        setPanel('map')
      }}
      className="skip-squircle pointer-events-auto h-44 w-44 shrink-0 overflow-hidden rounded-full border-2 border-white/70 bg-[#23282d] shadow-lg transition-transform hover:scale-105"
    >
      <canvas ref={canvas} width={SIZE} height={SIZE} className="h-full w-full" />
    </button>
  )
}

/** The closest shop that is not in `visited`: its name and the metres over the streets. */
export function NextStop({ visited }) {
  const [next, setNext] = useState(null)
  useEffect(() => {
    const update = () => {
      const found = closestStop(bike.x, bike.z, visited)
      const metres = found && Math.round(found.metres / 10) * 10
      setNext(old =>
        old?.name === found?.name && old?.metres === metres
          ? old
          : found && { name: found.name, metres }
      )
    }
    update()
    const timer = setInterval(update, PAUSE)
    return () => clearInterval(timer)
  }, [visited])
  if (!next) return null
  const { label, color } = STOPS[next.name]
  return (
    <p className="mt-3 leading-snug">
      <span className="block text-sm">Next shop</span>
      <span className="flex items-center gap-2 font-display text-lg font-semibold">
        <span
          aria-hidden="true"
          className="h-3 w-3 shrink-0 rounded-full border-2 border-white"
          style={{ background: color }}
        />
        {label}
      </span>
      <span className="text-sm tabular-nums">{next.metres} m</span>
    </p>
  )
}
