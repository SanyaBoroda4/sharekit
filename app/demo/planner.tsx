import { Pending } from '../pending'
import { AskDesk } from './training-requests'
import { TrainingPolicy, states } from './training-policy'
import './induction.css'
import { useState } from 'react'
import Link from 'next/link'
import type { DeskSelection } from './admin-desk'
import type { Selection } from '../../lib/booking-link'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Pencil,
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
  openTraining: () => void
  revision: string
  peer: boolean
  initialDate: string
  bookings: boolean
  showList: (next: boolean) => void
  initialEdit?: Entry
  requested?: Selection
  managedUnit?: DeskSelection
  switchAccount?: () => void
  switchMember?: () => void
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

export function Planner({
  openTraining,
  managedUnit,
  switchAccount,
  switchMember,
  revision,
  peer,
  bookings,
  showList,
  initialDate,
  requested,
  initialEdit,
  onChange,
  back,
}: Config) {
  const initialVisit = initialEdit ?? managedUnit?.visit ?? requested
  const [tag, setTag] = useState(
    initialEdit?.tag ?? managedUnit?.tag ?? requested?.tag ?? 'CAM-001',
  )
  const [choice, select] = useState<Visit>({
    date: initialVisit?.date ?? initialDate,
    start: initialVisit?.start ?? 10,
    end: initialVisit?.end ?? 12,
  })
  const [editing, edit] = useState<Entry | null>(initialEdit ?? null)
  const [changingTime, changeTime] = useState(false)
  const [pickingEnd, pickEnd] = useState(false)
  const [previous, remember] = useState<Visit | null>(null)
  const viewingList = bookings && !editing
  const [cancelling, cancel] = useState<Entry | null>(null)
  const id = typeFor(tag)
  const item = gear[id]
  const visit = item.daily ? { date: choice.date, start: 9, end: 18 } : choice
  const { schedule, ready, busy, offline, expired, result, submit, clear, refresh, retry } =
    useSchedule(revision, peer, tag, viewingList ? null : visit, onChange)
  const desk = schedule?.desk
  const fromCatalogue = !!requested && !desk && !editing && !viewingList
  const reviewing = fromCatalogue && !changingTime
  function toggleTime() {
    pickEnd(false)
    changeTime(!changingTime)
    window.scrollTo({ top: 0 })
    requestAnimationFrame(() =>
      document
        .getElementById(changingTime ? 'editTime' : 'visitDate')
        ?.focus({ preventScroll: true }),
    )
  }
  // A desk shortcut identifies a visit. Only the current schedule can authorize its actions.
  const pickup =
    desk && managedUnit?.visit && tag === managedUnit.tag
      ? schedule.entries.find(
          (entry) =>
            entry.id === managedUnit.visit?.id &&
            entry.version === managedUnit.visit?.version &&
            entry.state === 'reserved',
        )
      : undefined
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
    ready &&
    !schedule?.entries.some(
      (e) => e.id === editing.id && e.version === editing.version && e.future,
    )
  const editLocked = !!editing && (offline || !!outdated || !synced)
  const moved = editing && result?.success && !outdated
  const blocked = conflict(visit, blocks)
  const own = !!blocked?.id && !desk
  const licenceAtPickup = synced && schedule.van && schedule.warning === 'licence'
  const lesson =
    editing && synced && !desk
      ? schedule.requests?.find((r) => r.tag === editing.tag && r.status === 'scheduled')?.lesson
      : undefined
  const beforeTraining =
    lesson &&
    (visit.date < lesson.date || (visit.date === lesson.date && visit.start < lesson.end))
  const warning = beforeTraining
    ? 'lesson_order'
    : synced && !licenceAtPickup
      ? schedule.warning
      : null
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
    (desk || !!editing || (schedule?.used !== undefined && schedule.used < 3))
  // The second member shares a browser with the first. Keep their identity in
  // this tab's address and stay out of the primary member's account screen.
  const showMemberList = !!editing || (peer && !viewingList)
  function bookEquipment() {
    clear()
    cancel(null)
    showList(false)
    window.scrollTo({ top: 0 })
  }
  function viewBookings() {
    pickEnd(false)
    cancel(null)
    edit(null)
    remember(null)
    showList(true)
    window.scrollTo({ top: 0 })
  }

  // A change is a local draft until the member confirms the complete interval.
  function choose(next: Visit, awaitEnd = false) {
    if (editLocked || busy || retry) return
    clear()
    pickEnd(awaitEnd)
    select(next)
  }
  function tapHour(h: number) {
    if (pickingEnd && h > visit.start) {
      choose({ ...visit, end: h })
    } else if (h < 18) {
      // Keep the existing duration as a one-tap shortcut until an end is chosen.
      choose({ ...visit, start: h, end: Math.min(18, h + visit.end - visit.start) }, !desk)
    }
  }
  function confirmMove() {
    if (!editing || !canSave || editLocked || retry) return
    pickEnd(false)
    void submit(
      { op: 'move', tag, id: editing.id, version: editing.version, ...visit },
      'Booking moved · ' + tag + ' · ' + when(visit) + ' Eastern time',
      ({ version }) => {
        if (version === undefined) return viewBookings()
        remember({ date: editing.date, start: editing.start, end: editing.end })
        edit({ ...editing, ...visit, version })
      },
    )
  }
  function chooseTag(nextTag: string) {
    pickEnd(false)
    clear()
    setTag(nextTag)
    if (gear[typeFor(nextTag)].daily && first > 9) {
      const d = days.find((day) => day.first === 9)
      if (d) select({ ...choice, date: d.date })
    }
  }
  function restore(unit: string, preferred?: Visit) {
    pickEnd(false)
    edit(null)
    cancel(null)
    clear()
    setTag(unit)
    if (preferred) select({ date: preferred.date, start: preferred.start, end: preferred.end })
    requestAnimationFrame(() => document.getElementById('visitDate')?.focus())
  }
  function startEdit(entry: Entry) {
    pickEnd(false)
    clear()
    cancel(null)
    setTag(entry.tag)
    select({ date: entry.date, start: entry.start, end: entry.end })
    remember(null)
    edit(entry)
    window.scrollTo({ top: 0 })
    requestAnimationFrame(() =>
      document.getElementById('visitDate')?.focus({ preventScroll: true }),
    )
  }
  function save() {
    if (editing || !canSave) return
    void submit(
      { op: desk ? 'block' : 'reserve', tag, ...visit },
      (desk ? 'Maintenance scheduled' : 'Booking confirmed') +
        ' · ' +
        tag +
        ' · ' +
        when(visit) +
        ' Eastern time',
      desk ? undefined : viewBookings,
    )
  }
  const listHeading = schedule?.entries.some((entry) => !entry.future)
    ? 'Reservations'
    : 'Upcoming'
  const heading = desk
    ? 'Workshop schedule'
    : editing
      ? 'Move booking'
      : viewingList
        ? 'My bookings'
        : fromCatalogue
          ? changingTime
            ? 'Edit time'
            : 'Your selection'
          : 'Book equipment'
  return (
    <main className={fromCatalogue ? 'planner visitReview' : 'planner'}>
      <header className={switchAccount ? 'planTop staffPlan' : 'planTop'}>
        <button
          onClick={() => {
            if (!showMemberList) return peer ? bookEquipment() : back()
            clear()
            viewBookings()
          }}
          disabled={busy || (!!retry && (!!editing || peer))}
        >
          <ArrowLeft size={18} />
          {switchAccount ? 'Pickup desk' : showMemberList ? 'My bookings' : 'My equipment'}
        </button>
        {switchAccount ? (
          <button className="staffSwitch" onClick={switchAccount} disabled={busy}>
            <UsersRound size={16} /> Switch account
          </button>
        ) : (
          <Link
            href="/"
            className="deskLink"
            aria-disabled={busy}
            onClick={(event) => {
              if (busy) event.preventDefault()
            }}
          >
            {peer ? 'Exit second member' : 'Browse equipment'} <ArrowUpRight size={15} />
          </Link>
        )}
      </header>
      {expired ? (
        <p role="alert">This session has changed. Go back to sign in again.</p>
      ) : !schedule ? (
        offline ? (
          <p role="status">Couldn’t load the schedule. Reconnecting…</p>
        ) : (
          <Pending />
        )
      ) : (
        <div key={fromCatalogue ? 'selection' : heading} className="planScreen">
          <div className="planHeading">
            <div>
              <div className="planPlace">
                <MapPin size={17} />
                Northfield Workshop
              </div>
              <h1>{heading}</h1>
            </div>
            <div className="planWho">
              <b>{schedule.name}</b>
              <span>
                {desk ? 'Admin' : Math.max(0, 3 - schedule.used) + ' of 3 bookings left'}
              </span>
            </div>
            {viewingList && switchMember && (
              <button
                className="deskLink memberSwitch"
                onClick={switchMember}
                disabled={busy || !!retry}
              >
                <UsersRound size={16} />
                Switch account
              </button>
            )}
          </div>
          {pickup && (
            <section aria-label="Selected reservation" className="staffPickup">
              <div>
                <b>
                  {pickup.name} · {pickup.tag}
                </b>
                <span>{when(pickup)} Eastern time</span>
                {pickup.warning && <strong>{message[pickup.warning]}</strong>}
              </div>
              <fieldset disabled={!ready || !!retry}>
                <DeskCheck
                  key={pickup.id + '-' + pickup.version}
                  entry={pickup}
                  submit={submit}
                />
              </fieldset>
            </section>
          )}
          <fieldset hidden={viewingList} disabled={viewingList || busy || !!retry}>
            {reviewing && (
              <section className="visitChoice" aria-label="Selected equipment">
                <div className="visitIdentity">
                  <div className="eventPhoto">
                    <EquipmentPhoto id={id} small />
                  </div>
                  <div>
                    <b>{tag}</b>
                    <h2>{item.name}</h2>
                    <p>
                      {item.area} · {item.storage}
                    </p>
                  </div>
                </div>
                <div className="visitHours">
                  <div>
                    <b>
                      <CalendarDays size={16} /> Equipment time
                    </b>
                    <strong>{when(visit)}</strong>
                    <span>
                      Eastern time ·{' '}
                      {item.daily
                        ? 'Full day'
                        : visit.end - visit.start === 1
                          ? '1 hour'
                          : visit.end - visit.start + ' hours'}
                    </span>
                  </div>
                  <button id="editTime" className="planSecondary" onClick={toggleTime}>
                    <Pencil size={15} /> Edit time
                  </button>
                </div>
              </section>
            )}
            <div className={editing ? 'planGrid moving' : 'planGrid'}>
              {!fromCatalogue && (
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
                        (schedule.expires
                          ? ' through ' + schedule.expires
                          : ' · no fixed expiry')}
                      {id === 'LSR' &&
                        schedule.state === 'valid' &&
                        '. Staff must approve your material.'}
                    </p>
                  )}
                  {desk && (
                    <Link href="/" className="deskLink">
                      Browse equipment <ArrowUpRight size={15} />
                    </Link>
                  )}
                  {desk && synced && <Clearances key={tag} schedule={schedule} submit={submit} />}
                </div>
              )}
              <section className="planWhen">
                {editing && (
                  <div className="editOriginal">
                    <div>
                      <b>
                        {tag} · {gear[id].name}
                      </b>
                      {outdated
                        ? 'This reservation changed. Check My bookings.'
                        : 'Booked for ' + when(editing)}
                    </div>
                  </div>
                )}
                {!reviewing && (
                  <div className="visitFields">
                    <div className="planLine">
                      <h2>
                        {desk
                          ? 'Maintenance'
                          : fromCatalogue
                            ? tag + ' · ' + item.name
                            : 'Equipment time'}
                      </h2>
                      <span>Eastern time</span>
                    </div>
                    {!fromCatalogue && !desk && !editing && synced && warning === 'training' && (
                      <p className="trainingHint">
                        Choose when you want to use the equipment. After requesting training, pick
                        a separate 1-hour induction before pickup.
                      </p>
                    )}
                    {lesson && (
                      <p className="trainingHint">
                        Choose pickup after your induction on {when(lesson)}. Staff verification
                        removes this time limit.
                      </p>
                    )}
                    {editing && !moved && !outdated && (
                      <p className="moveHint">
                        Your current booking stays in place until you confirm.
                      </p>
                    )}
                    <label>
                      Workshop date
                      <select
                        disabled={editLocked}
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
                            disabled={
                              (item.daily && day.first > 9) ||
                              !!(
                                lesson &&
                                (day.date < lesson.date ||
                                  (day.date === lesson.date && (item.daily || lesson.end === 18)))
                              )
                            }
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
                          disabled={item.daily || editLocked}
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
                          disabled={item.daily || editLocked}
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
                    {!desk && !item.daily && (
                      <p className="rangeHint" aria-live="polite">
                        {pickingEnd
                          ? 'From ' + hour(visit.start) + ' · Tap your end time'
                          : 'Tap a start time, then an end time.'}
                      </p>
                    )}
                    <div
                      className={'planTimeline' + (!desk && !item.daily ? ' range' : '')}
                      role="group"
                      aria-label="Schedule by hour"
                    >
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
                            disabled={item.daily || h < first || editLocked}
                            onClick={() => tapHour(h)}
                          >
                            <span />
                            {h % 12 || 12}
                            {h === 12 ? 'p' : ''}
                          </button>
                        )
                      })}
                      {!desk && !item.daily && (
                        <button
                          className="closingHour"
                          aria-label="6 pm · Closing time"
                          disabled={!pickingEnd || editLocked}
                          onClick={() => tapHour(18)}
                        >
                          <span />6
                        </button>
                      )}
                    </div>
                    <div className="planLegend">
                      <span>Free</span>
                      <span>Booked</span>
                      <span>Maintenance</span>
                    </div>
                  </div>
                )}
                <div
                  hidden={
                    !!moved ||
                    !!outdated ||
                    (!!editing && busy) ||
                    (fromCatalogue &&
                      !offline &&
                      synced &&
                      !blocked &&
                      !schedule.held &&
                      valid &&
                      (canSave || warning === 'training'))
                  }
                  className={'planSummary ' + (!canSave && !own && !unchanged ? 'warn' : '')}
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
                                    ? 'Current booking'
                                    : !editing && !desk && schedule.used >= 3
                                      ? 'Your three places are in use'
                                      : item.daily
                                        ? 'Full day available'
                                        : visit.end - visit.start + ' hr available'}
                  </strong>
                  {!reviewing && (
                    <span>
                      {tag} · {when(visit)}
                    </span>
                  )}
                  {editing && !unchanged && !busy && !outdated && !retry && !offline && ready && (
                    <span>Still booked for {when(editing)}.</span>
                  )}
                  {next && !own && !offline && !outdated && synced && (
                    <button className="deskLink" onClick={() => choose(next)}>
                      {editing ? 'Try this time' : 'Next opening'} · {when(next)}{' '}
                      <ArrowRight size={16} />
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
                {reviewing && id === 'LSR' && (
                  <p className="visitRule">Staff must approve your material before use.</p>
                )}
                {!desk && synced && schedule.van && (
                  <p className="visitRule">
                    {licenceAtPickup
                      ? message.licence
                      : 'Bring your original driving licence for verification at pickup.'}
                  </p>
                )}
                {!desk &&
                  (!fromCatalogue || reviewing) &&
                  synced &&
                  (warning === 'training' ||
                    (schedule.state === 'valid' &&
                      schedule.qualifications?.some((q) => q.tag === tag && q.soon))) &&
                  !editing && (
                    <AskDesk
                      schedule={schedule}
                      visit={visit}
                      openTraining={openTraining}
                      submit={submit}
                      disabled={!ready || !valid}
                    />
                  )}
                {!fromCatalogue && synced && schedule.similar && !desk && !editing && (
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
                {fromCatalogue && changingTime ? (
                  <button
                    className="planPrimary"
                    onClick={toggleTime}
                    disabled={!ready || !valid}
                  >
                    <Check size={18} /> Done <ArrowRight size={18} />
                  </button>
                ) : editing ? (
                  <>
                    {!moved && (
                      <button
                        className="planPrimary"
                        disabled={!canSave || editLocked || !!retry}
                        onClick={confirmMove}
                      >
                        <CalendarDays size={19} />
                        {busy ? 'Saving new time…' : 'Confirm move'}
                        <ArrowRight size={18} />
                      </button>
                    )}
                    {!unchanged && !outdated && !busy && !retry && (
                      <button
                        className="deskLink hold"
                        onClick={() => {
                          clear()
                          viewBookings()
                        }}
                      >
                        Discard changes
                      </button>
                    )}
                  </>
                ) : reviewing && warning === 'training' ? null : (
                  <button className="planPrimary" disabled={!canSave} onClick={save}>
                    {desk ? <Wrench size={19} /> : <CalendarDays size={19} />}
                    {desk ? 'Schedule maintenance' : own ? 'Reserved' : 'Confirm booking'}
                    <ArrowRight size={18} />
                  </button>
                )}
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
              Connection interrupted. Checking again…{' '}
              <button onClick={refresh}>Refresh now</button>
            </p>
          )}
          {result &&
            !(result.success && outdated) &&
            !(editing && warning && result.text === message[warning]) && (
              <div
                role={result.success ? 'status' : 'alert'}
                className={'planResult ' + (result.success ? '' : 'error')}
              >
                {result.success && <Check size={18} />}
                <span>{result.text}</span>
                {moved && (
                  <button
                    className="moveDone"
                    onClick={() => {
                      clear()
                      viewBookings()
                    }}
                  >
                    Done
                  </button>
                )}
                {moved && previous && (
                  <button disabled={!ready} onClick={() => choose(previous)}>
                    Use previous time
                  </button>
                )}
                {retry && (
                  <button disabled={busy} onClick={retry}>
                    Retry same request
                  </button>
                )}
              </div>
            )}
          <section
            className="planEntries"
            hidden={fromCatalogue}
            aria-label={desk ? 'Schedule' : 'My bookings'}
          >
            <div className="planLine">
              <h2>{desk ? 'Visits & maintenance' : viewingList ? listHeading : 'My bookings'}</h2>
              <span>{schedule.entries.length}</span>
            </div>
            {!schedule.entries.length && (
              <p>
                {!ready && result?.success ? 'Refreshing bookings…' : 'No upcoming reservations.'}
              </p>
            )}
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
                    {!desk && entry.future && entry.state === 'reserved' && (
                      <span className="eventConfirmed">
                        <Check size={14} />
                        {entry.afterTraining ? 'Confirmed after training' : 'Confirmed'}
                      </span>
                    )}
                    {entry.warning && <strong>{message[entry.warning]}</strong>}
                    {!desk && entry.state === 'out' && (
                      <div className="eventStarted">
                        <b>Checked out</b>
                        <p>
                          You can’t move or cancel after pickup. Ask the workshop desk for help
                          with your return.
                        </p>
                      </div>
                    )}
                    {!desk && entry.state === 'reserved' && !entry.future && (
                      <div className="eventStarted">
                        <b>In progress</b>
                        <p>
                          You can only move or cancel a booking before it starts. Ask the workshop
                          desk for help.
                        </p>
                      </div>
                    )}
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
                            className="planSecondary deskLink"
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
                  {desk && entry.state === 'reserved' && entry.id !== pickup?.id && (
                    <DeskCheck entry={entry} submit={submit} />
                  )}
                </article>
              ))}
            </fieldset>
          </section>
          {viewingList && peer && (
            <button
              className="planSecondary bookMore"
              disabled={busy || !!retry}
              onClick={bookEquipment}
            >
              <CalendarDays size={17} /> Book equipment
            </button>
          )}
          {!desk && !peer && !viewingList && !editing && !fromCatalogue && (
            <a className="tryPeer" href="/demo?peer=1" target="_blank" rel="noopener">
              Try a second member in another tab <ArrowUpRight size={16} />
            </a>
          )}
          <p className="planFine">Fictional workshop · Changes stay in this browser’s demo.</p>
        </div>
      )}
    </main>
  )
}
