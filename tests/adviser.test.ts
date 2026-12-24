import test from 'node:test'
import assert from 'node:assert/strict'
import { guide } from '../lib/guide'
import { forDate } from '../lib/catalogue'
import { requestedWindow } from '../lib/window'
import { POST } from '../app/api/adviser/route'

test('do not mistake flooring for ring photography or guess from a vague goal', () => {
  const flooring = guide('repair my flooring', [])
  assert.notEqual(flooring.ask, 'camera')
  assert.deepEqual(flooring.items, [])
  assert.equal(guide('help me with a DIY project', [{ id: 'PRJ', score: 0.5 }]).ask, 'more')
  assert.equal(guide('I sell rings online. My photos are full of reflections.', []).ask, 'camera')
})
test('guided search asks about the camera for US and UK jewelry spellings', () => {
  for (const item of ['jewelry', 'jewellery']) {
    const goal = 'I sell ' + item + ' online'
    assert.equal(guide(goal, []).ask, 'camera')
    assert.deepEqual(guide(goal + ' and take photos on my phone', []).items, ['TNT', 'PHN'])
  }
})

test('the hosted guide handles everyday projects without a model', () => {
  assert.deepEqual(guide('I need to fix a torn seam in my pants', []).items, ['SEW'])
  assert.deepEqual(guide('Can I move a bookcase?', []).items, ['VAN'])
  assert.deepEqual(guide('My jeans ripped', []).items, ['SEW'])
  assert.deepEqual(guide('A rip in my pants', []).items, ['SEW'])
  for (const goal of ['moving bulky furniture', 'hauling a sofa', 'transporting a bookcase']) {
    const answer = guide(goal, [])
    assert.deepEqual(answer.items, ['VAN'])
    assert.match(answer.message, /training.*licence/i)
  }
})

test('a light tent and phone stand available at different times are not a kit', () => {
  const days = forDate(new Date('2026-12-18T13:00Z'))
  assert.deepEqual(requestedWindow('Friday', days, ['TNT'], 6), { day: 0, start: 9, end: 15 })
  assert.deepEqual(requestedWindow('Friday', days, ['PHN'], 6), { day: 0, start: 12, end: 18 })
  assert.equal(requestedWindow('Friday', days, ['TNT', 'PHN'], 6), null)
})

test('adviser limits streamed JSON by bytes even without a content length', async () => {
  const original = process.env.VERCEL
  process.env.VERCEL = '1'
  try {
    const send = (size: number) => {
      const prefix = '{"question":"café","unused":"'
      const padding = 'x'.repeat(size - Buffer.byteLength(prefix) - 2)
      const bytes = new TextEncoder().encode(prefix + padding + '"}')
      const init = {
        method: 'POST',
        headers: { 'content-type': 'application/json; charset=utf-8' },
        duplex: 'half',
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(bytes.slice(0, 17))
            controller.enqueue(bytes.slice(17))
            controller.close()
          },
        }),
      }
      return POST(new Request('http://localhost/api/adviser', init))
    }
    assert.equal((await send(4096)).status, 200)
    assert.equal((await send(4097)).status, 400)
  } finally {
    if (original === undefined) delete process.env.VERCEL
    else process.env.VERCEL = original
  }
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
