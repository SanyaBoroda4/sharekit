import { LessonTimes } from './lesson-times'
import { useState } from 'react'
import { Check, GraduationCap, ArrowRight } from 'lucide-react'
import { gear, type Code } from '../../lib/catalogue'
import {
  message,
  when,
  type TrainingRequest,
  type Schedule,
  type Visit,
} from '../../lib/schedule'
import type { Submit } from './use-schedule'

const reasons: Record<string, string> = {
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
  const autoBook = s.warning === 'training'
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
      <h2>
        <GraduationCap size={21} />{' '}
        {s.state === 'expired' || s.state === 'valid'
          ? 'Renew your training'
          : 'Training required'}
      </h2>
      <p>Choose a separate 1-hour induction after you request training.</p>
      <p>
        {autoBook
          ? 'Once staff record your training, we’ll automatically book this time if it’s still available and you’re eligible. Nothing is held until then.'
          : 'This renewal request won’t reserve equipment.'}
      </p>
      <button
        className="planPrimary"
        disabled={disabled}
        onClick={() =>
          submit(
            {
              op: 'induct',
              tag: s.tag,
              revision: s.revision,
              ...visit,
              ...(autoBook ? { autoBook: true } : {}),
            },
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
  const [verified, verify] = useState(false)
  const [action, set] = useState<'grant' | 'prior' | 'decline' | null>(null)
  const tag = r.tag
  const name = gear[tag.split('-')[0] as Code]?.name || tag
  const problem = r.status === 'ready' && r.autoBook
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
      <div className="indPreference">
        <b>Preferred equipment use</b>
        <span>{when(r)} Eastern time</span>
      </div>
      <LessonTimes row={r} desk={desk} days={days} submit={submit} />
      {!desk && (
        <p>
          {r.status === 'declined' && r.reason ? reasons[r.reason] + '. ' : ''}
          {problem
            ? 'Training recorded. We couldn’t book your original time. ' +
              (r.reason === 'conflict'
                ? 'That time was taken.'
                : r.reason === 'invalid'
                  ? 'That time is no longer available.'
                  : (r.reason && message[r.reason]) || 'Check the schedule for another opening.')
            : r.status === 'ready'
              ? 'Check your preferred time and confirm to book.'
              : pending && r.autoBook
                ? 'No equipment has been booked yet. We’ll book automatically after training if your time is still free and you’re eligible.'
                : 'No equipment has been booked.'}
        </p>
      )}
      {!desk && (r.status === 'ready' || r.status === 'changed') && (
        <button className="planPrimary" onClick={() => resume(r)}>
          {problem
            ? 'Review other times'
            : r.status === 'ready'
              ? 'Continue booking'
              : 'Review new model'}
          <ArrowRight size={18} />
        </button>
      )}
      {desk ? (
        <div className="indActions">
          {!action && (
            <>
              <button className="planSecondary" onClick={() => set('grant')}>
                Record completed induction
              </button>
              <button
                className="planSecondary"
                onClick={() => {
                  verify(false)
                  set('prior')
                }}
              >
                Verify prior training
              </button>
              <button className="deskLink" onClick={() => set('decline')}>
                Decline
              </button>
            </>
          )}
          {(action === 'grant' || action === 'prior') && (
            <>
              {action === 'prior' && (
                <label className="verifyPrior">
                  <input
                    type="checkbox"
                    checked={verified}
                    onChange={(e) => verify(e.target.checked)}
                  />
                  I verified equivalent training for {r.name} on this model of {tag}.
                </label>
              )}
              <p>
                {action === 'grant'
                  ? 'Confirm that ' +
                    r.name +
                    ' completed training for ' +
                    tag +
                    ' on this model. '
                  : 'This clears the training requirement without another session. '}
                {r.autoBook
                  ? 'We’ll try to book their chosen time and notify them in ShareKit.'
                  : 'They will still need to book.'}
              </p>
              <button
                className="planSecondary"
                disabled={action === 'prior' && !verified}
                onClick={() =>
                  submit(
                    {
                      op: 'train',
                      tag,
                      member: r.member,
                      revision: r.revision,
                      request: r.id,
                      ...(action === 'prior' ? { prior: true } : {}),
                    },
                    'Training recorded. The member can review their preferred time.',
                  )
                }
              >
                <Check size={16} />{' '}
                {action === 'prior' ? 'Confirm verification' : 'Confirm training'}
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
  focusRequest,
}: {
  focusRequest?: string
  schedule: Pick<Schedule, 'desk' | 'requests'> & { calendar: Pick<Schedule['calendar'], 'days'> }
  submit: Submit
  resume: Props['resume']
}) {
  const rows = [...(schedule.requests ?? [])]
  if (focusRequest)
    rows.sort((a, b) => Number(b.id === focusRequest) - Number(a.id === focusRequest))
  if (!rows.length) return null
  return (
    <section className="indTray" aria-label="Induction updates">
      <h2>
        <GraduationCap size={22} />
        {schedule.desk ? 'Awaiting review' : 'Induction requests'} <small>{rows.length}</small>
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
