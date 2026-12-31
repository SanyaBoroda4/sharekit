import { ShieldCheck } from 'lucide-react'
import type { Schedule } from '../../lib/schedule'
import { gear, type Code } from '../../lib/catalogue'
import { states } from './training-policy'

export function Qualifications({
  schedule: s,
  expanded,
  open,
}: {
  expanded?: boolean
  schedule: Schedule
  open: (tag: string) => void
}) {
  const rows = s.qualifications ?? []
  const alerts = rows.filter((q) => q.soon || q.state !== 'valid')
  return (
    <details
      className="indTray indQualifications"
      open={expanded || alerts.length > 0 || undefined}
    >
      <summary>
        <ShieldCheck size={19} /> My qualifications <small>{rows.length}</small>
      </summary>
      {!rows.length && (
        <p>
          No training recorded yet. Open a restricted tool in the catalogue to request an induction.
        </p>
      )}
      {rows.map((q) => (
        <div className="indCard" key={q.tag}>
          <div className="indTop">
            <b>
              {gear[q.tag.split('-')[0] as Code]?.name} · {q.tag}
            </b>
            <span>{q.soon ? 'Renew within 30 days' : states[q.state]}</span>
          </div>
          <p>
            Training version {q.revision}
            {q.expires && q.state === 'valid'
              ? ' · Valid through ' + q.expires
              : q.expires && q.state === 'expired'
                ? ' · Expired ' + q.expires
                : q.state === 'valid'
                  ? ' · No fixed expiry'
                  : ''}
          </p>
          <button className="deskLink" onClick={() => open(q.tag)}>
            View {q.tag} →
          </button>
        </div>
      ))}
      {!!s.history?.length && (
        <details>
          <summary>Training history</summary>
          {s.history.map((e, i) => (
            <p key={i}>
              {e.date} · {e.tag} · Version {e.revision} · {e.granted ? 'Completed' : 'Withdrawn'}
            </p>
          ))}
        </details>
      )}
    </details>
  )
}
