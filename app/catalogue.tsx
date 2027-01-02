'use client'

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import Image from 'next/image'
import { EquipmentPhoto } from './equipment-photo'
import Link from 'next/link'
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
  RefreshCw,
  Heart,
  SquarePlus,
} from 'lucide-react'
import {
  assetTag,
  gear,
  groups,
  labels,
  type Code,
  type Slot,
  type Day,
  shortCategory,
  findGear,
  free,
  hour,
  matchCodes,
  slotOptions,
  unitStatus,
} from '../lib/catalogue'
import Adviser from './adviser'
import { Pending } from './pending'
import { useRouter } from 'next/navigation'
import { SwitchAccount } from './demo/switch-account'
import { captureTiles, panelMotion, pulse } from './motion'
import { nextOpening } from '../lib/window'
import { useNavigation, type PanelTrigger, type Sheet } from './navigation'
import { panelGestures, resultsGestures } from './gesture'
import { Matches, Recent, Timeline, Bundle } from './discovery'
import { useSaved, useRecent } from './lists'
import { onDate, useWorkshop, useAvailability } from './workshop'
import { useInstallation, Install } from './install'

const icons = [Drill, Camera, Box, Scissors, AudioLines, Laptop, Hammer, Truck]
type Filters = { only: boolean; sort: 'featured' | 'az' | 'available' }
const defaults: Filters = { only: false, sort: 'featured' }
type Listing = {
  query: string
  group: string
  filters: Filters
  limit: number
  top: number
  left: number
}

function Panel({
  name,
  trigger,
  scroll,
  draggable,
  close,
  children,
}: {
  name: string
  trigger: PanelTrigger
  close: (all?: boolean) => void
  scroll: number
  draggable: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedBackdrop = useRef(false)
  const motion = useRef<ReturnType<typeof panelMotion> | null>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const prior = trigger ?? (document.activeElement as HTMLElement)
    dialog.showModal()
    dialog.querySelector<HTMLElement>('.panel')!.scrollTop = scroll
    const transition = panelMotion(dialog, trigger instanceof HTMLButtonElement ? trigger : null)
    const cleanup = panelGestures(dialog, close, transition.stop)
    motion.current = transition
    return () => {
      cleanup()
      transition.stop()
      dialog.close()
      prior?.focus({ preventScroll: true })
    }
  }, [trigger, scroll, close])
  function dismiss(all = false) {
    motion.current?.dismiss(() => close(all))
  }
  return (
    <dialog
      ref={ref}
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === ref.current && pressedBackdrop.current && e.detail < 2) dismiss()
        else if ((e.target as Element).closest('[data-dismiss]')) dismiss(true)
        pressedBackdrop.current = false
      }}
    >
      <div className="shade" aria-hidden="true" />
      <section className={'panel' + (draggable ? ' detailPanel' : '')}>
        <div className="panelTop">
          {draggable && <div className="grip" aria-hidden="true" />}
          <button className="close icon" aria-label="Close panel" onClick={() => dismiss(true)}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}
