import { GET as account } from '../me/route'
import { bookingReply } from '../../../lib/booking-http'

// The public RPC resolves the member again inside the database. Caller IDs cannot select the actor.
export async function POST(request: Request) {
  if (process.env.SHAREKIT_REVIEW_DSN || process.env.VERCEL_ENV === 'preview')
    return bookingReply({ error: 'missing' }, 404)
  if (
    request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !==
      'application/json' ||
    !request.headers.has('content-length') ||
    Number(request.headers.get('content-length')) > 2048
  )
    return bookingReply({ error: 'invalid' }, 400)
  const access = await account(request)
  if (!access.ok) return bookingReply({ error: 'denied' }, access.status)
  const p = await request.json().catch(() => null)
  if (!p || typeof p !== 'object' || Array.isArray(p))
    return bookingReply({ error: 'invalid' }, 400)
  try {
    const origin = new URL(process.env.SUPABASE_URL!).origin
    const response = await fetch(origin + '/rest/v1/rpc/workshop_booking', {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
      headers: {
        authorization: request.headers.get('authorization')!,
        apikey: process.env.SUPABASE_PUBLISHABLE_KEY!,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ p }),
    })
    if (response.ok) return bookingReply(await response.json())
    if ([401, 403].includes(response.status))
      return bookingReply({ error: 'denied' }, response.status)
  } catch {
    /* The caller must reconcile a lost response with the same key. */
  }
  return bookingReply({ error: 'unavailable' }, 503)
}
