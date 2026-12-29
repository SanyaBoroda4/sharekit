import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { POST as preview } from '../app/api/staff/import/preview/route'
import { POST as apply } from '../app/api/staff/import/apply/route'

const clean = 'name,email\nWren Wu,wren@example.org'
const proof = 'a'.repeat(64)
function request(body: string | Uint8Array = clean, extra: Record<string, string> = {}) {
  return new Request('https://test.invalid/api/staff/import/preview', {
    method: 'POST',
    headers: { 'content-type': 'text/csv', authorization: 'Bearer fictional.session', ...extra },
    body: typeof body === 'string' ? body : new Uint8Array(body),
  })
}
function setup(t: TestContext, role = 'staff', status = 200) {
  process.env.SUPABASE_URL = 'https://provider.invalid'
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fixture'
  delete process.env.SHAREKIT_REVIEW_DSN
  delete process.env.VERCEL_ENV
  const calls: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'fictional' })
    if (url.endsWith('/my_account')) return Response.json({ role })
    calls.push([url, init.headers, JSON.parse(String(init.body))])
    return status === 200
      ? Response.json({ total: 1, ready: 1, unchanged: 0, errors: [], token: proof })
      : Response.json({ message: 'private data example.org' }, { status })
  })
  return calls
}
test('staff preview sends parsed columns and confirmation requires the matching review', async (t) => {
  const calls = setup(t)
  const res = await preview(request())
  assert.equal(res.status, 200)
  assert.match(res.headers.get('cache-control') ?? '', /no-store/)
  assert.equal((await res.json()).token, proof)
  assert.equal((await apply(request())).status, 400)
  const saved = await apply(request(clean, { 'x-sharekit-preview': proof }))
  assert.equal(saved.status, 200)
  assert.equal((await saved.json()).ready, 1)
  assert.deepEqual(
    calls,
    [null, proof].map((expected) => [
      'https://provider.invalid/rest/v1/rpc/import_members',
      {
        authorization: 'Bearer fictional.session',
        apikey: 'sb_publishable_fixture',
        'content-type': 'application/json',
      },
      { batch: [['Wren Wu', 'wren@example.org']], expected },
    ]),
  )
})
test('invalid input and oversized or invalid UTF-8 leave no data in errors or writes', async (t) => {
  const calls = setup(t)
  for (const file of [clean + ',admin', new Uint8Array([255, 222]), 'z'.repeat(65537)]) {
    const response = await preview(request(file))
    assert.ok([400, 413, 422].includes(response.status))
    assert.doesNotMatch(await response.text(), /example.org/)
  }
  assert.equal(calls.length, 0)
})
test('anonymous, nonstaff and hosted preview requests cannot use the import endpoint', async (t) => {
  const calls = setup(t, 'member')
  assert.equal((await preview(request(clean, { authorization: '' }))).status, 401)
  assert.equal((await preview(request())).status, 403)
  process.env.VERCEL_ENV = 'preview'
  assert.equal((await preview(request())).status, 404)
  assert.equal(calls.length, 0)
})
test('revocation during confirmation is honoured without leaking a provider error', async (t) => {
  setup(t, 'admin', 403)
  const res = await apply(request(clean, { 'x-sharekit-preview': proof }))
  assert.equal(res.status, 403)
  assert.doesNotMatch(await res.text(), /example.org/)
})
