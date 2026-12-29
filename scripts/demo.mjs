// Use only with pg_virtualenv or a fresh equivalent loopback test cluster.
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import pg from 'pg'

const env = process.env
const test = process.argv[2] === 'test'
if (
  !['localhost', '127.0.0.1'].includes(env.PGHOST) ||
  !env.PGPORT ||
  !env.PGPASSWORD ||
  env.PGDATABASE !== 'postgres' ||
  env.SUPABASE_URL ||
  env.VERCEL ||
  !['test', 'open'].includes(process.argv[2])
) {
  throw Error('Run under pg_virtualenv with a fresh disposable database.')
}
const db = new pg.Client()
const secret = randomBytes(32).toString('hex')
await db.connect()
try {
  // Never install into an existing cluster with data or a provider schema.
  const { rows } = await db.query(`select 1 from pg_namespace
    where left(nspname, 3) <> 'pg_' and nspname not in ('public','information_schema')
    union all select 1 from pg_tables where schemaname = 'public'
    union all select 1 from pg_database where datname not in ('postgres','template0','template1')`)
  if (rows.length) throw Error('Demo setup needs an empty disposable cluster.')
  for (const file of [
    'tests/access/standins.sql',
    'supabase/migrations/20261224000100_member_access.sql',
    'supabase/demo/workshop.sql',
    'tests/access/reviewer.sql',
  ]) {
    await db.query(await readFile(file, 'utf8'))
  }
  await db.query('alter role review_gateway login password ' + pg.escapeLiteral(secret))
} finally {
  await db.end()
}

// The app inherits only the temporary gateway login, never the bootstrap credentials.
const childEnv = Object.fromEntries(
  Object.entries(env).filter(([key]) => !/^(PG|POSTGRES_|DATABASE_|SUPABASE_|NEON_)/i.test(key)),
)
const port = test ? 33209 : 3260
childEnv.SHAREKIT_DEMO_ORIGIN = 'http://127.0.0.1:' + port
childEnv.SHAREKIT_REVIEW_DSN =
  'postgresql://review_gateway:' + secret + '@127.0.0.1:' + env.PGPORT + '/postgres'
childEnv.NEXT_TELEMETRY_DISABLED = '1'
const args = test
  ? ['node_modules/playwright/cli.js', 'test', '--config=playwright.demo.config.ts']
  : ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)]
const child = spawn(process.execPath, args, { env: childEnv, stdio: 'inherit' })
child.once('exit', (code) => {
  process.exitCode = code ?? 1
})
