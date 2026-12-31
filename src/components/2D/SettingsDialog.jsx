import { useEffect, useId, useRef, useState } from 'react'
import { useAtom, useSetAtom } from 'jotai'
import { isMutedAtom } from '@/atoms/game'
import { resetSettingsAtom, settingsAtom } from '@/atoms/settings'
import { hourText } from '@/components/3D/ride/daylight'
import { journey } from '@/components/3D/ride/journey'
import { startSound } from '@/components/3D/ride/sound'
import { isTilting, setTilt } from '@/components/3D/useControls'
import { isTouchDevice } from '@/loading'

const TILT_ERRORS = {
  insecure: 'The browser only gives motion sensors to pages on HTTPS.',
  denied: 'Motion access was refused. Allow it in the settings of the browser.'
}
const TIMES = [
  { label: 'Morning', hour: 8 },
  { label: 'Day', hour: 13 },
  { label: 'Sunset', hour: 19.5 },
  { label: 'Night', hour: 22.5 }
]
const SOUNDS = [
  ['city', 'Street and weather'],
  ['voices', 'Voices'],
  ['bike', 'Bike']
]
/** The slider does not reach 24, because that is 0 again. */
const LAST_HOUR = 23.75

const Group = ({ title, children }) => (
  <section className="border-t border-white/15 py-4 first:border-t-0">
    <h3 className="mb-2 font-display text-lg font-semibold">{title}</h3>
    <div className="flex flex-col gap-2">{children}</div>
  </section>
)

