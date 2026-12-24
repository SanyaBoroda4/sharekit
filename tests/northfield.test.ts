import assert from 'node:assert/strict'
import test from 'node:test'
import { blocks, forDate, gear, keys, maintenance } from '../lib/catalogue'
import { northfield } from './fixtures/northfield'

test('the preview schedule fits the makerspace roster and its three-booking limit', () => {
  const { members, staff, bookings, loans } = northfield()
  assert.equal(new Set(members.map((m) => m.id)).size, 180)
  assert.equal(new Set(staff.map((s) => s.id)).size, 6)
  assert.ok(bookings.length > 180)
  const counts = members.map(
    (m) =>
      bookings.filter((b) => b.member === m.id).length +
      loans.filter((l) => l.member === m.id && !l.returned).length,
  )
  assert.equal(Math.max(...counts), 3)
  const days = forDate(new Date('2026-12-14T13:00:00Z'))
  const expected = days.flatMap(({ iso }, day) =>
    keys.flatMap((id) =>
      gear[id].codes.flatMap((tag) =>
        blocks(tag, day).map(([start, end]) => [tag, iso, start, end].join('/')),
      ),
    ),
  )
  const actual = bookings.map((b) => [b.tag, b.date, b.start, b.end].join('/'))
  assert.deepEqual(actual.sort(), expected.sort())
  for (const b of bookings) {
    const owner = members.find((m) => m.id === b.member)!
    const type = keys.find((id) => gear[id].codes.includes(b.tag))!
    assert.equal(maintenance(b.tag, b.day), false)
    assert.equal(b.date, days[b.day].iso)
    if (gear[type].training) assert.ok(owner.inducted.includes(b.tag))
    if (type === 'VAN') assert.ok(owner.licenceThrough >= b.date)
    assert.ok(b.date >= '2026-12-14' && b.date <= '2026-12-28')
    assert.notEqual(new Date(b.date).getUTCDay(), 0)
  }
})

test('the desk can rehearse a late return and a still outstanding loan with fictional IDs', () => {
  const { loans, staff, history } = northfield()
  assert.ok(loans.some((l) => !l.returned && l.tag === 'VID-003'))
  assert.ok(loans.some((l) => l.returned && Date.parse(l.returned) - Date.parse(l.due) > 86400000))
  for (const loan of loans) assert.ok(staff.some((s) => s.id === loan.issuedBy))
  assert.equal(history.filter((b) => b.status !== 'cancelled').length, 2)
  assert.equal(history.filter((b) => b.status === 'returned').length, 1)
})
