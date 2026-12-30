import { useState } from 'react'
import { PerformanceMonitor } from '@react-three/drei/core/PerformanceMonitor'
import { useThree } from '@react-three/fiber'
import { useAtomValue } from 'jotai'
import { phaseAtom } from '@/atoms/ride'
import { isTouchDevice } from '@/loading'
import { City } from './city/City'
import { useCity } from './city/cityData'
import { Director } from './Director'
import { Guide } from './Guide'
import { Home } from './Home'
import { Picture } from './Picture'
import { Planet } from './Planet'
import { Rain } from './Rain'
import { ScreenEffects } from './ScreenEffects'
import { Sky } from './Sky'
import { Tulips } from './Tulips'

/** Sharpness of the picture for each quality. 2 has a mirror in the water, 0 has no shadows. */
const DPR = [0.8, 1, 1.5]

export const ThreeD = () => {
  // Everything in the world needs the map
  useCity()
  const [quality, setQuality] = useState(isTouchDevice ? 1 : 2)
  const phase = useAtomValue(phaseAtom)
  const setDpr = useThree(({ setDpr }) => setDpr)
  const lower = () => {
    const next = Math.max(0, quality - 1)
    setQuality(next)
    setDpr(Math.min(window.devicePixelRatio, DPR[next]))
  }

  const hasPicture = phase !== 'dive' && quality > 0

  return (
    <>
      {/* Loading makes the first frames slow, and a change of quality stops the picture for a moment */}
      {phase !== 'dive' && <PerformanceMonitor bounds={() => [38, 200]} onDecline={lower} />}
      <Director />
      <Sky quality={quality} />
      <Home />
      <City mirror={quality > 1} />
      <Guide />
      <Tulips />
      <Rain />
      <Planet />
      {hasPicture && <Picture quality={quality} />}
      <ScreenEffects quality={quality} hasPicture={hasPicture} />
    </>
  )
}
