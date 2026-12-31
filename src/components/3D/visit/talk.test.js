import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createConversation, secondsOf } from './conversation.js'
import { answersAt, MOST_ANSWERS, NODES, plain, RETURN, START, visitFiles } from './talk.js'

const ids = Object.keys(NODES)

test('every answer leads to a node, and every node can be reached from the start', () => {
  const reached = new Set([START, RETURN])
  const open = [START, RETURN]
  while (open.length) {
    const { options } = NODES[open.pop()]
    for (const [, next] of options) {
      if (next === null) continue
      assert.ok(NODES[next], `${next} is not a node`)
      if (!reached.has(next)) {
        reached.add(next)
        open.push(next)
      }
    }
  }
  assert.deepEqual([...reached].sort(), [...ids].sort())
})

test('every node has answers, and the way out is always in reach', () => {
  for (const id of ids) {
    const { options } = NODES[id]
    assert.ok(
      options.length >= 1 && options.length <= MOST_ANSWERS + 1,
      `${id} has ${options.length}`
    )
    // The visitor can always get to a node that ends the talk, also when all topics are heard
    const seen = new Set(ids.filter(other => other !== 'bye'))
    const shown = answersAt(id, seen)
    assert.ok(shown.length >= 1, `${id} has no answers after all topics`)
    assert.ok(shown.length <= MOST_ANSWERS)
  }
  const hub = answersAt('more', new Set(ids.filter(id => id !== 'bye' && id !== 'more')))
  assert.deepEqual(
    hub.map(([, next]) => next),
    ['bye']
  )
  assert.equal(answersAt('more').length, MOST_ANSWERS)
  assert.ok(
    answersAt('more').some(([, next]) => next === 'bye'),
    'the hub keeps the way out'
  )
})

test('a talk with any choices ends, and it never says a line twice in a row', () => {
  for (let run = 0; run < 200; run++) {
    let time = 0
    let ended = false
    const lines = []
    const talk = createConversation({
      say: (who, file) => {
        lines.push(file)
        return null
      },
      show: () => {},
      load: () => {},
      end: () => (ended = true)
    })
    talk.start(time)
    let turns = 0
    while (!ended && turns++ < 6000) {
      time += 0.25
      talk.update(time)
      const { stage, answers } = talk.state
      // A simple visitor: picks a pseudo random answer, and later always the last one
      if (stage === 'options')
        talk.choose(turns > 800 ? answers.length - 1 : (run + turns) % answers.length)
    }
    assert.ok(ended, `run ${run} did not end`)
    lines.forEach((file, i) => assert.notEqual(file, lines[i - 1]))
  }
})

test('the second visit begins with another line, and heard topics stay hidden', () => {
  const first = []
  const talk = createConversation({
    say: (who, file) => first.push(file) && null,
    show: () => {},
    load: () => {},
    end: () => {}
  })
  talk.start(0)
  assert.equal(first[0], `visit/jafar-${START}`)
  talk.stop()
  talk.start(10)
  assert.equal(first[1], `visit/jafar-${RETURN}`)
  assert.ok(talk.visited.has(START))
})

test('a line without a voice lasts as long as it takes to read', () => {
  assert.ok(secondsOf('Hi') >= 1.8)
  assert.ok(secondsOf(NODES.work.line) > 6)
})

test('every line has a file for the voices, and the file names are unique', () => {
  const files = visitFiles()
  assert.equal(new Set(files.map(({ id }) => id)).size, files.length)
  const answers = ids.reduce((sum, id) => sum + NODES[id].options.length, 0)
  assert.equal(files.length, ids.length + answers)
  for (const { text, voice, language } of files) {
    assert.ok(text.length > 3 && voice && language === 'en')
    assert.ok(!/\[\s*\]/.test(text), 'an empty mood')
    assert.ok(plain(text).length > 3 && !plain(text).includes('['), `mood left in ${text}`)
  }
})

test('no line is too long for a spoken answer in a small room', () => {
  for (const id of ids) {
    assert.ok(plain(NODES[id].line).length < 340, `${id} is too long`)
    for (const [answer] of NODES[id].options) assert.ok(plain(answer).length < 80, answer)
  }
})
