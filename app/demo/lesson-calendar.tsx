import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, Clock3, X } from 'lucide-react'
import { hour } from '../../lib/catalogue'
import {
  calendar,
  conflict,
  shortDate,
  when,
  type OpenDay,
  type TrainingRequest,
  type Visit,
} from '../../lib/schedule'
import type { Submit } from './use-schedule'
import './lesson-calendar.css'

const hours = Array.from({ length: 9 }, (_, i) => 9 + i)
const same = (a: Visit, b: Visit) => a.date === b.date && a.start === b.start && a.end === b.end
const after = (v: Visit, lesson?: Visit) =>
  !lesson || v.date > lesson.date || (v.date === lesson.date && v.start >= lesson.end)

type Props = { row: TrainingRequest; days: OpenDay[]; submit: Submit }
export function LessonPicker({ row, days, submit }: Props) {
  const [open, setOpen] = useState(false)
  if (!row.calendarVersion || !row.today || !row.openings) return null
  return (
    <>
      <button className="planPrimary lessonOpen" onClick={() => setOpen(true)}>
        <CalendarDays size={20} />
        {row.lesson ? 'Edit induction time' : 'Open induction calendar'}
      </button>
      {open && (
        <LessonCalendar row={row} days={days} submit={submit} close={() => setOpen(false)} />
      )}
    </>
  )
}

