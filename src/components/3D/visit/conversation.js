import { answerFile, answersAt, jafarFile, NODES, plain, RETURN, START } from './talk.js'

/** Words in a second, for a line without a voice file. */
const WORDS_PER_SECOND = 2.6
const SHORTEST = 1.8
/** Silence after each line. */
const PAUSE = 0.35

/** Seconds that a line takes when nobody can hear it. */
export const secondsOf = line =>
  Math.max(SHORTEST, plain(line).split(/\s+/).length / WORDS_PER_SECOND)

/**
 * The state of the talk: Jafar speaks, the visitor picks an answer, the visitor speaks it, and the next node begins.
 *
 * - `say(who, file, line)` plays a line and returns its length in seconds, or null when it has no voice file.
 * - `show({ who, caption, answers })` tells the screen what to show. `answers` is a list of words, or null.
 * - `load(file)` loads a voice file for later.
 * - `end()` runs when the visitor said the last answer.
 */
export function createConversation({ say, show, load, end }) {
  const state = { id: null, stage: 'idle', until: 0, answers: [], choice: null, visits: 0 }
  const visited = new Set()

  const preload = id => {
    load(jafarFile(id))
    for (const [, next, i] of answersAt(id, visited)) {
      load(answerFile(id, i))
      if (next) load(jafarFile(next))
    }
  }

  function enter(id, now) {
    state.id = id
    visited.add(id)
    const { line } = NODES[id]
    state.stage = 'jafar'
    state.until = now + (say('jafar', jafarFile(id), line) ?? secondsOf(line)) + PAUSE
    show({ who: 'jafar', caption: plain(line), answers: null })
    preload(id)
  }

  return {
    state,
    visited,
    /** Loads the first lines, so they are ready when the visitor stands in the room. */
    prepare() {
      for (const id of [START, RETURN]) preload(id)
    },
    start(now) {
      enter(state.visits++ ? RETURN : START, now)
    },
    /** The visitor picks the answer with this place in the list. */
    choose(place) {
      if (state.stage === 'options' && place >= 0 && place < state.answers.length)
        state.choice = place
    },
    /** Stops the talk, also in the middle. */
    stop() {
      Object.assign(state, { id: null, stage: 'idle', choice: null, answers: [] })
      show(null)
    },
    update(now) {
      const { id, stage } = state
      if (stage === 'jafar' && now >= state.until) {
        state.answers = answersAt(id, visited)
        state.choice = null
        state.stage = 'options'
        show({
          who: 'jafar',
          caption: plain(NODES[id].line),
          answers: state.answers.map(([words]) => plain(words))
        })
      } else if (stage === 'options' && state.choice !== null) {
        const [words, , i] = state.answers[state.choice]
        state.stage = 'me'
        state.until = now + (say('me', answerFile(id, i), words) ?? secondsOf(words)) + PAUSE
        show({ who: 'me', caption: plain(words), answers: null })
      } else if (stage === 'me' && now >= state.until) {
        const [, next] = state.answers[state.choice]
        if (next === null) {
          this.stop()
          end()
        } else enter(next, now)
      }
    }
  }
}
