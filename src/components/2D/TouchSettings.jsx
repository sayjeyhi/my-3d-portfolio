import { useState } from 'react'
import { useAtom } from 'jotai'
import { isMutedAtom } from '@/atoms/game'
import { journey } from '@/components/3D/ride/journey'
import { startSound } from '@/components/3D/ride/sound'
import { isTilting, setTilt } from '@/components/3D/useControls'

const TILT_ERRORS = {
  insecure: 'The browser only gives motion sensors to pages on HTTPS.',
  denied: 'Motion access was refused. Allow it in the settings of the browser.'
}

function Toggle({ label, text, isOn, onChange }) {
  return (
    <button
      role="switch"
      aria-checked={isOn}
      onClick={() => onChange(!isOn)}
      className="flex w-full items-center justify-between gap-4 rounded-xl bg-white/10 px-4 py-3 text-left"
    >
      <span>
        <span className="block text-base font-semibold">{label}</span>
        {text && <span className="block text-sm text-white/70">{text}</span>}
      </span>
      <span
        className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${
          isOn ? 'bg-emerald-500' : 'bg-white/30'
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

/** The gear on a phone. It opens a list of switches for the sound, the camera and the steering. */
export function TouchSettings({ isRiding }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isMuted, setIsMuted] = useAtom(isMutedAtom)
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
    <>
      <button
        aria-label="Settings"
        onClick={() => setIsOpen(true)}
        className="skip-squircle fixed left-4 top-20 z-10 flex h-12 w-12 items-center justify-center rounded-xl bg-black/60 text-white backdrop-blur-sm"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Settings"
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="flex max-h-full w-full max-w-sm flex-col gap-3 overflow-y-auto rounded-2xl bg-gray-900 p-4 text-white shadow-2xl"
            onClick={event => event.stopPropagation()}
          >
            <h2 className="font-display text-xl font-bold">Settings</h2>
            <Toggle
              label="Sound"
              isOn={!isMuted}
              onChange={isOn => {
                startSound()
                setIsMuted(!isOn)
              }}
            />
            {isRiding && (
              <Toggle
                label="View from behind"
                text="Off is the view from the eyes"
                isOn={isThird}
                onChange={isOn => {
                  journey.isThirdPerson = isOn
                  setIsThird(isOn)
                }}
              />
            )}
            {isRiding && (
              <Toggle
                label="Steer by tilting the phone"
                text="Turn the phone like a wheel"
                isOn={isTilt}
                onChange={changeTilt}
              />
            )}
            {error && (
              <p role="alert" className="text-sm text-amber-300">
                {error}
              </p>
            )}
            <button
              onClick={() => setIsOpen(false)}
              className="mt-1 rounded-xl bg-white px-4 py-3 font-bold text-gray-900"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  )
}
