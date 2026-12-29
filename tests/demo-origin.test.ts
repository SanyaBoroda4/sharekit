import assert from 'node:assert/strict'
import test from 'node:test'
import { demoOrigin } from '../lib/demo-config'

test('the local demo requires a usable loopback port in canonical form', () => {
  const before = process.env
  try {
    process.env = { NODE_ENV: 'test', SHAREKIT_REVIEW_DSN: 'fictional' }
    for (const port of ['1024', '3260', '65535']) {
      const origin = 'http://127.0.0.1:' + port
      process.env.SHAREKIT_DEMO_ORIGIN = origin
      assert.equal(demoOrigin(), origin)
    }
    for (const port of ['99999', '65536', '0000', '1023', '03260', ' 3260']) {
      process.env.SHAREKIT_DEMO_ORIGIN = 'http://127.0.0.1:' + port
      assert.equal(demoOrigin(), null)
    }
  } finally {
    process.env = before
  }
})
