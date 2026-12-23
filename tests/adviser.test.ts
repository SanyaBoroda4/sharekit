import test from 'node:test'
import assert from 'node:assert/strict'
import { guide } from '../lib/guide'
import { forDate } from '../lib/catalogue'
import { requestedWindow } from '../lib/window'

test('do not mistake flooring for ring photography or guess from a vague goal', () => {
  assert.notEqual(guide('repair my flooring', []).ask, 'camera')
  assert.equal(guide('help me with a DIY project', [{ id: 'PRJ', score: 0.5 }]).ask, 'more')
  assert.equal(guide('I sell rings online. My photos are full of reflections.', []).ask, 'camera')
})
test('only show Saturday morning for the phone kit if both items are available', () => {
  const days = forDate(new Date('2026-12-18T18:00Z'))
  assert.deepEqual(requestedWindow('My phone. Saturday morning works.', days, ['TNT', 'PHN'], 1), {
    day: 1,
    start: 9,
    end: 10,
  })
  assert.equal(requestedWindow('Sunday morning', days, ['TNT', 'PHN'], 1), null)
  assert.equal(requestedWindow('My phone', days, ['TNT', 'PHN'], 1), undefined)
  assert.equal(requestedWindow('Saturday morning', days, ['TNT', 'PHN'], 4), null)
})
