import test from 'node:test'
import assert from 'node:assert/strict'
import { findGear, forDate, gear, matchCodes } from '../lib/catalogue'
import { guide } from '../lib/guide'
import { requestedWindow, sameDayOpening } from '../lib/window'

const days = forDate(new Date('2026-12-18T13:00Z'))

test('daily and hourly items keep independent durations on a shared day', () => {
  const slot = { day: 0, start: 12, end: 14 }
  assert.deepEqual(sameDayOpening('workshop', days, ['LAP', 'LSR'], slot), slot)
  assert.deepEqual(requestedWindow('Friday afternoon', days, ['LAP', 'LSR'], 2), slot)
  assert.equal(
    sameDayOpening('workshop', forDate(new Date('2026-12-18T15:30Z')), ['LAP', 'LSR'], slot),
    null,
  )
})

test('the closest earlier opening wins if the chosen hour is unavailable through closing', () => {
  assert.deepEqual(sameDayOpening('CAD-001', days, ['CAD'], { day: 0, start: 16, end: 18 }), {
    day: 0,
    start: 11,
    end: 13,
  })
})

test('a flat tyre without bike context does not produce a bike recommendation', () => {
  for (const question of ['a flat tire on my car', 'puncture', 'a new inner tube']) {
    assert.doesNotMatch(guide(question, []).message, /bike/i)
  }
})

test('when many items match, relevant ranked results should survive the three-item limit', () => {
  assert.equal(guide('charger', [{ id: 'SPK', score: 0.8 }]).items[0], 'SPK')
  assert.equal(guide('charger', []).items.length, 3)
})

test('an unknown asset tag never falls back to a semantic substitute', () => {
  const q = 'need a laptop, XYZ-001'
  assert.deepEqual(guide(q, [{ id: 'LAP', score: 0.97 }]).items, [])
  assert.deepEqual(matchCodes('LAP', q), [])
  assert.deepEqual(findGear('XYZ-001'), [])
  assert.deepEqual(findGear('the 3D printer'), ['FDM', 'LRG'])
})

test('a shared opening can be earlier on the same day unless the visitor restricted the time', () => {
  const late = { day: 0, start: 14, end: 17 }
  const kit = ['TNT', 'PHN'] as const
  assert.deepEqual(sameDayOpening('shiny rings on my phone', days, [...kit], late), {
    day: 0,
    start: 12,
    end: 15,
  })
  assert.equal(sameDayOpening('morning', days, [...kit], late), null)
  assert.equal(sameDayOpening('afternoon', days, ['TNT'], { ...late, end: 18 }), null)
  assert.equal(
    sameDayOpening('phone', forDate(new Date('2026-12-18T18:30Z')), [...kit], late),
    null,
  )
})

test('3D printers are words, while partial and complete catalogue tags filter individual units', () => {
  assert.deepEqual(findGear('the 3D printer'), ['FDM', 'LRG'])
  assert.deepEqual(matchCodes('FDM', 'the 3D printer'), gear.FDM.codes)
  assert.deepEqual(findGear('CAM-0'), ['CAM'])
  assert.deepEqual(matchCodes('CAM', 'CAM-0'), gear.CAM.codes)
  assert.deepEqual(findGear('CAM-999'), [])
  assert.deepEqual(matchCodes('CAM', 'I need cam-001 on Friday'), ['CAM-001'])
})

test('plain names, common plurals, US spelling and kit contents are searchable', () => {
  for (const name of ['camera', 'drill', 'laptop', 'projector', 'tripod']) {
    assert.deepEqual(findGear(name + 's'), findGear(name), name)
    assert.ok(findGear(name).length > 0)
  }
  assert.ok(findGear('tape measure').includes('KIT'))
  assert.ok(findGear('spirit lev').includes('LVL'))
  assert.deepEqual(findGear('miter saw'), ['MIT'])
  assert.ok(findGear('wireless').includes('MIC'))
})

test('ordinary requests and every project example produce a relevant answer without a model', () => {
  for (const [question, id] of [
    ['I need a camera', 'CAM'],
    ['projector on Friday', 'PRJ'],
    ['Friday afternoon, a projector please', 'PRJ'],
    ['a laser cutter to cut wood', 'LSR'],
    ['sew a canvas bag', 'SEW'],
    ['Hang a shelf', 'DRL'],
    ['Host a movie night', 'PRJ'],
    ['cut plywood straight cuts', 'CIR'],
    ['cut plywood curved shapes', 'JIG'],
    ['Take photos of shiny rings My phone', 'TNT'],
    ['Take photos of shiny rings A camera', 'TNT'],
  ])
    assert.equal(guide(question, []).items[0], id, question)
  assert.equal(guide('Friday morning', []).items.length, 0)
  assert.equal(guide('I need a camera', []).items.includes('TRI'), false)
  assert.deepEqual(guide('I need CAM-999', [{ id: 'CAM', score: 1 }]).items, [])
})

test('bike repair with the part already supplied routes to staff instead of asking twice', () => {
  for (const part of ['front wheel', 'flat tyre', 'brakes']) {
    const answer = guide('Repair my bike. The ' + part, [])
    assert.equal(answer.ask, undefined)
    assert.match(answer.message, /staff|desk/i)
  }
})

test('a requested exact tag waits for its own opening, including the noon boundary', () => {
  assert.deepEqual(requestedWindow('CAM-001 Friday', days, ['CAM'], 3), {
    day: 0,
    start: 12,
    end: 15,
  })
  assert.equal(requestedWindow('CAM-001 Friday morning', days, ['CAM'], 2), null)
})

test('daily pickup is always at opening even for short or afternoon requests', () => {
  for (const question of ['Saturday afternoon', 'Saturday morning', 'Saturday']) {
    for (const duration of [2, 4]) {
      assert.deepEqual(requestedWindow(question, days, ['VAN'], duration), {
        day: 1,
        start: 9,
        end: 18,
      })
    }
  }
  assert.equal(requestedWindow('Friday', days, ['VAN'], 1), null)
  assert.equal(
    requestedWindow('Saturday', forDate(new Date('2026-12-19T15:00Z')), ['LAP'], 2),
    null,
  )
})
