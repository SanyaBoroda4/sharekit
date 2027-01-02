import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  FileSpreadsheet,
  GraduationCap,
  MapPin,
  Search,
  UsersRound,
  X,
} from 'lucide-react'
import { findGear, gear, matchCodes, type Code } from '../../lib/catalogue'
import type { Entry } from '../../lib/schedule'
import { when, message } from '../../lib/schedule'
import { EquipmentPhoto } from '../equipment-photo'
import './admin-desk.css'

export type DeskSelection = { tag: string; visit?: Entry }

type Props = {
  bookings: Entry[]
  requests?: number
  plan: () => void
  directory: () => void
  open: () => void
  manage: (selection: DeskSelection) => void
}

export function AdminDesk({ bookings, requests, plan, directory, open, manage }: Props) {
  const [query, search] = useState('')
  const [limit, show] = useState(12)
  const units = findGear(query).flatMap((item: Code) =>
    matchCodes(item, query).map((tag) => ({ item, tag })),
  )
  const tags = new Set(units.map((u) => u.tag))
  const matches = bookings.filter((entry) => !query.trim() || tags.has(entry.tag))
  const out = bookings.filter((entry) => entry.state === 'out').length
  const reserved = bookings.length - out
  function filter(value: string) {
    search(value)
    show(12)
  }
  return (
    <>
      <div className="staffTitle">
        <div>
          <div className="staffLocation">
            <MapPin size={16} />
            Northfield Workshop
          </div>
          <h1>
            Pickup desk<span aria-hidden="true">.</span>
          </h1>
        </div>
        <div className="staffStats">
          <span>
            <b>{reserved}</b> {reserved === 1 ? 'reservation' : 'reservations'}
          </span>
          <span>
            <b>{out}</b> checked out
          </span>
        </div>
      </div>
      <nav aria-label="Workshop tools" className="staffTools">
        <button onClick={plan}>
          <CalendarDays /> Schedule &amp; training <ArrowRight />
        </button>
        <button onClick={directory}>
          <UsersRound /> Members <ArrowUpRight />
        </button>
        <button onClick={open}>
          <FileSpreadsheet /> Import members <ArrowUpRight />
        </button>
      </nav>
      <button
        className="requestShortcut"
        onClick={() => window.location.assign('/demo?requests=1')}
      >
        <GraduationCap size={21} />
        Training requests ({requests ?? 0}) <ArrowRight size={18} />
      </button>
      <div className="deskSearch staffSearch">
        <Search size={19} />
        <input
          type="search"
          aria-label="Find by asset tag"
          placeholder="Equipment name or tag"
          value={query}
          onChange={(e) => filter(e.target.value)}
          autoComplete="off"
        />
        {query && (
          <button onClick={() => filter('')} aria-label="Clear search">
            <X size={18} />
          </button>
        )}
      </div>
      <div className="staffGrid">
        <section aria-label="Workshop equipment" id="inventory">
          <h2>
            Equipment{' '}
            <small>
              {units.length} {units.length === 1 ? 'unit' : 'units'}
            </small>
          </h2>
          {!units.length && <p>No matching equipment. Try a name or tag like CAM-003.</p>}
          {units.slice(0, limit).map(({ item, tag }) => (
            <button className="staffUnit" key={tag} onClick={() => manage({ tag })}>
              <span className="staffPhoto">
                <EquipmentPhoto id={item} small />
              </span>
              <span>
                <b>{gear[item].name}</b>
                <small>
                  {tag} · {gear[item].area}
                </small>
              </span>
              <ArrowRight size={18} />
            </button>
          ))}
          {units.length > limit && (
            <button className="demoText" onClick={() => show(limit + 12)}>
              Show more equipment <ArrowRight size={16} />
            </button>
          )}
        </section>
        <section aria-label="Desk reservations" className="staffVisits">
          <h2>
            Reservations <small>Eastern time</small>
          </h2>
          {!matches.length ? (
            <div className="staffEmpty">
              <CalendarDays size={23} />
              <strong>
                {bookings.length ? 'No matching reservations' : 'No reservations yet'}
              </strong>
              <p>
                {bookings.length
                  ? 'Try another asset tag or clear your search.'
                  : 'Confirmed member bookings will appear here.'}
              </p>
            </div>
          ) : (
            matches.map((entry) => (
              <article key={entry.id} className="deskReservation">
                <div>
                  <b>{entry.tag}</b>
                  <strong>
                    <Check size={16} />
                    {entry.state === 'out' ? 'Checked out' : 'Reserved'}
                  </strong>
                </div>
                <h3>{entry.name}</h3>
                <p>{when(entry)}</p>
                {entry.warning && (
                  <p>Check before pickup · {message[entry.warning] ?? entry.warning}</p>
                )}
                <button
                  className="staffVisitLink"
                  onClick={() => manage({ tag: entry.tag, visit: entry })}
                >
                  Open {entry.tag} <ArrowRight size={16} />
                </button>
              </article>
            ))
          )}
        </section>
      </div>
    </>
  )
}
