import assert from 'node:assert/strict'
import test from 'node:test'
import { parseRoster } from '../lib/roster'
import { sampleCSV } from '../lib/roster-samples'

test('read a small UTF-8 roster with quoted commas, escaped quotes, BOM and CRLF', () => {
  assert.deepEqual(parseRoster('\uFEFFname,email\r\n"Taylor, ""Jo""",jo@example.org\r\n'), {
    rows: [['Taylor, "Jo"', 'jo@example.org']],
  })
  const clean = parseRoster(sampleCSV('clean'))
  assert.ok('rows' in clean)
  assert.equal(clean.rows.length, 180)
})

test('reject bad columns, empty or oversized files and broken rows without returning raw input', () => {
  for (const csv of [
    '',
    'name,email\n',
    'name,name\nx,x',
    'name,email,role\nA,a@example.org,admin',
    'email,name\na@example.org,A',
    'name,email\n"open,a@example.org',
    'name,email\nX,a@example.org,staff',
    'name,email\nA,a@example.org\n\nB,b@example.org',
    'name,email\n' + 'x'.repeat(65536),
    'name,email\n' + 'A,a@example.org\n'.repeat(251),
  ]) {
    const result = parseRoster(csv)
    assert.ok('errors' in result)
    assert.doesNotMatch(JSON.stringify(result), /example.org/)
  }
  assert.deepEqual(parseRoster('name,email\nA,a@example.org\nbad'), {
    total: 2,
    errors: [{ row: 3, message: 'Use two columns and check the quotation marks.' }],
  })
})