function Toggle({ label, text, isOn, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      onClick={() => onChange(!isOn)}
      className="flex min-h-[2.75rem] w-full items-center justify-between gap-4 text-left"
    >
      <span>
        <span className="block text-base font-medium">{label}</span>
        {text && <span className="block text-sm text-white/70">{text}</span>}
      </span>
      <span
        className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${
          isOn ? 'bg-primary' : 'bg-white/25'
        }`}
      >
        <span
          className={`h-5 w-5 rounded-full bg-white transition-transform ${
            isOn ? 'translate-x-5' : ''
          }`}
        />
      </span>
    </button>
  )
}

function Volume({ label, value, isOff, onChange }) {
  const id = useId()
  const percent = Math.round(value * 100)
  return (
    <div className={`flex items-center gap-4 ${isOff ? 'opacity-50' : ''}`}>
      <label htmlFor={id} className="w-36 shrink-0 text-base font-medium">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min="0"
        max="100"
        step="5"
        value={percent}
        disabled={isOff}
        aria-valuetext={`${percent} percent`}
        onChange={event => onChange(event.target.value / 100)}
        className="game-range min-w-0 flex-1"
        style={{ '--filled': `${percent}%` }}
      />
      <span className="w-10 shrink-0 text-right text-sm tabular-nums">{percent}</span>
    </div>
  )
}

/** The time of the day: a clock, a slider with the colours of the sky, and four times to pick. */
function Time({ hour, onChange }) {
  return (
    <Group title="Time of day">
      <div className="flex items-center gap-4">
        <output className="w-20 shrink-0 font-display text-3xl font-bold tabular-nums">
          {hourText(hour)}
        </output>
        <input
          type="range"
          min="0"
          max={LAST_HOUR}
          step="0.25"
          value={hour}
          aria-label="Time of day"
          aria-valuetext={hourText(hour)}
          onChange={event => onChange(Number(event.target.value))}
          className="game-range game-range--sky min-w-0 flex-1"
        />
      </div>
      <div className="grid grid-cols-4 gap-2">
        {TIMES.map(({ label, hour: time }) => (
          <button
            key={label}
            type="button"
            aria-pressed={hour === time}
            onClick={() => onChange(time)}
            className={`skip-squircle rounded-lg px-1 py-2.5 text-sm font-semibold transition-colors ${
              hour === time ? 'bg-white text-gray-900' : 'bg-white/15 hover:bg-white/25'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </Group>
  )
}

/** The view and the steering, only for a phone. */
function Phone() {
  const [isTilt, setIsTilt] = useState(isTilting)
  const [isThird, setIsThird] = useState(journey.isThirdPerson)
  const [error, setError] = useState(null)
  const changeTilt = async next => {
    setError(null)
    try {
      setIsTilt(await setTilt(next))
    } catch (failure) {
      setIsTilt(false)
      setError(TILT_ERRORS[failure.message] ?? 'This phone has no motion sensor.')
    }
  }
  return (
    <Group title="Ride">
      <Toggle
        label="View from behind"
        text="Off is the view from the eyes"
        isOn={isThird}
        onChange={isOn => {
          journey.isThirdPerson = isOn
          setIsThird(isOn)
        }}
      />
      <Toggle
        label="Steer by tilting the phone"
        text="Turn the phone like a wheel"
        isOn={isTilt}
        onChange={changeTilt}
      />
      {error && (
        <p role="alert" className="text-sm text-amber-300">
          {error}
        </p>
      )}
    </Group>
  )
}

/** The settings of the game. The city behind the window stays sharp, so each change of the light is visible at once. */
export function SettingsDialog({ onClose }) {
  const element = useRef()
  const [settings, change] = useAtom(settingsAtom)
  const [isMuted, setIsMuted] = useAtom(isMutedAtom)
  const reset = useSetAtom(resetSettingsAtom)
  const { hour, isRainAllowed, isAlwaysRaining, isTalkAllowed, volumes } = settings

  useEffect(() => {
    const { current } = element
    current.showModal()
    return () => current.close()
  }, [])

  return (
    <dialog
      ref={element}
      aria-labelledby="settings-title"
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
      onClick={event => event.target === event.currentTarget && onClose()}
      onKeyDown={event => event.code === 'KeyP' && !event.repeat && onClose()}
      className="settings-dialog pointer-events-auto mx-auto mb-4 mt-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-gray-950/80 p-0 text-white shadow-2xl backdrop-blur-xl md:my-auto md:mr-4"
    >
      <div className="px-6 pb-6">
        <header className="sticky top-0 z-10 -mx-6 flex items-center justify-between bg-gray-950/90 px-6 py-4">
          <h2 id="settings-title" className="font-display text-2xl font-bold">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="skip-squircle rounded-lg bg-white px-4 py-2 text-sm font-bold text-gray-900"
          >
            Done
          </button>
        </header>
        <Time hour={hour} onChange={next => change({ hour: next })} />
        <Group title="Sound">
          <Toggle
            label="Sound"
            isOn={!isMuted}
            onChange={isOn => {
              startSound()
              setIsMuted(!isOn)
            }}
          />
          {SOUNDS.map(([name, label]) => (
            <Volume
              key={name}
              label={label}
              value={volumes[name]}
              isOff={isMuted}
              onChange={value => change({ volumes: { ...volumes, [name]: value } })}
            />
          ))}
        </Group>
        <Group title="City">
          <Toggle
            label="Rain"
            text="Showers come and go"
            isOn={isRainAllowed}
            onChange={isOn =>
              change(
                isOn ? { isRainAllowed: true } : { isRainAllowed: false, isAlwaysRaining: false }
              )
            }
          />
          <Toggle
            label="Rain all the time"
            text="The shower never stops"
            isOn={isRainAllowed && isAlwaysRaining}
            onChange={isOn =>
              change(
                isOn ? { isRainAllowed: true, isAlwaysRaining: true } : { isAlwaysRaining: false }
              )
            }
          />
          <Toggle
            label="Dialogues"
            text="People on the street talk to you"
            isOn={isTalkAllowed}
            onChange={isOn => change({ isTalkAllowed: isOn })}
          />
        </Group>
        {isTouchDevice && journey.phase === 'ride' && <Phone />}
        <button
          type="button"
          onClick={() => reset()}
          className="skip-squircle w-full rounded-lg bg-white/15 px-4 py-3 text-base font-semibold hover:bg-white/25"
        >
          Back to the first settings
        </button>
      </div>
    </dialog>
  )
}
