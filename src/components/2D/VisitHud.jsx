import { useEffect, useRef, useState } from 'react'
import { useAtomValue } from 'jotai'
import { isSidebarOpenedAtom, showFullInformationAtom } from '@/atoms/menu'
import { panelAtom, phaseAtom } from '@/atoms/ride'
import { targetAtom, talkAtom } from '@/atoms/visit'
import { driveCar, rideBike } from '@/components/3D/ride/journey'
import { enterOffice, leaveOffice, visit } from '@/components/3D/ride/visit'
import { isTouchDevice } from '@/loading'
import { Hold, Stick } from './TouchControls'

const BADGE = 'rounded-xl bg-black/60 text-white backdrop-blur-sm'
const KEY = 'rounded bg-white px-1.5 py-0.5 font-sans text-xs font-bold text-gray-900'

/** What the label at the door and at the bike say, and what a click does. */
const TARGETS = {
  door: { key: 'O', text: 'Open', act: enterOffice },
  bike: { key: 'E', text: 'Ride', act: rideBike },
  car: { key: 'E', text: 'Drive', act: driveCar }
}

/**
 * The label of the thing that the visitor can use, like the button prompt in a game. It hangs at the door handle
 * while that is in the picture, and stays at the bottom when the camera looks away.
 */
function Label({ kind }) {
  const element = useRef()
  useEffect(() => {
    let frame
    const update = () => {
      const { x, y, isOnScreen } = visit.label
      if (element.current)
        element.current.style.transform = isOnScreen
          ? `translate(${x}px, ${y}px) translate(14px, -50%)`
          : `translate(${window.innerWidth / 2}px, ${
              window.innerHeight * 0.72
            }px) translate(-50%, -50%)`
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [kind])
  const { key, text, act } = TARGETS[kind]
  return (
    <div
      ref={element}
      className="pointer-events-none fixed left-0 top-0 z-10 will-change-transform"
    >
      <button
        type="button"
        onClick={act}
        aria-label={`${text} (${key})`}
        className="pointer-events-auto flex items-center gap-3 motion-safe:animate-appear"
      >
        <span className="grid h-10 w-10 place-items-center rounded-full border-[3px] border-white bg-black/55 font-display text-lg font-extrabold text-white shadow-lg">
          {isTouchDevice ? '●' : key}
        </span>
        <span className="font-display text-2xl font-extrabold uppercase tracking-wide text-white [text-shadow:0_2px_6px_rgb(0_0_0/0.85)]">
          {text}
        </span>
      </button>
    </div>
  )
}

/** The keys for the walk. They go away after a while. */
let wasHinted = false
function WalkHint() {
  const [isShown, setIsShown] = useState(!wasHinted)
  useEffect(() => {
    wasHinted = true
    const timer = setTimeout(() => setIsShown(false), 16_000)
    return () => clearTimeout(timer)
  }, [])
  if (!isShown) return null
  return (
    <div
      className={`${BADGE} pointer-events-none fixed left-1/2 top-24 z-10 -translate-x-1/2 px-5 py-3 text-center text-base motion-safe:animate-appear lg:top-6`}
    >
      <p className="font-display text-lg font-bold">Jafar Rezaei&apos;s office</p>
      <p className="mt-1 text-sm text-white/85">
        {isTouchDevice ? (
          'Walk to the green door with the stick'
        ) : (
          <>
            Walk to the green door. <kbd className={KEY}>W A S D</kbd> walk,{' '}
            <kbd className={KEY}>Shift</kbd> run, drag to look around
          </>
        )}
      </p>
    </div>
  )
}

/** Jafar speaks, and the visitor picks an answer, also with the keys 1 to 5. */
function Talk({ talk }) {
  const { who, caption, answers } = talk
  useEffect(() => {
    const handleKeyDown = event => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target.closest?.('input, textarea, select, [contenteditable]')) return
      const place = Number(event.key) - 1
      if (answers && place >= 0 && place < answers.length) visit.pick = place
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [answers])
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-[55vh] bg-gradient-to-t from-black/70 via-black/35 to-transparent motion-safe:animate-appear"
      />
      <section
        aria-label="Talk"
        className="pointer-events-none fixed bottom-6 left-1/2 z-20 flex w-[min(44rem,94vw)] -translate-x-1/2 flex-col items-center gap-4 text-center text-white"
      >
        <div key={caption} className="motion-safe:animate-appear">
          <p className="font-display text-sm font-bold uppercase tracking-widest text-amber-300">
            {who === 'me' ? 'You' : 'Jafar'}
          </p>
          <p className="mt-1 text-xl font-semibold leading-snug [text-shadow:0_1px_5px_rgb(0_0_0/0.9)] md:text-2xl">
            {caption}
          </p>
        </div>
        {answers && (
          <div
            role="group"
            aria-label="Your answer"
            className="flex w-full flex-col items-stretch gap-2"
          >
            {answers.map((words, i) => (
              <button
                key={words}
                type="button"
                onClick={() => (visit.pick = i)}
                className={`${BADGE} skip-squircle pointer-events-auto flex min-h-[2.75rem] items-center gap-3 px-4 py-2 text-left text-base font-medium transition-colors hover:bg-white hover:text-gray-900 motion-safe:animate-appear`}
              >
                {!isTouchDevice && <kbd className={KEY}>{i + 1}</kbd>}
                <span>{words}</span>
              </button>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

/** Leave the office in the middle of a talk. */
function StepOutside() {
  useEffect(() => {
    const handleKeyDown = event => {
      if (event.code === 'Escape' && !event.repeat) leaveOffice()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
  return (
    <button
      type="button"
      onClick={leaveOffice}
      className={`${BADGE} skip-squircle pointer-events-auto fixed left-4 top-4 z-20 flex items-center gap-2 px-4 py-2 text-sm font-medium transition-colors hover:bg-white hover:text-gray-900`}
    >
      {!isTouchDevice && <kbd className={KEY}>Esc</kbd>}
      Step outside
    </button>
  )
}

/** The walk in front of the office, the label at the door and the talk inside. */
export function VisitHud() {
  const phase = useAtomValue(phaseAtom)
  const target = useAtomValue(targetAtom)
  const talk = useAtomValue(talkAtom)
  const panel = useAtomValue(panelAtom)
  const isMenuOpen = useAtomValue(isSidebarOpenedAtom)
  const isInformationOpen = useAtomValue(showFullInformationAtom)
  const isCovered = Boolean(panel || isMenuOpen || isInformationOpen)
  if (isCovered) return null
  return (
    <>
      {phase === 'street' && (
        <>
          <WalkHint />
          {target && <Label kind={target} />}
          {isTouchDevice && (
            <>
              <div className="fixed bottom-8 left-4 z-10 h-[11.5rem] w-[11.5rem]">
                <Stick />
              </div>
              <Hold
                name="run"
                label="Run"
                className="fixed bottom-8 right-4 z-10 h-24 w-24 text-lg"
              >
                Run
              </Hold>
            </>
          )}
        </>
      )}
      {phase === 'visit' && (
        <>
          <StepOutside />
          {talk && <Talk talk={talk} />}
        </>
      )}
    </>
  )
}
