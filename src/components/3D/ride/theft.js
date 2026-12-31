/**
 * The owner of a parked bike or car. When the visitor takes it, the owner shouts (angry) or calls out (sad) from the
 * place where it stood. The words are English, and a line is '[mood] words': nobody sees the words between [ ], they
 * are for the voice.
 *
 * The files are `public/audio/talks/theft/<kind>-<mood>-<number>.mp3`. After a change, delete the old files in `theft` and
 * run `ELEVENLABS_API_KEY=... node scripts/make-voices.mjs`. Without a file the words still show on the screen.
 */

/** ElevenLabs voices of the owners: a man who is angry, and a woman who is sad. */
const VOICES = { angry: 'JBFqnCBsd6RMkjVDRZzb', sad: 'EXAVITQu4vr4xnSDxMaL' }

export const LINES = {
  bike: {
    angry: [
      '[angry] Hey! That is my bike! Come back here!',
      '[shouting] Oi! Put that bike down! I paid for it!',
      '[furious] Are you serious? In broad daylight? My bike!'
    ],
    sad: [
      '[sad] Oh no. Not my bike. I only had it for a week.',
      '[sobbing] That was my bike. How do I get to work now?',
      '[heartbroken] My bike... It had a name. Her name was Truus.'
    ]
  },
  car: {
    angry: [
      '[angry] Hey! That is my car! Stop right there!',
      '[shouting] Get out of my car! I will call the police!',
      '[furious] I just washed that car! Come back!'
    ],
    sad: [
      '[sad] My car... I was only gone for five minutes.',
      '[sobbing] Why my car? I finally paid it off.',
      '[heartbroken] That car carried my whole family. Please bring it back.'
    ]
  }
}

export const KINDS = Object.keys(LINES)
export const MOODS = Object.keys(VOICES)

/** The id of a line, as the name of its voice file and its place in `public/audio/talks`. */
export const theftId = (kind, mood, i) => `theft/${kind}-${mood}-${i}`

/** The words of a line without the moods between [ ]. */
export const wordsOf = line => line.replace(/\[[^\]]*\]\s*/g, '').trim()

/** All ids of one kind, for the loading of the voices before the visitor takes something. */
export const idsOf = kind =>
  MOODS.flatMap(mood => LINES[kind][mood].map((_, i) => theftId(kind, mood, i)))

/** The lines that `make-voices.mjs` makes. */
export const theftFiles = () =>
  KINDS.flatMap(kind =>
    MOODS.flatMap(mood =>
      LINES[kind][mood].map((text, i) => ({
        id: theftId(kind, mood, i),
        voice: VOICES[mood],
        language: 'en',
        text
      }))
    )
  )

/** One random line of a kind: { id, words }. `random` gives a number from 0 to 1. */
export function chooseTheft(kind, random = Math.random) {
  const mood = MOODS[Math.floor(random() * MOODS.length)]
  const lines = LINES[kind][mood]
  const i = Math.floor(random() * lines.length)
  return { id: theftId(kind, mood, i), words: wordsOf(lines[i]) }
}

/** The director sets `onTake`. `journey.js` calls `reportTheft` when the visitor takes a parked bike or car. */
export const theft = { onTake: () => {} }
export const reportTheft = (kind, x, z) => theft.onTake(kind, x, z)
