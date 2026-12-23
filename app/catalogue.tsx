'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import Image from 'next/image'
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
  Plus,
  LayoutGrid,
  Drill,
  Camera,
  Box,
  Scissors,
  AudioLines,
  Laptop,
  Hammer,
  Truck,
  ArrowLeft,
  ArrowUpRight,
  Menu,
  Heart,
} from 'lucide-react'
import {
  keys,
  gear,
  groups,
  labels,
  type Code,
  type Slot,
  type Day,
  shortCategory,
  defaultSlot,
  findGear,
  free,
  hour,
  matchCodes,
  slotOptions,
  unitStatus,
} from '../lib/catalogue'
import Adviser from './adviser'
import { captureTiles, panelMotion, pulse } from './motion'
import { nextOpening } from '../lib/window'

const icons = [Drill, Camera, Box, Scissors, AudioLines, Laptop, Hammer, Truck]
type Sheet = 'help' | 'time' | 'filters' | 'ai' | 'menu' | 'details' | 'hours'
type Filters = { only: boolean; sort: 'featured' | 'az' | 'available' }
const defaults: Filters = { only: false, sort: 'featured' }

function Panel({
  name,
  trigger,
  close,
  children,
}: {
  name: string
  trigger: HTMLButtonElement | null
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const motion = useRef<ReturnType<typeof panelMotion> | null>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const prior = trigger ?? (document.activeElement as HTMLElement)
    dialog.showModal()
    const transition = panelMotion(dialog, trigger)
    motion.current = transition
    return () => {
      transition.stop()
      dialog.close()
      prior?.focus({ preventScroll: true })
    }
  }, [trigger])
  function dismiss() {
    motion.current?.dismiss(close)
  }
  return (
    <dialog
      ref={ref}
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === ref.current || (e.target as Element).closest('[data-dismiss]')) dismiss()
      }}
    >
      <div className="shade" aria-hidden="true" />
      <section className="panel">
        <button className="close icon" aria-label="Close panel" onClick={dismiss}>
          <X />
        </button>
        {children}
      </section>
    </dialog>
  )
}
export function Photo({ id }: { id: Code }) {
  return (
    <Image
      src={'/gear/' + id + '.webp'}
      unoptimized
      width={400}
      height={400}
      className="product"
      alt={gear[id].name}
    />
  )
}
function TimePicker({
  days,
  value,
  daily,
  onChange,
}: {
  days: Day[]
  value: Slot
  daily: boolean
  onChange: (slot: Slot) => void
}) {
  const [s, set] = useState(() =>
    daily && days[value.day].earliest > 9 ? { ...value, day: value.day + 1 } : value,
  )
  return (
    <>
      <div className="eyeline">
        <CalendarDays />
        Workshop time
      </div>
      <h2>When do you need it?</h2>
      <p>
        {daily
          ? 'Full day only. Pick up at 9 am and return by 6 pm Eastern.'
          : 'Choose a time within the next 14 days. All times are Eastern. Daily items use the full workshop day.'}{' '}
        Closed Sundays.
      </p>
      <label className="formlabel">
        Pickup date
        <select
          value={s.day}
          onChange={(e) => {
            const day = +e.target.value,
              start = Math.max(days[day].earliest, s.start)
            set({ day, start, end: Math.max(start + 1, s.end) })
          }}
        >
          {days.map((d, i) => (
            <option key={d.iso} value={i} disabled={daily && d.earliest > 9}>
              {d.long}
              {daily && d.earliest > 9 ? ' (pickup passed)' : d.today ? ' (today)' : ''}
            </option>
          ))}
        </select>
      </label>
      {!daily && (
        <div className="twocol">
          <label className="formlabel">
            From
            <select
              value={s.start}
              onChange={(e) =>
                set({ ...s, start: +e.target.value, end: Math.max(+e.target.value + 1, s.end) })
              }
            >
              {slotOptions(days[s.day]).map((h) => (
                <option value={h} key={h}>
                  {hour(h)}
                </option>
              ))}
            </select>
          </label>
          <label className="formlabel">
            Until
            <select value={s.end} onChange={(e) => set({ ...s, end: +e.target.value })}>
              {Array.from({ length: 18 - s.start }, (_, i) => i + s.start + 1).map((h) => (
                <option value={h} key={h}>
                  {hour(h)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <button className="primary full" onClick={() => onChange(s)}>
        Check availability <ArrowRight />
      </button>
    </>
  )
}
function FilterPanel({ value, onChange }: { value: Filters; onChange: (f: Filters) => void }) {
  const [f, set] = useState(value)
  return (
    <>
      <h2>Filters</h2>
      <label className="tick">
        <input
          type="checkbox"
          checked={f.only}
          onChange={(e) => set({ ...f, only: e.target.checked })}
        />
        Available for the whole time
      </label>
      <label className="formlabel">
        Sort by
        <select
          value={f.sort}
          onChange={(e) => set({ ...f, sort: e.target.value as Filters['sort'] })}
        >
          <option value="featured">Featured first</option>
          <option value="az">Name, A to Z</option>
          <option value="available">Most units available</option>
        </select>
      </label>
      <div className="row">
        <button className="secondary" onClick={() => onChange(defaults)}>
          Reset
        </button>
        <button className="primary" onClick={() => onChange(f)}>
          Apply filters <Check />
        </button>
      </div>
    </>
  )
}
const panelNames: Record<Sheet, string> = {
  time: 'Check availability',
  filters: 'Filters',
  help: 'How it works',
  ai: 'AI equipment assistant',
  menu: 'Navigation',
  details: 'Equipment details',
  hours: 'Workshop hours',
}
const storageKey = 'sharekit.saved.v1'
export default function Catalogue({ initialDays: days }: { initialDays: Day[] }) {
  const [searchText, setQuery] = useState<string | null>(null)
  const query = searchText ?? ''
  const [group, setGroup] = useState('')
  const [filters, setFilters] = useState<Filters>(defaults)
  const [saved, setSaved] = useState<Code[]>([])
  const [savedOnly, showSaved] = useState(false)
  const [slot, setSlot] = useState(() => defaultSlot(days))
  const [panel, setPanel] = useState<Sheet | null>(null)
  const [timeOrigin, returnTo] = useState<'details' | null>(null)
  const [item, setItem] = useState<Code>('DRL')
  const [origin, setOrigin] = useState<HTMLButtonElement | null>(null)
  const [back, setBack] = useState<Sheet | null>(null)
  const [limit, setLimit] = useState(12)
  const [conversation, setConversation] = useState<import('./adviser').Turn[]>([])
  const search = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLElement>(null)
  const catBar = useRef<HTMLDivElement>(null)
  const rearrange = useRef<ReturnType<typeof captureTiles>>(undefined)
  useLayoutEffect(() => {
    // Preserve early input and only enable submission once we can prevent a page reload.
    setQuery(search.current?.value ?? '')
  }, [])
  function beforeFilter() {
    rearrange.current = captureTiles(results.current)
  }
  useLayoutEffect(() => {
    rearrange.current?.()
    rearrange.current = undefined
  })
  useEffect(() => {
    try {
      const prev = JSON.parse(localStorage.getItem(storageKey) || '[]')
      if (Array.isArray(prev) && prev.length)
        queueMicrotask(() => setSaved(keys.filter((k) => prev.includes(k))))
    } catch {}
  }, [])
  function toggle(id: Code) {
    const next = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id]
    setSaved(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {}
  }
  function open(id: Code, trigger: HTMLButtonElement | null) {
    setItem(id)
    setOrigin(trigger)
    setBack(trigger ? null : 'ai')
    setPanel('details')
  }
  function jump() {
    requestAnimationFrame(() => {
      results.current?.scrollIntoView({ block: 'start' })
      results.current?.focus({ preventScroll: true })
    })
  }
  function reset(only = false) {
    setQuery('')
    setGroup('')
    setFilters(defaults)
    setLimit(12)
    showSaved(only)
    setPanel(null)
    catBar.current?.scrollTo({ left: 0 })
  }
  function dateChange(s: Slot) {
    setSlot(s)
    setPanel(timeOrigin)
  }
  const tags = (id: Code) => matchCodes(id, query)
  const shownUnits = !back && tags(item).length ? tags(item) : gear[item].codes
  const opening = panel === 'details' ? nextOpening(shownUnits, days, slot) : null
  const count = (id: Code) => tags(id).filter((u) => free(u, slot, days)).length
  const matches = findGear(query).filter(
    (id) =>
      (!savedOnly || saved.includes(id)) &&
      (!group || gear[id].category === group) &&
      (!filters.only || count(id) > 0),
  )
  if (filters.sort === 'az') matches.sort((a, b) => gear[a].name.localeCompare(gear[b].name))
  if (filters.sort === 'available') matches.sort((a, b) => count(b) - count(a))
  const stamp = days[slot.day].label + ' · ' + hour(slot.start) + ' – ' + hour(slot.end)
  const selected = gear[item]
  const detailStamp = selected.daily ? days[slot.day].label + ' · 9 am – 6 pm' : stamp
  const title = savedOnly ? 'Saved equipment' : query ? 'Search results' : 'Explore equipment'
  const nav = (
    <>
      <button
        className={!savedOnly ? 'navActive' : ''}
        onClick={() => {
          reset()
          jump()
        }}
      >
        Equipment
      </button>
      <button onClick={() => setPanel('help')}>How it works</button>
      <button onClick={() => setPanel('hours')}>Workshop info</button>
    </>
  )
  const fave = (id: Code, detail = false) => (
    <button
      aria-label={detail ? undefined : (saved.includes(id) ? 'Unsave ' : 'Save ') + gear[id].name}
      aria-pressed={saved.includes(id)}
      className={detail ? 'secondary' : 'icon heart'}
      onClick={(e) => {
        pulse(e.currentTarget)
        toggle(id)
      }}
    >
      <Heart size={19} fill={saved.includes(id) ? 'currentColor' : 'none'} />
      {detail && (saved.includes(id) ? 'Saved' : 'Save item')}
    </button>
  )
  return (
    <>
      <a className="skip" href="#equipment">
        Skip to equipment
      </a>
      <header>
        <div className="wrap header">
          <a href="#" onClick={() => reset()} aria-label="ShareKit home" className="brand">
            <svg width="35" height="37" viewBox="0 0 40 40" aria-hidden="true">
              <path
                fill="currentColor"
                d="M20 0 39 10 20 20 1 10Zm-19 15 19 10 19-10v7L20 32 1 22zm0 11 19 10 19-10v5L20 41 1 31z"
              />
            </svg>
            ShareKit
          </a>
          <nav>{nav}</nav>
          <div className="actions">
            <button
              className="saveNav"
              aria-label={'Saved equipment, ' + saved.length}
              onClick={() => {
                reset(!savedOnly)
                jump()
              }}
            >
              <Heart size={20} fill={savedOnly ? 'currentColor' : 'none'} />
              <span>Saved</span>
              {saved.length > 0 && <b>{saved.length}</b>}
            </button>
            <button className="aiButton" onClick={() => setPanel('ai')}>
              <Sparkles size={18} />
              <span>Ask AI</span>
            </button>
            <button className="icon mobile" aria-label="Menu" onClick={() => setPanel('menu')}>
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="wrap banner">
            <div className="intro">
              <button className="place" onClick={() => setPanel('hours')}>
                <MapPin size={16} /> Northfield Workshop
              </button>
              <h1>
                What will you
                <br />
                make today<span>?</span>
              </h1>
              <form
                role="search"
                onSubmit={(e) => {
                  e.preventDefault()
                  // Let the phone dismiss its keyboard before scrolling to the results.
                  search.current?.blur()
                  jump()
                }}
              >
                <Search size={23} aria-hidden="true" />
                <input
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  ref={search}
                  aria-label="Search equipment"
                  placeholder="Search tools, equipment or asset ID"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setLimit(12)
                    showSaved(false)
                  }}
                />
                {query && (
                  <button
                    type="button"
                    className="icon"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery('')
                      search.current?.focus()
                    }}
                  >
                    <X size={18} />
                  </button>
                )}
                <button
                  type="submit"
                  className="submit icon"
                  aria-label="See search results"
                  disabled={searchText === null}
                >
                  <ArrowRight size={23} />
                </button>
              </form>
              <div className="hint">
                Not sure what you need?{' '}
                <button onClick={() => setPanel('ai')}>
                  Describe your project <ArrowUpRight size={15} />
                </button>
              </div>
            </div>
            <div className="heroArt">
              <Image
                src="/workshop.webp"
                unoptimized
                alt=""
                width="1774"
                height="887"
                loading="eager"
                fetchPriority="high"
              />
              {(['DRL', 'SEW', 'CAM'] as Code[]).map((k) => (
                <button
                  type="button"
                  className={'spot spot' + k}
                  key={k}
                  onClick={(e) => open(k, e.currentTarget)}
                  aria-label={'Explore ' + gear[k].name}
                >
                  <Plus size={18} />
                  <span>{gear[k].name}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
        <section
          className="wrap listing"
          ref={results}
          tabIndex={-1}
          id="equipment"
          aria-label="Equipment catalogue"
        >
          <div className="toolbar">
            <div className="resultTitle">
              <h2>{title}</h2>
              <span aria-live="polite">
                {matches.length}
                <span className="sr"> equipment types</span>
              </span>
            </div>
            <div className="controls">
              <button
                className="secondary"
                onClick={() => {
                  returnTo(null)
                  setPanel('time')
                }}
              >
                <CalendarDays size={17} />
                {stamp}
                <ChevronDown size={15} />
              </button>
              <button
                className={
                  'secondary ' + (filters.only || filters.sort !== 'featured' ? 'filtered' : '')
                }
                onClick={() => setPanel('filters')}
              >
                <SlidersHorizontal size={17} />
                Filters{(filters.only || filters.sort !== 'featured') && ' •'}
              </button>
            </div>
          </div>
          <div className="categories" role="group" aria-label="Categories" ref={catBar}>
            {['', ...groups].map((name, i) => {
              const Symbol = i ? icons[i - 1] : LayoutGrid
              return (
                <button
                  key={name}
                  aria-pressed={name === group}
                  onClick={(e) => {
                    if (name !== group) beforeFilter()
                    setGroup(name)
                    setLimit(12)
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                  }}
                >
                  <Symbol size={17} />
                  {i ? labels[i - 1] : 'All'}
                </button>
              )
            })}
          </div>
          {(query || savedOnly || filters.only || filters.sort !== 'featured') && (
            <div className="summary">
              {query && (
                <button onClick={() => setQuery('')}>
                  “{query}” <X size={15} />
                </button>
              )}
              {filters.only && <span>Available only</span>}
              {savedOnly && <span>Saved on this device</span>}
              <button onClick={() => reset()}>Clear all</button>
            </div>
          )}
          <div className="grid">
            {matches.slice(0, limit).map((id) => {
              const n = count(id)
              return (
                <article className="tile" key={id}>
                  <div className="stage">
                    <Photo id={id} />
                    <span className={'status ' + (!n ? 'busy' : '')}>
                      <i />
                      {n ? 'Available' : 'Unavailable'}
                    </span>
                    {fave(id)}
                  </div>
                  <div className="tileText">
                    <p>
                      {shortCategory(id)}
                      {gear[id].daily && ' · Full day'}
                    </p>
                    <h3>
                      <button onClick={(e) => open(id, e.currentTarget)}>
                        {gear[id].name}
                        <ArrowUpRight size={18} />
                      </button>
                    </h3>
                    <span>
                      {n} of {tags(id).length} available
                    </span>
                  </div>
                </article>
              )
            })}
          </div>
          {matches.length > limit && (
            <button
              className="secondary more"
              onClick={() => {
                beforeFilter()
                setLimit(limit + 12)
              }}
            >
              Show more equipment <ChevronDown size={17} />
            </button>
          )}
          {!matches.length && (
            <div className="empty">
              <h3>
                {savedOnly && !saved.length ? 'Your saved list is empty' : 'No matching equipment'}
              </h3>
              <p>
                {savedOnly && !saved.length
                  ? 'Use the heart on any item to keep it here on this device.'
                  : 'Try a shorter search, another time or a different category.'}
              </p>
              <button className="primary" onClick={() => reset()}>
                Show all equipment
              </button>
            </div>
          )}
        </section>
      </main>
      <footer>
        <div className="wrap">
          <strong>ShareKit</strong>
          <span>Northfield Community Makerspace · Demo catalogue · Sample availability</span>
          <button onClick={() => setPanel('help')}>
            How it works <ArrowUpRight size={15} />
          </button>
        </div>
      </footer>
      {panel && (
        <Panel
          key={panel}
          name={panelNames[panel]}
          trigger={panel === 'details' ? origin : null}
          close={() => setPanel(panel === 'time' ? timeOrigin : null)}
        >
          {panel === 'menu' && (
            <div className="menu">
              <h2>ShareKit</h2>
              {nav}
            </div>
          )}
          {panel === 'filters' && (
            <FilterPanel
              value={filters}
              onChange={(f) => {
                beforeFilter()
                setFilters(f)
                setLimit(12)
                setPanel(null)
              }}
            />
          )}
          {panel === 'time' && (
            <TimePicker
              days={days}
              value={slot}
              daily={timeOrigin === 'details' && selected.daily}
              onChange={dateChange}
            />
          )}
          {panel === 'ai' && (
            <Adviser
              days={days}
              history={conversation}
              update={setConversation}
              slot={slot}
              stamp={stamp}
              open={(id) => open(id, null)}
              setTime={setSlot}
            />
          )}
          {panel === 'details' && (
            <>
              {back && (
                <button className="link" onClick={() => setPanel(back)}>
                  <ArrowLeft size={17} /> Suggestions
                </button>
              )}
              <div className="showpiece">
                <Photo id={item} />
              </div>
              <div className="eyeline">
                {shortCategory(item)} · {selected.daily ? 'Full day' : 'Hourly'}
                {selected.onsite && ' · On site only'}
              </div>
              <h2>{selected.name}</h2>
              <p>
                {selected.description} {selected.contents}
              </p>
              <div className="pickup">
                <MapPin size={17} aria-hidden="true" />
                <span>
                  {selected.area} · {selected.storage}
                </span>
              </div>
              {selected.training && <p className="training">{selected.training}</p>}
              <button
                className="secondary full"
                onClick={() => {
                  setOrigin(null)
                  returnTo('details')
                  setPanel('time')
                }}
              >
                <CalendarDays size={18} />
                <span key={detailStamp} className="timeStamp">
                  {detailStamp}
                </span>
                <ChevronDown size={16} />
              </button>
              <div className="stock">
                {shownUnits.map((code) => (
                  <div key={code}>
                    <strong>{code}</strong>
                    <span className={'status ' + (!free(code, slot, days) ? 'busy' : '')}>
                      <i />
                      {unitStatus(code, slot, days)}
                    </span>
                  </div>
                ))}
              </div>
              {opening && (
                <button
                  className="link"
                  onClick={() => setSlot(selected.daily ? { ...slot, day: opening.day } : opening)}
                >
                  Next opening — {days[opening.day].label}, {hour(opening.start)} –{' '}
                  {hour(opening.end)}
                  <ArrowRight size={16} />
                </button>
              )}
              <p className="note">
                Sample times only. Saving an item does not reserve it. Check any fees at the desk.
              </p>
              <div className="row">
                {fave(item, true)}
                <button className="primary" data-dismiss>
                  Back to catalogue
                </button>
              </div>
            </>
          )}
          {(panel === 'hours' || panel === 'help') && (
            <>
              <div className="eyeline">
                <MapPin size={17} /> Northfield Workshop
              </div>
              <h2>{panel === 'hours' ? 'Workshop info' : 'How it works'}</h2>
              {panel === 'help' && (
                <>
                  <h3>1. Find your equipment</h3>
                  <p>
                    Browse 120 shared items, search by name or tag, or ask the assistant what fits
                    your project.
                  </p>
                  <h3>2. Check a time</h3>
                  <p>
                    Choose a date and time. Available means the equipment is free for that whole
                    window. Each unit has its own tag.
                  </p>
                  <h3>3. Collect at the desk</h3>
                  <p>
                    Only active members can borrow. Staff check identity and training before
                    releasing equipment.
                  </p>
                </>
              )}
              <div className="info">
                <Clock3 size={20} /> <strong>Monday to Saturday</strong>
                <span>9 am – 6 pm Eastern</span>
                <span>Closed Sundays</span>
              </div>
              <p>
                Northfield Community Makerspace is a fictional nonprofit workshop for 180 members,
                with six part-time staff and volunteers. Members can have up to three active
                bookings and plan up to 14 days ahead. Reservations are off during this preview.
              </p>
              <button
                className="primary full"
                onClick={() => {
                  setPanel(null)
                  jump()
                }}
              >
                Browse equipment <ArrowRight size={17} />
              </button>
            </>
          )}
        </Panel>
      )}
    </>
  )
}
