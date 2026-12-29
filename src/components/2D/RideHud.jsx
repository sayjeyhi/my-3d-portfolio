import { useEffect, useRef, useState } from 'react'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { gameAtom, isMutedAtom, restartAtom } from '@/atoms/game'
import { isSidebarOpenedAtom, showFullInformationAtom } from '@/atoms/menu'
import {
  captionAtom,
  isAtDeskAtom,
  nearStopAtom,
  panelAtom,
  phaseAtom,
  repliesAtom
} from '@/atoms/ride'
import { formatTime, isComplete, TULIPS } from '@/components/3D/ride/game'
import { bike, goToStart, journey, ringBell } from '@/components/3D/ride/journey'
import { answer } from '@/components/3D/ride/chat'
import { angleAt, nameAt, STOPS } from '@/components/3D/ride/map'
import { nearMiss } from '@/components/3D/ride/nearMiss'
import { muteSound, playFinish, startSound } from '@/components/3D/ride/sound'
import { changeCamera } from '@/components/3D/useControls'
import { isTouchDevice } from '@/loading'
import { ContactLinks } from './Contact'
import { Dialog } from './Dialog'
import { MiniMap } from './MiniMap'
import { Books } from './Resume/Books.jsx'
import { Projects } from './Resume/Projects'
import { Talks } from './Resume/Talks'
import { TouchControls } from './TouchControls'

const PANELS = {
  projects: { title: 'Projects', text: 'The open source projects I worked on', Content: Projects },
  talks: { title: 'Talks', text: 'The talks I gave here and there', Content: Talks },
  books: {
    title: 'Books',
    text: 'Free on GitHub. I wrote them back when AI could not write a book in minutes.',
    Content: Books
  },
  contact: {
    title: 'Contact',
    text: 'Send me a message, or find me on these sites',
    Content: ContactLinks
  }
}
const BADGE = 'rounded-xl bg-black/60 text-white backdrop-blur-sm'
const FINISH = 'finish'

