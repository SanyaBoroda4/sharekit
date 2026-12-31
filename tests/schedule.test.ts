import assert from 'node:assert/strict'
import test from 'node:test'
import { alternative, conflict, type Visit, type Busy } from '../lib/schedule'
const days = [
  { date: '2027-03-01', first: 9 },
  { date: '2027-03-02', first: 9 },
]
const occupied: Busy[] = [
  { date: days[0].date, until: days[0].date, start: 10, end: 12, state: 'reserved' },
]
const selected: Visit = { date: days[0].date, start: 11, end: 13 }
test('next opening keeps duration and allows an adjacent handover', () => {
  assert.equal(conflict(selected, occupied)?.state, 'reserved')
  assert.deepEqual(alternative(selected, days, occupied, false), {
    ...selected,
    start: 12,
    end: 14,
  })
  assert.equal(conflict({ ...selected, start: 12 }, occupied), undefined)
  assert.equal(conflict({ ...selected, start: 9, end: 10 }, occupied), undefined)
})
test('daily and maintenance conflicts skip to the next open day', () => {
  const busy: Busy[] = [{ ...occupied[0], state: 'maintenance', end: 18 }]
  assert.equal(conflict(selected, busy)?.state, 'maintenance')
  assert.deepEqual(alternative(selected, days, busy, false), {
    date: days[1].date,
    start: 9,
    end: 11,
  })
  const allDay = { ...selected, start: 9, end: 18 }
  assert.deepEqual(alternative(allDay, days, busy, true), { ...allDay, date: days[1].date })
  assert.equal(alternative(allDay, [days[0]], busy, true), null)
})
