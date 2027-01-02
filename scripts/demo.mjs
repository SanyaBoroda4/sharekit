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
    'supabase/migrations/20261224000200_member_import.sql',
    'tests/access/roster.sql',
    'supabase/migrations/20261229000100_workshop_calendar.sql',
    'tests/booking/calendar.sql',
    'supabase/migrations/20261229000200_equipment_schedule.sql',
    'tests/booking/schedule.sql',
    'supabase/migrations/20261229000300_reservation_policy.sql',
    'tests/booking/limits.sql',
    'supabase/migrations/20261229000400_equipment_clearance.sql',
    'tests/booking/clearance.sql',
    'supabase/migrations/20261229000500_booking_service.sql',
    'supabase/migrations/20261229000510_unreturned.sql',
    'tests/booking/service.sql',
    'supabase/migrations/20261229000600_change_reservation.sql',
    'tests/booking/changes.sql',
    'supabase/migrations/20261229000700_induction.sql',
    'tests/booking/induction.sql',
    'supabase/migrations/20261229000800_training_requests.sql',
    'tests/booking/induction_requests.sql',
    'supabase/migrations/20261229000900_induction_sessions.sql',
    'tests/booking/induction_sessions.sql',
    'supabase/migrations/20261229001000_qualification_updates.sql',
    'tests/booking/induction_updates.sql',
    'supabase/migrations/20261229001100_automatic_booking.sql',
    'tests/booking/automatic_booking.sql',
    'supabase/migrations/20261231000100_keep_ready_request.sql',
    'tests/booking/resume_training.sql',
    'supabase/demo/workshop.sql',
    'tests/access/reviewer.sql',
    'supabase/demo/desk.sql',
    'tests/access/desk.sql',
    'supabase/demo/lesson_calendar.sql',
    'tests/access/lesson_calendar.sql',
    'supabase/demo/renewal_move.sql',
    'tests/access/renewal_move.sql',
  ]) {
    await db.query(await readFile(file, 'utf8'))
    if (file === 'supabase/demo/workshop.sql') {
      const items = JSON.parse(await readFile('lib/gear.json', 'utf8'))
      const units = Object.entries(items).flatMap(([code, item]) =>
        item.codes
          .filter((tag) => !item.retiredCodes?.includes(tag))
          .map((tag) => ({
            tag,
            daily: item.daily,
            training: !!item.training,
            van: code === 'VAN',
          })),
      )
      await db.query(
        'insert into review.inventory select * from jsonb_populate_recordset(null::review.inventory,$1)',
        [JSON.stringify(units)],
      )
    }
  }
  if (test) {
    const { checkRosterRace } = await import('../tests/access/roster-race.mjs')
    await checkRosterRace(db)
    const { checkBookings } = await import('../tests/booking/races.mjs')
    await checkBookings(db)
  }
  await db.query('alter role review_gateway login password ' + pg.escapeLiteral(secret))
} finally {
  await db.end()
}

// The app inherits only the temporary gateway login, never the bootstrap credentials.
const childEnv = Object.fromEntries(
  Object.entries(env).filter(([key]) => !/^(PG|POSTGRES_|DATABASE_|SUPABASE_|NEON_)/i.test(key)),
)
const port = test ? 33209 : Number(env.SHAREKIT_LOCAL_PORT ?? 3260)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid demo port')
childEnv.SHAREKIT_DEMO_ORIGIN = 'http://127.0.0.1:' + port
if (test) delete childEnv.SHAREKIT_LOCAL_PORT
else childEnv.SHAREKIT_LOCAL_PORT = String(port)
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
