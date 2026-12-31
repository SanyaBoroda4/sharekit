import { ArrowLeft, ArrowUpRight, Check, MapPin, UsersRound } from 'lucide-react'
import Link from 'next/link'
import { gear, keys } from '../../lib/catalogue'
import type { Visit } from '../../lib/schedule'
import { Qualifications } from './qualifications'
import { Requests } from './training-requests'
import { useSchedule } from './use-schedule'

type Props = {
  revision: string
  peer: boolean
  initialDate: string
  switchAccount: () => void
  onChange: () => void
}

export function MemberTraining({ revision, peer, initialDate, switchAccount, onChange }: Props) {
  // Account-wide updates use a read with no chosen visit, just like My bookings.
  const { schedule, ready, result, submit, retry, busy, expired, offline, refresh } = useSchedule(
    revision,
    peer,
    gear.CAM.codes[0],
    null,
    onChange,
  )

  function open(unit: string, visit?: Visit) {
    const item = keys.find((key) => gear[key].codes.includes(unit))
    if (!item) return
    const daily = gear[item].daily
    const query = new URLSearchParams({
      unit,
      date: visit?.date ?? initialDate,
      from: String(daily ? 9 : (visit?.start ?? 10)),
      until: String(daily ? 18 : (visit?.end ?? 12)),
    })
    if (peer) query.set('peer', '1')
    window.location.assign('/demo?' + query)
  }
  return (
    <main className="planner trainingPage">
      <header className="planTop">
        <button
          disabled={busy}
          onClick={() => window.location.assign(peer ? '/demo?peer=1&bookings=1' : '/demo')}
        >
          <ArrowLeft size={18} />
          {peer ? 'My bookings' : 'My equipment'}
        </button>
        <Link className="deskLink" href="/" prefetch={false}>
          {peer ? 'Exit second member' : 'Browse equipment'} <ArrowUpRight size={15} />
        </Link>
      </header>
      <div className="planHeading">
        <div>
          <div className="planPlace">
            <MapPin size={17} />
            Northfield Workshop
          </div>
          <h1>
            My training<span>.</span>
          </h1>
        </div>
        {schedule && !expired && !schedule.desk && (
          <div className="planWho">
            <b>{schedule.name}</b>
          </div>
        )}
        {!peer && (
          <button
            className="deskLink memberSwitch"
            onClick={switchAccount}
            disabled={busy || !!retry}
          >
            <UsersRound size={16} />
            Switch account
          </button>
        )}
      </div>
      {expired || schedule?.desk ? (
        <p role="alert">This session has changed. Go back to sign in again.</p>
      ) : (
        <>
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
              <span>{result.text}</span>
              {retry && (
                <button disabled={busy} onClick={retry}>
                  Retry same request
                </button>
              )}
            </div>
          )}
          {schedule ? (
            <fieldset disabled={!ready || !!retry}>
              <Requests schedule={schedule} submit={submit} resume={(row) => open(row.tag, row)} />
              {!schedule.requests?.length && (
                <p className="trainingEmpty">No training requests to review.</p>
              )}
              <Qualifications
                schedule={schedule}
                expanded={!schedule.requests?.length}
                open={open}
              />
            </fieldset>
          ) : (
            !offline && <p role="status">Checking your training…</p>
          )}
        </>
      )}
    </main>
  )
}