/** Everything on top of the 3D scene that belongs to the trip: hints, stops, panels and the black screen. */
export function RideHud() {
  const phase = useAtomValue(phaseAtom)
  const isAtDesk = useAtomValue(isAtDeskAtom)
  const nearStop = useAtomValue(nearStopAtom)
  const [panel, setPanel] = useAtom(panelAtom)
  const [game, setGame] = useAtom(gameAtom)
  const isMenuOpen = useAtomValue(isSidebarOpenedAtom)
  const isInformationOpen = useAtomValue(showFullInformationAtom)
  const caption = useAtomValue(captionAtom)
  const replies = useAtomValue(repliesAtom)
  const isCovered = panel || isMenuOpen || isInformationOpen

  const openStop = name => {
    setPanel(name)
    setGame(old => (old.stops.includes(name) ? old : { ...old, stops: [...old.stops, name] }))
  }

  // Enter opens the stop
  useEffect(() => {
    const handleKeyDown = event => {
      if (event.key !== 'Enter' || !nearStop || isCovered || event.target.closest?.('button, a'))
        return
      // The same key press must not reach the close button of the panel
      event.preventDefault()
      openStop(nearStop)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [nearStop, isCovered])

  // The last tulip or the last stop ends the game, when no panel is open
  useEffect(() => {
    if (panel || game.isFinished || !isComplete(game)) return
    setGame(old => ({ ...old, isFinished: true }))
    setPanel(FINISH)
    playFinish()
  }, [panel, game])

  return (
    <>
      <Veil />
      {phase === 'walk' && !isAtDesk && !isCovered && (
        <Hint>
          {isTouchDevice ? 'Swipe up to walk to the bike' : 'Scroll or hold W to walk to the bike'}
        </Hint>
      )}
      {phase === 'ride' && !isCovered && (
        <>
          <RideHint />
          {isTouchDevice ? <ShortStatus game={game} /> : <Status game={game} />}
          {replies ? <Dialogue caption={caption} replies={replies} /> : <Caption text={caption} />}
          {!replies && !isTouchDevice && <Speed />}
          <NearMiss />
          {nearStop && (
            <button
              onClick={() => openStop(nearStop)}
              className="skip-squircle fixed left-1/2 top-[24%] z-10 font-display -translate-x-1/2 whitespace-nowrap rounded-2xl bg-white px-6 py-4 text-lg font-bold text-gray-900 shadow-2xl"
            >
              Open {STOPS[nearStop].label}
              {!isTouchDevice && (
                <kbd className="ml-3 rounded-md border border-gray-300 bg-gray-100 px-2 py-0.5 text-sm font-medium">
                  Enter
                </kbd>
              )}
            </button>
          )}
          {isTouchDevice && <TouchControls />}
        </>
      )}
      {phase !== 'dive' && !isCovered && <Settings isRiding={phase === 'ride'} />}
      {PANELS[panel] && <Panel key={panel} name={panel} onClose={() => setPanel(null)} />}
      {panel === FINISH && <Finish seconds={game.seconds} onClose={() => setPanel(null)} />}
    </>
  )
}

const Hint = ({ children }) => (
  <p
    className={`${BADGE} pointer-events-none fixed bottom-6 left-1/2 z-10 -translate-x-1/2 px-5 py-3 text-center text-base`}
  >
    {children}
  </p>
)

const KEYS = [
  ['W A S D', 'Ride'],
  ['Space', 'Brake'],
  ['C', 'Camera'],
  ['H', 'All controls']
]
/** All keys, for the list that opens with H. */
const ALL_KEYS = [
  ['W A S D', 'Ride and steer'],
  ['Space', 'Brake'],
  ['X', 'Hold to ride on one wheel'],
  ['V', 'Hold to ride with no hands'],
  ['B', 'Bell'],
  ['C', 'Camera'],
  ['M', 'Mute or unmute'],
  ['R', 'Start again'],
  ['Drag', 'Look around'],
  ['Enter', 'Open a shop'],
  ['1 2', 'Answer somebody'],
  ['H', 'Show or hide this list']
]

const Key = ({ children }) => (
  <kbd className="rounded bg-white px-1.5 py-0.5 font-sans text-xs font-bold text-gray-900">
    {children}
  </kbd>
)

/** The keys. They go away after some metres or seconds. */
function RideHint() {
  const [isShown, setIsShown] = useState(true)
  useEffect(() => {
    const start = bike.ridden
    const shown = performance.now()
    const timer = setInterval(() => {
      if (bike.ridden - start > 45 || performance.now() - shown > 14_000) setIsShown(false)
    }, 500)
    return () => clearInterval(timer)
  }, [])
  if (!isShown || isTouchDevice) return null
  return (
    <ul
      className={`${BADGE} pointer-events-none fixed left-1/2 top-32 z-10 hidden -translate-x-1/2 gap-5 px-5 py-2.5 text-sm md:flex lg:top-4`}
    >
      {KEYS.map(([key, label]) => (
        <li key={key} className="whitespace-nowrap">
          <Key>{key}</Key>
          <span className="ml-2">{label}</span>
        </li>
      ))}
    </ul>
  )
}

/** The list of all keys. The ride goes on while it is open. */
const Controls = () => (
  <section
    id="controls"
    aria-label="Controls"
    className={`${BADGE} pointer-events-none fixed right-4 top-20 z-10 w-72 px-4 py-3 text-sm`}
  >
    <ul>
      {ALL_KEYS.map(([key, label]) => (
        <li key={key} className="flex items-center gap-3 py-1">
          <span className="w-16 shrink-0 text-right">
            <Key>{key}</Key>
          </span>
          {label}
        </li>
      ))}
    </ul>
  </section>
)

/** What the people next to the bike say. The meaning of Dutch words is on the second line. */
function Caption({ text }) {
  if (!text) return null
  const [words, meaning] = text.split('\n')
  return (
    <p
      className={`${BADGE} pointer-events-none fixed bottom-[31%] left-1/2 z-10 w-max max-w-[80vw] -translate-x-1/2 px-4 py-2 text-center text-base font-medium md:bottom-9`}
    >
      {words}
      {meaning && <span className="block text-sm font-normal text-white/75">{meaning}</span>}
    </p>
  )
}

/**
 * A question to the visitor, and the answers to pick, also with the keys 1 and 2.
 * It is at the bottom right, where the speed and the chat button make place for it. On a phone it is above
 * the pedals. The meaning of Dutch words is on the second line.
 */
function Dialogue({ caption, replies }) {
  useEffect(() => {
    const handleKeyDown = ({ key, target }) => {
      if (target.closest?.('input, textarea, select, [contenteditable]')) return
      if (replies[key - 1]) answer(key - 1)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [replies])
  const [words, meaning] = caption?.split('\n') ?? []
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 right-0 h-[75vh] w-[min(60rem,100vw)] bg-[radial-gradient(farthest-side_at_100%_100%,rgb(0_0_0/0.62),rgb(0_0_0/0.3)_50%,transparent)] motion-safe:animate-appear"
      />
      <section
        data-dialogue
        aria-label="Dialogue"
        className={`pointer-events-none fixed z-20 flex flex-col items-end gap-4 text-right text-white ${
          isTouchDevice
            ? 'bottom-[14.5rem] right-4 max-w-[80vw] short:bottom-20 short:right-44 short:max-w-[45vw] short:gap-2'
            : 'bottom-8 right-8 max-w-[26rem]'
        }`}
      >
        {caption && (
          <p
            key={caption}
            className="text-lg font-semibold leading-snug [text-shadow:0_1px_4px_rgb(0_0_0/0.9)] motion-safe:animate-appear"
          >
            {words}
            {meaning && (
              <span className="mt-1 block text-sm font-normal text-white/85">{meaning}</span>
            )}
          </p>
        )}
        <div role="group" aria-label="Your answer" className="flex flex-col items-end gap-2">
          {replies.map((mine, i) => (
            <button
              key={mine}
              type="button"
              onClick={() => answer(i)}
              className={`${BADGE} skip-squircle flex min-h-[2.75rem] items-center gap-3 px-4 py-2 text-right text-base font-medium transition-colors hover:bg-white hover:text-gray-900 motion-safe:animate-appear`}
            >
              {mine}
              {!isTouchDevice && <Key>{i + 1}</Key>}
            </button>
          ))}
        </div>
      </section>
    </>
  )
}

const SHOWN_SECONDS = 2.2
/** Tells how close the bike passed somebody. */
function NearMiss() {
  const [text, setText] = useState(null)
  useEffect(() => {
    let { count } = nearMiss
    let hide
    const timer = setInterval(() => {
      if (nearMiss.count === count) return
      count = nearMiss.count
      setText(`${Math.round(nearMiss.last * 100)} cm`)
      clearTimeout(hide)
      hide = setTimeout(() => setText(null), SHOWN_SECONDS * 1000)
    }, 100)
    return () => {
      clearInterval(timer)
      clearTimeout(hide)
    }
  }, [])
  if (!text) return null
  return (
    <p
      role="status"
      className={`${BADGE} pointer-events-none fixed left-1/2 top-[30%] z-10 -translate-x-1/2 px-4 py-2 font-display text-lg font-bold`}
    >
      Close one <span className="ml-1 text-amber-300">{text}</span>
    </p>
  )
}

/** Turn of the arrow to a stop, 0 is straight ahead, and the distance in metres. */
function wayTo({ shop, v }) {
  const [du, dv] = [shop - bike.u, v - bike.v]
  return {
    angle: bike.heading - angleAt(bike.u) - Math.atan2(du, dv),
    distance: Math.hypot(du, dv)
  }
}

const Arrow = ({ color }) => (
  <svg width="18" height="18" viewBox="0 0 14 14" aria-hidden="true">
    <circle cx="7" cy="7" r="7" fill={color} />
    <path d="M7 1.5l3.6 8.6L7 8.2l-3.6 1.9z" fill="#fff" />
  </svg>
)

/** One line for a phone: the tulips and the closest shop that is not visited yet. */
function ShortStatus({ game }) {
  const [name, setName] = useState(null)
  const row = useRef()
  useEffect(() => {
    let frame
    const update = () => {
      const [closest] = Object.keys(STOPS)
        .filter(stop => !game.stops.includes(stop))
        .map(stop => ({ stop, ...wayTo(STOPS[stop]) }))
        .sort((a, b) => a.distance - b.distance)
      setName(closest?.stop ?? null)
      if (closest && row.current) {
        row.current.children[0].style.transform = `rotate(${closest.angle}rad)`
        row.current.children[2].textContent = `${Math.round(closest.distance)} m`
      }
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [game.stops])
  return (
    <section
      aria-label="Your ride"
      className={`${BADGE} pointer-events-none fixed left-4 top-4 z-10 flex h-12 items-center gap-3 px-3 font-display text-sm font-semibold`}
    >
      <span aria-label={`${game.tulips.length} of ${TULIPS.length} tulips`}>
        <span aria-hidden="true">🌷 </span>
        {game.tulips.length}/{TULIPS.length}
      </span>
      {name && (
        <span ref={row} className="flex items-center gap-2 border-l border-white/25 pl-3">
          <Arrow color={STOPS[name].color} />
          <span>{STOPS[name].label}</span>
          <span className="w-10 text-right tabular-nums" />
        </span>
      )}
    </section>
  )
}

/** Progress of the game, the direction and distance to each stop, and the map. */
function Status({ game }) {
  const rows = useRef({})
  useEffect(() => {
    let frame
    const update = () => {
      for (const [name, stop] of Object.entries(STOPS)) {
        const row = rows.current[name]
        if (!row) continue
        const { angle, distance } = wayTo(stop)
        row.arrow.style.transform = `rotate(${angle}rad)`
        row.text.textContent = `${Math.round(distance)} m`
      }
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <>
      <section
        aria-label="Your ride"
        className={`${BADGE} pointer-events-none fixed left-4 top-4 z-10 w-56 px-3 py-2 font-display text-sm`}
      >
        <ul>
          {Object.entries(STOPS).map(([name, { label, color }]) => (
            <li
              key={name}
              className="flex items-center gap-2.5 py-0.5"
              ref={item => {
                if (item) rows.current[name] = { arrow: item.children[0], text: item.children[2] }
              }}
            >
              <Arrow color={color} />
              <span className="flex-1 font-semibold">
                {label}
                {game.stops.includes(name) && (
                  <span className="ml-2 text-emerald-300" aria-label="visited">
                    ✓
                  </span>
                )}
              </span>
              <span className="text-right tabular-nums" />
            </li>
          ))}
        </ul>
      </section>
      <section
        aria-label="Where you are"
        className="pointer-events-none fixed bottom-6 left-6 z-10 text-white [text-shadow:0_1px_5px_rgb(0_0_0/0.85)]"
      >
        <p className="flex items-center gap-3 font-display text-2xl font-bold leading-tight">
          <span aria-hidden="true" className="h-3 w-3 rounded-full bg-amber-400" />
          Twelve tulips
        </p>
        <p className="mb-4 mt-1 text-sm">
          <span aria-live="polite">
            {game.tulips.length} of {TULIPS.length} tulips
          </span>{' '}
          and {game.stops.length} of {Object.keys(STOPS).length} shops, in{' '}
          <span className="tabular-nums">{formatTime(game.seconds)}</span>
        </p>
        <div className="flex items-center gap-4">
          <MiniMap tulips={game.tulips} />
          <PlaceName />
        </div>
      </section>
    </>
  )
}

function PlaceName() {
  const [[street, around], setPlace] = useState(() => nameAt(bike.u, bike.v))
  useEffect(() => {
    const timer = setInterval(() => {
      const next = nameAt(bike.u, bike.v)
      setPlace(old => (old.join() === next.join() ? old : next))
    }, 300)
    return () => clearInterval(timer)
  }, [])
  return (
    <p className="leading-snug">
      <span className="block font-display text-lg font-semibold">{street}</span>
      <span className="text-sm">{around}</span>
    </p>
  )
}

function Speed() {
  const number = useRef()
  useEffect(() => {
    const timer = setInterval(() => {
      number.current.textContent = Math.round(Math.abs(bike.speed) * 3.6)
    }, 100)
    return () => clearInterval(timer)
  }, [])
  return (
    <p className="pointer-events-none fixed bottom-28 right-6 z-10 font-display text-white [text-shadow:0_1px_5px_rgb(0_0_0/0.85)]">
      <span ref={number} className="text-4xl font-bold tabular-nums">
        0
      </span>
      <span className="ml-2 text-lg">km/h</span>
    </p>
  )
}

const ICON = `${BADGE} skip-squircle flex h-12 w-12 items-center justify-center`

/** Buttons for the sound and the camera. On a phone they are next to the chat button. */
function Settings({ isRiding }) {
  const [isMuted, setIsMuted] = useAtom(isMutedAtom)
  // A phone has little space, so its buttons are behind one button
  const [isOpen, setIsOpen] = useState(!isTouchDevice)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  useEffect(() => {
    const handleKeyDown = event => {
      const isShortcut = event.metaKey || event.ctrlKey || event.altKey || event.repeat
      if (isShortcut || event.target.closest?.('input, textarea')) return
      if (event.code === 'KeyH') setIsHelpOpen(old => !old)
      if (event.code === 'KeyM') {
        startSound()
        setIsMuted(old => !old)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [setIsMuted])
  useEffect(() => muteSound(isMuted), [isMuted])
  // A button that keeps the focus would catch the space bar, and that is the brake
  const handle = action => event => {
    event.currentTarget.blur()
    action()
  }
  return (
    <div
      className={`fixed z-10 flex gap-3 ${
        isTouchDevice ? 'bottom-6 right-28' : 'right-[5.5rem] top-4'
      }`}
    >
      {isOpen && isRiding && isTouchDevice && (
        <button className={ICON} onClick={ringBell} aria-label="Ring the bell">
          <Icon path="M5 16h14l-1.6-2.6V10a5.4 5.4 0 0 0-10.8 0v3.4zM10 19.2a2.2 2.2 0 0 0 4 0M12 4.6V3" />
        </button>
      )}
      {isOpen && isRiding && isTouchDevice && (
        <button className={ICON} onClick={handle(changeCamera)} aria-label="Change the camera (C)">
          <Icon path="M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" />
        </button>
      )}
      {isOpen && isTouchDevice && (
        <button
          className={ICON}
          aria-pressed={isMuted}
          aria-label="Mute the sound"
          onClick={handle(() => {
            startSound()
            setIsMuted(!isMuted)
          })}
        >
          <Icon
            path={
              isMuted
                ? 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5m0-5l-5 5'
                : 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11'
            }
          />
        </button>
      )}
      {isRiding && !isTouchDevice && (
        <button
          className={ICON}
          aria-expanded={isHelpOpen}
          aria-controls="controls"
          aria-label="Show all controls (H)"
          onClick={handle(() => setIsHelpOpen(!isHelpOpen))}
        >
          <Icon path="M9 9.2a3 3 0 1 1 4.4 2.6c-.9.5-1.4 1.1-1.4 2.2M12 17.6h.01" />
        </button>
      )}
      {isRiding && isHelpOpen && !isTouchDevice && <Controls />}
      {isTouchDevice && (
        <button
          className={ICON}
          aria-expanded={isOpen}
          aria-label="More buttons"
          onClick={() => setIsOpen(!isOpen)}
        >
          <Icon path={isOpen ? 'M6 6l12 12M18 6L6 18' : 'M5 12h.01M12 12h.01M19 12h.01'} />
        </button>
      )}
    </div>
  )
}

const Icon = ({ path }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d={path}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

function Panel({ name, onClose }) {
  const { title, text, Content } = PANELS[name]
  return (
    <Dialog title={title} text={text} onClose={onClose}>
      <Content />
    </Dialog>
  )
}

function Finish({ seconds, onClose }) {
  const restart = useSetAtom(restartAtom)
  const button = 'skip-squircle rounded-xl px-5 py-3 text-base font-semibold'
  return (
    <Dialog
      title="Your crate is full!"
      text={`You found all ${TULIPS.length} tulips and visited all shops in ${formatTime(
        seconds
      )}.`}
      onClose={onClose}
      isSmall
    >
      <div className="flex flex-wrap gap-3">
        <button className={`${button} bg-emerald-700 text-white`} onClick={onClose}>
          Keep riding
        </button>
        <button
          className={`${button} border border-gray-300 text-gray-900`}
          onClick={() => {
            // The bike is still at the last tulip, so the new game begins at the start
            goToStart(restart)
            onClose()
          }}
        >
          Start again
        </button>
      </div>
    </Dialog>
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
