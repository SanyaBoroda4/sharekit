import Image from 'next/image'
import { useEffect, useState } from 'react'
import { ArrowUpRight, Check, History, Heart, Layers, Clock3 } from 'lucide-react'
import { gear, keys, hour, type Code, type Slot, type Day } from '../lib/catalogue'
import { companions, kitFor, timeChoices } from '../lib/kit'

const recentKey = 'sharekit.recent.v1'
export function useRecent() {
  const [recent, setRecent] = useState<Code[]>([])
  useEffect(() => {
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(recentKey) ?? '[]')
      if (Array.isArray(ids)) {
        const safe = [...new Set(ids.filter((x): x is Code => keys.includes(x)))].slice(0, 6)
        queueMicrotask(() => setRecent(safe))
      }
    } catch {}
  }, [])
  function remember(id?: Code) {
    const next = id ? [id, ...recent.filter((code) => id !== code)].slice(0, 6) : []
    setRecent(next)
    try {
      if (next.length) localStorage.setItem(recentKey, JSON.stringify(next))
      else localStorage.removeItem(recentKey)
    } catch {}
  }
  return { recent, remember }
}

function Thumb({ id }: { id: Code }) {
  return (
    <span className="thumb">
      <Image src={'/gear/' + id + '.webp'} width={48} height={48} alt="" unoptimized />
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
}: {
  items: Code[]
  recent: boolean
  count: (id: Code) => number
  stamp: string
  active: number
  choose: (id: Code) => void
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
          No matches. Try a tool name or tag.
        </div>
      )}
    </div>
  )
}

type Visit = { units: string[]; slot: Slot; days: Day[] }

export function Timeline({ units, days, slot, change }: Visit & { change: (s: Slot) => void }) {
  const choices = timeChoices(units, days[slot.day], slot)
  const duration = slot.end - slot.start
  const current = choices.find((c) => c.start === slot.start)
  if (!current) return null
  const summary = current.count ? current.count + ' available' : 'Unavailable'
  return (
    <div className="timeline">
      <div className="timelineTitle">
        <strong>
          <Clock3 size={15} /> Start time
        </strong>
        <span aria-live="polite">
          {duration} hr · {summary}
        </span>
      </div>
      {choices.length > 1 ? (
        <>
          <div className="timeTrack">
            <div aria-hidden="true" className="timeTicks">
              {choices.map(({ start, count }) => (
                <span key={start} className={count ? 'freeTick' : 'busyTick'} />
              ))}
            </div>
            <input
              type="range"
              aria-label="Start time"
              min={choices[0].start}
              max={choices.at(-1)!.start}
              step="1"
              value={slot.start}
              aria-valuetext={hour(slot.start) + ' to ' + hour(slot.end) + ', ' + summary}
              onChange={(e) => {
                const start = e.currentTarget.valueAsNumber
                change({ day: slot.day, start, end: start + duration })
              }}
            />
          </div>
          <div className="tickLabels" aria-hidden="true">
            {choices.map(({ start }) => (
              <span key={start} className={start === slot.start ? 'chosen' : ''}>
                {start === 12 ? '12p' : start % 12}
              </span>
            ))}
          </div>
        </>
      ) : (
        <small>Only one start fits this day. Change the date or duration above.</small>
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
}: Visit & { item: Code; saved: Code[]; save: (ids: Code[]) => void }) {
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
      <button disabled={complete} onClick={() => save(kit.map(({ id }) => id))}>
        {complete ? <Check size={16} /> : <Heart size={16} />}
        {complete ? 'Kit saved' : 'Save kit'}
      </button>
    </section>
  )
}
