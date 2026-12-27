let audio

/** Sound of a bike bell: two rings of a few high tones. */
export function playBell() {
  audio ??= new AudioContext()
  audio.resume()
  for (const start of [0, 0.16]) {
    for (const [tone, volume] of [
      [2150, 0.12],
      [3420, 0.07],
      [5230, 0.03]
    ]) {
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      const time = audio.currentTime + start
      oscillator.frequency.value = tone
      gain.gain.setValueAtTime(volume, time)
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.9)
      oscillator.connect(gain).connect(audio.destination)
      oscillator.start(time)
      oscillator.stop(time + 0.9)
    }
  }
}
