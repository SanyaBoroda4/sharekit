import { useEffect, useId, useRef, useState } from 'react'
import { ArrowUpRight, Search, UsersRound, X } from 'lucide-react'
import { gear, type Code } from '../../lib/catalogue'
import { EquipmentPhoto } from '../equipment-photo'

type Option = { value: string; item?: Code }
type Props = {
  value: string
  update: (value: string) => void
} & (
  | { kind: 'member'; directory: (term: string) => void; revision: string }
  | { kind: 'equipment'; units: { item: Code; tag: string }[] }
)

function useMemberNames(revision: string, term: string) {
  const [answer, receive] = useState<{ revision: string; term: string; names: string[] | null }>()
  useEffect(() => {
    if (!term) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/demo', {
          method: 'POST',
          cache: 'no-store',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json', 'X-ShareKit-Revision': revision },
          body: JSON.stringify({ action: 'memberNames', term }),
        })
        if (!res.ok) throw Error('Lookup unavailable')
        const { names } = await res.json()
        if (!controller.signal.aborted) receive({ revision, term, names })
      } catch {
        if (!controller.signal.aborted) receive({ revision, term, names: null })
      }
    }, 115)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [revision, term])
  return answer?.revision === revision && answer.term === term ? answer.names : undefined
}

export function DeskLookup(props: Props) {
  const { value, update } = props
  const member = props.kind === 'member'
  const term = value.trim()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [show, toggle] = useState(false)
  const [index, highlight] = useState(-1)
  const open = show && !!term
  const popup = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    // iOS shrinks the visible area above its keyboard independently of the layout.
    const viewport = window.visualViewport
    function makeRoom() {
      if (!popup.current || !input.current || document.activeElement !== input.current) return
      const top = viewport?.offsetTop ?? 0
      const height = viewport?.height ?? window.innerHeight
      const header = document.querySelector('.staffBar')?.getBoundingClientRect().bottom ?? 0
      const safeTop = Math.max(top, header) + 10
      const fields = input.current.closest('.deskSearches')
      if (!fields) return
      const fieldTop = fields.getBoundingClientRect().top
      const controls = fields.querySelectorAll('.deskSearch')
      const first = controls[0].getBoundingClientRect()
      const second = controls[1].getBoundingClientRect()
      const stacked = second.top >= first.bottom
      const fieldHeight = stacked
        ? first.height + second.height + 8
        : Math.max(first.height, second.height)
      const heightBelow = top + height - 12 - safeTop
      const room = Math.max(72, Math.min(310, heightBelow - fieldHeight - 8))
      popup.current.style.maxHeight = room + 'px'
      const overflow = fieldTop + fieldHeight + 8 + room + 12 - (top + height)
      const shift = Math.min(Math.max(0, overflow), fieldTop - safeTop)
      if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: 'instant' })
    }
    makeRoom()
    viewport?.addEventListener('resize', makeRoom)
    return () => viewport?.removeEventListener('resize', makeRoom)
  }, [open])
  const names = useMemberNames(member ? props.revision : '', member && open ? term : '')
  const options: Option[] = member
    ? (names ?? []).map((value) => ({ value }))
    : props.units.slice(0, 6).map(({ tag, item }) => ({ value: tag, item }))
  const selected = open ? options[index] : undefined
  function close() {
    toggle(false)
    highlight(-1)
  }
  function choose(option: Option) {
    update(option.value)
    close()
    input.current?.blur()
  }
  return (
    <div className="deskLookup">
      <div className="deskSearch staffSearch">
        {member ? <UsersRound size={20} aria-hidden /> : <Search size={19} aria-hidden />}
        <input
          ref={input}
          role="combobox"
          type="text"
          inputMode="search"
          enterKeyHint="search"
          aria-controls={id}
          aria-expanded={open}
          aria-autocomplete="list"
          aria-activedescendant={selected ? id + '-' + index : undefined}
          aria-label={member ? 'Find member by name' : 'Find by asset tag or equipment name'}
          placeholder={member ? 'Member first or last name' : 'Equipment name or tag'}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={80}
          value={value}
          onFocus={() => toggle(true)}
          onClick={() => toggle(true)}
          onBlur={close}
          onChange={(e) => {
            update(e.target.value)
            highlight(-1)
            toggle(true)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Escape' && open) {
              e.preventDefault()
              close()
            }
            if (e.key === 'Enter') {
              e.preventDefault()
              if (selected) choose(selected)
              else if (member) props.directory(term)
              else {
                close()
                input.current?.blur()
              }
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              toggle(true)
              if (!options.length) return
              const next =
                e.key === 'ArrowDown'
                  ? (index + 1) % options.length
                  : index <= 0
                    ? options.length - 1
                    : index - 1
              highlight(next)
              document.getElementById(id + '-' + next)?.scrollIntoView({ block: 'nearest' })
            }
          }}
        />
        {value && (
          <button
            type="button"
            aria-label={member ? 'Clear member search' : 'Clear equipment search'}
            onClick={() => {
              update('')
              close()
              input.current?.focus()
            }}
          >
            <X size={18} />
          </button>
        )}
        {member && (
          <button
            type="button"
            className="lookupDirectory"
            onClick={() => props.directory(term)}
            aria-label="Search member directory"
            title="Search member directory"
          >
            <ArrowUpRight size={19} />
          </button>
        )}
      </div>
      <div ref={popup} hidden={!open} className="deskPopup">
        <div
          id={id}
          role="listbox"
          aria-label={member ? 'Member suggestions' : 'Equipment suggestions'}
        >
          {open &&
            options.map((o, i) => (
              <div
                role="option"
                key={o.value}
                id={id + '-' + i}
                aria-selected={index === i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
              >
                {o.item ? (
                  <span className="staffPhoto">
                    <EquipmentPhoto id={o.item} small />
                  </span>
                ) : (
                  <UsersRound size={19} aria-hidden />
                )}
                <span>
                  {o.item ? (
                    <>
                      <b>{o.value}</b>
                      <small>{gear[o.item].name}</small>
                    </>
                  ) : (
                    <b>{o.value}</b>
                  )}
                </span>
              </div>
            ))}
        </div>
        {open && !options.length && (
          <p role="status">
            {!member
              ? 'No matching equipment'
              : names === undefined
                ? 'Finding members…'
                : names === null
                  ? 'Unable to check names. Open Members to try again.'
                  : 'No matching members'}
          </p>
        )}
      </div>
    </div>
  )
}