function TimePicker({
  days,
  value,
  daily,
  expired,
  onChange,
}: {
  days: Day[]
  value: Slot
  daily: boolean
  expired: boolean
  onChange: (slot: Slot) => void
}) {
  const [draft, edit] = useState(() => ({ iso: days[value.day].iso, slot: value }))
  const retained = onDate(days, draft.iso, draft.slot)
  const current = retained ?? value
  const s =
    daily && days[current.day].earliest > 9 ? { ...current, day: current.day + 1 } : current
  function set(slot: Slot) {
    edit({ iso: days[slot.day].iso, slot })
  }
  return (
    <>
      <div className="eyeline">
        <CalendarDays />
        Workshop time
      </div>
      <h2>When do you need it?</h2>
      {(expired || !retained) && (
        <p role="status">The previous pickup time has passed. Check the new selection below.</p>
      )}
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
            <option key={d.iso} data-date={d.iso} value={i} disabled={daily && d.earliest > 9}>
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
  install: 'Add to Home Screen',
  time: 'Check availability',
  filters: 'Filters',
  help: 'How it works',
  ai: 'AI equipment assistant',
  menu: 'Navigation',
  details: 'Equipment details',
  hours: 'Workshop hours',
}
function UnitPicker({
  item,
  target,
  slot,
  days,
  failed,
  choose,
}: {
  item: Code
  target: string
  slot: Slot
  days: Day[]
  failed: boolean
  choose: (unit: string) => void
}) {
  const title = item === 'CAM' ? 'Choose camera' : 'Choose unit'
  const options = gear[item].codes.map((code) => ({
    code,
    status: failed ? 'Unknown' : unitStatus(code, slot, days),
  }))
  const count = options.filter(({ status }) => status === 'Available').length
  const availability = failed
    ? 'Schedule unavailable'
    : options.some(({ status }) => status === 'Checking')
      ? 'Checking…'
      : count + ' available'
  return (
    <section role="group" aria-label={title}>
      <header>
        <strong>{title}</strong>
        <span>{availability}</span>
      </header>
      <div className="unitGrid">
        {options.map(({ code, status }) => (
          <button
            key={code}
            type="button"
            aria-pressed={code === target}
            onClick={() => choose(code)}
          >
            <strong>
              {code === target && <Check size={14} aria-hidden="true" />}
              {code}
            </strong>
            <span className={status === 'Available' ? 'freeUnit' : undefined}>{status}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

export default function Catalogue({ initialDays, demo }: { initialDays: Day[]; demo: boolean }) {
  const availability = useAvailability(demo)
  const router = useRouter()
  const admin = availability.role === 'admin'
  useEffect(() => {
    if (admin) router.replace('/demo')
  }, [admin, router])
  if (demo && availability.failed && !availability.role) {
    return (
      <main className="wrap">
        <h1>Northfield Workshop</h1>
        <p role="alert">We couldn’t check your account. Check your connection and try again.</p>
        <button className="demoLink" onClick={() => window.location.reload()}>
          Try again
        </button>
      </main>
    )
  }
  if (admin || (demo && !availability.role)) {
    return (
      <main className="wrap">
        <Pending />
      </main>
    )
  }
  return <MemberCatalogue initialDays={initialDays} demo={demo} {...availability} />
}

function MemberCatalogue({
  initialDays,
  demo,
  snapshot,
  role,
  failed,
}: { initialDays: Day[]; demo: boolean } & ReturnType<typeof useAvailability>) {
  const [searchText, setQuery] = useState<string | null>(null)
  const query = searchText ?? ''
  const [group, setGroup] = useState('')
  const [filters, setFilters] = useState<Filters>(defaults)
  const { saved, save, toggle } = useSaved()
  const [savedOnly, showSaved] = useState(false)
  const { days: dates, slot, setSlot, expired } = useWorkshop(initialDays)
  const days = demo ? dates.map((day) => ({ ...day, live: snapshot })) : dates
  const loading = demo && !snapshot
  const navStack = useNavigation()
  const { current, previous, close } = navStack
  const panel = current?.name
  const item = current?.item ?? previous?.item ?? 'DRL'
  const fromAdviser = previous?.name === 'ai'
  const { recent, remember } = useRecent()
  const installation = useInstallation()
  const [suggesting, suggest] = useState(false)
  const [highlight, highlightMatch] = useState(-1)
  const [limit, setLimit] = useState(12)
  const [conversation, setConversation] = useState<import('./adviser').Turn[]>([])
  const search = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLElement>(null)
  const catBar = useRef<HTMLDivElement>(null)
  const savedButton = useRef<HTMLButtonElement>(null)
  const savedVisit = useRef<{ id: string; other: Listing } | null>(null)
  const restoring = useRef<Listing | null>(null)
  useEffect(() => resultsGestures(results.current!, savedOnly), [savedOnly])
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
  function open(id: Code, trigger: PanelTrigger, unit?: string) {
    suggest(false)
    search.current?.blur()
    remember(id)
    navStack.open('details', id, trigger, unit)
  }
  function showResults() {
    requestAnimationFrame(() => {
      results.current?.scrollIntoView({ block: 'start' })
      results.current?.focus({ preventScroll: true })
    })
  }
  function jump() {
    navStack.afterReturn(showResults)
  }
  function listing(): Listing {
    return {
      query,
      group,
      filters,
      limit,
      top: window.scrollY,
      left: catBar.current?.scrollLeft ?? 0,
    }
  }
  // Keep the two lists' filters and scroll offsets in this tab. History gets
  // only an opaque visit ID, including on panels opened on top of Saved.
  const restoreListing = useEffectEvent((event: PopStateEvent) => {
    const visit = savedVisit.current
    if (!visit) return
    const next = event.state?.sharekitSaved === visit.id
    if (next === savedOnly) return
    const view = visit.other
    visit.other = listing()
    restoring.current = view
    showSaved(next)
    setQuery(view.query)
    setGroup(view.group)
    setFilters(view.filters)
    setLimit(view.limit)
    suggest(false)
    highlightMatch(-1)
  })
  useEffect(() => {
    window.addEventListener('popstate', restoreListing)
    return () => window.removeEventListener('popstate', restoreListing)
  }, [])
  useLayoutEffect(() => {
    const view = restoring.current
    if (!view) return
    restoring.current = null
    // The browser may have clamped the offset while the shorter list was
    // still mounted. Restore after the destination cards have rendered.
    catBar.current?.scrollTo({ left: view.left })
    window.scrollTo({ top: view.top })
    if (!panel) {
      const target = savedOnly ? results.current : savedButton.current
      target?.focus({ preventScroll: true })
    }
  }, [savedOnly, panel])
  function leaveSaved() {
    if (!savedOnly) return
    savedVisit.current = null
    showSaved(false)
    // Starting a new search or resetting the catalogue replaces this list.
    // A menu can still be travelling back to it, so wait for that first.
    navStack.afterReturn(() => {
      if (history.state?.sharekitSaved && !history.state?.sharekit)
        history.replaceState({ ...history.state, sharekitSaved: null }, '')
    })
  }
  function backFromSaved() {
    const visit = savedVisit.current
    if (visit && history.state?.sharekitSaved === visit.id && !history.state?.sharekit)
      history.back()
  }
  function toggleSaved() {
    if (savedOnly) return navStack.afterReturn(backFromSaved)
    navStack.afterReturn(() => {
      const id = crypto.randomUUID?.() ?? String(performance.now())
      savedVisit.current = { id, other: listing() }
      // A reload can leave a previous session's panel marker in history.
      history.pushState(
        { ...history.state, sharekit: null, sharekitSaved: id, sharekitResults: false },
        '',
      )
      showSaved(true)
      clearListing()
      showResults()
    })
  }
  function clearListing() {
    setQuery('')
    setGroup('')
    setFilters(defaults)
    setLimit(12)
    suggest(false)
    catBar.current?.scrollTo({ left: 0 })
  }
  function reset() {
    close(true)
    leaveSaved()
    clearListing()
  }
  function dateChange(s: Slot) {
    setSlot(s)
    close()
  }
  const tags = (id: Code) => matchCodes(id, query)
  const units = fromAdviser ? matchCodes(item, conversation.at(-1)?.question ?? '') : tags(item)
  const chosenUnit = current?.unit ?? previous?.unit
  const shownUnits = chosenUnit
    ? gear[item].codes.filter((tag) => tag === chosenUnit)
    : units.length
      ? units
      : gear[item].codes
  const target = shownUnits.find((code) => free(code, slot, days)) ?? shownUnits[0]
  const canChoose = demo && gear[item].codes.length > 1
  // The timeline, suggestions and booking link must all describe the same physical unit.
  const visitUnits = canChoose && target ? [target] : shownUnits
  const opening = panel === 'details' ? nextOpening(visitUnits, days, slot) : null
  const count = (id: Code) => tags(id).filter((u) => free(u, slot, days)).length
  const found = findGear(query)
  const showUnits = Boolean(query.trim() || group)
  const matches = found.filter(
    (id) =>
      (!savedOnly || saved.includes(id)) &&
      (!group || gear[id].category === group) &&
      (!filters.only || loading || count(id) > 0),
  )
  const tag = assetTag(query)
  const hiddenTag =
    Boolean(tag) && !matches.length && found.length === 1 && tags(found[0]).length > 0
  const recovery = hiddenTag ? (
    <>
      {tag} is hidden by {group || 'the availability filter'}.
      <button
        type="button"
        className="link"
        onClick={() => {
          setGroup('')
          setFilters(defaults)
          leaveSaved()
          suggest(false)
          search.current?.blur()
          catBar.current?.scrollTo({ left: 0 })
          showResults()
        }}
      >
        Show {tag} and clear filters
      </button>
    </>
  ) : undefined
  if (filters.sort === 'az') matches.sort((a, b) => gear[a].name.localeCompare(gear[b].name))
  if (filters.sort === 'available') matches.sort((a, b) => count(b) - count(a))
  const showRecent = !query.trim()
  const quick = (showRecent ? recent : matches).slice(0, 3)
  const showMatches = suggesting && (!showRecent || quick.length > 0) && !panel
  const stamp = days[slot.day].label + ' · ' + hour(slot.start) + ' – ' + hour(slot.end)
  const selected = gear[item]
  const destination =
    '/demo?' +
    new URLSearchParams({
      unit: target,
      date: days[slot.day].iso,
      from: String(selected.daily ? 9 : slot.start),
      until: String(selected.daily ? 18 : slot.end),
    })
  const action = free(target, slot, days) ? 'Book' : 'Check'
  const stockFirst = canChoose || shownUnits.length === 1
  const stockClass = canChoose ? 'stock unitPicker' : stockFirst ? 'stock singleUnit' : 'stock'
  const description = (
    <p>
      {selected.description} {selected.contents}
    </p>
  )
  const stock = panel === 'details' && (
    <div className={stockClass}>
      {canChoose ? (
        <UnitPicker
          item={item}
          target={target}
          slot={slot}
          days={days}
          failed={failed}
          choose={navStack.chooseUnit}
        />
      ) : (
        shownUnits.map((code) => {
          const status = failed ? 'Unknown' : unitStatus(code, slot, days)
          return (
            <div key={code}>
              <strong>{code}</strong>
              <span className={'status' + (status === 'Available' ? '' : ' busy')}>
                <i />
                {status}
              </span>
            </div>
          )
        })
      )}
      {opening && (
        <button
          className="link"
          onClick={() => setSlot(selected.daily ? { ...slot, day: opening.day } : opening)}
        >
          <span>
            <small>Next opening</small>
            <u>
              {days[opening.day].label}, {hour(opening.start)} – {hour(opening.end)}
            </u>
          </span>
          <ArrowRight size={16} />
        </button>
      )}
    </div>
  )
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
      <button onClick={() => navStack.open('help')}>How it works</button>
      <button onClick={() => navStack.open('hours')}>Workshop info</button>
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
      <a
        className="skip"
        href="#equipment"
        onClick={(e) => {
          e.preventDefault()
          showResults()
        }}
      >
        Skip to equipment
      </a>
      <header>
        <div className="wrap header">
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault()
              reset()
              window.scrollTo({ top: 0 })
            }}
            aria-label="ShareKit home"
            className="brand"
          >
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
            {role === 'member' ? (
              <Link href="/demo?bookings=1" className="bookingsLink" prefetch={false}>
                <CalendarDays size={17} /> My bookings
              </Link>
            ) : (
              demo && (
                <Link href="/demo" className="demoLink" prefetch={false}>
                  Try demo
                </Link>
              )
            )}
            <button
              ref={savedButton}
              className="saveNav"
              aria-label={'Saved equipment, ' + saved.length}
              aria-pressed={savedOnly}
              onClick={toggleSaved}
            >
              <Heart size={20} fill={savedOnly ? 'currentColor' : 'none'} />
              <span>Saved</span>
              {saved.length > 0 && <b>{saved.length}</b>}
            </button>
            <button
              className="aiButton"
              aria-label="Ask AI"
              onClick={(e) => navStack.open('ai', undefined, e.currentTarget)}
            >
              <Sparkles size={18} />
              <span>Ask AI</span>
            </button>
            <button
              className={'icon mobile' + (role === 'member' ? ' memberMenu' : '')}
              aria-label="Menu"
              onClick={(e) => navStack.open('menu', undefined, e.currentTarget)}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="wrap banner">
            <div className="intro">
              <div className="workshopRow">
                <button className="place" onClick={() => navStack.open('hours')}>
                  <MapPin size={16} /> Northfield Workshop
                </button>
                {!installation.standalone && (
                  <button
                    className="installHelp"
                    aria-label="Install ShareKit · Add to Home Screen"
                    onClick={() => navStack.open('install')}
                  >
                    <SquarePlus size={16} /> Install
                  </button>
                )}
              </div>
              <h1>
                What will you
                <br />
                make today<span>?</span>
              </h1>
              <form
                role="search"
                onSubmit={(e) => {
                  e.preventDefault()
                  suggest(false)
                  // Let the phone dismiss its keyboard before scrolling to the results.
                  search.current?.blur()
                  // Back returns to the field, without recording any typed text in the URL.
                  if (!savedOnly && !history.state?.sharekitResults)
                    history.pushState({ sharekitResults: true }, '')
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
                  aria-autocomplete="list"
                  aria-controls={showMatches ? 'quick-matches' : undefined}
                  aria-activedescendant={
                    showMatches && quick[highlight] ? 'match-' + quick[highlight] : undefined
                  }
                  placeholder="Search tools, equipment or asset ID"
                  value={query}
                  onFocus={() => {
                    highlightMatch(-1)
                    suggest(true)
                  }}
                  onBlur={() => suggest(false)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return
                    if (e.key === 'Escape' && showMatches) {
                      e.preventDefault()
                      suggest(false)
                      highlightMatch(-1)
                    }
                    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && quick.length) {
                      e.preventDefault()
                      suggest(true)
                      const next =
                        e.key === 'ArrowDown'
                          ? highlight + 1
                          : highlight < 0
                            ? quick.length - 1
                            : highlight - 1
                      highlightMatch((next + quick.length) % quick.length)
                    }
                    if (e.key === 'Enter' && showMatches && quick[highlight]) {
                      e.preventDefault()
                      open(quick[highlight], e.currentTarget)
                    }
                  }}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    suggest(true)
                    highlightMatch(-1)
                    setLimit(12)
                    leaveSaved()
                  }}
                />
                {query && (
                  <button
                    type="button"
                    className="icon"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery('')
                      suggest(false)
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
              {showMatches && (
                <Matches
                  items={quick}
                  recent={showRecent}
                  count={count}
                  stamp={stamp}
                  active={highlight}
                  choose={(id) => open(id, null)}
                  recovery={recovery}
                />
              )}
              <div className="hint">
                Not sure what you need?{' '}
                <button onClick={(e) => navStack.open('ai', undefined, e.currentTarget)}>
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
              {(['DRL', 'SEW', 'CAM'] as Code[])
                .filter((k) => gear[k].codes.length)
                .map((k) => (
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
          className={savedOnly ? 'wrap listing savedListing' : 'wrap listing'}
          ref={results}
          tabIndex={-1}
          id="equipment"
          aria-label="Equipment catalogue"
        >
          <div className="toolbar">
            <div className="resultTitle">
              {savedOnly && (
                <button
                  className="savedBack icon"
                  aria-label="Back"
                  onClick={() => navStack.afterReturn(backFromSaved)}
                >
                  <ArrowLeft size={20} />
                </button>
              )}
              <h2>{title}</h2>
              <span aria-live="polite">
                {matches.length}
                <span className="sr"> equipment types</span>
              </span>
            </div>
            <div className="controls">
              <button className="secondary" onClick={() => navStack.open('time')}>
                <CalendarDays size={17} />
                {stamp}
                <ChevronDown size={15} />
              </button>
              <button
                className={
                  'secondary ' + (filters.only || filters.sort !== 'featured' ? 'filtered' : '')
                }
                onClick={() => navStack.open('filters')}
              >
                <SlidersHorizontal size={17} />
                Filters{(filters.only || filters.sort !== 'featured') && ' •'}
              </button>
            </div>
          </div>
          {expired && <p role="status">Your pickup time has passed. Check the new time above.</p>}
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
                  <span>“{query}”</span> <X size={15} />
                </button>
              )}
              {filters.only && <span>Available only</span>}
              {savedOnly && <span>Saved on this device</span>}
              <button onClick={() => reset()}>Clear all</button>
            </div>
          )}
          <div className={showUnits ? 'grid unitResults' : 'grid'}>
            {matches.slice(0, limit).map((id) => {
              const n = count(id)
              const codes = tags(id)
              const product = gear[id]
              return (
                <article className="tile" key={id}>
                  <div className="stage">
                    <EquipmentPhoto id={id} />
                    {!showUnits && (
                      <span className={'status ' + (!n ? 'busy' : '')}>
                        <i />
                        {loading
                          ? failed
                            ? 'Offline'
                            : 'Checking'
                          : n
                            ? 'Available'
                            : 'Unavailable'}
                      </span>
                    )}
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
                    <span className={showUnits ? 'status' + (!n ? ' busy' : '') : undefined}>
                      {showUnits && <i />}
                      {loading
                        ? failed
                          ? 'Schedule unavailable'
                          : 'Checking times…'
                        : n + ' of ' + codes.length + ' available'}
                    </span>
                  </div>
                  {showUnits && (
                    <div className="unitInfo">
                      <p>{product.description}</p>
                      <div className="unitLocation">
                        <MapPin aria-hidden="true" size={15} /> {product.area} · {product.storage}
                      </div>
                      <div
                        className="unitChoices"
                        role="group"
                        aria-label={product.name + ' by tag'}
                      >
                        {codes.map((code) => {
                          const status = failed ? 'Unknown' : unitStatus(code, slot, days)
                          const available = status === 'Available'
                          if (filters.only && !loading && !available) return null
                          const Icon = available ? Check : Clock3
                          return (
                            <button
                              key={code}
                              title={status}
                              aria-label={'View ' + code + ', ' + status}
                              className={available ? 'readyUnit' : 'waitingUnit'}
                              onClick={(e) => open(id, e.currentTarget, code)}
                            >
                              <Icon size={14} aria-hidden="true" />
                              {code}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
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
                {savedOnly && !saved.length
                  ? 'Your saved list is empty'
                  : 'No matching equipment'}
              </h3>
              <p>
                {recovery ??
                  (savedOnly && !saved.length
                    ? 'Use the heart on any item to keep it here on this device.'
                    : 'Try a shorter search, another time or a different category.')}
              </p>
              <button className="primary" onClick={() => reset()}>
                Show all equipment
              </button>
            </div>
          )}
        </section>
        <Recent items={recent} clear={() => remember()} open={open} />
      </main>
      <footer>
        <div className="wrap">
          <strong>ShareKit</strong>
          <span>
            Northfield Community Makerspace ·{' '}
            {demo ? 'Fictional workshop schedule' : 'Demo catalogue · Sample availability'}
          </span>
          {!installation.standalone && (
            <button onClick={() => navStack.open('install')}>
              <SquarePlus size={16} /> Add to Home Screen
            </button>
          )}
          <button onClick={() => navStack.open('help')}>
            How it works <ArrowUpRight size={15} />
          </button>
        </div>
      </footer>
      {panel && current && (
        <Panel
          key={panel}
          name={panelNames[panel]}
          trigger={current.trigger}
          scroll={current.scroll}
          draggable={panel === 'details'}
          close={close}
        >
          {panel === 'install' && <Install prompt={installation.prompt} />}
          {panel === 'menu' && (
            <div className="menu">
              <h2>ShareKit</h2>
              {demo && role === 'member' && <SwitchAccount />}
              {demo && (
                <Link href="/demo" className="demoLink" prefetch={false}>
                  {role === 'member' ? 'My equipment' : 'Try demo · Choose account'}
                  <ArrowUpRight size={17} />
                </Link>
              )}
              {nav}
              {demo && (
                <Link href="/demo?reset=1" className="demoLink" prefetch={false}>
                  <RefreshCw size={17} /> Reset demo
                </Link>
              )}
              {!installation.standalone && (
                <button onClick={() => navStack.open('install')}>
                  <SquarePlus size={17} /> Add to Home Screen
                </button>
              )}
            </div>
          )}
          {panel === 'filters' && (
            <FilterPanel
              value={filters}
              onChange={(f) => {
                beforeFilter()
                setFilters(f)
                setLimit(12)
                close()
              }}
            />
          )}
          {panel === 'time' && (
            <TimePicker
              days={days}
              value={slot}
              daily={previous?.name === 'details' && selected.daily}
              expired={expired}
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
              {fromAdviser && (
                <button className="link" onClick={() => close()}>
                  <ArrowLeft size={17} /> Suggestions
                </button>
              )}
              <div className="showpiece">
                <EquipmentPhoto id={item} />
              </div>
              <div className="eyeline">
                {shortCategory(item)} · {selected.daily ? 'Full day' : 'Hourly'}
                {selected.onsite && ' · On site only'}
              </div>
              <h2>{selected.name}</h2>
              {expired && (
                <p role="status">Your pickup time has passed. Check the new time below.</p>
              )}
              {!canChoose && description}
              <div className="pickup">
                <MapPin size={17} aria-hidden="true" />
                <span>
                  {selected.area} · {selected.storage}
                </span>
              </div>
              {selected.training && <p className="training">{selected.training}</p>}
              {stockFirst && stock}
              <button className="secondary full" onClick={() => navStack.open('time')}>
                <CalendarDays size={18} />
                <span key={detailStamp} className="timeStamp">
                  {detailStamp}
                </span>
                <ChevronDown size={16} />
              </button>
              {loading && (
                <p role="status">
                  {failed
                    ? 'Could not check availability. Reconnecting…'
                    : 'Checking the workshop schedule…'}
                </p>
              )}
              {!selected.daily && !loading && (
                <Timeline
                  units={visitUnits}
                  days={days}
                  slot={slot}
                  change={setSlot}
                  selectedUnit={canChoose ? target : undefined}
                />
              )}
              {demo && target && (
                <div className="bookingAction">
                  <Link prefetch={false} href={destination} className="primary full">
                    <CalendarDays size={18} /> {action} {target} <ArrowRight size={18} />
                  </Link>
                  <p>
                    {failed
                      ? 'Schedule unavailable. Check again before booking.'
                      : 'Review your time before confirming. No equipment is held yet.'}
                  </p>
                </div>
              )}
              {canChoose && description}
              <Bundle
                key={[item, days[slot.day].iso, slot.start, slot.end, ...visitUnits].join('/')}
                item={item}
                units={visitUnits}
                days={days}
                slot={slot}
                saved={saved}
                save={save}
              />
              {!stockFirst && stock}
              <p className="note">
                {demo ? 'Fictional bookings only. ' : 'Sample times only. '}Saving an item does
                not reserve it. Check any fees at the desk.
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
                bookings and plan up to 14 days ahead.{' '}
                {demo
                  ? 'Choose a unit to try a fictional booking.'
                  : 'Reservations are off during this preview.'}
              </p>
              <button
                className="primary full"
                onClick={() => {
                  close(true)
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
