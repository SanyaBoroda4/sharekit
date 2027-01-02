'use client'

import { Pending } from '../pending'
import Image from 'next/image'
import { clearDemoLists } from '../lists'
import { readDemo } from './read-demo'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Inbox,
  MapPin,
  RefreshCw,
  UsersRound,
} from 'lucide-react'
import { gear, hour } from '../../lib/catalogue'
import { times, type DemoAction, type DemoState, type RosterCommand } from '../../lib/demo'
import { MemberImport } from './member-import'
import { Directory } from './directory'
import { AdminDesk, type DeskSelection } from './admin-desk'
import { Planner } from './planner'
import { TrainingPage } from './member-training'
import { BookingNotices } from './booking-notices'
import { when, message, type Entry } from '../../lib/schedule'
import { selection, type Selection } from '../../lib/booking-link'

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

function Poster({ requested }: { requested: Selection }) {
  const code = requested.item
  const product = gear[code]
  return (
    <aside className="demoPoster" aria-label="Demo equipment">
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
        <span>{requested.tag}</span>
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
      <h1>Choose an account</h1>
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
        Both fictional accounts share this browser’s demo. Other browsers start fresh. No emails
        or texts are sent.
      </p>
    </>
  )
}

function Member({
  state,
  plan,
  bookings,
  training,
  move,
  act,
  cancel,
}: {
  state: Extract<SignedIn, { view: 'member' }>
  plan: () => void
  bookings: () => void
  training: () => void
  move: (entry: Entry) => void
  act: Act
  cancel: () => void
}) {
  const showCamera = state.hour !== null || (!state.bookings.length && !state.requests)
  const [selected, select] = useState(state.quickTimes[0])
  const slot = state.quickTimes.includes(selected) ? selected : state.quickTimes[0]
  return (
    <>
      <h1>My equipment</h1>
      <BookingNotices entries={state.bookings} move={move} />
      <button className="openPlan" onClick={plan}>
        <CalendarDays size={20} />
        Book equipment
        <ArrowRight size={19} />
      </button>
      <nav aria-label="Member tools">
        <button className="demoText" onClick={bookings}>
          My bookings ({state.bookings.length})<ArrowRight size={16} />
        </button>
        <button className="demoText" onClick={training}>
          My training
          {state.requests
            ? ' · ' + state.requests + ' update' + (state.requests === 1 ? '' : 's')
            : ''}
          {state.renewals ? ' · ' + state.renewals + ' due for renewal' : ''}
          <ArrowRight size={16} />
        </button>
      </nav>
      {showCamera && (
        <section className="demoQuick">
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
              <button
                disabled={!slot}
                className="demoPrimary"
                onClick={() => act('reserve', slot)}
              >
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
        </section>
      )}
    </>
  )
}

