const status: Record<string, number> = {
  denied: 403,
  stale_session: 409,
  missing: 404,
  conflict: 409,
  hold: 409,
  stale: 409,
  key_reused: 409,
  limit: 409,
  started: 409,
}
export function bookingReply(value: { error?: string }, code?: number) {
  return Response.json(value, {
    status: code ?? (value.error ? (status[value.error] ?? 422) : 200),
    headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' },
  })
}
