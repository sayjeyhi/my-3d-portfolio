import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAtom, useAtomValue } from 'jotai'
import { isSidebarOpenedAtom, showFullInformationAtom } from '@/atoms/menu'
import { isAtDeskAtom, nearStopAtom, panelAtom, phaseAtom } from '@/atoms/ride'
import { bike, journey, shared, skipDive } from '@/components/3D/ride/journey'
import { angleAt, STOPS } from '@/components/3D/ride/map'
import { ContactLinks } from './Contact'
import { useCursorHandlers } from './Cursor'
import { Projects } from './Resume/Projects'
import { Talks } from './Resume/Talks'

const PANELS = {
  projects: { title: 'Projects', text: 'The open source projects I worked on', Content: Projects },
  talks: { title: 'Talks', text: 'The talks I gave here and there', Content: Talks },
  contact: {
    title: 'Contact',
    text: 'Send me a message, or find me on these sites',
    Content: ContactLinks
  }
}
const BADGE = 'rounded-xl bg-black/60 text-white backdrop-blur-sm'

/** Everything on top of the 3D scene that belongs to the trip: hints, stops, panels and the black screen. */
export function RideHud() {
  const phase = useAtomValue(phaseAtom)
  const isAtDesk = useAtomValue(isAtDeskAtom)
  const nearStop = useAtomValue(nearStopAtom)
  const [panel, setPanel] = useAtom(panelAtom)
  const isMenuOpen = useAtomValue(isSidebarOpenedAtom)
  const isInformationOpen = useAtomValue(showFullInformationAtom)
  const cursorHandlers = useCursorHandlers()
  const isCovered = panel || isMenuOpen || isInformationOpen

  // Enter opens the stop, Escape closes the panel
  useEffect(() => {
    const handleKeyDown = event => {
      if (event.key === 'Escape') setPanel(null)
      if (event.key !== 'Enter' || !nearStop || isCovered || event.target.closest?.('button, a'))
        return
      // The same key press must not reach the close button of the panel
      event.preventDefault()
      setPanel(nearStop)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [nearStop, isCovered])

  return (
    <>
      <Veil />
      {phase === 'dive' && !shared.isStill && (
        <button
          {...cursorHandlers}
          onClick={skipDive}
          className={`${BADGE} skip-squircle fixed bottom-6 right-6 z-10 px-5 py-3 text-base font-semibold`}
        >
          Skip intro
        </button>
      )}
      {phase === 'walk' && !isAtDesk && !isCovered && <Hint>Scroll to walk to the bike</Hint>}
      {phase === 'ride' && !isCovered && (
        <>
          <RideHint />
          <Signpost />
          {nearStop && (
            <button
              {...cursorHandlers}
              onClick={() => setPanel(nearStop)}
              className="skip-squircle fixed bottom-24 left-1/2 z-10 -translate-x-1/2 rounded-2xl bg-white px-6 py-4 text-lg font-bold text-gray-900 shadow-2xl"
            >
              Open {STOPS[nearStop].label}
              <kbd className="ml-3 rounded-md border border-gray-300 bg-gray-100 px-2 py-0.5 text-sm font-medium">
                Enter
              </kbd>
            </button>
          )}
        </>
      )}
      <AnimatePresence>
        {panel && <Panel key={panel} name={panel} onClose={() => setPanel(null)} />}
      </AnimatePresence>
    </>
  )
}

const Hint = ({ children }) => (
  <p
    className={`${BADGE} pointer-events-none fixed bottom-6 left-1/2 z-10 -translate-x-1/2 px-5 py-3 text-center`}
  >
    {children}
  </p>
)

/** Keys of the bike. It goes away after some metres. */
function RideHint() {
  const [isShown, setIsShown] = useState(true)
  useEffect(() => {
    const start = bike.ridden
    const timer = setInterval(() => {
      if (bike.ridden - start > 60) setIsShown(false)
    }, 500)
    return () => clearInterval(timer)
  }, [])
  if (!isShown) return null
  return (
    <Hint>
      Ride with W A S D or the arrow keys. Scroll to roll, Space to brake, B for the bell.
    </Hint>
  )
}

/** Direction and distance to each stop. */
function Signpost() {
  const rows = useRef({})
  useEffect(() => {
    let frame
    const update = () => {
      const turn = bike.heading - angleAt(bike.u)
      for (const [name, stop] of Object.entries(STOPS)) {
        const row = rows.current[name]
        if (!row) continue
        const [du, dv] = [stop.shop - bike.u, stop.v - bike.v]
        // The arrow points up when the stop is in front of the bike
        const angle = turn - Math.atan2(du, dv)
        row.arrow.style.transform = `rotate(${angle}rad)`
        row.text.textContent = `${Math.round(Math.hypot(du, dv))} m`
      }
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <ul className={`${BADGE} pointer-events-none fixed left-4 top-4 z-10 px-4 py-3 text-sm`}>
      {Object.entries(STOPS).map(([name, { label }]) => (
        <li
          key={name}
          className="flex items-center gap-3 py-0.5"
          ref={item => {
            if (item) rows.current[name] = { arrow: item.children[0], text: item.children[2] }
          }}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M7 1l5 11-5-3-5 3z" fill="#7fe0b4" />
          </svg>
          <span className="w-16 font-semibold">{label}</span>
          <span className="w-12 text-right tabular-nums" />
        </li>
      ))}
    </ul>
  )
}

function Panel({ name, onClose }) {
  const { title, text, Content } = PANELS[name]
  const cursorHandlers = useCursorHandlers()
  const close = useRef()
  useEffect(() => close.current.focus(), [])
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={event => event.target === event.currentTarget && onClose()}
    >
      <div className="relative max-h-[86vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl lg:p-8">
        <button
          {...cursorHandlers}
          ref={close}
          onClick={onClose}
          className="skip-squircle absolute right-4 top-4 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-800"
        >
          Close
        </button>
        <h2 className="text-3xl font-bold text-gray-900">{title}</h2>
        <p className="mb-6 mt-2 text-gray-600">{text}</p>
        <Content />
      </div>
    </motion.div>
  )
}

/** Black screen during a change of place. */
function Veil() {
  const element = useRef()
  useEffect(() => {
    let frame
    const update = () => {
      if (element.current) element.current.style.opacity = journey.veil
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <div ref={element} className="pointer-events-none fixed inset-0 z-[5] bg-black opacity-0" />
  )
}
