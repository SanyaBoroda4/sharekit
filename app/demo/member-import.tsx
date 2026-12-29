import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  TriangleAlert,
  UsersRound,
} from 'lucide-react'
import type { DemoState, RosterCommand } from '../../lib/demo'
import { samples, type RosterSample } from '../../lib/roster'

export function MemberImport({
  state,
  back,
  run,
  directory,
}: {
  state: Extract<DemoState, { view: 'admin' }>
  back: () => void
  directory: () => void
  run: (action: 'preview' | 'import', data: RosterCommand) => void
}) {
  const [sample, select] = useState<RosterSample>('clean')
  const [dismissed, dismiss] = useState(state.roster)
  const report = state.roster !== dismissed && state.roster?.sample === sample ? state.roster : null
  const issue = report?.errors[0]
  const complete = report?.added !== undefined
  const ready = report?.ready ?? 0
  function preview(key: RosterSample) {
    select(key)
    run('preview', { sample: key })
  }
  return (
    <section className="roster">
      <div className="rosterNav">
        <button className="demoText" onClick={back}>
          <ArrowLeft size={16} /> Pickup desk
        </button>
        <span>
          <UsersRound size={15} />
          {state.pending} pending profiles
        </span>
      </div>
      <h1>Import members</h1>
      <p>
        Use a fictional list to try the import. New members cannot sign in until staff link and
        activate their accounts.
      </p>
      <div className="fileChoice">
        <FileSpreadsheet size={26} aria-hidden="true" />
        <label>
          Sample CSV
          <select
            value={sample}
            onChange={(e) => {
              select(e.target.value as RosterSample)
              dismiss(state.roster)
            }}
          >
            {Object.entries(samples).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        {report && (
          <div className={'listReview' + (issue ? ' listProblem' : '')}>
            <strong>
              {issue ? <TriangleAlert size={20} /> : <CheckCircle2 size={20} />}
              {issue
                ? 'Fix the list before importing'
                : complete
                  ? report.added + ' profiles imported'
                  : ready
                    ? 'Ready to import'
                    : 'Everyone is already on the list'}
            </strong>
            <div className="rosterCounts">
              <span>{report.total} people</span>
              {!complete && report.ready !== undefined && <span>{report.ready} ready</span>}
              {report.unchanged !== undefined && <span>{report.unchanged} unchanged</span>}
              {issue && (
                <span>
                  {report.errors.length} {report.errors.length === 1 ? 'error' : 'errors'}
                </span>
              )}
            </div>
            {issue ? (
              <>
                <p>
                  <b>Row {issue.row}</b> · {issue.message}
                </p>
                <p>The header is row 1. No profiles were added.</p>
              </>
            ) : (
              <p>
                {complete
                  ? 'The profiles are pending. No invitations were sent.'
                  : ready
                    ? 'Check the counts before confirming. No profiles have been added yet.'
                    : 'Nothing to import. Existing profiles were left unchanged.'}
              </p>
            )}
          </div>
        )}
      </div>
      {!report ? (
        <button className="demoPrimary" onClick={() => preview(sample)}>
          Preview list <ArrowRight size={18} />
        </button>
      ) : issue ? (
        <button className="demoPrimary" onClick={() => preview('clean')}>
          Try corrected list <ArrowRight size={18} />
        </button>
      ) : complete || !ready ? (
        <button className="demoPrimary" onClick={() => preview(sample)}>
          Preview again <ArrowRight size={18} />
        </button>
      ) : (
        <button
          className="demoPrimary"
          onClick={() => run('import', { sample, token: report.token })}
        >
          Import {ready} members <ArrowRight size={18} />
        </button>
      )}
      {state.pending > 0 && (
        <button className="demoText directoryShortcut" onClick={directory}>
          <UsersRound size={17} /> View members <ArrowRight size={16} />
        </button>
      )}
    </section>
  )
}
