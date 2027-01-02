import { useState } from 'react'
import { Clock3 } from 'lucide-react'
import { hour } from '../../lib/catalogue'
import {
  shortDate,
  when,
  type Visit,
  type OpenDay,
  type TrainingRequest,
} from '../../lib/schedule'
import type { Submit } from './use-schedule'

export function LessonTimes({
  row,
  desk,
  days,
  submit,
}: {
  row: TrainingRequest
  desk: boolean
  days: OpenDay[]
  submit: Submit
}) {
  const [date, pick] = useState('')
  const [choices, set] = useState<Visit[]>([])
  const day = days.find((d) => d.date === date) ?? days[0]
  if (row.lesson)
    return (
      <div className="indLesson">
        <Clock3 size={18} />
        Training desk · {when(row.lesson)} Eastern
      </div>
    )
  if (!desk && row.suggestions)
    return (
      <section className="autoLesson" aria-label="Suggested induction times">
        <b>Choose a 1-hour induction</b>
        {row.suggestions.length ? (
          <p>Training desk · Eastern time</p>
        ) : (
          <p>No opening before your preferred time. The desk has been alerted.</p>
        )}
        {row.suggestions.map((v) => (
          <button
            className="planSecondary"
            key={when(v)}
            onClick={() =>
              submit(
                {
                  op: 'pick_session',
                  suggested: true,
                  id: row.id,
                  tag: row.tag,
                  date: v.date,
                  start: v.start,
                  end: v.end,
                },
                'Induction scheduled. Equipment is still unreserved.',
              )
            }
          >
            <Clock3 size={16} />
            {when(v)}
          </button>
        ))}
      </section>
    )
  if (!desk && row.offers)
    return (
      <div className="indActions">
        <p>
          {row.offers.length
            ? 'Choose one hour at the training desk. All times Eastern.'
            : 'These times are no longer available. The desk can send new times.'}
        </p>
        {row.offers.map((v) => (
          <button
            className="planSecondary"
            key={when(v)}
            onClick={() =>
              submit(
                {
                  op: 'pick_session',
                  id: row.id,
                  tag: row.tag,
                  date: v.date,
                  start: v.start,
                  end: v.end,
                },
                'Induction scheduled. Equipment is still unreserved.',
              )
            }
          >
            Choose {when(v)}
          </button>
        ))}
      </div>
    )
  if (!desk || !day) return null
  return (
    <>
      {row.suggestions && (
        <p>
          {row.suggestions.length
            ? 'The member can choose a suggested hour. You can offer different times below.'
            : 'Needs attention · No induction available before the preferred time. Offer another time or verify prior training.'}
        </p>
      )}
      <details className="indSession">
        <summary>{row.offers ? 'Change offered times' : 'Offer induction times'}</summary>
        {row.offers && (
          <p>Current options · {row.offers.map(when).join(' / ') || 'None available'}</p>
        )}
        <p>
          Offer up to three one-hour sessions at the training desk. All times Eastern. This
          session does not reserve equipment.
        </p>
        <label>
          Induction date
          <select value={day.date} onChange={(e) => pick(e.target.value)}>
            {days.map((d) => (
              <option key={d.date} value={d.date}>
                {shortDate(d.date)}
              </option>
            ))}
          </select>
        </label>
        <div className="indTimes">
          {Array.from({ length: 18 - day.first }, (_, i) => i + day.first).map((start) => {
            const item = { date: day.date, start, end: start + 1 }
            const picked = choices.some((v) => v.start === start && v.date === day.date)
            return (
              <button
                className="planSecondary"
                key={start}
                aria-pressed={picked}
                disabled={!picked && choices.length >= 3}
                onClick={() =>
                  set(
                    picked
                      ? choices.filter((v) => v.start !== start || v.date !== day.date)
                      : [...choices, item],
                  )
                }
              >
                {hour(start)}
              </button>
            )
          })}
        </div>
        {choices.map((v) => (
          <button
            key={when(v)}
            className="deskLink"
            onClick={() => set(choices.filter((x) => x !== v))}
          >
            Remove {when(v)} ×
          </button>
        ))}
        <button
          className="planPrimary"
          disabled={!choices.length}
          onClick={async () => {
            if (
              await submit(
                { op: 'offer', id: row.id, member: row.member, tag: row.tag, times: choices },
                'Times sent to ' + row.name + '.',
              )
            )
              set([])
          }}
        >
          Send times
        </button>
      </details>
    </>
  )
}
