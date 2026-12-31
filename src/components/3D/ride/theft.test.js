import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chooseTheft, idsOf, LINES, theftFiles, wordsOf } from './theft.js'

test('every bike and car has angry and sad lines with a voice file', () => {
  const files = theftFiles()
  assert.equal(files.length, 12)
  assert.equal(new Set(files.map(({ id }) => id)).size, files.length)
  for (const kind of Object.keys(LINES))
    for (const id of idsOf(kind)) assert.ok(files.some(f => f.id === id))
  assert.ok(
    files.every(
      ({ id, voice, language, text }) =>
        id.startsWith('theft/') && voice && language === 'en' && text.startsWith('[')
    )
  )
})

test('the words on the screen have no moods', () => {
  assert.equal(wordsOf('[angry] Hey! That is my bike!'), 'Hey! That is my bike!')
  const { id, words } = chooseTheft('car', () => 0.99)
  assert.match(id, /^theft\/car-(angry|sad)-\d$/)
  assert.ok(!words.includes('['))
})
