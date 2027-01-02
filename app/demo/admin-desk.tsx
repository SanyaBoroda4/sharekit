import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  FileSpreadsheet,
  GraduationCap,
  MapPin,
  UsersRound,
} from 'lucide-react'
import { findGear, gear, matchCodes, type Code } from '../../lib/catalogue'
import type { Entry } from '../../lib/schedule'
import { DeskLookup } from './desk-lookup'
import { DeskCalendar } from './desk-calendar'
import type { Agenda } from '../../lib/demo'
import { EquipmentPhoto } from '../equipment-photo'
import './admin-desk.css'

export type DeskSelection = { tag: string; visit?: Entry }

type Props = {
  revision: string
  bookings: Entry[]
  agenda: Agenda
  queue: (id?: string) => void
  date: string
  pick: (day: string) => void
  plan: () => void
  directory: (term?: string) => void
  open: () => void
  manage: (selection: DeskSelection) => void
}

export function AdminDesk({
  revision,
  bookings,
  agenda,
  queue,
  date,
  pick,
  plan,
  directory,
  open,
  manage,
}: Props) {
  const [member, findMember] = useState('')
  const [query, search] = useState('')
  const [limit, show] = useState(12)
  const units = findGear(query).flatMap((item: Code) =>
    matchCodes(item, query).map((tag) => ({ item, tag })),
  )
  const tags = new Set(units.map((u) => u.tag))

  const out = bookings.filter((entry) => entry.state === 'out').length
  const reserved = bookings.length - out
  function filter(value: string) {
    pick('')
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
          <h1>Pickup desk</h1>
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
        <button onClick={() => queue()}>
          <GraduationCap size={21} />
          Training requests ({agenda.training.length}) <ArrowRight size={18} />
        </button>
        <button onClick={() => directory()}>
          <UsersRound /> Members <ArrowUpRight />
        </button>
        <button onClick={open}>
          <FileSpreadsheet /> Import members <ArrowUpRight />
        </button>
      </nav>
      <div className="deskSearches">
        <DeskLookup
          kind="member"
          value={member}
          revision={revision}
          directory={directory}
          update={(term) => {
            pick('')
            findMember(term)
          }}
        />
        <DeskLookup kind="equipment" value={query} update={filter} units={units} />
      </div>
      <DeskCalendar
        member={member}
        agenda={agenda}
        bookings={bookings}
        date={date}
        pick={pick}
        manage={manage}
        queue={queue}
        tags={tags}
        query={query}
      />
      <div className="staffGrid inventoryGrid">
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
      </div>
    </>
  )
}
