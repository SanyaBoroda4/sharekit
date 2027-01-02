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
    const date = (
      await db.query("select booking.calendar($1,now())->'days'->1->>'date' as d", [w])
    ).rows[0].d
    const request = (tag, op = 'reserve') => ({
      op,
      tag,
      key: randomUUID(),
      date,
      start: 10,
      end: 12,
    })
    const run = async (i, p, actor = users[i]) =>
      (await sessions[i].query('select booking.write($1,$2,$3) as r', [w, actor, p])).rows[0].r
    // Different units do not share a unit lock. The trainer can meet only one learner.
    const tags = ['LSR-001', 'JIG-001']
    await db.query(
      "insert into review.rooms(digest,space_id,member_id,admin_id,pickup) values(repeat('d',64),$1,$2,$3,$4)",
      [w, users[0], users[2], date],
    )
    const choices = []
    for (const [i, tag] of tags.entries()) {
      await db.query('insert into booking.units(space_id,tag,training) values($1,$2,true)', [
        w,
        tag,
      ])
      const { id } = await run(i, { ...request(tag, 'induct'), start: 16, end: 17, revision: 1 })
      assert.ok(id)
      const time = { date, start: 9, end: 10 }
      const offered = await run(2, {
        op: 'offer',
        tag,
        member: users[i],
        id,
        key: randomUUID(),
        times: [time],
      })
      assert.ok(offered.ok)
      choices.push({ op: 'pick_session', key: randomUUID(), tag, id, ...time })
    }
    const outcomes = await Promise.all(choices.map((p, i) => run(i, p)))
    assert.equal(outcomes.filter((r) => r.ok).length, 1)
    assert.equal(outcomes.filter((r) => r.error === 'session_busy').length, 1)
    console.log('One trainer, two concurrent learners, one confirmed induction')
    // Race a second time, this time moving two confirmed appointments.
    const current = async (i) =>
      (await db.query('select booking.request_list($1,$2,false)->0 as r', [w, users[i]])).rows[0]
        .r
    const edit = (i, row, start) => ({
      ...choices[i],
      key: randomUUID(),
      calendarVersion: row.calendarVersion,
      start,
      end: start + 1,
    })
    const loser = outcomes.findIndex((r) => r.error)
    const pending = await current(loser)
    assert.ok(!pending.openings.some((time) => time.date === date && time.start === 9))
    assert.ok((await run(loser, edit(loser, pending, 10))).ok)
    const before = await Promise.all([current(0), current(1)])
    const edits = before.map((row, i) => edit(i, row, 12))
    const moved = await Promise.all(edits.map((p, i) => run(i, p)))
    assert.equal(moved.filter((r) => r.ok).length, 1)
    assert.equal(moved.filter((r) => r.error === 'session_busy').length, 1)
    for (const [i, result] of moved.entries()) {
      const row = await current(i)
      assert.equal(row.lesson.start, result.ok ? 12 : before[i].lesson.start)
      assert.ok(!row.openings.some((time) => time.date === date && time.start === 12))
      if (result.ok) {
        assert.deepEqual(await run(i, edits[i]), result)
        assert.equal((await run(i, edit(i, before[i], 13))).error, 'lesson_changed')
        assert.ok(
          row.openings.some(
            (time) => time.date === date && time.start === before[i].lesson.start,
          ),
        )
      }
    }
    assert.equal(
      (
        await db.query('select * from review.lesson_changes where space_id=$1 and trainer=$2', [
          w,
          users[2],
        ])
      ).rowCount,
      3,
    )
    console.log(
      'Simultaneous edits keep one trainer appointment and preserve the other original hour',
    )
    // The grant and a second member compete for the exact same equipment time.
    const laser = 'LSR-002'
    await db.query('insert into booking.units(space_id,tag,training) values($1,$2,true)', [
      w,
      laser,
    ])
    const intent = await run(0, { ...request(laser, 'induct'), revision: 1, autoBook: true })
    assert.ok(intent.id)
    const grant = (i) => ({
      op: 'train',
      member: users[i],
      revision: 1,
      tag: laser,
      key: randomUUID(),
    })
    assert.ok((await run(2, grant(1))).ok)
    const completed = { ...grant(0), request: intent.id }
    const [training, competitor] = await Promise.all([run(2, completed), run(1, request(laser))])
    assert.ok(training.ok)
    assert.deepEqual(await run(2, completed), training)
    assert.equal([training.booking, competitor.id].filter(Boolean).length, 1)
    assert.equal(training.booking ? competitor.error : training.bookingError, 'conflict')
    const winner = await db.query(
      'select owner_id from booking.slots where space_id=$1 and tag=$2',
      [w, laser],
    )
    assert.deepEqual(winner.rows, [{ owner_id: users[training.booking ? 0 : 1] }])
    await db.query('delete from booking.slots where space_id=$1 and tag=$2', [w, laser])
    console.log('Training completion vs another reservation · one winner and a stable retry')
    const first = request('CAM-1')
    // A forged actor is rejected. Now use two genuine sessions for the same member.
    assert.equal((await run(1, first, users[0])).error, 'denied')
    await sessions[1].query("select set_config('request.jwt.claim.sub',$1,false)", [users[0]])
    const [a, b] = await Promise.all([run(0, first), run(1, first, users[0])])
    assert.ok(a.id)
    assert.deepEqual(b, a)
    assert.equal((await run(0, { ...first, end: 13 })).error, 'key_reused')
    assert.ok((await run(0, request('CAM-2'))).id)
    const race = await Promise.all([run(0, request('CAM-3')), run(1, request('CAM-4'), users[0])])
    assert.equal(race.filter((r) => r.id).length, 1)
    assert.equal(race.filter((r) => r.error === 'limit').length, 1)
    assert.equal(
      (await db.query('select id from booking.slots where space_id=$1', [w])).rowCount,
      3,
    )
    await sessions[1].query("select set_config('request.jwt.claim.sub',$1,false)", [users[1]])
    const rival = await Promise.all([run(1, request('CAM-5')), run(2, request('CAM-5', 'block'))])
    assert.equal(rival.filter((r) => r.id).length, 1)
    assert.equal(rival.filter((r) => r.error === 'conflict').length, 1)
    console.log('One receipt per retry, one final place at the limit, one winner against staff')
    // Both requests start with the same version. One version must win.
    await sessions[1].query("select set_config('request.jwt.claim.sub',$1,false)", [users[0]])
    const changes = await Promise.all([
      run(0, { ...request('CAM-1', 'move'), ...a, start: 12, end: 14 }),
      run(1, { op: 'cancel', tag: 'CAM-1', key: randomUUID(), ...a }, users[0]),
    ])
    assert.equal(changes.filter((r) => r.version === 2).length, 1)
    assert.equal(changes.filter((r) => r.error === 'stale').length, 1)
    const saved = (await db.query('select state,version from booking.slots where id=$1', [a.id]))
      .rows[0]
    assert.equal(saved.version, 2)
    const notices = await db.query('select version from booking.reminders where slot_id=$1', [
      a.id,
    ])
    assert.deepEqual(notices.rows, saved.state === 'reserved' ? [{ version: 2 }] : [])
    console.log('Concurrent move and cancellation preserve exactly one decision and its reminder')
  } finally {
    await Promise.all(sessions.map((s) => s.end()))
    await db.query('delete from booking.slots where space_id=$1', [w])
    await db.query('delete from review.rooms where space_id=$1', [w])
    await db.query('delete from booking.units where space_id=$1', [w])
    await db.query('delete from sharekit.members where space_id=$1', [w])
    await db.query('delete from sharekit.spaces where id=$1', [w])
    await db.query('delete from auth.users where id=any($1::uuid[])', [users])
  }
}
