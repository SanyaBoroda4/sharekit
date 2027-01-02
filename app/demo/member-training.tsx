import { ArrowLeft, ArrowUpRight, Check, MapPin, UsersRound } from 'lucide-react'
import { Pending } from '../pending'
import type { Agenda } from '../../lib/demo'
import Link from 'next/link'
import { gear, keys } from '../../lib/catalogue'
import type { Entry, Visit } from '../../lib/schedule'
import { BookingNotices } from './booking-notices'
import { Qualifications } from './qualifications'
import { Requests } from './training-requests'
import { useSchedule } from './use-schedule'

type Props = {
  back: () => void
  agenda?: Agenda
  focusRequest?: string
  review: (query: URLSearchParams) => void
  revision: string
  peer: boolean
  desk: boolean
  move: (entry: Entry) => void
  initialDate: string
  switchAccount: () => void
  onChange: () => void
}

export function TrainingPage({
  focusRequest,
  back,
  review,
  agenda,
  desk,
  move,
  revision,
  peer,
  initialDate,
  switchAccount,
  onChange,
}: Props) {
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
    review(query)
  }
  return (
    <main className="planner trainingPage">
      <header className="planTop">
        <button disabled={busy} onClick={back}>
          <ArrowLeft size={18} />
          {desk ? 'Pickup desk' : peer ? 'My bookings' : 'My equipment'}
        </button>
        {!desk && (
          <Link className="deskLink" href="/" prefetch={false}>
            {peer ? 'Exit second member' : 'Browse equipment'} <ArrowUpRight size={15} />
          </Link>
        )}
      </header>
      <div className="planHeading">
        <div>
          <div className="planPlace">
            <MapPin size={17} />
            Northfield Workshop
          </div>
          <h1>{desk ? 'Training requests' : 'My training'}</h1>
        </div>
        {schedule && !expired && schedule.desk === desk && (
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
      {expired || (schedule && schedule.desk !== desk) ? (
        <p role="alert">This session has changed. Go back to sign in again.</p>
      ) : (
        <>
          {offline && (
            <p className="planResult error" role="alert">
              Connection interrupted. Checking again…{' '}
              <button onClick={refresh}>Refresh now</button>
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
              {!desk && <BookingNotices entries={schedule.entries} move={move} />}
              <Requests
                focusRequest={focusRequest}
                schedule={schedule}
                submit={submit}
                resume={(row) => open(row.tag, row)}
              />
              {!schedule.requests?.length &&
                (desk || !schedule.entries.some((e) => e.afterTraining)) && (
                  <p className="trainingEmpty">No training requests to review.</p>
                )}
              {!desk && (
                <Qualifications
                  schedule={schedule}
                  expanded={
                    !schedule.requests?.length && !schedule.entries.some((e) => e.afterTraining)
                  }
                  open={open}
                />
              )}
            </fieldset>
          ) : (
            !offline &&
            (desk && agenda ? (
              agenda.training.length ? (
                <fieldset disabled>
                  <Requests
                    focusRequest={focusRequest}
                    schedule={{
                      desk: true,
                      requests: agenda.training,
                      calendar: { days: agenda.days },
                    }}
                    submit={submit}
                    resume={() => {}}
                  />
                </fieldset>
              ) : (
                <p className="trainingEmpty" aria-busy="true">
                  No training requests to review.
                </p>
              )
            ) : (
              <Pending />
            ))
          )}
        </>
      )}
    </main>
  )
}
