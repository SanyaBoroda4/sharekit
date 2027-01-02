import { useRef, useState } from 'react'
import { ArrowLeft, CalendarDays, ChevronDown, FileSpreadsheet, Search, X } from 'lucide-react'
import type { DemoPerson } from '../../lib/demo'
import { matchesMember, when, type Entry } from '../../lib/schedule'

const statusLabels = { active: 'Active', pending: 'Pending', disabled: 'Disabled' } as const
const roles = { member: 'Member', admin: 'Admin', staff: 'Staff' }
const access = {
  active: 'Active demo account',
  pending: 'Cannot sign in until staff link and activate this profile.',
  disabled: 'Cannot sign in while this profile is disabled.',
}
const pageSize = 20
type Filter = 'all' | DemoPerson['status']

export function Directory({
  initialSearch,
  people,
  bookings,
  back,
  openImport,
}: {
  initialSearch: string
  people: DemoPerson[]
  bookings: Entry[]
  back: () => void
  openImport: () => void
}) {
  const [query, setQuery] = useState(initialSearch)
  const [status, filter] = useState<Filter>('all')
  const [expanded, expand] = useState<DemoPerson | null>(null)
  const [limit, setLimit] = useState(pageSize)
  const input = useRef<HTMLInputElement>(null)
  const term = query.trim().toLowerCase()
  const results = people.filter(
    (p) =>
      (status === 'all' || p.status === status) &&
      (matchesMember(p.name, term) || p.email?.toLowerCase().includes(term)),
  )
  const filters: Filter[] = ['all', 'active', 'pending']
  if (people.some((p) => p.status === 'disabled')) filters.push('disabled')
  function refine(next: Filter, text: string) {
    filter(next)
    setQuery(text)
    setLimit(pageSize)
    expand(null)
  }
  return (
    <section className="directory">
      <div className="rosterNav">
        <button className="demoText" onClick={back}>
          <ArrowLeft size={16} />
          Pickup desk
        </button>
        <button className="demoText" onClick={openImport}>
          <FileSpreadsheet size={17} />
          Import members
        </button>
      </div>
      <h1>Members</h1>
      <div className="deskSearch personSearch">
        <Search size={21} aria-hidden="true" />
        <input
          ref={input}
          type="search"
          placeholder="Search by name or email"
          aria-label="Search by name or email"
          value={query}
          autoComplete="off"
          onChange={(e) => refine(status, e.target.value)}
        />
        {query && (
          <button
            aria-label="Clear search"
            onClick={() => {
              refine(status, '')
              input.current?.focus()
            }}
          >
            <X size={18} />
          </button>
        )}
      </div>
      <div className="personFilters" role="group" aria-label="Filter by status">
        {filters.map((key) => (
          <button key={key} aria-pressed={key === status} onClick={() => refine(key, query)}>
            {key === 'all' ? 'All' : statusLabels[key]}{' '}
            <span>
              {key === 'all' ? people.length : people.filter((p) => p.status === key).length}
            </span>
          </button>
        ))}
      </div>
      <p className="listStatus" role="status">
        {results.length
          ? (results.length > limit
              ? 'Showing ' + limit + ' of ' + results.length
              : results.length + (results.length === 1 ? ' person' : ' people')) +
            ' · Select a name for details'
          : 'No matching people'}
      </p>
      {!results.length && (
        <button className="demoText" onClick={() => refine('all', '')}>
          Show everyone
        </button>
      )}
      <ul className="peopleList" role="list">
        {results.slice(0, limit).map((person, i) => {
          const open = person === expanded
          const email = person.email ?? 'Email unavailable'
          const initials = person.name
            .split(' ')
            .slice(0, 2)
            .map((s) => s[0])
            .join('')
          return (
            <li key={person.email ?? i}>
              <button
                className="personRow"
                aria-expanded={open}
                onClick={() => expand(open ? null : person)}
              >
                <span className={'avatar ' + person.role} aria-hidden="true">
                  {initials}
                </span>
                <span className="personInfo">
                  <b>{person.name}</b>
                  <small>{email}</small>
                </span>
                <span className="personRole">{roles[person.role]}</span>
                <span className={'personStatus ' + person.status}>
                  {statusLabels[person.status]}
                </span>
                <ChevronDown size={18} aria-hidden="true" />
              </button>
              {open && (
                <dl className="personDetails">
                  <div>
                    <dt>Role</dt>
                    <dd>{roles[person.role]}</dd>
                  </div>
                  <div>
                    <dt>Email</dt>
                    <dd>{email}</dd>
                  </div>
                  <div>
                    <dt>Account</dt>
                    <dd>{access[person.status]}</dd>
                  </div>
                  <div>
                    <dt>Booking</dt>
                    <dd>
                      {person.booked
                        ? bookings
                            .filter((b) => b.state === 'reserved' && b.member === person.id)
                            .map((b) => (
                              <strong key={b.id}>
                                <CalendarDays size={16} />
                                {b.tag} · {when(b)} Eastern time
                              </strong>
                            ))
                        : 'No current booking'}
                    </dd>
                  </div>
                </dl>
              )}
            </li>
          )
        })}
      </ul>
      {results.length > limit && (
        <button className="demoText loadMembers" onClick={() => setLimit(limit + pageSize)}>
          Show more <ChevronDown size={17} />
        </button>
      )}
    </section>
  )
}
