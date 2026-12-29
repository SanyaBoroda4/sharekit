import assert from 'node:assert/strict'
import test from 'node:test'
import {
  findGear,
  forDate,
  free,
  gear,
  listedInventory,
  matchCodes,
  unitStatus,
} from '../lib/catalogue'
import inventory from '../lib/gear.json'
import { nextOpening } from '../lib/window'
import { guide } from '../lib/guide'
import { kitFor, timeChoices } from '../lib/kit'

const days = forDate(new Date('2026-12-14T13:00:00Z'))
const visit = { day: 0, start: 12, end: 14 }

test('retiring one unit preserves its siblings and retiring the last removes the type', () => {
  assert.ok(inventory.CAM.codes.includes('CAM-006'))
  assert.ok(inventory.CAM.retiredCodes.includes('CAM-006'))
  const snapshot = structuredClone(inventory)
  snapshot.CAM.retiredCodes.push('CAM-001')
  const available = listedInventory(snapshot)
  assert.deepEqual(available.gear.CAM.codes, ['CAM-002', 'CAM-003', 'CAM-004', 'CAM-005'])
  assert.ok(available.keys.includes('CAM'))
  snapshot.CAM.retiredCodes = [...snapshot.CAM.codes]
  const retired = listedInventory(snapshot)
  assert.ok(!retired.keys.includes('CAM'))
  assert.deepEqual(retired.gear.CAM.codes, [])
  assert.ok(snapshot.CAM.codes.includes('CAM-001'))
  assert.ok(!('retiredCodes' in retired.gear.CAM))
})

test('retired and unrecognised tags never appear as available or receive an opening', () => {
  for (const code of ['CAM-006', 'CAM-999', 'XYZ-001']) {
    assert.equal(free(code, visit, days), false, code)
    assert.equal(unitStatus(code, visit, days), 'Unavailable')
    assert.equal(nextOpening([code], days, visit), null)
    assert.ok(timeChoices([code], days[0], visit).every((c) => c.count === 0))
    assert.deepEqual(kitFor('CAM', [code], visit, days), [])
    assert.deepEqual(findGear(code), [])
    assert.deepEqual(guide('I need ' + code, []).items, [])
  }
  assert.deepEqual(matchCodes('CAM', 'CAM-00'), [
    'CAM-001',
    'CAM-002',
    'CAM-003',
    'CAM-004',
    'CAM-005',
  ])
  assert.deepEqual(gear.CAM.codes, matchCodes('CAM', 'camera'))
  assert.equal(unitStatus('CAM-001', { ...visit, start: 10, end: 12 }), 'Booked')
  assert.equal(unitStatus('CAM-001', visit), 'Available')
})
