/** What the visitor sets in the settings. The first values are the city as it is on a clear day. */
export const DEFAULTS = {
  /** Time of the day in hours, 0 to 24. */
  hour: 13,
  /** Showers come and go. Without it the sky stays clear. */
  isRainAllowed: true,
  /** It rains all the time. This needs `isRainAllowed`. */
  isAlwaysRaining: false,
  /** People speak to the visitor and to each other. */
  isTalkAllowed: true,
  /** Loudness of the groups of sounds, 0 to 1. */
  volumes: { city: 1, voices: 1, bike: 1 }
}

/** The settings that count now. The page writes them, and the scene reads them in each frame. */
export const settings = { ...DEFAULTS }

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const isNumber = value => typeof value === 'number' && Number.isFinite(value)

/** Saved settings can be old or broken. Each wrong or missing value gets its first value. */
export function repair(saved) {
  const { hour, isRainAllowed, isAlwaysRaining, isTalkAllowed, volumes } = saved ?? {}
  const flag = (value, first) => (typeof value === 'boolean' ? value : first)
  return {
    hour: isNumber(hour) ? ((hour % 24) + 24) % 24 : DEFAULTS.hour,
    isRainAllowed: flag(isRainAllowed, DEFAULTS.isRainAllowed),
    isAlwaysRaining: flag(isAlwaysRaining, DEFAULTS.isAlwaysRaining),
    isTalkAllowed: flag(isTalkAllowed, DEFAULTS.isTalkAllowed),
    volumes: Object.fromEntries(
      Object.entries(DEFAULTS.volumes).map(([name, first]) => [
        name,
        isNumber(volumes?.[name]) ? clamp(volumes[name], 0, 1) : first
      ])
    )
  }
}
