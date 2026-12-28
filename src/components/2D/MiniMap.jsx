import { useEffect, useRef } from 'react'
import { TULIPS } from '@/components/3D/ride/game'
import { bike } from '@/components/3D/ride/journey'
import { angleAt, CANAL, CROSSINGS, END, STOPS, STREETS } from '@/components/3D/ride/map'

/** Metres from the middle of the map to its edge. */
const REACH = 46

/** Round map that turns with the bike: the streets, the canal, the stops and the tulips that are left. */
export function MiniMap({ tulips }) {
  const streets = useRef()
  const north = useRef()
  useEffect(() => {
    let frame
    const update = () => {
      // In the plan u goes to the right and v goes down, and the bike looks up
      const turn = ((bike.heading - angleAt(bike.u)) * 180) / Math.PI - 180
      streets.current?.setAttribute('transform', `rotate(${turn}) translate(${-bike.u} ${-bike.v})`)
      north.current?.setAttribute('transform', `rotate(${turn}) translate(0 -38) rotate(${-turn})`)
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <svg
      viewBox={`${-REACH} ${-REACH} ${REACH * 2} ${REACH * 2}`}
      className="h-28 w-28 shrink-0 rounded-full border border-white/25 bg-[#23282d]/85 shadow-lg"
      role="img"
      aria-label="Map of the streets"
    >
      <g ref={streets}>
        <rect
          x={-END - 60}
          y={CANAL[0]}
          width={END * 2 + 120}
          height={CANAL[1] - CANAL[0]}
          fill="#3d6076"
        />
        {Object.entries(STREETS).map(([name, [from, to]]) => (
          <rect key={name} x={-END} y={from} width={END * 2} height={to - from} fill="#949da4" />
        ))}
        {CROSSINGS.map(u => (
          <rect
            key={u}
            x={u - 2.4}
            y={STREETS.back[0]}
            width={4.8}
            height={STREETS.tram[1] - STREETS.back[0]}
            fill="#949da4"
          />
        ))}
        {TULIPS.map(
          ([u, v], i) =>
            !tulips.includes(i) && <circle key={i} cx={u} cy={v} r="2.6" fill="#f0b429" />
        )}
        {Object.entries(STOPS).map(([name, { shop, v, color }]) => (
          <circle
            key={name}
            cx={shop}
            cy={v}
            r="4.2"
            fill={color}
            stroke="#fff"
            strokeWidth="1.4"
          />
        ))}
      </g>
      <text
        ref={north}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize="9"
        fontWeight="700"
        fill="#fff"
      >
        N
      </text>
      <path d="M0 -8L6 7L0 3.6L-6 7z" fill="#fff" stroke="#111" strokeWidth="1" />
    </svg>
  )
}
