const privateHeaders = { 'Cache-Control': 'private, no-store' }

function denied(status: number) {
  return Response.json({ error: 'Account unavailable' }, { status, headers: privateHeaders })
}

// Read-only, bearer-only. The database resolves the current workshop and member from auth.uid().
// No cookie, query parameter, metadata or caller-supplied identifier can select another profile.
export async function GET(request: Request) {
  const authorization = request.headers.get('authorization')
  if (!authorization || !/^Bearer [a-z0-9._-]+$/i.test(authorization)) return denied(401)
  const base = process.env.SUPABASE_URL
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!base || !apikey?.startsWith('sb_publishable_')) return denied(503)

  try {
    const { origin, protocol, hostname } = new URL(base)
    if (protocol !== 'https:' && !(protocol === 'http:' && hostname === '127.0.0.1'))
      return denied(503)

    const options = {
      headers: { authorization, apikey, 'content-type': 'application/json' },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    } as const
    const auth = await fetch(origin + '/auth/v1/user', options)
    if (!auth.ok) return denied(auth.status === 401 || auth.status === 403 ? 401 : 503)
    const user = await auth.json()
    if (!user?.id || user.is_anonymous) return denied(401)

    const data = await fetch(origin + '/rest/v1/rpc/my_account', {
      ...options,
      method: 'POST',
      body: '{}',
    })
    if (!data.ok) return denied(data.status === 401 || data.status === 403 ? data.status : 503)
    const account = await data.json()
    if (!account) return denied(403)
    return Response.json(account, { headers: privateHeaders })
  } catch {
    return denied(503)
  }
}
