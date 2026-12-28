import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useProgress } from '@react-three/drei/core/useProgress'
import { useAtomValue } from 'jotai'
import { isReadyAtom } from '@/atoms/ride'
import { TwoD } from '@/components/2D/index.jsx'
import { GameCanvas } from '@/components/3D/GameCanvas.jsx'
import { ThreeD } from '@/components/3D/index.jsx'
import { Arrival } from '@/loading.jsx'

function RideArrival() {
  const progress = useProgress(state => state.progress)
  return <Arrival progress={progress} isReady={useAtomValue(isReadyAtom)} />
}

/** Milliseconds that the browser has to bring the picture back, for example after a phone was locked. */
const PATIENCE = 2500

/** The browser can take the graphics card away. Three.js continues when it comes back, else the visitor gets a message. */
function WatchGraphics({ onLost }) {
  const canvas = useThree(({ gl }) => gl.domElement)
  useEffect(() => {
    let timer
    const wait = () => {
      clearTimeout(timer)
      timer = setTimeout(onLost, PATIENCE)
    }
    const stop = () => clearTimeout(timer)
    canvas.addEventListener('webglcontextlost', wait)
    canvas.addEventListener('webglcontextrestored', stop)
    return () => {
      stop()
      canvas.removeEventListener('webglcontextlost', wait)
      canvas.removeEventListener('webglcontextrestored', stop)
    }
  }, [canvas, onLost])
  return null
}

/** The game. It is a separate bundle, so the page without 3D and the start screen of a phone stay small. */
export default function Ride({ onLost }) {
  return (
    <>
      {/* The canvas waits for its files. The loading view is on top of it, so nothing is empty. */}
      <GameCanvas
        shadows
        gl={{ toneMappingExposure: 1.12, powerPreference: 'high-performance' }}
        dpr={[1, 1.5]}
        camera={{ fov: 50.5, near: 0.05, far: 700 }}
        // Only the tests have window.ride
        onCreated={({ camera, scene, raycaster }) =>
          window.ride && Object.assign(window.ride, { camera, scene, raycaster })
        }
      >
        <WatchGraphics onLost={onLost} />
        <ThreeD />
      </GameCanvas>
      <TwoD />
      <RideArrival />
    </>
  )
}
