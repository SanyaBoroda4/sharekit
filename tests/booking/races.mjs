// Rehearsal only, against the same migrations as the running app.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

export async function checkBookings(db) {
  const w = randomUUID()
  const users = [randomUUID(), randomUUID(), randomUUID()]
  const sessions = []
  try {
    await db.query('insert into sharekit.spaces(id) values ($1)', [w])
    for (const [i, id] of users.entries()) {
      await db.query('insert into auth.users(id,email_confirmed_at) values($1,now())', [id])
      await db.query(
        "insert into sharekit.members(space_id,id,auth_id,display_name,membership,role) values ($1,$2,$2,'Test profile','active',$3)",
        [w, id, i === 2 ? 'staff' : 'member'],
      )
      const c = new pg.Client({ statement_timeout: 6000 })
      await c.connect()
      sessions.push(c)
      await c.query("select set_config('request.jwt.claim.sub',$1,false)", [id])
    }
    await db.query(
      "insert into booking.units(space_id,tag) select $1,'CAM-'||n from generate_series(1,8) n",
      [w],
    )
    const raw = async (i, tag) =>
      (
        await sessions[i].query(
          "select booking.allocate($1,$2,$3,'[2030-01-03 14:00+00,2030-01-03 16:00+00)', $4) as r",
          [w, users[i], tag, i === 2],
        )
      ).rows[0].r
    for (const rival of [1, 2]) {
      const results = await Promise.all([raw(0, 'CAM-' + rival), raw(rival, 'CAM-' + rival)])
      assert.equal(results.filter((r) => r.id).length, 1)
      assert.equal(results.filter((r) => r.error === 'conflict').length, 1)
    }
    assert.equal(
      (await db.query('select id from booking.slots where space_id=$1', [w])).rowCount,
      2,
    )
    await db.query('delete from booking.slots where space_id=$1', [w])
    console.log(
      'Independent connections · one winner for member vs member and member vs maintenance',
    )
  } finally {
    await Promise.all(sessions.map((s) => s.end()))
    await db.query('delete from booking.units where space_id=$1', [w])
    await db.query('delete from sharekit.members where space_id=$1', [w])
    await db.query('delete from sharekit.spaces where id=$1', [w])
    await db.query('delete from auth.users where id=any($1::uuid[])', [users])
  }
}
