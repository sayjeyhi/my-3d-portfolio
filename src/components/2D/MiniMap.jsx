import { useEffect, useRef } from 'react'
import { TULIPS } from '@/components/3D/ride/game'
import { bike } from '@/components/3D/ride/journey'
import { angleAt, CANAL, CROSSINGS, END, STOPS, STREETS } from '@/components/3D/ride/map'

const [TOP, BOTTOM] = [-32, 66]

/** The street plan from above, with the bike, the stops and the tulips that are left. */
export function MiniMap({ tulips }) {
  const arrow = useRef()
  useEffect(() => {
    let frame
    const update = () => {
      const turn = ((bike.heading - angleAt(bike.u)) * 180) / Math.PI
      arrow.current?.setAttribute('transform', `translate(${bike.u} ${bike.v}) rotate(${-turn})`)
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <svg
      viewBox={`${-END} ${TOP} ${END * 2} ${BOTTOM - TOP}`}
      className="mt-2 hidden w-full rounded-md bg-white/10 sm:block"
      role="img"
      aria-label="Map of the streets"
    >
      <rect x={-END} y={CANAL[0]} width={END * 2} height={CANAL[1] - CANAL[0]} fill="#4f93b8" />
      {Object.entries(STREETS).map(([name, [from, to]]) => (
        <rect key={name} x={-END} y={from} width={END * 2} height={to - from} fill="#d9c3b0" />
      ))}
      {CROSSINGS.map(u => (
        <rect
          key={u}
          x={u - 3}
          y={STREETS.back[0]}
          width={6}
          height={STREETS.tram[1] - STREETS.back[0]}
          fill="#d9c3b0"
        />
      ))}
      {TULIPS.map(
        ([u, v], i) =>
          !tulips.includes(i) && (
            <circle key={i} cx={u} cy={v} r="3.4" fill="#e8432e" stroke="#fff" />
          )
      )}
      {Object.entries(STOPS).map(([name, { shop, v, color }]) => (
        <rect
          key={name}
          x={shop - 5}
          y={v - 5}
          width="10"
          height="10"
          rx="2.5"
          fill={color}
          stroke="#fff"
          strokeWidth="1.5"
        />
      ))}
      <path ref={arrow} d="M0 9L6 -6L0 -3L-6 -6z" fill="#fff" stroke="#111" strokeWidth="1.5" />
    </svg>
  )
}
