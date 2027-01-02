import { createHash, randomBytes } from 'node:crypto'
import { type NextRequest, NextResponse } from 'next/server'
import { Pool } from 'pg'
import { command, type DemoState } from '../../../lib/demo'
import { demoOrigin } from '../../../lib/demo-config'
import { parseRoster, type RosterSample } from '../../../lib/roster'
import { sampleCSV } from '../../../lib/roster-samples'
import { matchesMember } from '../../../lib/schedule'
import { bookingReply } from '../../../lib/booking-http'

const cookie =
  process.env.SHAREKIT_LOCAL_PORT && process.env.SHAREKIT_LOCAL_PORT !== '3260'
    ? 'sharekit_review_' + process.env.SHAREKIT_LOCAL_PORT
    : 'sharekit_review'
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }
const failure = (status: number) =>
  NextResponse.json({ error: 'Demo unavailable' }, { status, headers })
let pool: Pool | undefined

function gateway() {
  return (pool ??= new Pool({
    connectionString: process.env.SHAREKIT_REVIEW_DSN,
    max: 4,
    connectionTimeoutMillis: 3000,
    statement_timeout: 3000,
  }))
}

async function run(
  key: string,
  revision: string | null,
  action: string,
  hour: number | null,
  sample?: RosterSample,
  token?: string,
) {
  const digest = createHash('sha256').update(key).digest('hex')
  const parsed = sample ? parseRoster(sampleCSV(sample)) : null
  const { rows } = await gateway().query<{ result: DemoState | { error: string } }>(
    'select review.step($1, $2, $3, $4, $5, $6) as result',
    [
      digest,
      revision,
      action,
      hour,
      parsed && 'rows' in parsed ? JSON.stringify(parsed.rows) : null,
      token ?? null,
    ],
  )
  const result = rows[0].result
  if (sample && parsed && 'view' in result && result.view === 'admin') {
    const report = 'errors' in parsed ? parsed : result.roster
    if (report) result.roster = { ...report, sample }
  }
  return result
}

function session(req: NextRequest) {
  const key = req.cookies.get(cookie)?.value
  return key && /^[a-f0-9]{64}$/.test(key) ? key : undefined
}

function allowed(req: NextRequest) {
  const origin = demoOrigin(req.headers.get('host'))
  return (
    origin &&
    (!req.headers.has('sec-fetch-site') || req.headers.get('sec-fetch-site') === 'same-origin')
  )
}

async function catalogue(key: string) {
  const digest = createHash('sha256').update(key).digest('hex')
  const { rows } = await gateway().query('select review.catalogue($1) as result', [digest])
  return rows[0].result
}

export async function GET(req: NextRequest) {
  if (!allowed(req)) return failure(404)
  try {
    const browsing = req.nextUrl.searchParams.get('catalogue') === '1'
    const current = session(req)
    if (current) {
      const value = browsing
        ? ((await catalogue(current)) ?? { error: 'expired' })
        : await run(current, null, 'read', null)
      if (!('error' in value)) return NextResponse.json(value, { headers })
      if (value.error !== 'expired') return failure(403)
    }
    const key = randomBytes(32).toString('hex')
    const state = await run(key, null, 'new', null)
    if ('error' in state) return failure(503)
    const res = NextResponse.json(browsing ? await catalogue(key) : state, { headers })
    res.cookies.set(cookie, key, {
      path: '/api/demo',
      httpOnly: true,
      secure: Boolean(process.env.VERCEL),
      sameSite: 'strict',
      maxAge: 86400,
    })
    return res
  } catch {
    return failure(503)
  }
}

export async function POST(req: NextRequest) {
  if (!allowed(req)) return failure(404)
  const key = session(req)
  const revision = req.headers.get('x-sharekit-revision')
  if (!key) return failure(401)
  // The revision binds requests to the current sign-in. Individual bookings use their own keys.
  if (
    req.headers.get('origin') !== demoOrigin(req.headers.get('host')) ||
    !revision ||
    !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(revision)
  )
    return failure(403)
  if (
    req.headers.get('content-type') !== 'application/json' ||
    !req.headers.has('content-length') ||
    Number(req.headers.get('content-length')) > 2048
  )
    return failure(400)
  const body = await req.json().catch(() => null)
  if (body?.action === 'memberNames') {
    if (
      Object.keys(body).length !== 2 ||
      typeof body.term !== 'string' ||
      !body.term.trim() ||
      body.term.length > 80
    )
      return failure(400)
    try {
      // Reuse the existing directory check for the current room and sign-in.
      // Keep emails, IDs, membership status and the full roster off the wire.
      const state = await run(key, revision, 'directory', null)
      if (!('view' in state) || state.view !== 'admin' || !state.people) return failure(403)
      const names = [
        ...new Set(
          state.people.filter((p) => matchesMember(p.name, body.term)).map((p) => p.name),
        ),
      ].slice(0, 6)
      return NextResponse.json({ names }, { headers })
    } catch {
      return failure(503)
    }
  }
  if (body?.action === 'booking') {
    if (typeof body.peer !== 'boolean' || !body.request || Object.keys(body).length !== 3)
      return failure(400)
    try {
      const digest = createHash('sha256').update(key).digest('hex')
      const { rows } = await gateway().query('select review.book($1,$2,$3,$4) as result', [
        digest,
        revision,
        JSON.stringify(body.request),
        body.peer,
      ])
      return bookingReply(rows[0].result)
    } catch {
      return failure(503)
    }
  }
  if (Number(req.headers.get('content-length')) > 256) return failure(400)
  const input = command(body)
  if (!input) return failure(400)
  try {
    const value = await run(
      key,
      revision,
      input.action,
      input.hour,
      'sample' in input ? input.sample : undefined,
      'token' in input ? input.token : undefined,
    )
    if (
      'error' in value &&
      ['conflict', 'limit', 'hold', 'awaiting_return'].includes(value.error)
    )
      return bookingReply({ error: value.error }, 409)
    if ('error' in value)
      return failure(value.error === 'stale' || value.error === 'expired' ? 409 : 403)
    return NextResponse.json(value, { headers })
  } catch {
    return failure(503)
  }
}
