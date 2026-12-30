'use client'

import Image from 'next/image'
import { readDemo } from './read-demo'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  FileSpreadsheet,
  Inbox,
  MapPin,
  RefreshCw,
  Search,
  UsersRound,
} from 'lucide-react'
import { gear, hour } from '../../lib/catalogue'
import { times, type DemoAction, type DemoState, type RosterCommand } from '../../lib/demo'
import { MemberImport } from './member-import'
import { Directory } from './directory'
import { Planner } from './planner'
import { when, message } from '../../lib/schedule'
import type { Selection } from '../../lib/booking-link'

const camera = gear.CAM
const tag = camera.codes[0]
const span = (start: number) => hour(start) + ' – ' + hour(start + 2)
function pickup(iso: string) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

function Poster({ reserved, requested }: { reserved: boolean; requested?: Selection }) {
  const code = requested?.item ?? 'CAM'
  const product = gear[code]
  return (
    <aside className={'demoPoster' + (reserved ? ' isReserved' : '')} aria-label="Demo equipment">
      <div className="posterTop">
        <MapPin size={17} /> Northfield Workshop
      </div>
      <Image
        src={'/gear/' + code + '.webp'}
        alt={product.name}
        width={418}
        height={418}
        unoptimized
        loading="eager"
      />
      <div className="posterCaption">
        <span>{requested?.tag ?? tag}</span>
        <h2>{product.name}</h2>
        <p>
          {product.area} · {product.storage}
        </p>
      </div>
    </aside>
  )
}

type SignedIn = Exclude<DemoState, { view: 'choose' }>
type Act = (action: DemoAction, hour?: number) => void

function Accounts({ act, requested }: { act: Act; requested?: Selection }) {
  return (
    <>
      <h1>
        Choose an account<span>.</span>
      </h1>
      {requested ? (
        <>
          <strong>{gear[requested.item].name}</strong>
          <p>
            {requested.tag} · {when(requested)} Eastern time
          </p>
          <p>Choose Member to review your booking or Admin to manage this unit.</p>
        </>
      ) : (
        <p>Book equipment as a Member, then switch to Admin to manage the workshop schedule.</p>
      )}
      <div className="accountChoices">
        <button aria-label="Sign in as Member" onClick={() => act('member')}>
          <b className="avatar">AB</b>
          <span>
            Member<small>Ada Baker</small>
          </span>
          <ArrowRight />
        </button>
        <button aria-label="Sign in as Admin" onClick={() => act('admin')}>
          <b className="avatar admin">JR</b>
          <span>
            Admin<small>Jordan Reyes</small>
          </span>
          <ArrowRight />
        </button>
      </div>
      <p className="demoNote">
        Both fictional accounts share this browser’s demo. Other browsers start fresh. No emails or
        texts are sent.
      </p>
    </>
  )
}

