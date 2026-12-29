// Server only. Never offer demo sign-in on the regular site or in an Auth-connected app.
export function demoOrigin() {
  if (process.env.SUPABASE_URL || process.env.VERCEL || !process.env.SHAREKIT_REVIEW_DSN)
    return null
  const origin = process.env.SHAREKIT_DEMO_ORIGIN
  if (!origin || !/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(origin)) return null
  const port = Number(origin.split(':').at(-1))
  if (port < 1024 || port > 65535 || origin !== 'http://127.0.0.1:' + port) return null
  return origin
}