export default function Workshop({
  peer: initialPeer,
  resetPrompt,
  bookings,
  trainingPage,
  requestsPage,
  requested,
}: {
  peer: boolean
  resetPrompt?: boolean
  bookings: boolean
  trainingPage: boolean
  requestsPage: boolean
  requested?: Selection
}) {
  const [peer, setPeer] = useState(initialPeer)
  const promptOnce = useRef(resetPrompt)
  const [resetMessage, setResetMessage] = useState('')
  const [list, showList] = useState(bookings)
  const [intent, setIntent] = useState(requested)
  const [managedUnit, manageUnit] = useState<DeskSelection>()
  const [planning, plan] = useState(peer)
  const [directoryTerm, setDirectoryTerm] = useState('')
  const [calendarDate, pickDate] = useState('')
  const [focusRequest, focus] = useState<string>()
  const [training, showTraining] = useState(trainingPage)
  const [requests, showRequests] = useState(requestsPage)
  const [move, setMove] = useState<Entry>()
  const [state, setState] = useState<DemoState | null>(null)
  const choosingAccount = state?.view === 'choose' && !intent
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
  const clearSelection = useCallback(() => {
    setIntent(undefined)
    manageUnit(undefined)
    showRequests(false)
    setMove(undefined)
    showList(false)
    showTraining(false)
    setPeer(false)
    focus(undefined)
    pickDate('')
    window.history.replaceState(null, '', '/demo')
    window.scrollTo({ top: 0 })
  }, [])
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
      if (action) setResetMessage('')
      try {
        const read = () => readDemo((signal) => fetch('/api/demo', { cache: 'no-store', signal }))
        let res = action
          ? await fetch('/api/demo', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-ShareKit-Revision': revision! },
              body: JSON.stringify({ action, hour, ...roster }),
            })
          : await read()
        const didReset = action === 'reset' && res.ok
        if (res.status === 409) {
          const { error } = await res.json()
          res = await read()
          setError(
            message[error] ?? 'Your demo changed. Check the latest details before trying again.',
          )
        }
        if (!res.ok) throw new Error()
        let updated: DemoState = await res.json()
        if (didReset) {
          clearSelection()
          const cleared = await clearDemoLists()
          setResetMessage(
            cleared
              ? 'Demo reset. You can start fresh.'
              : 'Workshop reset. This browser blocked clearing saved and recently viewed items.',
          )
          channel.current?.postMessage('reset')
        }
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
        if (promptOnce.current) {
          // A link can open the question. Only the confirmation button can erase data.
          promptOnce.current = false
          window.history.replaceState(null, '', '/demo')
          ask('reset')
        } else ask(null)
        if (action === 'leave') clearSelection()
        setState(updated)
        if (updated.view !== 'admin') manageUnit(undefined)
        if (updated.view === 'choose' || action === 'leave') plan(false)
        if (updated.view !== 'admin' || action === 'directory') showMembers(false)
        if (action && action !== 'preview') {
          if (action !== 'directory' && !didReset) channel.current?.postMessage('refresh')
          if (action === 'admin') {
            window.scrollTo({ top: 0, behavior: 'instant' })
            heading.current?.focus({ preventScroll: true })
          } else if (action !== 'reserve' && action !== 'cancel' && action !== 'import')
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
    [clearSelection],
  )
  useEffect(() => {
    function sync(event?: Event) {
      // The mount already requested the first snapshot.
      if (event instanceof PageTransitionEvent && !event.persisted) return
      dialog.current?.close()
      if (event instanceof MessageEvent && event.data === 'reset') {
        promptOnce.current = false
        clearSelection()
        setResetMessage('Demo reset in another tab.')
      }
      void refresh()
    }
    const updates =
      'BroadcastChannel' in window ? new BroadcastChannel('sharekit.reviewer') : null
    channel.current = updates
    if (updates) updates.onmessage = sync
    window.addEventListener('pageshow', sync)
    sync()
    return () => {
      window.removeEventListener('pageshow', sync)
      channel.current = null
      updates?.close()
    }
  }, [refresh, clearSelection])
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
  function editBooking(entry: Entry) {
    openMemberPage(true)
    setMove(entry)
    window.scrollTo({ top: 0 })
  }
  function openMemberPage(nextList: boolean) {
    showTraining(false)
    showRequests(false)
    setMove(undefined)
    setIntent(undefined)
    showList(nextList)
    plan(!nextList)
    const query = new URLSearchParams()
    if (peer) query.set('peer', '1')
    if (nextList) query.set('bookings', '1')
    window.history.replaceState(null, '', query.size ? '/demo?' + query : '/demo')
  }
  function trainingScreen(admin: boolean, id?: string) {
    focus(id)
    setMove(undefined)
    setIntent(undefined)
    showList(false)
    plan(false)
    showTraining(!admin)
    showRequests(admin)
    const target = admin ? 'requests=1' : peer ? 'peer=1&training=1' : 'training=1'
    window.history.replaceState(null, '', '/demo?' + target)
    window.scrollTo({ top: 0 })
  }
  function leaveTraining() {
    openMemberPage(peer)
    plan(false)
    window.scrollTo({ top: 0 })
    void refresh()
  }
  function switchAccount() {
    if (busy) return
    act('leave')
  }
  function navigate(importList: boolean) {
    setState((prev) =>
      prev?.view === 'admin' ? { ...prev, people: undefined, roster: undefined } : prev,
    )
    showMembers(importList)
    heading.current?.focus()
  }
  if ((training && state?.view === 'member') || (requests && state?.view === 'admin'))
    return (
      <TrainingPage
        back={leaveTraining}
        focusRequest={focusRequest}
        agenda={state.view === 'admin' ? state.agenda : undefined}
        review={(query) => {
          openMemberPage(false)
          setIntent(selection(Object.fromEntries(query)))
          window.history.replaceState(null, '', '/demo?' + query)
          window.scrollTo({ top: 0 })
        }}
        desk={state.view === 'admin'}
        move={editBooking}
        key={state.revision}
        initialDate={state.date}
        revision={state.revision}
        peer={peer}
        switchAccount={switchAccount}
        onChange={() => channel.current?.postMessage('refresh')}
      />
    )
  if (
    state &&
    state.view !== 'choose' &&
    (planning || intent || ((peer || list) && state.view === 'member'))
  )
    return (
      <Planner
        openTraining={() => trainingScreen(false)}
        onChange={() => channel.current?.postMessage('refresh')}
        key={state.revision}
        initialDate={state.date}
        managedUnit={state.view === 'admin' ? managedUnit : undefined}
        switchAccount={state.view === 'admin' ? switchAccount : undefined}
        bookings={list && state.view === 'member'}
        initialEdit={state.view === 'member' ? move : undefined}
        showList={openMemberPage}
        switchMember={state.view === 'member' && !peer ? switchAccount : undefined}
        requested={intent}
        revision={state.revision}
        peer={peer && state.view === 'member'}
        back={() => {
          manageUnit(undefined)
          setMove(undefined)
          window.scrollTo({ top: 0 })
          setIntent(undefined)
          showList(false)
          if (!peer) window.history.replaceState(null, '', '/demo')
          plan(false)
          void refresh()
        }}
      />
    )
  if (!state && !error)
    return (
      <main className="wrap">
        <Pending />
      </main>
    )
  const resetButton = state && (
    <button className="demoReset" disabled={busy} onClick={() => ask('reset')}>
      <RefreshCw size={15} /> Reset demo
    </button>
  )
  return (
    <main className="demoPage">
      {state?.view === 'admin' ? (
        <header className="staffBar">
          <span>
            ShareKit <b>Admin</b>
          </span>
          {resetButton}
          <div className="demoIdentity">
            <b className="avatar admin" aria-hidden="true">
              JR
            </b>
            <div>
              <strong>{state.name}</strong>
              <small>Admin</small>
            </div>
            <button onClick={switchAccount} disabled={busy}>
              <UsersRound size={16} />
              Switch account
            </button>
          </div>
        </header>
      ) : (
        <header>
          <Link className="demoHome" href="/">
            <ArrowLeft size={18} /> Equipment
          </Link>
          <span>
            ShareKit <b>Demo</b>
          </span>
          {resetButton}
        </header>
      )}
      <div
        className={
          people
            ? 'rosterWorkspace directoryWorkspace'
            : importing
              ? 'rosterWorkspace'
              : state?.view === 'admin'
                ? 'staffWorkspace'
                : choosingAccount
                  ? 'accountPicker'
                  : state?.view === 'member'
                    ? 'memberHome'
                    : 'demoWorkspace'
        }
      >
        {state?.view === 'choose' && intent && <Poster requested={intent} />}
        <div className="demoBody" ref={heading} tabIndex={-1}>
          <fieldset disabled={busy} aria-busy={busy}>
            {state?.view === 'member' && (
              <div className="demoIdentity">
                <b className="avatar member">AB</b>
                <div>
                  <strong>{state.name}</strong>
                  <small>Member</small>
                </div>
                <button onClick={switchAccount}>
                  <UsersRound size={16} /> Switch account
                </button>
              </div>
            )}
            {choosingAccount && resetMessage && (
              <p role="status" className="demoResetNotice">
                <Check size={17} /> {resetMessage}
              </p>
            )}
            {error && <p role="alert">{error}</p>}
            {!state && error && (
              <button className="demoText" onClick={() => void refresh()}>
                Try again
              </button>
            )}
            {state && (
              <div
                className="demoView"
                key={people ? 'directory' : importing ? 'import' : state.view}
              >
                {state.view === 'choose' ? (
                  <Accounts act={act} requested={intent} />
                ) : state.view === 'member' ? (
                  <Member
                    move={editBooking}
                    bookings={() => openMemberPage(true)}
                    training={() => trainingScreen(false)}
                    state={state}
                    act={act}
                    plan={() => plan(true)}
                    cancel={() => ask('cancel')}
                  />
                ) : people ? (
                  <Directory
                    initialSearch={directoryTerm}
                    people={people}
                    back={() => navigate(false)}
                    openImport={() => navigate(true)}
                    bookings={state.bookings}
                  />
                ) : importing ? (
                  <MemberImport
                    state={state}
                    back={() => navigate(false)}
                    directory={() => {
                      setDirectoryTerm('')
                      act('directory')
                    }}
                    run={(action, data) => void refresh(action, undefined, state.revision, data)}
                  />
                ) : (
                  <AdminDesk
                    revision={state.revision}
                    bookings={state.bookings}
                    agenda={state.agenda}
                    queue={(id) => trainingScreen(true, id)}
                    date={calendarDate}
                    pick={pickDate}
                    plan={() => {
                      plan(true)
                      window.scrollTo({ top: 0 })
                    }}
                    manage={(unit) => {
                      manageUnit(unit)
                      plan(true)
                      window.scrollTo({ top: 0 })
                    }}
                    open={() => navigate(true)}
                    directory={(term = '') => {
                      setDirectoryTerm(term)
                      act('directory')
                    }}
                  />
                )}
              </div>
            )}
          </fieldset>
        </div>
      </div>
      {confirm && (
        <dialog
          ref={dialog}
          aria-labelledby="confirmTitle"
          aria-describedby="confirmInfo"
          className="demoConfirm"
          onClose={() => ask(null)}
        >
          <h2 id="confirmTitle">
            {confirm === 'reset' ? 'Reset your demo?' : 'Cancel this reservation?'}
          </h2>
          <p id="confirmInfo">
            {confirm === 'reset' ? (
              <>
                All demo accounts in this browser will lose their bookings, verified inductions,
                training requests, licence checks, imported members and messages.
                <span>
                  Saved and recently viewed items will clear. Workshop settings will reset.
                </span>
                <strong>This can’t be undone.</strong>
              </>
            ) : (
              'The camera will be available again in your demo.'
            )}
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
