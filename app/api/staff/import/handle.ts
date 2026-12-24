import { GET as account } from '../../me/route'
import { maxRosterBytes, parseRoster } from '../../../../lib/roster'

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
function refuse(status: number) {
  return reply({ error: 'Import unavailable' }, status)
}

async function readCSV(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return ''
  const data = new Uint8Array(maxRosterBytes)
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.byteLength > data.length) {
      void reader.cancel().catch(() => {})
      return null
    }
    data.set(value, size)
    size += value.byteLength
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0, size))
}

// A bearer-only staff operation. Neither a demo login nor the supplied CSV can select a workshop.
export async function handle(request: Request, apply: boolean) {
  if (process.env.SHAREKIT_REVIEW_DSN || process.env.VERCEL_ENV === 'preview') return refuse(404)
  const expected = apply ? request.headers.get('x-sharekit-preview') : null
  if (apply && (!expected || !/^[a-f0-9]{64}$/.test(expected))) return refuse(400)
  if (!/^text\/csv(?:;\s*charset=utf-8)?$/i.test(request.headers.get('content-type') ?? ''))
    return refuse(415)
  if (Number(request.headers.get('content-length')) > maxRosterBytes) return refuse(413)

  const access = await account(request)
  if (!access.ok) return refuse(access.status)
  const actor = await access.json()
  if (!['staff', 'admin'].includes(actor?.role)) return refuse(403)
  let csv
  try {
    csv = await readCSV(request)
  } catch {
    return refuse(400)
  }
  if (csv === null) return refuse(413)
  const parsed = parseRoster(csv)
  if ('errors' in parsed) return reply(parsed, 422)
  // Use exactly the provider and bearer validated by the account endpoint.
  try {
    const origin = new URL(process.env.SUPABASE_URL!).origin
    const res = await fetch(origin + '/rest/v1/rpc/import_members', {
      method: 'POST',
      headers: {
        authorization: request.headers.get('authorization')!,
        apikey: process.env.SUPABASE_PUBLISHABLE_KEY!,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ batch: parsed.rows, expected }),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return refuse([401, 403].includes(res.status) ? res.status : 503)
    const result = await res.json()
    if (result.stale) return reply({ error: 'Preview the current list again.' }, 409)
    return reply(result, result.errors.length ? 422 : 200)
  } catch {
    return refuse(503)
  }
}
