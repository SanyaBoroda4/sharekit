// Run by the test launcher in a new disposable PostgreSQL cluster only.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

export async function checkRosterRace(db) {
  const space = randomUUID()
  const users = [randomUUID(), randomUUID()]
  const sessions = []
  try {
    await db.query('insert into sharekit.spaces(id) values ($1)', [space])
    for (const id of users) {
      await db.query('insert into auth.users(id,email_confirmed_at) values ($1,now())', [id])
      await db.query(
        "insert into sharekit.members(space_id,auth_id,display_name,membership,role) values ($1,$2,'Demo staff','active','staff')",
        [space, id],
      )
      const client = new pg.Client({ statement_timeout: 8000 })
      await client.connect()
      sessions.push(client)
      await client.query('set role authenticated')
      await client.query("select set_config('request.jwt.claim.sub',$1,false)", [id])
    }
    async function submit(client, rows, token = null) {
      const response = await client.query('select public.import_members($1,$2) as result', [
        JSON.stringify(rows),
        token,
      ])
      return response.rows[0].result
    }
    const [a, b] = sessions
    for (const kind of ['same', 'different']) {
      const rows = Array.from({ length: 180 }, (_, i) => [
        'Workshop ' + i,
        kind + i + '@example.org',
      ])
      const other = structuredClone(rows)
      if (kind === 'different') other[179][0] = 'Another name'
      const [first, second] = await Promise.all([submit(a, rows), submit(b, other)])
      assert.equal(first.ready, 180)
      assert.equal(second.ready, 180)
      const results = await Promise.all([
        submit(a, rows, first.token),
        submit(b, other, second.token),
      ])
      assert.equal(results.filter((result) => result.added === 180).length, 1)
      if (kind === 'same') assert.equal(results.filter((result) => result.stale).length, 1)
      else assert.equal(results.filter((result) => result.errors?.[0]?.row === 181).length, 1)
      const count = await db.query(
        "select count(*)::int as n from sharekit.members where space_id=$1 and membership='pending' and role='member' and auth_id is null and contact like $2",
        [space, kind + '%'],
      )
      assert.equal(count.rows[0].n, 180)
    }
  } finally {
    await Promise.all(sessions.map((session) => session.end()))
    await db.query('delete from sharekit.members where space_id=$1', [space])
    await db.query('delete from sharekit.spaces where id=$1', [space])
    await db.query('delete from auth.users where id=any($1::uuid[])', [users])
  }
  console.log('Concurrent roster imports passed for matching and conflicting lists.')
}
