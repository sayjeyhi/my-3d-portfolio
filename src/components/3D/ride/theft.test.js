import { test } from 'node:test'
import assert from 'node:assert/strict'
import { VISITOR } from '../city/replies.js'
import { chooseAsk, chooseTheft, idsOf, theftFiles, wordsOf } from './theft.js'

test('bikes and cars have angry and sad lines for men and for women, and lines of the visitor, each with a voice file', () => {
  const files = theftFiles()
  assert.equal(files.length, 30)
  assert.equal(new Set(files.map(({ id }) => id)).size, files.length)
  for (const kind of ['bike', 'car'])
    for (const id of idsOf(kind)) assert.ok(files.some(f => f.id === id))
  assert.equal(new Set(files.map(({ voice }) => voice)).size, 3)
  assert.ok(
    files.every(
      ({ id, language, text }) =>
        id.startsWith('theft/') && language === 'en' && text.startsWith('[')
    )
  )
})

test('an owner speaks with the voice of the own sex, and the screen shows no moods', () => {
  assert.equal(wordsOf('[angry] Hey! That is my bike!'), 'Hey! That is my bike!')
  for (const sex of ['m', 'f']) {
    const { id, words } = chooseTheft('car', sex, () => 0.99)
    assert.match(id, new RegExp(`^theft/car-${sex}-(angry|sad)-\\d$`))
    assert.ok(!words.includes('['))
  }
  assert.match(chooseTheft('bike', undefined, () => 0).id, /^theft\/bike-m-angry-0$/)
})

test('the visitor asks for the bike or the car with the own voice, and the screen shows no moods', () => {
  for (const kind of ['bike', 'car']) {
    const { id, words } = chooseAsk(kind, () => 0)
    assert.equal(id, `theft/me-${kind}-0`)
    assert.ok(words.includes(kind) && !words.includes('['))
    assert.equal(theftFiles().find(file => file.id === id).voice, VISITOR)
  }
})