function Member({
  state,
  plan,
  bookings,
  qualifications,
  act,
  cancel,
}: {
  state: Extract<SignedIn, { view: 'member' }>
  plan: () => void
  bookings: () => void
  qualifications: () => void
  act: Act
  cancel: () => void
}) {
  const [selected, select] = useState(state.quickTimes[0])
  const slot = state.quickTimes.includes(selected) ? selected : state.quickTimes[0]
  return (
    <>
      <h1>My equipment</h1>
      <button className="openPlan" onClick={plan}>
        <CalendarDays size={20} />
        Book equipment
        <ArrowRight size={19} />
      </button>
      <button className="demoText" onClick={qualifications}>
        My qualifications
        {state.requests
          ? ' · ' + state.requests + ' training update' + (state.requests === 1 ? '' : 's')
          : ''}
        {state.renewals ? ' · ' + state.renewals + ' due for renewal' : ''}
        <ArrowRight size={16} />
      </button>
      <button className="demoText" onClick={bookings}>
        My bookings ({state.bookings.length})<ArrowRight size={16} />
      </button>
      <h2 className="quickTitle">Quick camera booking</h2>
      <div className="demoDate">
        <CalendarDays size={18} /> {pickup(state.date)} · Eastern time
      </div>
      {state.hour === null ? (
        <>
          <p>
            {slot
              ? 'Choose two hours to borrow the camera.'
              : 'No quick bookings available. Open Book equipment for more options.'}
          </p>
          <div className="demoTimes" role="group" aria-label="Time of reservation">
            {times.map((start) => (
              <button
                key={start}
                disabled={!state.quickTimes.includes(start)}
                aria-pressed={start === slot}
                onClick={() => select(start)}
              >
                {span(start)}
              </button>
            ))}
          </div>
          <button disabled={!slot} className="demoPrimary" onClick={() => act('reserve', slot)}>
            Reserve demo camera <ArrowRight size={19} />
          </button>
        </>
      ) : (
        <>
          <div className="demoConfirmed">
            <b>
              <Check size={18} /> Reserved
            </b>
            <strong>{span(state.hour)}</strong>
            <p>
              Collect {tag} at the front desk. Return it by {hour(state.hour + 2)}.
            </p>
          </div>
          <button className="demoText" onClick={cancel}>
            Cancel reservation
          </button>
        </>
      )}
      <section aria-label="Demo inbox" className="demoInbox" aria-live="polite">
        <strong>
          <Inbox size={17} /> Demo inbox
        </strong>
        <p>
          {!state.notice
            ? 'No messages yet.'
            : state.notice === 'cancelled'
              ? tag + ' reservation cancelled.'
              : tag + ' reserved for ' + pickup(state.date) + ', ' + span(state.hour!) + '.'}
        </p>
      </section>
    </>
  )
}

function Admin({
  state,
  plan,
  open,
  directory,
}: {
  state: Extract<SignedIn, { view: 'admin' }>
  plan: () => void
  open: () => void
  directory: () => void
}) {
  const [query, search] = useState('')
  const matches = state.bookings.filter((b) => b.tag.includes(query.trim().toUpperCase()))
  return (
    <>
      <h1>Pickup desk</h1>
      <button className="openPlan" onClick={plan}>
        <CalendarDays size={20} />
        Schedule &amp; training
        <ArrowRight size={19} />
      </button>
      <div className="demoDate">
        <CalendarDays size={18} /> {pickup(state.date)} · Eastern time
      </div>
      {!!state.requests && (
        <button className="demoText" onClick={plan}>
          Training requests ({state.requests}) <ArrowRight size={16} />
        </button>
      )}
      <div className="deskCounts">
        <span>
          {state.bookings.length} {state.bookings.length === 1 ? 'reservation' : 'reservations'}
        </span>
        <span>0 checked out</span>
      </div>
      <label className="deskSearch">
        <Search size={19} />
        <input
          type="search"
          aria-label="Find by asset tag"
          placeholder="Find by asset tag"
          value={query}
          onChange={(e) => search(e.target.value)}
          autoComplete="off"
        />
      </label>
      {!state.bookings.length ? (
        <div className="deskEmpty">
          <strong>No reservations yet</strong>
          <p>Switch to Member and reserve the camera to see it here.</p>
        </div>
      ) : !matches.length ? (
        <div className="deskEmpty">
          <strong>No matching reservations</strong>
          <button className="demoText" onClick={() => search('')}>
            Clear search
          </button>
        </div>
      ) : (
        matches.map((entry) => (
          <article key={entry.id} className="deskReservation">
            <div>
              <b>{entry.tag}</b>
              <strong>
                <Check size={16} /> Reserved
              </strong>
            </div>
            <h2>{entry.name}</h2>
            <p>{when(entry)}</p>
            {entry.warning && <p>Check before pickup · {entry.warning}</p>}
          </article>
        ))
      )}
      <div className="deskActions">
        <button className="openRoster" onClick={directory}>
          <UsersRound size={20} /> Members <ArrowRight size={18} />
        </button>
        <button className="openRoster" onClick={open}>
          <FileSpreadsheet size={20} /> Import members <ArrowRight size={18} />
        </button>
      </div>
    </>
  )
}

