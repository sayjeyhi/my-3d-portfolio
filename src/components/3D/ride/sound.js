/** The sounds of the ride are made here. Only the voices and the traffic are audio files. */
let audio
let output
/** The three groups of sounds. Each one has its own volume, and all of them go to `output`. */
const groups = { city: null, voices: null, bike: null }
let volumes = { city: 1, voices: 1, bike: 1 }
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
    for (const name of Object.keys(groups)) {
      groups[name] = audio.createGain()
      groups[name].gain.value = loudness(volumes[name])
      groups[name].connect(output)
    }
    wind = createWind()
    tyres = createWind(false, groups.bike)
    tyres.filter.type = 'bandpass'
    rain = createWind(true)
    rain.filter.type = 'highpass'
    rain.filter.frequency.value = 1500
    loadTraffic()
    loadPhones()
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

/** An ear hears a half of the slider as half as loud, but a gain of 0.5 is still nearly full. */
const loudness = value => value ** 2

/** `next` has the volumes of the groups, 0 to 1. */
export function setVolumes(next) {
  volumes = next
  for (const [name, group] of Object.entries(groups))
    group?.gain.setTargetAtTime(loudness(volumes[name]), audio.currentTime, 0.05)
}

/** Reads an audio file. */
const loadSound = path =>
  fetch(path)
    .then(answer => (answer.ok ? answer.arrayBuffer() : Promise.reject(answer.status)))
    .then(data => audio.decodeAudioData(data))

/** Endless noise. `isBright` is the hiss of rain. */
function createNoise(isBright) {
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
  source.start()
  return source
}

