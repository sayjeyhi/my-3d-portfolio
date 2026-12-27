import { useState } from 'react'
import { PerformanceMonitor } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { City } from './city/City'
import { Director } from './Director'
import { Home } from './Home'
import { Planet } from './Planet'
import { Sky } from './Sky'

/** Sharpness of the picture for each quality. 2 has a mirror in the water, 0 has no shadows. */
const DPR = [0.8, 1, 1.5]

export const ThreeD = () => {
  const [quality, setQuality] = useState(2)
  const setDpr = useThree(({ setDpr }) => setDpr)
  const lower = () => {
    const next = Math.max(0, quality - 1)
    setQuality(next)
    setDpr(Math.min(window.devicePixelRatio, DPR[next]))
  }

  return (
    <>
      <PerformanceMonitor bounds={() => [38, 200]} onDecline={lower} />
      <Director />
      <Sky quality={quality} />
      <Home />
      <City mirror={quality > 1} />
      <Planet />
    </>
  )
}
