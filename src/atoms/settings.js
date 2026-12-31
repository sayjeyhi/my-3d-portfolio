import { atom } from 'jotai'
import { DEFAULTS, repair, settings } from '@/components/3D/ride/settings'
import { read, savedAtom } from './game'

const SETTINGS = 'amsterdam-ride-settings'

const saved = savedAtom(SETTINGS, Object.assign(settings, repair(read(SETTINGS))))

/** What the visitor chose in the settings. A write takes only the changed values, and the scene gets them at once. */
export const settingsAtom = atom(
  get => get(saved),
  (get, set, change) => {
    const next = { ...get(saved), ...change }
    Object.assign(settings, next)
    set(saved, next)
  }
)
export const resetSettingsAtom = atom(null, (get, set) => set(settingsAtom, DEFAULTS))
