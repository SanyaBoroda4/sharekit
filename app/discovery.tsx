import { EquipmentPhoto } from './equipment-photo'
import { useRef, useState, type PointerEvent } from 'react'
import { ArrowUpRight, Check, History, Heart, Layers, Clock3, ChevronDown } from 'lucide-react'
import { gear, hour, type Code, type Slot, type Day } from '../lib/catalogue'
import { companions, kitFor, timeChoices } from '../lib/kit'

function Thumb({ id }: { id: Code }) {
  return (
    <span className="thumb">
      <EquipmentPhoto id={id} small />
    </span>
  )
}

export function Recent({
  items,
  clear,
  open,
}: {
  items: Code[]
  clear: () => void
  open: (id: Code, trigger: HTMLButtonElement) => void
}) {
  if (!items.length) return null
  return (
    <section className="wrap recent" aria-label="Recently viewed">
      <div>
        <h2>
          <History size={18} /> Recently viewed
        </h2>
        <button onClick={clear}>Clear history</button>
      </div>
      <div className="recentList">
        {items.map((id) => (
          <button
            key={id}
            onClick={(e) => open(id, e.currentTarget)}
            aria-label={'Reopen ' + gear[id].name}
          >
            <Thumb id={id} />
            {gear[id].name}
          </button>
        ))}
      </div>
    </section>
  )
}

export function Matches({
  items,
  recent,
  count,
  stamp,
  active,
  choose,
  recovery,
}: {
  items: Code[]
  recent: boolean
  count: (id: Code) => number
  stamp: string
  active: number
  choose: (id: Code) => void
  recovery?: React.ReactNode
}) {
  return (
    <div className="matches" onMouseDown={(e) => e.preventDefault()}>
      <div className="matchesTitle">
        {recent ? 'Recently viewed' : 'Quick look'} <span>{stamp}</span>
      </div>
      <div
        role="listbox"
        id="quick-matches"
        aria-label={recent ? 'Recently viewed' : 'Suggested equipment'}
      >
        {items.map((id, i) => {
          const available = count(id)
          return (
            <div
              key={id}
              id={'match-' + id}
              role="option"
              aria-selected={active === i}
              onClick={() => choose(id)}
            >
              <Thumb id={id} />
              <div>
                <strong>{gear[id].name}</strong>
                <span className={available ? 'yes' : 'no'}>
                  {available ? available + ' available' : 'Unavailable'}
                  {gear[id].daily && ' · Full day'}
                </span>
              </div>
              <ArrowUpRight size={18} />
            </div>
          )
        })}
      </div>
      {!items.length && (
        <div className="noMatch" role="status">
          {recovery ?? 'No matches. Try a tool name or tag.'}
        </div>
      )}
    </div>
  )
}

type Visit = { units: string[]; slot: Slot; days: Day[] }

