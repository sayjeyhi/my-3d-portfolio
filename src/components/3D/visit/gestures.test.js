import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRandom } from '../city/random.js'
import { createGestures } from './gestures.js'

const STEP = 1 / 60
const gap = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]))

/** Frames of a talk: he speaks for some seconds, and then he listens. */
function play(speaking, silent, seed = 7) {
  const gestures = createGestures(createRandom(seed).next)
  const frames = Math.round((speaking + silent) / STEP)
  return Array.from({ length: frames }, (_, i) => {
    const time = i * STEP
    const isSpeaking = time < speaking
    return gestures.update(STEP, isSpeaking, isSpeaking ? Math.abs(Math.sin(time * 9)) : 0)
  })
}

test('the hands of Jafar only leave the animation while he speaks', () => {
  assert.equal(createGestures().update(STEP, false, 0).weight, 0)
  const frames = play(4, 4)
  assert.ok(frames[60].weight > 0.8)
  assert.equal(frames.at(-1).weight, 0)
})

test('the hands never jump, and never move faster than those of a person', () => {
  for (let seed = 1; seed < 20; seed++) {
    const frames = play(30, 3, seed)
    for (const side of ['left', 'right'])
      for (let i = 2; i < frames.length; i++) {
        const [a, b, c] = [frames[i - 2], frames[i - 1], frames[i]].map(frame => frame[side].hand)
        const [before, now] = [gap(a, b) / STEP, gap(b, c) / STEP]
        assert.ok(now < 1.6, `${now} metres in a second`)
        assert.ok(Math.abs(now - before) < 0.25, 'the speed changes in one frame')
      }
  }
})

test('the hands stay in front of the body, and they rest between gestures', () => {
  const frames = play(60, 0)
  for (const { left, right } of frames)
    for (const { hand } of [left, right]) {
      assert.ok(hand[0] > 0.05 && hand[0] < 0.35 && hand[1] > 1 && hand[1] < 1.35 && hand[2] > 0.15)
    }
  const still = frames.filter(
    (frame, i) => i && gap(frame.right.hand, frames[i - 1].right.hand) < 0.001
  )
  assert.ok(still.length > frames.length * 0.3)
})
