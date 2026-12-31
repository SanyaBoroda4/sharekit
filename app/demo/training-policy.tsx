import { useState } from 'react'
import type { Schedule, TrainingState } from '../../lib/schedule'
import type { Submit } from './use-schedule'

export const states: Record<TrainingState, string> = {
  missing: 'No induction recorded',
  valid: 'Training verified',
  expired: 'Renewal needed for this visit',
  changed: 'Equipment changed · new induction needed',
  revoked: 'Training withdrawn · contact the desk',
}
export function TrainingPolicy({ schedule: s, submit }: { schedule: Schedule; submit: Submit }) {
  const [label, setLabel] = useState('')
  const [confirmed, confirm] = useState(false)
  const [period, change] = useState(s.months)
  return (
    <details className="indPolicy">
      <summary>Model &amp; renewal settings</summary>
      <label>
        Renewal for new {s.tag.split('-')[0]} inductions
        <select value={period} onChange={(e) => change(Number(e.target.value))}>
          {[0, 6, 12, 24, 36].map((n) => (
            <option key={n} value={n}>
              {n ? 'Every ' + n + ' months' : 'No fixed expiry'}
            </option>
          ))}
        </select>
      </label>
      <button
        className="planSecondary"
        disabled={period === s.months}
        onClick={() =>
          submit(
            { op: 'renewal', tag: s.tag, months: period },
            'Renewal policy saved. Existing dates stay the same.',
          )
        }
      >
        Save renewal period
      </button>
      <h3>Replace model or change controls</h3>
      <p>
        {s.tag} · {s.model || 'Original model'} · Version {s.revision}
      </p>
      <label>
        New model or control change
        <input
          maxLength={55}
          type="text"
          placeholder="Model name or change"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </label>
      <label className="indAck">
        <input type="checkbox" checked={confirmed} onChange={(e) => confirm(e.target.checked)} />
        Everyone trained on {s.tag} will need a new induction. Existing bookings will be flagged.
      </label>
      <button
        className="planSecondary"
        disabled={!confirmed || !label.trim()}
        onClick={() =>
          submit(
            { op: 'model', tag: s.tag, revision: s.revision, model: label.trim() },
            'Change recorded. Previous training no longer applies to ' + s.tag + '.',
          )
        }
      >
        Require new induction
      </button>
    </details>
  )
}
