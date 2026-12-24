import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GET } from '../../app/api/me/route.ts'

const account = { name: 'Synthetic member', role: 'member', contact: 'Test contact', history: [] }
const root = 'https://sharekit.invalid'
const auth = { authorization: 'Bearer fictional.session.value' }

function request(headers = {}) {
  return new Request(root + '/api/me?role=admin&member=someone-else', { headers })
}

function setup(t, responses) {
  process.env.SUPABASE_URL = root
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test'
  return t.mock.method(globalThis, 'fetch', async () => {
    const next = responses.shift()
    if (!next) throw new Error('Unexpected provider call')
    return Response.json(next.body, { status: next.status ?? 200 })
  })
}

async function denied(res, status) {
  assert.equal(res.status, status)
  assert.match(res.headers.get('cache-control'), /no-store/)
  assert.deepEqual(await res.json(), { error: 'Account unavailable' })
}

test('anonymous requests, role cookies and malformed credentials never reach Auth', async (t) => {
  const fetch = setup(t, [])
  for (const headers of [{}, { cookie: 'member=1;role=admin' }, { authorization: 'Basic user' }])
    await denied(await GET(request(headers)), 401)
  assert.equal(fetch.mock.callCount(), 0)
})

test('an expired session and an anonymous Auth user cannot read a profile', async (t) => {
  const fetch = setup(t, [
    { status: 401, body: { message: 'private provider error' } },
    { body: { id: 'anonymous', is_anonymous: true } },
  ])
  await denied(await GET(request(auth)), 401)
  await denied(await GET(request(auth)), 401)
  assert.equal(fetch.mock.callCount(), 2)
})

test('only the verified bearer and publishable key reach the fixed account query', async (t) => {
  const fetch = setup(t, [
    { body: { id: 'alice', user_metadata: { role: 'admin' } } },
    { body: account },
    { body: { id: 'alice' } },
    { body: null },
  ])
  const response = await GET(request({ ...auth, cookie: 'role=admin' }))
  assert.equal(response.status, 200)
  assert.match(response.headers.get('cache-control'), /no-store/)
  assert.deepEqual(await response.json(), account)
  // Same identity, but the membership was disabled between calls.
  await denied(await GET(request(auth)), 403)
  assert.equal(fetch.mock.callCount(), 4)
  for (const [i, call] of fetch.mock.calls.entries()) {
    const [url, options] = call.arguments
    assert.equal(url, root + (i % 2 ? '/rest/v1/rpc/my_account' : '/auth/v1/user'))
    assert.equal(options.headers.authorization, auth.authorization)
    assert.equal(options.headers.apikey, 'sb_publishable_test')
    assert.equal(options.headers.cookie, undefined)
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    if (i % 2) assert.equal(options.body, '{}')
  }
})

test('provider outages and missing configuration disclose nothing', async (t) => {
  const fetch = setup(t, [
    { body: { id: 'alice' } },
    { status: 500, body: { detail: 'private data' } },
  ])
  await denied(await GET(request(auth)), 503)
  await denied(await GET(request(auth)), 503)
  delete process.env.SUPABASE_PUBLISHABLE_KEY
  await denied(await GET(request(auth)), 503)
  assert.equal(fetch.mock.callCount(), 3)
})