function LessonCalendar({ row, days, submit, close }: Props & { close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null)
  const [version] = useState(row.calendarVersion)
  const [equipment, edit] = useState(false)
  const [saving, lock] = useState(false)
  const openings = row.openings ?? []
  const [date, pick] = useState(row.lesson?.date ?? openings[0]?.date ?? row.date)
  const [chosen, choose] = useState<number>()
  const [useTime, change] = useState<Visit>({ date: row.date, start: row.start, end: row.end })
  const lesson = row.lesson
  const selected = equipment ? useTime.date : date
  const today = row.today!
  const cells = calendar(today)
  const last = cells.filter((c) => c.inRange).at(-1)!.date
  const changed = row.calendarVersion !== version
  const time = equipment ? useTime : openings.find((v) => v.date === date && v.start === chosen)
  const lost = !equipment && chosen !== undefined && !time
  useEffect(() => {
    const el = modal.current!
    el.showModal()
    return () => el.close()
  }, [])

  function available(v: Visit) {
    return after(v, lesson) && !conflict(v, row.blocks ?? [])
  }
  function equipmentHours(day: string) {
    const first = days.find((d) => d.date === day)?.first ?? 18
    return hours.filter(
      (h) =>
        h >= first &&
        (!row.daily || h === 9) &&
        available({ date: day, start: h, end: row.daily ? 18 : h + 1 }),
    )
  }
  const starts = equipmentHours(useTime.date)
  const ends = hours
    .map((h) => h + 1)
    .filter((h) => h > useTime.start && available({ ...useTime, end: h }))
  function changeDate(day: string) {
    if (equipment) {
      const allowed = equipmentHours(day)
      const start = allowed.includes(useTime.start) ? useTime.start : allowed[0]
      const next = { date: day, start, end: Math.min(18, start + useTime.end - useTime.start) }
      change(available(next) ? next : { ...next, end: start + 1 })
    } else {
      pick(day)
      choose(undefined)
    }
  }
  async function save() {
    if (!time || saving || changed) return
    lock(true)
    // A failed save returns to the request with the exact server message and retry action.
    await submit(
      {
        op: 'pick_session',
        id: row.id,
        tag: row.tag,
        calendarVersion: version,
        date: time.date,
        start: time.start,
        end: time.end,
        ...(equipment ? { equipment: true } : {}),
      },
      equipment
        ? 'Preferred equipment time updated.'
        : lesson
          ? 'Induction time updated. Your equipment time is unchanged.'
          : 'Induction scheduled. Equipment is still unreserved.',
    )
    close()
  }
  const equipmentOK = starts.includes(useTime.start) && ends.includes(useTime.end)
  const label = equipment
    ? 'Edit equipment time'
    : lesson
      ? 'Edit induction time'
      : 'Choose induction time'
  const range = (d: string) => shortDate(d).split(', ')[1]
  return (
    <dialog
      ref={modal}
      className="lessonCalendar"
      aria-labelledby="lessonTitle"
      onCancel={(e) => {
        e.preventDefault()
        if (!saving) close()
      }}
    >
      <div className="lessonBody">
        <div className="lessonHead">
          <div>
            <b>{row.tag} · Eastern time</b>
            <h3 id="lessonTitle">{label}</h3>
          </div>
          <button aria-label="Close calendar" onClick={close}>
            <X size={21} />
          </button>
        </div>
        {equipment ? (
          <>
            <button className="lessonLink" onClick={() => edit(false)}>
              <ChevronLeft size={17} />
              Back to induction
            </button>
            <p>
              {lesson
                ? 'Keep your induction on ' + when(lesson) + '. Choose a later pickup.'
                : 'Choose a later pickup to unlock more induction hours.'}{' '}
              {row.autoBook
                ? 'We’ll try to book this time after training.'
                : 'This changes your preference only.'}
            </p>
          </>
        ) : (
          <>
            <div className="lessonCutoff">
              <div>
                <b>Equipment use</b>
                <span>{when(row)}</span>
              </div>
              <button
                aria-label="Edit equipment time"
                onClick={() => {
                  change({ date: row.date, start: row.start, end: row.end })
                  edit(true)
                }}
              >
                Edit
              </button>
            </div>
            <p>
              The induction must finish by pickup. For a later date, edit the equipment time
              first.
            </p>
          </>
        )}
        <div className="lessonRange">
          <strong>
            {range(today)} – {range(last)}
          </strong>
          <span>Green dates are free</span>
        </div>
        <div className="lessonDates" role="group" aria-label="Workshop dates">
          {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
            <span key={d}>{d}</span>
          ))}
          {cells.map(({ date: d, inRange }) => {
            if (!inRange) return <i key={d} />
            const count = equipment
              ? equipmentHours(d).length
              : openings.filter((v) => v.date === d).length
            const reason = count
              ? count + ' openings'
              : !days.some((day) => day.date === d)
                ? 'Closed'
                : !equipment && d >= row.date
                  ? 'No hour before pickup'
                  : 'No openings'
            return (
              <button
                key={d}
                disabled={!count}
                aria-label={shortDate(d) + ' · ' + reason}
                aria-pressed={d === selected}
                aria-current={d === today ? 'date' : undefined}
                onClick={() => changeDate(d)}
              >
                {Number(d.slice(-2))}
              </button>
            )
          })}
        </div>
        <div className="lessonHours" key={selected + equipment}>
          <b>
            <Clock3 size={16} />
            {shortDate(selected)} ·{' '}
            {equipment ? (row.daily ? 'Full day' : 'Equipment use') : '1 hour'}
          </b>
          {equipment ? (
            row.daily ? (
              <p>9 am – 6 pm</p>
            ) : (
              <div className="lessonSelect">
                <label>
                  From
                  <select
                    value={useTime.start}
                    onChange={(e) => {
                      const start = Number(e.target.value)
                      const next = { ...useTime, start }
                      change(
                        start < next.end && available(next) ? next : { ...next, end: start + 1 },
                      )
                    }}
                  >
                    {starts.map((h) => (
                      <option key={h} value={h}>
                        {hour(h)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Until
                  <select
                    value={useTime.end}
                    onChange={(e) => change({ ...useTime, end: Number(e.target.value) })}
                  >
                    {ends.map((h) => (
                      <option key={h} value={h}>
                        {hour(h)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )
          ) : (
            <>
              {lesson && <p>Current induction · {when(lesson)}</p>}
              {!openings.length ? (
                <p>No free hour before pickup. Edit your equipment time or contact the desk.</p>
              ) : (
                <div className="lessonSlots">
                  {hours.map((h) => (
                    <button
                      key={h}
                      disabled={!openings.some((v) => v.date === date && v.start === h)}
                      aria-pressed={chosen === h}
                      onClick={() => choose(h)}
                    >
                      {hour(h)}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="lessonFoot">
        {changed || lost || (equipment && !equipmentOK) ? (
          <p role="alert">
            {changed
              ? 'Your request changed. Reopen the calendar to see the latest times.'
              : 'This time is unavailable. Choose another.'}
          </p>
        ) : (
          time && <span aria-live="polite">{when(time)}</span>
        )}
        <button
          className="planPrimary"
          disabled={
            saving || !time || changed || (equipment && (!equipmentOK || same(row, useTime)))
          }
          onClick={save}
        >
          {saving
            ? 'Saving…'
            : equipment
              ? 'Save equipment time'
              : lesson
                ? 'Confirm new time'
                : 'Confirm induction'}
        </button>
        <button className="lessonLink" onClick={close}>
          {lesson || equipment ? 'Keep original time' : 'Cancel'}
        </button>
      </div>
    </dialog>
  )
}