export function Timeline({
  units,
  days,
  slot,
  change,
  selectedUnit,
}: Visit & { change: (s: Slot) => void; selectedUnit?: string }) {
  const drag = useRef<'start' | 'end' | null>(null)
  const day = days[slot.day]
  const duration = slot.end - slot.start
  const current = timeChoices(units, day, slot).find((c) => c.start === slot.start)
  if (!current) return null
  const summary = selectedUnit
    ? selectedUnit + (current.count ? ' · Free' : ' · Unavailable')
    : current.count
      ? current.count + ' available'
      : 'Unavailable'
  // The green bands describe individual hours. Only the full visit determines the count.
  const hours = timeChoices(units, day, { ...slot, end: slot.start + 1 })
  const boundaries = [...hours.map((c) => c.start), 18]
  const width = (length: number) => (length * 100) / hours.length + '%'
  const position = (value: number) => width(value - day.earliest)
  const controls = [
    { key: 'start', label: 'From', name: 'Start time', min: day.earliest, max: 17 },
    { key: 'end', label: 'Until', name: 'End time', min: slot.start + 1, max: 18 },
  ] as const
  function adjust(key: 'start' | 'end', value: number) {
    if (key === 'start') change({ ...slot, start: value, end: Math.max(slot.end, value + 1) })
    else change({ ...slot, end: value })
  }
  function pointerHour(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return day.earliest + ((e.clientX - rect.left) * hours.length) / rect.width
  }
  function slide(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || !drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const { key, min, max } = controls[drag.current === 'start' ? 0 : 1]
    const value = Math.min(max, Math.max(min, Math.round(pointerHour(e))))
    if (slot[key] !== value) adjust(key, value)
  }
  return (
    <div className="timeline">
      <div className="timelineTitle">
        <strong>
          <Clock3 size={15} /> {duration} {duration === 1 ? 'hour' : 'hours'}
        </strong>
        <span aria-live="polite">{summary}</span>
      </div>
      {hours.length > 1 ? (
        <>
          <div className="timeFields">
            {controls.map(({ key, label, min, max }) => (
              <label key={key}>
                {label}
                <select value={slot[key]} onChange={(e) => adjust(key, Number(e.target.value))}>
                  {boundaries
                    .filter((h) => h >= min && h <= max)
                    .map((h) => (
                      <option key={h} value={h}>
                        {hour(h)}
                      </option>
                    ))}
                </select>
                <ChevronDown aria-hidden="true" size={15} />
              </label>
            ))}
          </div>
          <div
            className="timeTrack"
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return
              drag.current = pointerHour(e) <= (slot.start + slot.end) / 2 ? 'start' : 'end'
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={slide}
            onPointerUp={slide}
            onLostPointerCapture={() => {
              drag.current = null
            }}
          >
            <div aria-hidden="true" className="timeTicks">
              {hours.map(({ start, count }) => (
                <span key={start} className={count ? 'freeTick' : 'busyTick'} />
              ))}
              <i style={{ left: position(slot.start), width: width(duration) }} />
            </div>
            {controls.map(({ key, name, min, max }) => (
              <input
                key={key}
                type="range"
                aria-label={name}
                style={{
                  left: 'calc(' + position(slot[key]) + ' - 12px)',
                }}
                min={min}
                max={max}
                step="1"
                value={slot[key]}
                aria-valuetext={hour(slot[key]) + ', ' + duration + ' hr, ' + summary}
                aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight"
                onChange={(e) => adjust(key, e.currentTarget.valueAsNumber)}
                onKeyDown={(e) => {
                  if (!e.shiftKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
                  e.preventDefault()
                  const step = e.key === 'ArrowLeft' ? -1 : 1
                  if (slot.start + step >= day.earliest && slot.end + step <= 18)
                    change({ ...slot, start: slot.start + step, end: slot.end + step })
                }}
              />
            ))}
          </div>
          <div className="tickLabels" aria-hidden="true">
            {boundaries.map((h) => (
              <span key={h} className={h === slot.start || h === slot.end ? 'chosen' : ''}>
                {h % 12 || 12}
              </span>
            ))}
          </div>
        </>
      ) : (
        <small>Only one hour left. Choose another date for a longer visit.</small>
      )}
    </div>
  )
}

export function Bundle({
  item,
  units,
  slot,
  days,
  saved,
  save,
}: Visit & { item: Code; saved: Code[]; save: (ids: Code[]) => Promise<boolean> }) {
  const [failed, setFailed] = useState(false)
  const kit = kitFor(item, units, slot, days)
  if (!companions[item]) return null
  if (!kit.length) return <p className="note">No complete kit is free for this time.</p>
  const complete = kit.every(({ id }) => saved.includes(id))
  return (
    <section className="kit" aria-label="Suggested kit">
      <div className="kitTitle">
        <Layers size={17} /> Available together
      </div>
      <div className="kitTime">
        With the {gear[item].name.toLowerCase()}, {hour(slot.start)} – {hour(slot.end)}
      </div>
      {kit.slice(1).map(({ id, tag }) => (
        <div className="kitPart" key={id}>
          <Thumb id={id} />
          <span>{gear[id].name}</span>
          <small>{tag}</small>
        </div>
      ))}
      <button
        aria-disabled={complete}
        onClick={async () => {
          if (!complete) setFailed(!(await save(kit.map(({ id }) => id))))
        }}
      >
        {complete ? <Check size={16} /> : <Heart size={16} />}
        {complete ? 'Kit saved' : 'Save kit'}
      </button>
      {failed && !complete && (
        <p role="alert">Couldn’t save the full kit. Check your device storage and try again.</p>
      )}
    </section>
  )
}
