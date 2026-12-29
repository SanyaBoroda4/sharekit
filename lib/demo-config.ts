// Server only. The hosted demo needs an explicit, branch-scoped opt-in and
// its own restricted database login. A normal deployment stays closed.
export function demoOrigin(host?: string | null) {
  const env = process.env
  if (env.SUPABASE_URL || !env.SHAREKIT_REVIEW_DSN || host === null) return null
  if (env.VERCEL || env.VERCEL_ENV) {
    if (
      env.VERCEL_ENV !== 'preview' ||
      !env.SHAREKIT_REVIEW_BRANCH ||
      env.VERCEL_GIT_COMMIT_REF !== env.SHAREKIT_REVIEW_BRANCH ||
      !/^postgresql:\/\/(review_gateway|induction_gateway):/.test(env.SHAREKIT_REVIEW_DSN)
    )
      return null
    const name = host ?? env.VERCEL_URL
    if (
      !name ||
      !/^[a-z0-9-]+\.vercel\.app$/.test(name) ||
      (name !== env.VERCEL_URL && name !== env.VERCEL_BRANCH_URL)
    )
      return null
    return 'https://' + name
  }
  const origin = env.SHAREKIT_DEMO_ORIGIN
  if (!origin || !/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(origin)) return null
  const port = Number(origin.split(':').at(-1))
  if (port < 1024 || port > 65535 || origin !== 'http://127.0.0.1:' + port) return null
  return host === undefined || 'http://' + host === origin ? origin : null
}
