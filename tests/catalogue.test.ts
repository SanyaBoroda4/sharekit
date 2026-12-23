import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import {
  keys,
  gear,
  free,
  findGear,
  forDate,
  slotOptions,
  commonSlot,
  matchCodes,
  blocks,
  maintenance,
  unitStatus,
} from '../lib/catalogue'
import { guide } from '../lib/guide'
import { nextOpening } from '../lib/window'

test('the next opening keeps the original duration and respects the exact tag', () => {
  const days = forDate(new Date('2026-12-18T13:00Z'))
  const window = { day: 0, start: 11, end: 13 }
  assert.deepEqual(nextOpening(['CAM-001'], days, window), { day: 0, start: 12, end: 14 })
  assert.equal(nextOpening(['SND-003'], days, window), null)
  assert.equal(nextOpening(['CAM-001'], days, { day: 0, start: 12, end: 14 }), null)
})

test('39 photographed types account for all 120 distinct units', () => {
  assert.equal(keys.length, 39)
  assert.equal(new Set(keys.flatMap((k) => gear[k].codes)).size, 120)
  for (const k of keys) assert.ok(existsSync('public/gear/' + k + '.webp'))
})
test('Northfield has findable locations, the right fleet and item-specific borrowing notes', () => {
  const tags = keys.flatMap((id) => gear[id].codes)
  assert.equal(tags.length, 120)
  assert.equal(new Set(tags).size, tags.length)
  for (const id of keys) {
    const g = gear[id]
    assert.ok(g.area && g.storage && g.contents, id)
    assert.ok(findGear(g.area).includes(id), g.area)
    for (const code of g.codes) {
      assert.deepEqual(findGear(code), [id])
      assert.deepEqual(matchCodes(id, code), [code])
    }
  }
  assert.deepEqual(gear.VAN.codes, ['VAN-001'])
  assert.deepEqual(gear.BIK.codes, ['BIK-001', 'BIK-002'])
  assert.deepEqual(gear.LSR.codes, ['LSR-001'])
  assert.match(gear.VAN.training, /van training.*licence/i)
  for (const id of ['LSR', 'CIR', 'MIT'] as const) assert.match(gear[id].training, /induction/i)
  assert.equal(gear.CAM.area, 'Photo studio')
  assert.equal(gear.FDM.area, 'Fabrication lab')
})
test('the whole-day van has no hourly opening and an overdue item stays blocked', () => {
  const days = forDate(new Date('2026-12-18T15:30Z'))
  const slot = { day: 0, start: 11, end: 12 }
  assert.deepEqual(nextOpening(['VAN-001'], days, slot), { day: 1, start: 9, end: 18 })
  assert.equal(unitStatus('VAN-001', { ...slot, day: 1 }, days), 'Available')
  assert.equal(unitStatus('VID-003', slot, days), 'Awaiting return')
  assert.equal(nextOpening(['VID-003'], days, slot), null)
  assert.equal(unitStatus('CAM-005', { ...slot, day: 1 }, days), 'Maintenance')
  for (const id of keys) {
    for (const code of gear[id].codes) {
      for (const day of days.keys()) {
        const windows = blocks(code, day)
        if (maintenance(code, day)) assert.deepEqual(windows, [])
        for (const [i, [start, end]] of windows.entries()) {
          assert.ok(9 <= start && start < end && end <= 18)
          if (i) assert.ok(start >= windows[i - 1][1])
          if (gear[id].daily) assert.deepEqual([start, end], [9, 18])
        }
      }
    }
  }
})
test('equipment search supports asset codes, names, tasks and an empty result', () => {
  assert.deepEqual(findGear(' cam-001 '), ['CAM'])
  assert.deepEqual(findGear('CAM001'), ['CAM'])
  assert.deepEqual(matchCodes('CAM', 'cam001'), ['CAM-001'])
  assert.ok(findGear('hang a shelf').includes('DRL'))
  assert.ok(findGear('tripod').includes('TRI'))
  assert.equal(findGear('qzzXXX').length, 0)
  assert.equal(findGear('').length, 39)
})
test('the fictional 10–12 camera booking blocks 11 but frees the exact noon boundary', () => {
  assert.equal(free('CAM-001', { day: 0, start: 11, end: 13 }), false)
  assert.equal(free('CAM-001', { day: 0, start: 12, end: 13 }), true)
  assert.equal(free('CAM-001', { day: 0, start: 12, end: 12 }), false)
})
test('opening times use workshop time, skip Sunday and offer no past starts', () => {
  const sat = forDate(new Date('2026-12-19T21:30Z'))
  assert.equal(sat[0].earliest, 17)
  assert.deepEqual(slotOptions(sat[0]), [17])
  assert.equal(sat[1].iso, '2026-12-21')
  assert.equal(forDate(new Date('2026-12-20T15:00Z'))[0].iso, '2026-12-21')
})
test('only recommend the photo kit when all parts share a time', () => {
  const when = { day: 0, start: 10, end: 11 }
  assert.deepEqual(commonSlot(['TNT', 'PHN'], when), when)
  assert.equal(guide('My ring photos have reflections', []).ask, 'camera')
  assert.deepEqual(guide('Shiny ring photos with glare on my phone', []).items, ['TNT', 'PHN'])
  assert.deepEqual(guide('hang a shelf', []).items, ['DRL', 'LVL'])
  assert.deepEqual(guide('book my flight to Italy', []).items, [])
})
