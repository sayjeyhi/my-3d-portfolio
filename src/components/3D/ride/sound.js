/** All sounds are made here, so the ride needs no audio files. */
let audio
let output
let wind, tyres
let isMuted = false

/** A browser allows sound only after a key or a click, so the controls call this. */
export function startSound() {
  if (!window.AudioContext) return
  if (!audio) {
    audio = new AudioContext()
    output = audio.createGain()
    output.gain.value = isMuted ? 0 : 1
    output.connect(audio.destination)
    wind = createWind()
    tyres = createWind()
    tyres.filter.type = 'bandpass'
    document.addEventListener('visibilitychange', () =>
      document.hidden ? audio.suspend() : audio.resume()
    )
  }
  if (audio.state === 'suspended') audio.resume()
}

export function muteSound(value) {
  isMuted = value
  output?.gain.setTargetAtTime(value ? 0 : 1, audio.currentTime, 0.05)
}

/** Endless noise through a filter: a soft city from far, and wind on a fast bike. */
function createWind() {
  const length = audio.sampleRate * 3
  const buffer = audio.createBuffer(1, length, audio.sampleRate)
  const samples = buffer.getChannelData(0)
  let last = 0
  for (let i = 0; i < length; i++) {
    last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03
    samples[i] = last * 3
  }
  // The end goes over into the start, so the loop has no click
  const fade = audio.sampleRate / 4
  for (let i = 0; i < fade; i++) {
    const t = i / fade
    samples[i] = samples[i] * t + samples[length - fade + i] * (1 - t)
  }
  const source = audio.createBufferSource()
  Object.assign(source, { buffer, loop: true, loopEnd: 3 - 0.25 })
  const filter = audio.createBiquadFilter()
  filter.type = 'lowpass'
  const gain = audio.createGain()
  gain.gain.value = 0
  source.connect(filter).connect(gain).connect(output)
  source.start()
  return { filter, gain }
}

/** Call it every frame. `speed` is in metres per second, `isOutside` is false in the house. */
export function updateWind(speed, isOutside) {
  if (!wind) return
  const amount = Math.min(1, Math.abs(speed) / 7.5)
  const now = audio.currentTime
  wind.gain.gain.setTargetAtTime(isOutside ? 0.05 + 0.3 * amount ** 1.5 : 0.012, now, 0.2)
  wind.filter.frequency.setTargetAtTime(260 + 900 * amount, now, 0.2)
}

/** Metres that the bike rolls between two clicks of the freewheel. */
const CLICK = 0.16
let clicks = 0
let lastCrank = 0
/** Tyres on the stones, brakes on the rims, and the freewheel that clicks while the pedals stand still. */
export function updateBikeSound({ speed, braking, ridden, crank }, isRiding) {
  if (!tyres) return
  const now = audio.currentTime
  const amount = isRiding ? Math.min(1, Math.abs(speed) / 7.5) : 0
  const rub = braking * Math.min(1, amount * 4)
  tyres.gain.gain.setTargetAtTime(0.32 * amount + 0.4 * rub, now, 0.06)
  tyres.filter.frequency.setTargetAtTime(170 + 260 * amount + 1500 * rub, now, 0.06)
  const count = Math.floor(ridden / CLICK)
  if (count !== clicks && crank === lastCrank && amount > 0.05) ring([[3900, 0.012]], 0, 0.018)
  clicks = count
  lastCrank = crank
}

function ring(tones, start, seconds) {
  if (!audio) return
  for (const [tone, volume] of tones) {
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    const time = audio.currentTime + start
    oscillator.frequency.value = tone
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(volume, time + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + seconds)
    oscillator.connect(gain).connect(output)
    oscillator.start(time)
    oscillator.stop(time + seconds)
  }
}

/** Two rings of a bike bell. */
export function playBell() {
  for (const start of [0, 0.16]) {
    ring(
      [
        [2150, 0.12],
        [3420, 0.07],
        [5230, 0.03]
      ],
      start,
      0.9
    )
  }
}

const playNotes = notes =>
  notes.forEach((tone, i) =>
    ring(
      [
        [tone, 0.1],
        [tone * 2, 0.03]
      ],
      i * 0.09,
      0.55
    )
  )
export const playTulip = () => playNotes([659, 880, 1109])
export const playFinish = () => playNotes([523, 659, 784, 1047, 784, 1047, 1319])