/** Noise through a filter: a soft city from far, and wind on a fast bike. */
function createWind(isBright = false, group = groups.city) {
  const filter = audio.createBiquadFilter()
  filter.type = 'lowpass'
  const gain = audio.createGain()
  gain.gain.value = 0
  createNoise(isBright).connect(filter).connect(gain).connect(group)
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
  loadSound(`/audio/talks/${id}.mp3`)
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
  source.connect(gain).connect(side).connect(groups.voices)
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

/** A sound with a place: the way from `source` to the speakers. `thing` is what makes the sound now. */
function createPlace(source, group = groups.city) {
  const gain = audio.createGain()
  gain.gain.value = 0
  const side = audio.createStereoPanner()
  source.connect(gain).connect(side).connect(group)
  return { gain, side, thing: null }
}

/**
 * Gives the few `sounds` to the closest `things`. `placesOf` returns the places { x, z } of a thing, and the closest
 * one counts. `volumeOf` gets the thing and the metres to it.
 */
function placeSounds(sounds, things, { matrixWorld: { elements: m } }, placesOf, volumeOf) {
  const heard = things
    .map(thing => {
      const places = placesOf(thing).map(({ x, z }) => [x - m[12], z - m[14]])
      const [x, z] = places.reduce((a, b) => (Math.hypot(...b) < Math.hypot(...a) ? b : a))
      return { thing, x, z, metres: Math.hypot(x, z) }
    })
    .sort((a, b) => a.metres - b.metres)
    .slice(0, sounds.length)
  // A thing keeps its sound as long as it is one of the closest
  const free = sounds.filter(sound => !heard.some(({ thing }) => thing === sound.thing))
  const now = audio.currentTime
  for (const { thing, x, z, metres } of heard) {
    let sound = sounds.find(other => other.thing === thing)
    if (!sound) {
      sound = free.pop()
      sound.thing = thing
    }
    sound.gain.gain.setTargetAtTime(volumeOf(thing, metres), now, 0.12)
    sound.side.pan.setTargetAtTime((0.7 * (x * m[0] + z * m[2])) / (metres || 1), now, 0.12)
  }
  for (const sound of free) {
    sound.thing = null
    sound.gain.gain.setTargetAtTime(0, now, 0.12)
  }
}

/** Half as loud at the distance `near`, and silent at `far`, in metres. */
const fall = (metres, near, far) =>
  (1 / (1 + (metres / near) ** 2)) * Math.min(1, Math.max(0, (3 * (far - metres)) / far))
/** In the house, the street is this loud. */
const INSIDE = 0.15

/** This many of the closest trams make a sound. */
const HEARD_TRAMS = 2
/** A tram is half as loud at this distance, and nobody hears it at the other one, in metres. */
const [TRAM_NEAR, TRAM_FAR] = [9, 90]
const TRAM_VOLUME = 0.5
let tramSounds = []

/** Seconds of the loop in a file, from its start. The file has the start of the loop once more after its end. */
const LOOP_START = 0.2
const LOOPS = { tram: 11.5, traffic: 17.8, car: 17.8 }
/** Some endless sources of one file, each at another place of the loop, so they are not the same. */
const loadLoop = (name, count) =>
  loadSound(`/audio/${name}.mp3`).then(buffer =>
    Array.from({ length: count }, (_, i) => {
      const source = audio.createBufferSource()
      const loopEnd = LOOP_START + LOOPS[name]
      Object.assign(source, { buffer, loop: true, loopStart: LOOP_START, loopEnd })
      source.start(0, LOOP_START + (i * LOOPS[name]) / count)
      return source
    })
  )

/** Wheels on the rails and a bell for each tram that somebody can hear, the closest cars, and all traffic from far. */
function loadTraffic() {
  // Everything also drives without its sound
  loadLoop('tram', HEARD_TRAMS)
    .then(sources => (tramSounds = sources.map(source => createPlace(source))))
    .catch(() => {})
  loadLoop('car', HEARD_CARS)
    .then(sources => {
      carSounds = sources.map(source => ({ ...createPlace(source), rate: source.playbackRate }))
    })
    .catch(() => {})
  loadLoop('traffic', 1)
    .then(([source]) => (traffic = createPlace(source)))
    .catch(() => {})
}

/** How loud a tram is, 0 to 1. `metres` is the distance to its closest car. A tram that waits only hums. */
export const tramVolume = (metres, speed) =>
  fall(metres, TRAM_NEAR, TRAM_FAR) * (0.2 + 0.8 * Math.min(1, speed / 5))

/** Call it every frame. `trams` have { cars: [{ x, z }], speed }. Their sound comes from their side. */
export function updateTrams(trams, camera, isOutside) {
  if (!tramSounds.length) return
  const loud = TRAM_VOLUME * (isOutside ? 1 : INSIDE)
  placeSounds(
    ...[tramSounds, trams, camera, ({ cars }) => cars],
    ({ speed }, metres) => loud * tramVolume(metres, speed)
  )
}

/** This many of the closest cars make a sound, and the distances as for the trams. */
const HEARD_CARS = 3
const [CAR_NEAR, CAR_FAR] = [5, 40]
const CAR_VOLUME = 0.6
/** The noise of all streets, and the distances to the closest car as for the trams. A part of it is everywhere. */
const TRAFFIC_VOLUME = 0.3
const [TRAFFIC_NEAR, TRAFFIC_FAR, TRAFFIC_LEAST] = [25, 130, 0.3]
let carSounds = []
let traffic = null

/** How loud a car is, 0 to 1. An electric car that stands still is nearly silent. */
export const carVolume = (metres, speed) =>
  fall(metres, CAR_NEAR, CAR_FAR) * (0.05 + 0.95 * Math.min(1, speed / 4))
/** How fast the recording of a car plays. The tyres sound higher when the car is faster. */
export const carRate = speed => 0.75 + 0.06 * Math.min(8, speed)
/** How loud the noise of the traffic is, 0 to 1. `metres` is the distance to the closest car. */
export const trafficVolume = metres =>
  TRAFFIC_LEAST + (1 - TRAFFIC_LEAST) * fall(metres, TRAFFIC_NEAR, TRAFFIC_FAR)

/** Call it every frame. `cars` have { x, z, speed }. */
export function updateCars(cars, camera, isOutside) {
  const part = isOutside ? 1 : INSIDE
  if (traffic) {
    const { elements: m } = camera.matrixWorld
    const metres = Math.min(...cars.map(({ x, z }) => Math.hypot(x - m[12], z - m[14])))
    const volume = TRAFFIC_VOLUME * part * trafficVolume(metres)
    traffic.gain.gain.setTargetAtTime(volume, audio.currentTime, 0.6)
  }
  if (!carSounds.length) return
  placeSounds(
    ...[carSounds, cars, camera, car => [car]],
    ({ speed }, metres) => CAR_VOLUME * part * carVolume(metres, speed)
  )
  for (const { thing, rate } of carSounds)
    if (thing) rate.setTargetAtTime(carRate(thing.speed), audio.currentTime, 0.2)
}

/** This many of the closest calls make a sound, one for each of `PHONES` in `talks.js`, and the distances as for the trams. */
const HEARD_PHONES = 2
const [PHONE_NEAR, PHONE_FAR] = [2.5, 14]
const PHONE_VOLUME = 0.3
let phoneSounds = []
/** The sex of the voice in each file `phone/0.mp3` and so on. Somebody who speaks with a man at the other end is not a woman. */
const PHONE_SEX = ['f', 'm']

/** The voices at the other end of the calls. They repeat, and start at another place than each other. */
function loadPhones() {
  for (const i of Array(HEARD_PHONES).keys())
    loadSound(`/audio/talks/phone/${i}.mp3`)
      .then(buffer => {
        const source = audio.createBufferSource()
        Object.assign(source, { buffer, loop: true })
        source.start(0, (i * buffer.duration) / HEARD_PHONES)
        phoneSounds.push(Object.assign(createPlace(source, groups.voices), { sex: PHONE_SEX[i] }))
      })
      // A call without the other end is also a call
      .catch(() => {})
}

/**
 * Call it every frame. `people` are { x, z } with a phone at the ear, and `sexOf` gives 'm' or 'f' for one of them. The
 * other end listens while they speak. A voice of a woman comes only from women, and one of a man only from men.
 */
export function updatePhones(people, camera, isOutside, sexOf) {
  if (!phoneSounds.length) return
  const loud = PHONE_VOLUME * (isOutside ? 1 : INSIDE)
  const isSpeaking = person => [...speaking].some(voice => voice.person === person)
  for (const sound of phoneSounds)
    placeSounds(
      ...[
        [sound],
        people.filter(person => sexOf(person) === sound.sex),
        camera,
        person => [person]
      ],
      (person, metres) => (isSpeaking(person) ? 0 : loud * fall(metres, PHONE_NEAR, PHONE_FAR))
    )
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
    oscillator.connect(gain).connect(groups.bike)
    oscillator.start(time)
    oscillator.stop(time + seconds)
  }
}

/** A short noise through a filter, for a crash. */
function burst(volume, tone, seconds) {
  const length = Math.ceil(audio.sampleRate * seconds)
  const buffer = audio.createBuffer(1, length, audio.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
  const source = audio.createBufferSource()
  source.buffer = buffer
  const filter = audio.createBiquadFilter()
  Object.assign(filter, { type: 'lowpass' }).frequency.value = tone
  const gain = audio.createGain()
  gain.gain.value = volume
  source.connect(filter).connect(gain).connect(groups.bike)
  source.start()
}

/** A car that hits something. `power` is 0 to 1. Without metal it is only a dull knock. */
export function playCrash(power, isMetal = true) {
  if (!audio) return
  const loud = 0.25 + 0.75 * Math.min(1, power)
  burst(0.7 * loud, 260, 0.28)
  if (!isMetal) return
  burst(0.32 * loud, 1400 + 3200 * power, 0.25 + 0.5 * power)
  // The sheet metal rings
  for (const [i, tone] of [
    [0, 410],
    [0.03, 690],
    [0.07, 1130]
  ].slice(0, power > 0.4 ? 3 : 2))
    ring([[tone, 0.09 * loud]], i, 0.3)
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
