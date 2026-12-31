/** Seconds of a dry time and of a shower: [shortest, longest]. */
const DRY = [75, 130]
const SHOWER = [38, 60]
const FIRST_SHOWER = 55
/** Seconds in which the rain gets strong, the streets get wet, and they dry again. */
const START = 9
const SOAK = 24
const DRYING = 60

/** `rain` and `wet` go from 0 to 1. When `wet` is 0, only the puddles in the lowest places are left. */
export const createWeather = () => ({ rain: 0, wet: 0, isRaining: false, left: FIRST_SHOWER })

/** Seconds until the first shower after the visitor allows the rain again. */
const SOON = 3

/**
 * Changes the weather. Showers come and go, and the streets follow them later. Without `canRain` the shower of now
 * ends, and no other one comes. With `isAlways` the shower never ends.
 */
export function moveWeather(weather, step, random = Math.random, canRain = true, isAlways = false) {
  weather.left -= step
  if (!canRain) Object.assign(weather, { isRaining: false, left: SOON })
  else if (isAlways) Object.assign(weather, { isRaining: true, left: SHOWER[1] })
  else if (weather.left <= 0) {
    weather.isRaining = !weather.isRaining
    const [shortest, longest] = weather.isRaining ? SHOWER : DRY
    weather.left = shortest + (longest - shortest) * random()
  }
  const change = weather.isRaining ? step / START : -step / START
  weather.rain = clamp(weather.rain + change)
  weather.wet = clamp(
    weather.wet + (weather.rain > 0.3 ? (step / SOAK) * weather.rain : -step / DRYING)
  )
  return weather
}

const clamp = value => Math.min(1, Math.max(0, value))
