/**
 * The light of the city at an hour of the day. No three.js in here, so the tests can use it. Colours are linear.
 * At NOON it is the light of the photo of the sky, and all other hours are made from it.
 */
export const NOON = 13
const [SUNRISE, SUNSET] = [6, 20]
/** Direction to the sun at NOON. The photo of the sky is turned so that its sun is at the same place. */
export const SUN = (() => {
  const [x, y, z] = [-0.37, 0.743, 0.557]
  const length = Math.hypot(x, y, z)
  return [x / length, y / length, z / length]
})()
const HIGHEST = Math.asin(SUN[1])
const NOON_TURN = Math.atan2(SUN[0], SUN[2])
/** Radians that the sun turns in one hour. */
const PACE = (Math.PI / 12) * 0.85
/** The sun does not go lower than this, or the shadows would have no end. */
const LOWEST = 0.1
const MOON = [0.52, 0.72, -0.46]

const SUN_COLORS = { day: [1, 0.88, 0.686], low: [1, 0.42, 0.14] }
const MOON_COLOR = [0.5, 0.66, 1]
/** Strength of the light of the sky as a colour. */
const SKY = { day: [1, 1, 1], low: [0.52, 0.42, 0.44], night: [0.09, 0.115, 0.18] }
const HAZE = {
  day: [0.223, 0.309, 0.434],
  low: [0.36, 0.2, 0.15],
  night: [0.0065, 0.0095, 0.02]
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
export const smoothstep = (value, low, high) => {
  const t = clamp((value - low) / (high - low), 0, 1)
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a + (b - a) * t
const mixAll = (a, b, t) => a.map((value, i) => mix(value, b[i], t))
/** Between the colours of the day, of a low sun, and of the night. */
const blend = ({ day, low, night = low }, high, dark) => mixAll(mixAll(low, day, high), night, dark)

/** Height of the sun over the horizon in radians. Below 0 it is under it. */
export function sunHeight(hour) {
  const middle = (SUNRISE + SUNSET) / 2
  const half = (SUNSET - SUNRISE) / 2
  // From midnight to midnight, with NOON in the middle
  const away = ((((hour - middle + 12) % 24) + 24) % 24) - 12
  if (Math.abs(away) <= half) return HIGHEST * Math.cos((away / half) * (Math.PI / 2))
  return -0.6 * Math.sin(((Math.abs(away) - half) / (12 - half)) * (Math.PI / 2))
}

/**
 * The light at an hour: `night` is 0 on a clear day and 1 when it is dark, `low` is 1 when the sun is at the horizon.
 * `sun` is the brightest light of the sky, so at night it is the moon.
 */
export function daylightAt(hour) {
  const height = sunHeight(hour)
  const night = smoothstep(-height, -0.1, 0.16)
  const high = smoothstep(height, 0.05, 0.6)
  const low = smoothstep(height, -0.22, 0.02) * (1 - smoothstep(height, 0.12, 0.5))
  // The sun goes down before the moon gives light, so the shadows never jump
  const isMoon = height < -0.04
  const strength = isMoon
    ? 0.32 * smoothstep(-height, 0.06, 0.25)
    : mix(1.1, 2.35, high) * smoothstep(height, -0.03, 0.1)
  const [up, turn] = [Math.max(height, LOWEST), NOON_TURN - (hour - NOON) * PACE]
  return {
    night,
    low,
    high,
    sun: {
      direction: isMoon
        ? MOON
        : [Math.cos(up) * Math.sin(turn), Math.sin(up), Math.cos(up) * Math.cos(turn)],
      color: isMoon ? MOON_COLOR : mixAll(SUN_COLORS.low, SUN_COLORS.day, high),
      strength
    },
    /** Where the bright part of the sky is, also when the sun is under the horizon. */
    glow: [Math.sin(turn), Math.cos(turn)],
    sky: blend(SKY, high, night),
    haze: blend(HAZE, high, night),
    /** The eye opens in the dark. */
    exposure: mix(1.12, 1.35, night)
  }
}

/** The way from one hour to another over midnight or not, the shorter one. */
export function moveHour(hour, goal, share) {
  const way = ((((goal - hour + 12) % 24) + 24) % 24) - 12
  const next = Math.abs(way) < 0.004 ? goal : hour + way * share
  return ((next % 24) + 24) % 24
}

/** An hour as 13:30. */
export function hourText(hour) {
  const minutes = Math.round((hour % 24) * 60) % 1440
  return [Math.floor(minutes / 60), minutes % 60]
    .map(value => String(value).padStart(2, '0'))
    .join(':')
}
