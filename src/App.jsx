import { Component, lazy, Suspense, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { framerMotionConfig } from './config'
import { Arrival, isTouchDevice } from '@/loading.jsx'
import { FullInfo } from '@/components/2D/FullInfo.jsx'
import { AboutMeSection } from '@/components/2D/AboutMe.jsx'
import { ContactSection } from '@/components/2D/Contact.jsx'

const Ride = lazy(() => import('./Ride.jsx'))
const LIGHTWEIGHT = '/?lightweight=true'

function hasWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'))
  } catch {
    return false
  }
}

/** Shown when the 3D scene cannot start, or before it starts on a phone. */
const Notice = ({ title, text, children }) => (
  <main className="arrival arrival--notice">
    <div className="arrival__text">
      <h1 className="arrival__name">{title}</h1>
      <p className="arrival__caption mx-auto max-w-md">{text}</p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        {children}
        <a
          href={LIGHTWEIGHT}
          className="rounded-xl border border-white/40 bg-black/40 px-5 py-3 font-semibold text-white"
        >
          Open the page without 3D
        </a>
      </div>
    </div>
  </main>
)

const BUTTON = 'skip-squircle rounded-xl bg-primary px-5 py-3 font-semibold text-white'

const Reload = ({ children }) => (
  <button className={BUTTON} onClick={() => window.location.reload()}>
    {children}
  </button>
)

/** A file that does not load must not leave an empty page. */
class SceneBoundary extends Component {
  state = { hasFailed: false }

  static getDerivedStateFromError() {
    return { hasFailed: true }
  }

  render() {
    if (!this.state.hasFailed) return this.props.children
    return (
      <Notice title="The ride did not load" text="Check your connection and try it again.">
        <Reload>Try again</Reload>
      </Notice>
    )
  }
}

function App() {
  const [isStarted, setIsStarted] = useState(!isTouchDevice)
  const [canDraw] = useState(hasWebGL)
  const [isLost, setIsLost] = useState(false)

  if (new URLSearchParams(window.location.search).get('lightweight')) {
    return (
      <div className="min-h-screen bg-white">
        <FullInfo
          before={<AboutMeSection ignoreScroll className="mt-12" />}
          after={<ContactSection />}
        />
      </div>
    )
  }
  if (!canDraw) {
    return <Notice title="Jafar Rezaei" text="This browser cannot show 3D graphics." />
  }
  if (isLost) {
    return (
      <Notice
        title="The picture stopped"
        text="Your device stopped the 3D graphics. Your tulips and visits are saved."
      >
        <Reload>Continue the ride</Reload>
      </Notice>
    )
  }
  if (!isStarted) {
    return (
      <Notice title="Jafar Rezaei" text="A bike ride through Amsterdam, about 8 MB to load.">
        <button className={BUTTON} onClick={() => setIsStarted(true)}>
          Start the ride
        </button>
      </Notice>
    )
  }

  return (
    <SceneBoundary>
      <MotionConfig transition={{ ...framerMotionConfig }}>
        <Suspense fallback={<Arrival />}>
          <Ride onLost={() => setIsLost(true)} />
        </Suspense>
      </MotionConfig>
    </SceneBoundary>
  )
}

export default App
