import { VISITOR } from '../city/replies.js'

/**
 * The owner of a parked bike or car. When the visitor takes it, the owner shouts (angry) or calls out (sad) from the
 * place where it stood. The words are English, and a line is '[mood] words': nobody sees the words between [ ], they
 * are for the voice.
 *
 * Before that the visitor asks for it, in `ASKS`.
 *
 * The files are `public/audio/talks/theft/<kind>-<sex>-<mood>-<number>.mp3`, and `theft/me-<kind>-<number>.mp3` for the
 * visitor. After a change, delete the old files in `theft` and
 * run `ELEVENLABS_API_KEY=... node scripts/make-voices.mjs`. Without a file the words still show on the screen.
 */

/** ElevenLabs voices of the owners. Each sex has one voice, and it is angry or sad. */
const VOICES = { m: 'JBFqnCBsd6RMkjVDRZzb', f: 'EXAVITQu4vr4xnSDxMaL' }

/** The lines of an owner who is a man (m) or a woman (f). */
export const LINES = {
  bike: {
    m: {
      angry: [
        '[angry] Hey! That is my bike! Come back here!',
        '[shouting] Oi! Put that bike down! I paid for it!',
        '[furious] Are you serious? In broad daylight? My bike!'
      ],
      sad: [
        '[sad] Oh no. Not my bike. I only had it for a week.',
        '[sighs] That was my bike. I have to walk to work now.',
        '[heartbroken] My bike... I built it myself. Man, that hurts.'
      ]
    },
    f: {
      angry: [
        '[angry] Hey! That is my bike! Give it back!',
        '[shouting] Excuse me! Get off my bike right now!',
        '[furious] You thief! I will find you! My bike!'
      ],
      sad: [
        '[sad] Oh no. Not my bike. I only had it for a week.',
        '[sobbing] That was my bike. How do I get to work now?',
        '[heartbroken] My bike... It had a name. Her name was Truus.'
      ]
    }
  },
  car: {
    m: {
      angry: [
        '[angry] Hey! That is my car! Stop right there!',
        '[shouting] Get out of my car! I will call the police!',
        '[furious] I just washed that car! Come back!'
      ],
      sad: [
        '[sad] My car... I was only gone for five minutes.',
        '[sighs] Why my car? I finally paid it off.',
        '[heartbroken] That car was my pride. Please bring it back, man.'
      ]
    },
    f: {
      angry: [
        '[angry] Hey! That is my car! Stop right now!',
        '[shouting] Get out of my car! I am calling the police!',
        '[furious] How dare you! That is my car!'
      ],
      sad: [
        '[sad] My car... I was only gone for five minutes.',
        '[sobbing] Why my car? I finally paid it off.',
        '[heartbroken] That car carried my whole family. Please bring it back.'
      ]
    }
  }
}

/** What the visitor says to the owner while they take the bike or the car. */
export const ASKS = {
  bike: [
    '[firm] Give this bike to me!',
    '[cheeky] Sorry, I need this bike more than you.',
    '[firm] This bike is mine now. Thanks!'
  ],
  car: [
    '[firm] Give this car to me!',
    '[cheeky] Sorry, I need this car more than you.',
    '[firm] Keys, please. This car is mine now!'
  ]
}

export const KINDS = Object.keys(LINES)
export const SEXES = Object.keys(VOICES)
export const MOODS = ['angry', 'sad']

/** The id of a line, as the name of its voice file and its place in `public/audio/talks`. */
export const theftId = (kind, sex, mood, i) => `theft/${kind}-${sex}-${mood}-${i}`

/** The words of a line without the moods between [ ]. */
export const wordsOf = line => line.replace(/\[[^\]]*\]\s*/g, '').trim()

/** The id of a line of the visitor. */
export const askId = (kind, i) => `theft/me-${kind}-${i}`

/** All ids of one kind, for the loading of the voices before the visitor takes something. */
export const idsOf = kind => [
  ...ASKS[kind].map((_, i) => askId(kind, i)),
  ...SEXES.flatMap(sex =>
    MOODS.flatMap(mood => LINES[kind][sex][mood].map((_, i) => theftId(kind, sex, mood, i)))
  )
]

/** The lines that `make-voices.mjs` makes. */
export const theftFiles = () => [
  ...KINDS.flatMap(kind =>
    ASKS[kind].map((text, i) => ({ id: askId(kind, i), voice: VISITOR, language: 'en', text }))
  ),
  ...KINDS.flatMap(kind =>
    SEXES.flatMap(sex =>
      MOODS.flatMap(mood =>
        LINES[kind][sex][mood].map((text, i) => ({
          id: theftId(kind, sex, mood, i),
          voice: VOICES[sex],
          language: 'en',
          text
        }))
      )
    )
  )
]

/**
 * One random line of a kind, from an owner of the sex `sex` ('m', 'f', or anything else for a random owner): { id, words }.
 * `random` gives a number from 0 to 1.
 */
export function chooseTheft(kind, sex, random = Math.random) {
  const who = SEXES.includes(sex) ? sex : SEXES[Math.floor(random() * SEXES.length)]
  const mood = MOODS[Math.floor(random() * MOODS.length)]
  const lines = LINES[kind][who][mood]
  const i = Math.floor(random() * lines.length)
  return { id: theftId(kind, who, mood, i), words: wordsOf(lines[i]) }
}

/** One random line of the visitor for a kind: { id, words }. */
export function chooseAsk(kind, random = Math.random) {
  const i = Math.floor(random() * ASKS[kind].length)
  return { id: askId(kind, i), words: wordsOf(ASKS[kind][i]) }
}

/**
 * The director sets `onAsk` and `onTake`. `journey.js` calls `askFor` when the visitor starts to take the bike or the
 * car of somebody else, and `reportTheft` when it is taken. The owner answers after the visitor.
 */
export const theft = { onAsk: () => {}, onTake: () => {} }
export const askFor = kind => theft.onAsk(kind)
export const reportTheft = (kind, x, z, sex) => theft.onTake(kind, x, z, sex)