export default function Workshop({
  peer,
  bookings,
  requested,
}: {
  peer: boolean
  bookings: boolean
  requested?: Selection
}) {
  const [list, showList] = useState(bookings)
  const [intent, setIntent] = useState(requested)
  const [planning, plan] = useState(peer)
  const [expanded, expand] = useState(false)
  const [state, setState] = useState<DemoState | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [members, showMembers] = useState(false)
  const importing = members && state?.view === 'admin'
  const people = state?.view === 'admin' ? state.people : undefined
  const [confirm, ask] = useState<'reset' | 'cancel' | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLDivElement>(null)
  const inFlight = useRef(false)
  const resync = useRef(false)
  const channel = useRef<BroadcastChannel | null>(null)
  const refresh = useCallback(
    async (
      action?: DemoAction,
      hour?: number,
      revision?: string,
      roster?: RosterCommand | { token: string },
    ) => {
      if (!action || action === 'leave' || action === 'reset') {
        setState((prev) =>
          prev?.view === 'admin' && prev.people ? { ...prev, people: undefined } : prev,
        )
      }
      if (inFlight.current) {
        if (!action) resync.current = true
        return
      }
      resync.current = false
      inFlight.current = true
      setBusy(true)
      setError('')
      try {
        const read = () => readDemo((signal) => fetch('/api/demo', { cache: 'no-store', signal }))
        let res = action
          ? await fetch('/api/demo', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-ShareKit-Revision': revision! },
              body: JSON.stringify({ action, hour, ...roster }),
            })
          : await read()
        if (res.status === 409) {
          const { error } = await res.json()
          res = await read()
          setError(
            message[error] ?? 'Your demo changed. Check the latest details before trying again.',
          )
        }
        if (!res.ok) throw new Error()
        let updated: DemoState = await res.json()
        // A second tab can switch accounts while the directory is loading.
        // Discard the old answer before it can render, then check the shared session again.
        while (resync.current) {
          resync.current = false
          const current = await read()
          if (!current.ok) throw new Error()
          const latest: DemoState = await current.json()
          if (
            action === 'import' &&
            updated.view === 'admin' &&
            latest.view === 'admin' &&
            updated.revision === latest.revision
          )
            latest.roster = updated.roster
          updated = latest
        }
        // A confirmation belongs to the view that opened it. Never apply it to a
        // reservation or account loaded by a later refresh from another tab.
        ask(null)
        setState(updated)
        if (updated.view === 'choose' || action === 'leave') plan(false)
        if (updated.view !== 'admin' || action === 'directory') showMembers(false)
        if (action && action !== 'preview') {
          if (action !== 'directory') channel.current?.postMessage('refresh')
          if (action !== 'reserve' && action !== 'cancel' && action !== 'import')
            heading.current?.focus()
        }
      } catch {
        ask(null)
        setError('Couldn’t open your demo. Check that cookies are allowed, then try again.')
        setState(null)
      } finally {
        setBusy(false)
        inFlight.current = false
      }
    },
    [],
  )
  useEffect(() => {
    function sync() {
      dialog.current?.close()
      void refresh()
    }
    const updates = 'BroadcastChannel' in window ? new BroadcastChannel('sharekit.reviewer') : null
    channel.current = updates
    if (updates) updates.onmessage = sync
    window.addEventListener('pageshow', sync)
    sync()
    return () => {
      window.removeEventListener('pageshow', sync)
      channel.current = null
      updates?.close()
    }
  }, [refresh])
  useEffect(() => {
    if (confirm) dialog.current?.showModal()
  }, [confirm])
  const act: Act = (action, hour) =>
    void refresh(
      action,
      hour,
      state?.revision,
      action === 'cancel' && state?.view === 'member' && state.quickToken
        ? { token: state.quickToken }
        : undefined,
    )
  // The planner remounts when a second tab changes the workshop revision.
  // Keep this tab's screen and address together across that refresh.
  function openMemberPage(nextList: boolean) {
    setIntent(undefined)
    showList(nextList)
    plan(!nextList)
    const query = new URLSearchParams()
    if (peer) query.set('peer', '1')
    if (nextList) query.set('bookings', '1')
    window.history.replaceState(null, '', query.size ? '/demo?' + query : '/demo')
  }
  function navigate(importList: boolean) {
    setState((prev) =>
      prev?.view === 'admin' ? { ...prev, people: undefined, roster: undefined } : prev,
    )
    showMembers(importList)
    heading.current?.focus()
  }
  if (
    state &&
    state.view !== 'choose' &&
    (planning || intent || ((peer || list) && state.view === 'member'))
  )
    return (
      <Planner
        onChange={() => channel.current?.postMessage('refresh')}
        qualifications={expanded}
        key={state.revision}
        initialDate={state.date}
        bookings={list && state.view === 'member'}
        showList={openMemberPage}
        requested={intent}
        revision={state.revision}
        peer={peer && state.view === 'member'}
        back={() => {
          setIntent(undefined)
          showList(false)
          if (!peer) window.history.replaceState(null, '', '/demo')
          plan(false)
          expand(false)
          void refresh()
        }}
      />
    )
  return (
    <main className="demoPage">
      <header>
        <Link className="demoHome" href="/">
          <ArrowLeft size={18} /> Equipment
        </Link>
        <span>
          ShareKit <b>Demo</b>
        </span>
      </header>
      <div
        className={
          people
            ? 'rosterWorkspace directoryWorkspace'
            : importing
              ? 'rosterWorkspace'
              : 'demoWorkspace'
        }
      >
        {!people && !importing && (
          <Poster
            requested={intent}
            reserved={!!(state && state.view !== 'choose' && state.hour)}
          />
        )}
        <div className="demoBody" ref={heading} tabIndex={-1}>
          <fieldset disabled={busy} aria-busy={busy}>
            {state && state.view !== 'choose' && (
              <div className="demoIdentity">
                <b className={'avatar ' + state.view}>{state.view === 'member' ? 'AB' : 'JR'}</b>
                <div>
                  <strong>{state.name}</strong>
                  <small>{state.view === 'member' ? 'Member' : 'Admin'}</small>
                </div>
                <button onClick={() => act('leave')}>
                  <UsersRound size={16} /> Switch account
                </button>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            {!state &&
              (error ? (
                <button className="demoText" onClick={() => void refresh()}>
                  Try again
                </button>
              ) : (
                <p role="status">Opening your workshop…</p>
              ))}
            {state && (
              <div className="demoView" key={state.view}>
                {state.view === 'choose' ? (
                  <Accounts act={act} requested={intent} />
                ) : state.view === 'member' ? (
                  <Member
                    bookings={() => openMemberPage(true)}
                    qualifications={() => {
                      expand(true)
                      plan(true)
                    }}
                    state={state}
                    act={act}
                    plan={() => plan(true)}
                    cancel={() => ask('cancel')}
                  />
                ) : people ? (
                  <Directory
                    people={people}
                    back={() => navigate(false)}
                    openImport={() => navigate(true)}
                    bookings={state.bookings}
                  />
                ) : importing ? (
                  <MemberImport
                    state={state}
                    back={() => navigate(false)}
                    directory={() => act('directory')}
                    run={(action, data) => void refresh(action, undefined, state.revision, data)}
                  />
                ) : (
                  <Admin
                    state={state}
                    plan={() => plan(true)}
                    open={() => navigate(true)}
                    directory={() => act('directory')}
                  />
                )}
              </div>
            )}
            {state && (
              <button className="demoReset" onClick={() => ask('reset')}>
                <RefreshCw size={14} /> Reset demo
              </button>
            )}
          </fieldset>
        </div>
      </div>
      {confirm && (
        <dialog
          ref={dialog}
          aria-labelledby="confirmTitle"
          className="demoConfirm"
          onClose={() => ask(null)}
        >
          <h2 id="confirmTitle">
            {confirm === 'reset' ? 'Reset your demo?' : 'Cancel this reservation?'}
          </h2>
          <p>
            {confirm === 'reset'
              ? 'This clears the booking, inbox and imported profiles for both demo accounts in this browser.'
              : 'The camera will be available again in your demo.'}
          </p>
          <div>
            <button className="demoText" onClick={() => dialog.current?.close()}>
              {confirm === 'reset' ? 'Keep demo' : 'Keep reservation'}
            </button>
            <button
              className="demoPrimary"
              onClick={() => {
                dialog.current?.close()
                act(confirm)
              }}
            >
              {confirm === 'reset' ? 'Confirm reset' : 'Confirm cancellation'}
            </button>
          </div>
        </dialog>
      )}
    </main>
  )
}
