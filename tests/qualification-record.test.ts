import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Qualifications } from '../app/demo/qualifications'
import type { Schedule } from '../lib/schedule'

test('qualification without a catalogue match still identifies the equipment safely', () => {
  const record: Pick<Schedule, 'qualifications' | 'similar'> = {
    similar: null,
    qualifications: [
      { tag: 'NEW-001', revision: 1, state: 'valid', expires: null, soon: false },
      { tag: 'LSR-001', revision: 2, state: 'valid', expires: null, soon: false },
    ],
  }
  const html = renderToStaticMarkup(
    createElement(Qualifications, { schedule: record, open: () => {} }),
  )
  assert.match(html, /Equipment · NEW-001/)
  assert.match(html, /No fixed expiry/)
  assert.doesNotMatch(html, /View NEW-001/)
  assert.match(html, /View LSR-001/)
})
