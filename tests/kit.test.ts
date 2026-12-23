import assert from 'node:assert/strict'
import test from 'node:test'
import { forDate, free, gear, keys } from '../lib/catalogue'
import { kitFor, timeChoices } from '../lib/kit'

const days = forDate(new Date('2026-12-14T13:00:00Z'))

test('a booked tag cannot borrow availability from a different camera', () => {
  const slot = { day: 0, start: 10, end: 12 }
  assert.deepEqual(kitFor('CAM', ['CAM-001'], slot, days), [])
  assert.equal(kitFor('CAM', gear.CAM.codes, slot, days).length, 3)
  assert.deepEqual(kitFor('CAM', ['CAM-005'], { ...slot, day: 1 }, days), [])
  const choices = timeChoices(['CAM-001'], { ...days[0], earliest: 10 }, slot)
  assert.deepEqual(
    choices.map((x) => x.start),
    [10, 11, 12, 13, 14, 15, 16],
  )
  assert.deepEqual(
    choices.slice(0, 3).map((x) => x.count),
    [0, 0, 1],
  )
})

test('a kit never combines partial intervals or exceeds three available items', () => {
  assert.deepEqual(kitFor('TNT', gear.TNT.codes, { day: 0, start: 9, end: 15 }, days), [])
  for (const id of keys) {
    for (const [day, date] of days.entries()) {
      for (let start = date.earliest; start < 18; start++) {
        const slot = { day, start, end: Math.min(start + 3, 18) }
        const kit = kitFor(id, gear[id].codes, slot, days)
        if (!kit.length) continue
        assert.equal(kit[0].id, id)
        assert.ok(kit.length >= 2 && kit.length <= 3)
        assert.equal(new Set(kit.map((item) => item.id)).size, kit.length)
        for (const item of kit) {
          assert.ok(gear[item.id].codes.includes(item.tag))
          assert.ok(free(item.tag, slot, days))
        }
      }
    }
  }
})
