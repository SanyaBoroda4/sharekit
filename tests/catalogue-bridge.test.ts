import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoOrigin } from '../lib/demo-config'
import { selection } from '../lib/booking-link'
import { forDate, unitStatus, type Availability } from '../lib/catalogue'
import { timeChoices } from '../lib/kit'

test('a protected preview needs the exact preview branch, gateway and deployment host', () => {
  const prior = process.env
  try {
    process.env = {
      NODE_ENV: 'test',
      VERCEL: '1',
      VERCEL_ENV: 'preview',
      VERCEL_URL: 'example.vercel.app',
      VERCEL_BRANCH_URL: 'branch.vercel.app',
      VERCEL_GIT_COMMIT_REF: 'review',
      SHAREKIT_REVIEW_BRANCH: 'review',
      SHAREKIT_REVIEW_DSN: 'postgresql://review_gateway:example@db.invalid/db',
    }
    assert.equal(demoOrigin(), 'https://example.vercel.app')
    assert.equal(demoOrigin('branch.vercel.app'), 'https://branch.vercel.app')
    assert.equal(demoOrigin('other.vercel.app'), null)
    assert.equal(demoOrigin(null), null)
    process.env.SHAREKIT_REVIEW_DSN = 'postgresql://induction_gateway:example@db.invalid/db'
    assert.equal(demoOrigin(), 'https://example.vercel.app')
    for (const [name, value] of Object.entries({
      VERCEL_ENV: 'production',
      VERCEL_GIT_COMMIT_REF: 'other',
      SHAREKIT_REVIEW_BRANCH: '',
      SHAREKIT_REVIEW_DSN: 'postgresql://owner:example@db.invalid/db',
      SUPABASE_URL: 'https://example.invalid',
    })) {
      const original = process.env
      process.env = { ...original, [name]: value }
      assert.equal(demoOrigin(), null)
      process.env = original
    }
  } finally {
    process.env = prior
  }
})

test('booking links are selections, never commands, and reject retired or malformed units and times', () => {
  const query = { unit: 'CAM-001', date: '2026-12-29', from: '11', until: '13' }
  assert.deepEqual(selection({ ...query, role: 'admin', action: 'reserve' }), {
    tag: query.unit,
    item: 'CAM',
    date: query.date,
    start: 11,
    end: 13,
  })
  for (const update of [
    { from: '9.5' },
    { until: '11' },
    { until: '19' },
    { from: '08' },
    { date: '2026-02-31' },
    { unit: 'CAM-999' },
    { unit: ['CAM-001', 'CAM-002'] },
    { unit: 'VAN-001' },
  ])
    assert.equal(selection({ ...query, ...update }), undefined)
})

test('a real workshop snapshot replaces sample data in results and on the hourly timeline', () => {
  const days = forDate(new Date('2026-12-11T12:00:00Z'))
  const date = days[0].iso
  const visit = { day: 0, start: 10, end: 12 }
  const live: Availability = {
    role: 'choose',
    days: [{ date, first: 9 }],
    units: { 'CAM-001': { held: false, busy: [] } },
  }
  assert.equal(unitStatus('CAM-001', visit, days), 'Booked')
  days[0].live = null
  assert.equal(unitStatus('CAM-001', visit, days), 'Checking')
  days[0].live = live
  assert.equal(unitStatus('CAM-001', visit, days), 'Available')
  live.units['CAM-001'].busy.push({ state: 'maintenance', date, until: date, start: 11, end: 13 })
  assert.equal(unitStatus('CAM-001', visit, days), 'Maintenance')
  const times = timeChoices(['CAM-001'], days[0], visit)
  assert.equal(times.find((x) => x.start === 10)?.count, 0)
  assert.equal(times.find((x) => x.start === 13)?.count, 1)
  live.units['CAM-001'].held = true
  assert.equal(unitStatus('CAM-001', visit, days), 'Safety hold')
})
