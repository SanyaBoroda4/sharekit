import { Qualifications } from './qualifications'
import { AskDesk, Requests } from './training-requests'
import { TrainingPolicy, states } from './training-policy'
import './induction.css'
import { useState } from 'react'
import Link from 'next/link'
import type { Selection } from '../../lib/booking-link'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  ShieldCheck,
  UsersRound,
  Wrench,
} from 'lucide-react'
import { gear, hour, keys, type Code } from '../../lib/catalogue'
import {
  alternative,
  conflict,
  message,
  shortDate,
  when,
  type Visit,
  type Schedule,
  type Entry,
} from '../../lib/schedule'
import { EquipmentPhoto } from '../equipment-photo'
import { useSchedule, type Submit } from './use-schedule'

const hours = Array.from({ length: 9 }, (_, i) => i + 9)
const options = [...keys].sort((a, b) => gear[a].name.localeCompare(gear[b].name))
const typeFor = (tag: string) => keys.find((id) => gear[id].codes.includes(tag))!
type Config = {
  revision: string
  peer: boolean
  initialDate: string
  qualifications?: boolean
  requested?: Selection
  back: () => void
  onChange: () => void
}

function Clearances({ schedule, submit }: { schedule: Schedule; submit: Submit }) {
  const [person, pick] = useState('')
  const [date, setDate] = useState('')
  const members = schedule.members ?? []
  const selected = members.find((m) => m.id === person) ?? members[0]
  if (!selected || !schedule.training) return null
  const member = selected.id,
    tag = schedule.tag
  return (
    <section className="clearance">
      <h2>
        <ShieldCheck size={20} /> Training &amp; clearance
      </h2>
      <label>
        Member
        <select
          value={member}
          onChange={(e) => {
            pick(e.target.value)
            setDate('')
          }}
        >
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <div className="planLine">
        <span>
          {tag} · {states[selected.state]}{' '}
          {selected.trained && selected.expires && 'through ' + selected.expires}
        </span>
        <button
          className="planSecondary"
          onClick={() =>
            submit(
              {
                op: selected.trained ? 'untrain' : 'train',
                tag,
                member,
                revision: schedule.revision,
              },
              selected.trained ? 'Training revoked.' : 'Training recorded for ' + tag + '.',
            )
          }
        >
          {selected.trained ? 'Revoke training' : 'Grant training'}
        </button>
      </div>
      <TrainingPolicy
        key={[tag, schedule.months, schedule.revision].join('/')}
        schedule={schedule}
        submit={submit}
      />
      {schedule.van && (
        <>
          <p>
            {selected.through
              ? 'Last licence verification through ' + selected.through + '.'
              : 'No verified licence.'}{' '}
            Check the original licence. Record the validity date only.
          </p>
          <label>
            Licence valid through
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <div className="planLine">
            <button
              className="planSecondary"
              disabled={!date}
              onClick={() =>
                submit(
                  { op: 'verify', tag, member, through: date },
                  'Licence verification recorded.',
                )
              }
            >
              Verify licence
            </button>
            {selected.through && (
              <button
                className="deskLink"
                onClick={() => submit({ op: 'withdraw', tag, member }, 'Verification withdrawn.')}
              >
                Withdraw verification
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function DeskCheck({ entry, submit }: { entry: Entry; submit: Submit }) {
  const [matched, confirm] = useState(false)
  const van = entry.van
  return (
    <div className="deskCheck">
      {van && (
        <label>
          <input type="checkbox" checked={matched} onChange={(e) => confirm(e.target.checked)} />
          Original licence matches this driver
        </label>
      )}
      <button
        className="planSecondary"
        disabled={van && !matched}
        onClick={() =>
          submit(
            { op: 'check', member: entry.member, id: entry.id, tag: entry.tag, matched },
            'Clearance checked for ' + entry.tag + '. No equipment was handed over.',
          )
        }
      >
        Check pickup clearance
      </button>
    </div>
  )
}

export function Planner({ revision, peer, initialDate, requested, onChange, back, qualifications }: Config) {
  const [tag, setTag] = useState(requested?.tag ?? 'CAM-001')
  const [choice, select] = useState<Visit>({
    date: requested?.date ?? initialDate,
    start: requested?.start ?? 10,
    end: requested?.end ?? 12,
  })
  const [editing, edit] = useState<Entry | null>(null)
  const [cancelling, cancel] = useState<Entry | null>(null)
  const id = typeFor(tag)
  const item = gear[id]
  const visit = item.daily ? { date: choice.date, start: 9, end: 18 } : choice
  const { schedule, ready, busy, offline, expired, result, submit, clear, refresh, retry } =
    useSchedule(revision, peer, tag, visit, onChange)
  const desk = schedule?.desk
  const days = schedule?.calendar.days ?? []
  const first = days.find((d) => d.date === visit.date)?.first ?? 19
  const valid = visit.start >= first && visit.end <= 18 && visit.start < visit.end
  const synced = schedule?.tag === tag
  const blocks = synced ? schedule.busy.filter((s) => !editing || s.id !== editing.id) : []
  const unchanged =
    editing &&
    editing.date === visit.date &&
    editing.start === visit.start &&
    editing.end === visit.end
  const outdated =
    editing &&
    !schedule?.entries.some((e) => e.id === editing.id && e.version === editing.version && e.future)
  const blocked = conflict(visit, blocks)
  const own = !!blocked?.id && !desk
  const warning = synced ? schedule.warning : null
  const next =
    !schedule?.held &&
    !warning &&
    (desk || editing || (schedule?.used ?? 0) < 3) &&
    (blocked || !valid)
      ? alternative(visit, days, blocks, item.daily)
      : null
  const canSave =
    ready &&
    valid &&
    !blocked &&
    !warning &&
    !unchanged &&
    !outdated &&
    !schedule?.held &&
    (desk || editing || (schedule?.used !== undefined && schedule.used < 3))
  function choose(next: Visit) {
    clear()
    select(next)
  }
  function chooseTag(nextTag: string) {
    clear()
    setTag(nextTag)
    if (gear[typeFor(nextTag)].daily && first > 9) {
      const d = days.find((day) => day.first === 9)
      if (d) select({ ...choice, date: d.date })
    }
  }
  function restore(unit: string, preferred?: Visit) {
    edit(null)
    cancel(null)
    clear()
    setTag(unit)
    if (preferred) select({ date: preferred.date, start: preferred.start, end: preferred.end })
    requestAnimationFrame(() => document.getElementById('visitDate')?.focus())
  }
  function startEdit(entry: Entry) {
    clear()
    cancel(null)
    setTag(entry.tag)
    select({ date: entry.date, start: entry.start, end: entry.end })
    edit(entry)
    window.scrollTo({ top: 0 })
    document.getElementById('visitDate')?.focus({ preventScroll: true })
  }
  async function save() {
    const ok = await submit(
      editing
        ? { op: 'move', tag, id: editing.id, version: editing.version, ...visit }
        : { op: desk ? 'block' : 'reserve', tag, ...visit },
      (editing ? 'Booking moved' : desk ? 'Maintenance scheduled' : 'Booking confirmed') +
        ' · ' +
        tag +
        ' · ' +
        when(visit) +
        ' Eastern time',
    )
    if (ok) edit(null)
  }
  const heading = desk ? 'Workshop schedule' : editing ? 'Move booking' : 'Book equipment'
  return (
    <main className="planner">
      <header className="planTop">
        <button onClick={back}>
          <ArrowLeft size={18} />
          {desk ? 'Pickup desk' : 'My equipment'}
        </button>
        <Link href="/" className="deskLink">
          Browse equipment <ArrowUpRight size={15} />
        </Link>
      </header>
      {expired ? (
        <p role="alert">This session has changed. Go back to sign in again.</p>
      ) : !schedule ? (
        <p role="status">
          {offline ? 'Couldn’t load the schedule. Reconnecting…' : 'Checking the workshop…'}
        </p>
      ) : (
        <>
          <div className="planHeading">
            <div>
              <div className="planPlace">
                <MapPin size={17} />
                Northfield Workshop
              </div>
              <h1>
                {heading}
                <span>.</span>
              </h1>
            </div>
            <div className="planWho">
              <b>{schedule.name}</b>
              <span>{desk ? 'Admin' : Math.max(0, 3 - schedule.used) + ' of 3 bookings left'}</span>
            </div>
          </div>
          <fieldset disabled={busy || !!retry}>
            <Requests schedule={schedule} submit={submit} resume={(row) => restore(row.tag, row)} />
            {!desk && (
              <Qualifications
                expanded={qualifications}
                schedule={schedule}
                open={(unit) => restore(unit)}
              />
            )}

            <div className="planGrid">
              <div className="planItem">
                <div className="planPhoto">
                  <span>{tag}</span>
                  <EquipmentPhoto id={id} />
                </div>
                <div className="planSelectors">
                  <label>
                    Equipment
                    <select
                      disabled={!!editing}
                      value={id}
                      onChange={(e) => chooseTag(gear[e.target.value as Code].codes[0])}
                    >
                      {options.map((code) => (
                        <option key={code} value={code}>
                          {gear[code].name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Unit
                    <select
                      disabled={!!editing}
                      value={tag}
                      onChange={(e) => chooseTag(e.target.value)}
                    >
                      {item.codes.map((code) => (
                        <option key={code}>{code}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <p>
                  {item.area} · {item.storage} · {item.daily ? 'Full day' : 'Hourly'}
                </p>
                {item.training && (desk || schedule.state !== 'valid') && (
                  <p className="planRule">{item.training}</p>
                )}
                {synced && !desk && schedule.state && (
                  <p className={'indStatus' + (schedule.state === 'valid' ? '' : ' needs')}>
                    {schedule.model && schedule.model + ' · '}
                    {states[schedule.state]}
                    {schedule.state === 'valid' &&
                      (schedule.expires ? ' through ' + schedule.expires : ' · no fixed expiry')}
                    {id === 'LSR' &&
                      schedule.state === 'valid' &&
                      '. Staff must approve your material.'}
                  </p>
                )}
                {desk && synced && <Clearances key={tag} schedule={schedule} submit={submit} />}
              </div>
              <section className="planWhen">
                {editing && (
                  <div className="editOriginal">
                    <b>
                      {outdated
                        ? 'This reservation changed. Check My bookings.'
                        : 'Original time · ' + when(editing)}
                    </b>
                    <button
                      className="deskLink"
                      onClick={() => {
                        clear()
                        edit(null)
                      }}
                    >
                      Stop editing
                    </button>
                  </div>
                )}
                <div className="planLine">
                  <h2>{desk ? 'Maintenance' : 'Choose a time'}</h2>
                  <span>Eastern time</span>
                </div>
                <label>
                  Workshop date
                  <select
                    id="visitDate"
                    value={visit.date}
                    onChange={(e) => {
                      const day = days.find((d) => d.date === e.target.value)!
                      const start = Math.max(day.first, choice.start)
                      choose({
                        date: day.date,
                        start,
                        end: Math.min(18, start + choice.end - choice.start),
                      })
                    }}
                  >
                    {first === 19 && <option value={visit.date}>Choose an open date</option>}
                    {days.map((day) => (
                      <option
                        disabled={item.daily && day.first > 9}
                        key={day.date}
                        value={day.date}
                      >
                        {shortDate(day.date)}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="planLast">
                  Book through{' '}
                  {shortDate(
                    [...days].reverse().find((day) => !item.daily || day.first === 9)?.date ??
                      visit.date,
                  )}{' '}
                  · Closed Sundays
                </p>
                <div className="planHours">
                  <label>
                    From
                    <select
                      value={visit.start}
                      disabled={item.daily}
                      onChange={(e) => {
                        const start = Number(e.target.value)
                        choose({
                          ...visit,
                          start,
                          end: Math.min(18, start + visit.end - visit.start),
                        })
                      }}
                    >
                      {hours.map((h) => (
                        <option key={h} value={h} disabled={h < first}>
                          {hour(h)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <ArrowRight size={18} />
                  <label>
                    Until
                    <select
                      value={visit.end}
                      disabled={item.daily}
                      onChange={(e) => choose({ ...visit, end: Number(e.target.value) })}
                    >
                      {hours.map((h) => (
                        <option key={h} value={h + 1} disabled={h < visit.start}>
                          {hour(h + 1)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="planTimeline" role="group" aria-label="Schedule by hour">
                  {hours.map((h) => {
                    const taken = conflict({ ...visit, start: h, end: h + 1 }, blocks)
                    const status =
                      h < first
                        ? 'Closed'
                        : schedule.held || warning === 'awaiting_return'
                          ? 'Hold'
                          : !taken
                            ? 'Free'
                            : taken.state === 'maintenance'
                              ? 'Maintenance'
                              : 'Booked'
                    return (
                      <button
                        key={h}
                        aria-label={hour(h) + ' · ' + status}
                        title={hour(h) + ' · ' + status}
                        data-cell={status}
                        aria-pressed={h >= visit.start && h < visit.end}
                        disabled={item.daily || h < first}
                        onClick={() =>
                          choose({
                            ...visit,
                            start: h,
                            end: Math.min(18, h + visit.end - visit.start),
                          })
                        }
                      >
                        <span />
                        {h % 12 || 12}
                        {h === 12 ? 'p' : ''}
                      </button>
                    )
                  })}
                </div>
                <div className="planLegend">
                  <span>Free</span>
                  <span>Booked</span>
                  <span>Maintenance</span>
                </div>
                <div
                  className={'planSummary ' + (!canSave && !own ? 'warn' : '')}
                  aria-live="polite"
                >
                  <strong>
                    {offline
                      ? 'Availability unconfirmed'
                      : !synced
                        ? 'Checking availability…'
                        : schedule.held
                          ? 'Safety hold'
                          : !valid
                            ? 'Choose a staffed time'
                            : own
                              ? 'Your reservation'
                              : blocked
                                ? blocked.state === 'maintenance'
                                  ? 'Under maintenance'
                                  : 'Already booked'
                                : warning
                                  ? warning === 'training' && !editing
                                    ? 'Training is required. No booking made.'
                                    : message[warning]
                                  : unchanged
                                    ? 'Choose a different time'
                                    : !editing && !desk && schedule.used >= 3
                                      ? 'Your three places are in use'
                                      : item.daily
                                        ? 'Full day available'
                                        : visit.end - visit.start + ' hr available'}
                  </strong>
                  <span>
                    {tag} · {when(visit)}
                  </span>
                  {next && !own && !offline && (
                    <button className="deskLink" onClick={() => choose(next)}>
                      Next opening · {when(next)} <ArrowRight size={16} />
                    </button>
                  )}
                  {blocked &&
                    !own &&
                    !next &&
                    !schedule.held &&
                    !warning &&
                    (desk || editing || schedule.used < 3) && (
                      <p>No later openings of this length in the booking window.</p>
                    )}
                </div>
                {schedule.looking && ready && (
                  <p className="looking">
                    <UsersRound size={17} />
                    Another member is considering this time. It’s still available.
                  </p>
                )}
                {!desk &&
                  synced &&
                  (warning === 'training' ||
                    (schedule.state === 'valid' &&
                      schedule.qualifications?.some((q) => q.tag === tag && q.soon))) &&
                  !editing && (
                    <AskDesk
                      schedule={schedule}
                      visit={visit}
                      submit={submit}
                      disabled={!ready || !valid}
                    />
                  )}
                {synced && schedule.similar && !desk && !editing && (
                  <div className="indOther">
                    <b>
                      {schedule.similar.startsWith('VIN-')
                        ? 'Cutting vinyl?'
                        : 'Another unit is free at this time'}
                    </b>
                    <button className="deskLink" onClick={() => restore(schedule.similar!)}>
                      View {gear[typeFor(schedule.similar)].name} · {schedule.similar} →
                    </button>
                  </div>
                )}
                <button className="planPrimary" disabled={!canSave} onClick={save}>
                  {desk ? <Wrench size={19} /> : <CalendarDays size={19} />}
                  {editing
                    ? 'Save new time'
                    : desk
                      ? 'Schedule maintenance'
                      : own
                        ? 'Reserved'
                        : 'Confirm booking'}
                  <ArrowRight size={18} />
                </button>
                {desk && (
                  <button
                    className="deskLink hold"
                    disabled={!synced || !ready}
                    onClick={() =>
                      submit(
                        { op: schedule.held ? 'clear' : 'hold', tag },
                        schedule.held ? 'Safety hold lifted.' : 'Safety hold added.',
                      )
                    }
                  >
                    {schedule.held ? 'Lift safety hold' : 'Place safety hold'}
                  </button>
                )}
              </section>
            </div>
          </fieldset>
          {offline && (
            <p className="planResult error" role="alert">
              Connection interrupted. Checking again… <button onClick={refresh}>Refresh now</button>
            </p>
          )}
          {result && (
            <div
              role={result.success ? 'status' : 'alert'}
              className={'planResult ' + (result.success ? '' : 'error')}
            >
              {result.success && <Check size={18} />}
              {result.text}
              {retry && (
                <button
                  onClick={async () => {
                    if (await retry()) {
                      edit(null)
                      cancel(null)
                    }
                  }}
                >
                  Retry same request
                </button>
              )}
            </div>
          )}
          <section className="planEntries" aria-label={desk ? 'Schedule' : 'My bookings'}>
            <div className="planLine">
              <h2>{desk ? 'Upcoming visits & maintenance' : 'My bookings'}</h2>
              <span>{schedule.entries.length}</span>
            </div>
            {!schedule.entries.length && <p>No upcoming reservations.</p>}
            <fieldset disabled={!ready || !!retry}>
              {schedule.entries.map((entry) => (
                <article key={entry.id + '-' + entry.version}>
                  <div className="eventPhoto">
                    <EquipmentPhoto id={typeFor(entry.tag)} small />
                  </div>
                  <div className="eventInfo">
                    <b>
                      {entry.tag} ·{' '}
                      {entry.state === 'maintenance'
                        ? 'Maintenance'
                        : (entry.name ?? gear[typeFor(entry.tag)].name)}
                    </b>
                    <span>
                      <Clock3 size={14} />
                      {when(entry)} Eastern time
                    </span>
                    {entry.warning && <strong>{message[entry.warning]}</strong>}
                  </div>
                  {!desk && entry.state === 'reserved' && entry.future && !editing && (
                    <div className="eventActions">
                      {cancelling?.id === entry.id && cancelling.version === entry.version ? (
                        <>
                          <button className="planSecondary" onClick={() => cancel(null)}>
                            Keep booking
                          </button>
                          <button
                            className="deskLink"
                            onClick={async () => {
                              await submit(
                                {
                                  op: 'cancel',
                                  tag: entry.tag,
                                  id: entry.id,
                                  version: entry.version,
                                },
                                'Booking cancelled · ' + entry.tag + ' · ' + when(entry),
                              )
                              cancel(null)
                            }}
                          >
                            Confirm cancellation
                          </button>
                        </>
                      ) : (
                        <>
                          <button className="planSecondary" onClick={() => startEdit(entry)}>
                            Move booking
                          </button>
                          <button
                            className="deskLink"
                            onClick={() => {
                              clear()
                              cancel(entry)
                            }}
                          >
                            Cancel booking
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {desk && entry.state === 'maintenance' && (
                    <button
                      className="planSecondary"
                      onClick={() =>
                        submit(
                          { op: 'release', id: entry.id, tag: entry.tag },
                          'Maintenance released.',
                        )
                      }
                    >
                      Release block
                    </button>
                  )}
                  {desk && entry.state === 'reserved' && (
                    <DeskCheck entry={entry} submit={submit} />
                  )}
                </article>
              ))}
            </fieldset>
          </section>
          {!desk && !peer && (
            <a className="tryPeer" href="/demo?peer=1" target="_blank" rel="noopener">
              Try a second member in another tab <ArrowUpRight size={16} />
            </a>
          )}
          <p className="planFine">Fictional workshop · Changes stay in this browser’s demo.</p>
        </>
      )}
    </main>
  )
}
