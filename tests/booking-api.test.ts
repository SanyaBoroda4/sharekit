import assert from 'node:assert/strict'
import test from 'node:test'
import { POST } from '../app/api/bookings/route'
test('authenticated requests use the verified identity, private responses and actionable conflicts', async (t) => {
  process.env.SUPABASE_URL = 'https://fixture.invalid'
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_demo'
  delete process.env.SHAREKIT_REVIEW_DSN
  delete process.env.VERCEL_ENV
  const payload = { op: 'reserve', tag: 'CAM-001' }
  const body = JSON.stringify(payload)
  function req(token?: string) {
    return new Request('https://example.org/api/bookings?member=another', {
      method: 'POST',
      body,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-length': String(body.length),
        authorization: token ?? '',
      },
    })
  }
  assert.equal((await POST(req())).status, 401)
  const call = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/user')) return Response.json({ id: 'test' })
    if (url.endsWith('my_account')) return Response.json({ role: 'member' })
    assert.equal(url, 'https://fixture.invalid/rest/v1/rpc/workshop_booking')
    assert.equal((init.headers as Record<string, string>).authorization, 'Bearer demo.token')
    assert.deepEqual(JSON.parse(String(init.body)), { p: payload })
    return Response.json({ error: 'conflict' })
  })
  const response = await POST(req('Bearer demo.token'))
  assert.equal(response.status, 409)
  assert.deepEqual(await response.json(), { error: 'conflict' })
  assert.match(response.headers.get('cache-control') ?? '', /no-store/)
  assert.equal(call.mock.callCount(), 3)
})
