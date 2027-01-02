import { useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  TriangleAlert,
} from 'lucide-react'
import { gear, type Code } from '../../lib/catalogue'
import {
  message,
  shortDate,
  when,
  type Entry,
  type TrainingRequest,
  type Visit,
} from '../../lib/schedule'
import type { Agenda } from '../../lib/demo'
import type { DeskSelection } from './admin-desk'
import './desk-calendar.css'

const labels = {
  induction: 'Inductions',
  standard: 'Standard',
  special: 'Special',
  attention: 'Needs attention',
}
type Filter = keyof typeof labels
const filters = Object.keys(labels) as Filter[]
type Event = {
  kind: Exclude<Filter, 'attention'>
  issue?: string
  time: Visit
  date: string
} & ({ entry: Entry; request?: never } | { request: TrainingRequest; entry?: never })

function matches(e: Event, f: Filter) {
  return f === 'attention' ? !!e.issue : e.kind === f && (!e.request || !!e.request.lesson)
}
function events(agenda: Agenda, bookings: Entry[]) {
  const { today, training } = agenda
  const all: Event[] = bookings.map((entry) => ({
    entry,
    time: entry,
    date: entry.date < today ? today : entry.date,
    kind: gear[entry.tag.split('-')[0] as Code]?.training || entry.van ? 'special' : 'standard',
    issue: entry.warning
      ? (message[entry.warning] ?? entry.warning)
      : entry.date < today
        ? 'Check outstanding pickup or return.'
        : undefined,
  }))
  for (const request of training) {
    const time = request.lesson ?? request
    // Only appointments belong on the calendar. An unscheduled exception
    // is a desk task, never a held slot or a confirmed equipment booking.
    if (!request.lesson && (request.offers?.length || request.suggestions?.length)) continue
    all.push({
      request,
      kind: 'induction',
      time,
      date: time.date < today ? today : time.date,
      issue: !request.lesson
        ? 'No suitable time. Offer a new session or verify prior training.'
        : time.date < today
          ? 'Check whether training was completed.'
          : undefined,
    })
  }
  return all.sort((a, b) => a.time.date.localeCompare(b.time.date) || a.time.start - b.time.start)
}

function calendar(today: string) {
  // Keep arithmetic in calendar dates even on the two clock-change weekends.
  const base = new Date(today + 'T12:00:00Z')
  const lead = (base.getUTCDay() + 6) % 7
  return Array.from({ length: 21 }, (_, i) => {
    const offset = i - lead
    const date = new Date(base.getTime() + offset * 86400000).toISOString().slice(0, 10)
    return { date, inRange: offset >= 0 && offset <= 14 }
  })
}

