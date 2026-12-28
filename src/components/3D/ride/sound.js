/** The sounds of the ride are made here. Only the voices of the people are audio files. */
let audio
let output
let wind, tyres, rain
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
    rain = createWind(true)
    rain.filter.type = 'highpass'
    rain.filter.frequency.value = 1500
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

/** Endless noise through a filter: a soft city from far, and wind on a fast bike. `isBright` is the hiss of rain. */
function createWind(isBright = false) {
  const length = audio.sampleRate * 3
  const buffer = audio.createBuffer(1, length, audio.sampleRate)
  const samples = buffer.getChannelData(0)
  let last = 0
  for (let i = 0; i < length; i++) {
    const noise = Math.random() * 2 - 1
    last = (last + 0.03 * noise) / 1.03
    samples[i] = isBright ? noise : last * 3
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
  wind.gain.gain.setTargetAtTime(isOutside ? 0.03 + 0.07 * amount ** 1.5 : 0.01, now, 0.2)
  wind.filter.frequency.setTargetAtTime(240 + 420 * amount, now, 0.2)
}

/** Call it every frame. `amount` is the strength of the rain, 0 to 1. */
export function updateRain(amount, isOutside) {
  rain?.gain.gain.setTargetAtTime(amount * (isOutside ? 0.028 : 0.007), audio.currentTime, 0.3)
}

/** Shapes of the mouth for each second of a voice. */
const SHAPES = 60
/**
 * Reads the shapes of the mouth from a voice, as [how far it is open, how round it is]. Loud
 * vowels open it, and it closes between the syllables. Dark vowels make it round, an s makes it flat.
 */
function readMouth(buffer) {
  const samples = buffer.getChannelData(0)
  const size = Math.floor(buffer.sampleRate / SHAPES)
  const shapes = Array.from({ length: Math.ceil(samples.length / size) }, (_, i) => {
    let [power, change] = [0, 0]
    for (let k = i * size; k < Math.min(samples.length, (i + 1) * size) - 1; k++) {
      power += samples[k] ** 2
      change += (samples[k + 1] - samples[k]) ** 2
    }
    // How bright the sound is: a change between two samples is larger in a high tone
    return [Math.sqrt(power / size), Math.sqrt(change / (power || 1)) * (buffer.sampleRate / 44100)]
  })
  const loudest = Math.max(...shapes.map(([level]) => level)) || 1
  let [open, round] = [0, 0]
  return shapes.map(([level, bright], i) => {
    const near = shapes.slice(Math.max(0, i - 12), i + 13).map(shape => shape[0])
    const syllable = Math.max(0, level / Math.max(...near, loudest * 0.12) - 0.2) / 0.8
    const goal = bright > 0.35 ? 0.15 * syllable : syllable * Math.min(1, 0.35 + level / loudest)
    // A mouth opens faster than it closes
    open += (goal - open) * (goal > open ? 0.55 : 0.35)
    round += (goal * Math.min(1, Math.max(0, (0.13 - bright) / 0.07)) - round) * 0.3
    return [open, round]
  })
}

const voices = new Map()
/** More voices than this use too much memory on a phone. The oldest one goes first. */
const MAX_VOICES = 140
const speaking = new Set()
/** Loads the voice of a line, so it is ready when the bike comes close. */
export function loadVoice(id) {
  if (!audio || voices.has(id)) return
  voices.set(id, null)
  if (voices.size > MAX_VOICES) voices.delete(voices.keys().next().value)
  fetch(`/audio/talks/${id}.mp3`)
    .then(answer => (answer.ok ? answer.arrayBuffer() : Promise.reject(answer.status)))
    .then(data => audio.decodeAudioData(data))
    .then(buffer => voices.has(id) && voices.set(id, { buffer, mouth: readMouth(buffer) }))
    // The words on the screen are still there without the voice
    .catch(() => {})
}

function close(voice) {
  // After a stop this comes again, and then the person can already say something else
  if (speaking.delete(voice)) voice.person.mouth = [0, 0]
}

/** Everybody stops to speak, because somebody shouts. */
export function hushVoices() {
  for (const voice of speaking) {
    close(voice)
    voice.gain.gain.setTargetAtTime(0, audio.currentTime, 0.03)
    voice.source.stop(audio.currentTime + 0.15)
  }
}

/** Plays a line from the place of a person. Returns its length in seconds, or null without a voice. */
export function playVoice(id, person) {
  const loaded = voices.get(id)
  if (!loaded) return null
  const { buffer, mouth } = loaded
  const source = audio.createBufferSource()
  source.buffer = buffer
  const gain = audio.createGain()
  gain.gain.value = 0
  const side = audio.createStereoPanner()
  source.connect(gain).connect(side).connect(output)
  const voice = { person, source, gain, side, mouth, start: audio.currentTime }
  speaking.add(voice)
  source.onended = () => close(voice)
  source.start()
  return buffer.duration
}

/** Call it every frame. A voice comes from the side of the person, and is softer from far. The mouth follows it. */
export function updateVoices({ matrixWorld: { elements: m } }) {
  for (const { person, gain, side, mouth, start } of speaking) {
    // The speakers are later than the clock, much later with wireless headphones
    const heard = audio.currentTime - start - (audio.outputLatency || audio.baseLatency || 0)
    person.mouth = mouth[Math.floor((heard + 0.02) * SHAPES)] ?? [0, 0]
    const x = person.x - m[12]
    const z = person.z - m[14]
    const distance = Math.hypot(x, z) || 1
    const now = audio.currentTime
    gain.gain.setTargetAtTime(1 / (1 + (distance / 4.5) ** 2), now, 0.02)
    side.pan.setTargetAtTime((0.7 * (x * m[0] + z * m[2])) / distance, now, 0.05)
  }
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
  tyres.gain.gain.setTargetAtTime(0.12 * amount + 0.35 * rub, now, 0.06)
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
