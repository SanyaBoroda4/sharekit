import { LessonTimes } from './lesson-times'
import { useState } from 'react'
import { Check, GraduationCap, ArrowRight } from 'lucide-react'
import { gear, type Code } from '../../lib/catalogue'
import { when, type TrainingRequest, type Schedule, type Visit } from '../../lib/schedule'
import type { Submit } from './use-schedule'

const reasons = {
  contact: 'Speak to the workshop desk',
  capacity: 'No training places available',
  prerequisite: 'Complete the introductory workshop first',
}
const titles = {
  waiting: 'Awaiting training',
  offered: 'Choose a training time',
  scheduled: 'Induction scheduled',
  ready: 'Training recorded',
  declined: 'Request declined',
  changed: 'Equipment changed · request a new induction',
}
export function AskDesk({
  schedule: s,
  visit,
  submit,
  disabled,
  openTraining,
}: {
  schedule: Schedule
  visit: Visit
  submit: Submit
  disabled: boolean
  openTraining: () => void
}) {
  const existing = s.requests?.find(
    (r) => r.tag === s.tag && ['waiting', 'offered', 'scheduled'].includes(r.status),
  )
  if (s.state === 'revoked')
    return (
      <p className="indExplain">
        Contact the desk to review your access. No booking has been made.
      </p>
    )
  if (existing)
    return (
      <div className="indAsk">
        <p>
          Your request lists {when(existing)} for equipment use. Changing the hours here won’t
          change that request.
        </p>
        <button className="planPrimary" onClick={openTraining}>
          <GraduationCap size={20} /> View training request <ArrowRight size={19} />
        </button>
      </div>
    )
  return (
    <div className="indAsk">
      <p>Send your preferred equipment time to staff. This won’t reserve the equipment.</p>
      <button
        className="planPrimary"
        disabled={disabled}
        onClick={() =>
          submit(
            { op: 'induct', tag: s.tag, revision: s.revision, ...visit },
            'Request sent. No equipment has been booked.',
            openTraining,
          )
        }
      >
        <GraduationCap size={20} />
        {s.state === 'expired' || s.state === 'valid' ? 'Request renewal' : 'Request induction'}
        <ArrowRight size={19} />
      </button>
    </div>
  )
}
type Props = {
  resume: (row: TrainingRequest) => void
  days: Schedule['calendar']['days']
  row: TrainingRequest
  desk: boolean
  submit: Submit
}
function RequestCard({ row: r, desk, submit, days, resume }: Props) {
  const [reason, choose] = useState<keyof typeof reasons>('contact')
  const [action, set] = useState<'grant' | 'decline' | null>(null)
  const tag = r.tag
  const name = gear[tag.split('-')[0] as Code]?.name || tag
  const pending = ['waiting', 'scheduled', 'offered'].includes(r.status)
  return (
    <div className="indCard">
      <div className="indTop">
        <b>{desk ? r.name : name}</b>
        <span>{titles[r.status]}</span>
      </div>
      <p>
        {desk ? name + ' · ' : ''}
        {tag}
        {r.model ? ' · ' + r.model : ''}
      </p>
      <p>Preferred equipment use · {when(r)} Eastern</p>
      {!desk && r.status === 'waiting' && (
        <p>Staff will offer times for a separate 1-hour induction here.</p>
      )}
      {!desk && (
        <p>
          {r.reason ? reasons[r.reason] + '. ' : ''}
          {r.status === 'ready'
            ? 'Check your preferred time and confirm to book.'
            : 'No equipment has been booked.'}
        </p>
      )}
      {!desk && (r.status === 'ready' || r.status === 'changed') && (
        <button className="planPrimary" onClick={() => resume(r)}>
          {r.status === 'ready' ? 'Continue booking' : 'Review new model'}
          <ArrowRight size={18} />
        </button>
      )}
      <LessonTimes row={r} desk={desk} days={days} submit={submit} />
      {desk ? (
        <div className="indActions">
          {!action && (
            <>
              <button className="planSecondary" onClick={() => set('grant')}>
                Record completed induction
              </button>
              <button className="deskLink" onClick={() => set('decline')}>
                Decline
              </button>
            </>
          )}
          {action === 'grant' && (
            <>
              <p>
                Confirm that {r.name} completed training for {tag} on this model. They will still
                need to book.
              </p>
              <button
                className="planSecondary"
                onClick={() =>
                  submit(
                    { op: 'train', tag, member: r.member, revision: r.revision, request: r.id },
                    'Training recorded. The member can now finish booking.',
                  )
                }
              >
                <Check size={16} /> Confirm training
              </button>
            </>
          )}
          {action === 'decline' && (
            <>
              <label>
                Reason for the member
                <select
                  value={reason}
                  onChange={(e) => choose(e.target.value as keyof typeof reasons)}
                >
                  {Object.entries(reasons).map(([key, text]) => (
                    <option key={key} value={key}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="planSecondary"
                onClick={() =>
                  submit(
                    { op: 'decline', tag, id: r.id, member: r.member, reason },
                    'Request declined. The reason is in the member’s training updates.',
                  )
                }
              >
                Confirm decline
              </button>
            </>
          )}
          {action && (
            <button className="deskLink" onClick={() => set(null)}>
              Go back
            </button>
          )}
        </div>
      ) : (
        <div className="indActions">
          <button
            className="deskLink"
            onClick={() =>
              submit(
                { op: 'cancel_induction', tag, id: r.id },
                pending ? 'Training request cancelled.' : 'Update dismissed.',
              )
            }
          >
            {pending ? 'Cancel training request' : 'Dismiss update'}
          </button>
        </div>
      )}
    </div>
  )
}
export function Requests({
  schedule,
  submit,
  resume,
}: {
  schedule: Schedule
  submit: Submit
  resume: Props['resume']
}) {
  const rows = schedule.requests ?? []
  if (!rows.length) return null
  return (
    <section className="indTray" aria-label="Induction updates">
      <h2>
        <GraduationCap size={22} />
        {schedule.desk ? 'Training requests' : 'Induction requests'} <small>{rows.length}</small>
      </h2>
      {rows.map((row) => (
        <RequestCard
          key={row.id + row.status}
          row={row}
          resume={resume}
          days={schedule.calendar.days}
          desk={schedule.desk}
          submit={submit}
        />
      ))}
    </section>
  )
}