type Props = {
  agenda: Agenda
  bookings: Entry[]
  date: string
  pick: (date: string) => void
  manage: (selection: DeskSelection) => void
  queue: (id?: string) => void
  tags: Set<string>
  query: string
}
export function DeskCalendar({
  agenda,
  bookings,
  date,
  pick,
  manage,
  queue,
  tags,
  query,
}: Props) {
  const [filter, setFilter] = useState<Filter>()
  const q = query.trim().toLowerCase()
  const { today } = agenda
  const cells = calendar(today)
  const open = new Set(agenda.days.map((d) => d.date))
  const all = events(agenda, bookings).filter((e) => {
    const item = e.entry ?? e.request
    return !q || tags.has(item.tag) || item.name?.toLowerCase().includes(q)
  })
  const visible = filter ? all.filter((e) => matches(e, filter)) : all
  const active =
    (cells.some((c) => c.inRange && c.date === date) && date) || visible[0]?.date || today
  const selected = visible.filter((e) => e.date === active)
  const next =
    visible.find((e) => e.date > active)?.date ?? visible.find((e) => e.date !== active)?.date
  const last = cells.filter((c) => c.inRange).at(-1)!.date
  const title = (iso: string) => shortDate(iso).split(', ')[1]
  return (
    <div className="staffGrid deskDays">
      <section className="deskMonth" aria-label="Workshop calendar">
        <div className="monthHead">
          <h2>
            {title(today)} – {title(last)}
          </h2>
          <button
            onClick={() => {
              pick(today)
              setFilter(undefined)
            }}
          >
            Today
          </button>
        </div>
        <div className="monthCells">
          {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
            <span key={d} aria-hidden="true">
              {d}
            </span>
          ))}
          {cells.map(({ date: day, inRange }) => {
            const number = Number(day.slice(-2))
            if (!inRange)
              return (
                <span className="outside" key={day} aria-hidden="true">
                  {number}
                </span>
              )
            const entries = all.filter((e) => e.date === day)
            const marks = filters
              .map((f) => ({ f, count: entries.filter((e) => matches(e, f)).length }))
              .filter((m) => m.count)
            const closed = !open.has(day)
            const summary = marks
              .map(({ f, count }) => count + ' ' + (f === 'attention' ? 'needs attention' : f))
              .join(' · ')
            return (
              <button
                key={day}
                className={
                  'dayCell' +
                  (closed ? ' shut' : '') +
                  (marks.some((m) => m.f === 'attention') ? ' flag' : '')
                }
                aria-label={[
                  shortDate(day),
                  closed ? (day === today ? 'no more openings' : 'closed') : '',
                  summary,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                aria-current={day === today ? 'date' : undefined}
                aria-pressed={day === active}
                onClick={() => {
                  pick(day)
                  if (filter && !entries.some((e) => matches(e, filter))) setFilter(undefined)
                }}
              >
                {number}
                <span>
                  {marks.map(({ f }) => (
                    <i key={f} data-kind={f} />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
        <div className="monthKey">
          {filters.map((f) => (
            <button
              key={f}
              data-kind={f}
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(filter === f ? undefined : f)
                pick('')
              }}
            >
              <i />
              {labels[f]} <b aria-hidden="true">{all.filter((e) => matches(e, f)).length}</b>
            </button>
          ))}
        </div>
      </section>
      <section aria-label="Desk reservations" className="staffVisits dayList">
        <div className="monthHead">
          <h2>
            {active === today ? 'Today' : shortDate(active)}
            <small>Eastern time</small>
          </h2>
          {next && (
            <button onClick={() => pick(next)}>
              Next busy day <ChevronRight size={15} />
            </button>
          )}
        </div>
        <div aria-live="polite">
          {!selected.length && (
            <div className="staffEmpty">
              <CalendarDays size={23} />
              <strong>
                {filter
                  ? 'No matching events'
                  : q
                    ? 'No matching reservations'
                    : bookings.length || all.length
                      ? 'No events this day'
                      : 'No reservations yet'}
              </strong>
              <p>
                {filter
                  ? 'Clear the filter to see all events.'
                  : q
                    ? 'Try another name or tag.'
                    : !open.has(active) && active !== today
                      ? 'The workshop is closed.'
                      : 'Appointments and pickups appear here.'}
              </p>
              {filter && (
                <button
                  className="staffVisitLink"
                  onClick={() => {
                    setFilter(undefined)
                    pick('')
                  }}
                >
                  Show all events
                </button>
              )}
            </div>
          )}
          {selected.map((e) => {
            const { entry, request, kind, issue } = e
            const item = entry ?? request
            return (
              <article className="deskReservation" key={item.id} data-kind={kind}>
                <div>
                  <b>{item.tag}</b>
                  <strong>
                    {entry ? (
                      entry.state === 'out' ? (
                        'Checked out'
                      ) : (
                        'Reserved'
                      )
                    ) : (
                      <>
                        <GraduationCap size={17} />
                        {request.lesson ? 'Induction' : 'Unscheduled'}
                      </>
                    )}
                  </strong>
                </div>
                <h3>{item.name}</h3>
                <p>
                  {request && !request.lesson ? 'Preferred use · ' : ''}
                  {when(e.time)}
                </p>
                <p>
                  {gear[item.tag.split('-')[0] as Code]?.name} ·{' '}
                  {request && !request.lesson ? 'Training request' : labels[kind]}
                </p>
                {issue && (
                  <p className="dayIssue">
                    <TriangleAlert size={16} />
                    {issue}
                  </p>
                )}
                {entry ? (
                  <button
                    className="staffVisitLink"
                    onClick={() => manage({ tag: entry.tag, visit: entry })}
                  >
                    Open {entry.tag} <ArrowRight size={16} />
                  </button>
                ) : (
                  <button className="staffVisitLink" onClick={() => queue(request.id)}>
                    Review {request.tag} induction <ArrowRight size={16} />
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
