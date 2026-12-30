import { useCallback, useEffect, useRef, useState } from 'react'
import type { Code } from '../lib/catalogue'

export type Sheet = 'help' | 'time' | 'filters' | 'ai' | 'menu' | 'details' | 'hours' | 'install'
export type PanelTrigger = HTMLButtonElement | HTMLInputElement | null
type Frame = {
  name: Sheet
  item?: Code
  unit?: string
  trigger: PanelTrigger
  scroll: number
}

// Leave the catalogue mounted. The browser owns Back/Forward (including Safari's
// native gesture). Only the depth goes into history, never the search or a DOM node.
export function useNavigation() {
  const [path, show] = useState<Frame[]>([])
  const stack = useRef<Frame[]>([])
  const session = useRef('')
  const depth = useRef(0)
  // history.go() completes later. Keep the UI responsive and coalesce rapid
  // dismissals to the lowest requested depth before pushing any new panels.
  const returningTo = useRef<number | null>(null)
  const afterClose = useRef<(() => void) | null>(null)
  function afterReturn(action: () => void) {
    if (returningTo.current === null) action()
    else afterClose.current = action
  }
  function push(level: number) {
    // The first interaction can happen before effects run during hydration.
    session.current ||= crypto.randomUUID?.() ?? String(performance.now())
    // Keep the router's page state even before its history wrapper is installed.
    // Otherwise Forward can reload the whole page and discard the panel stack.
    history.pushState(
      { ...history.state, sharekit: { session: session.current, depth: level } },
      '',
    )
  }
  useEffect(() => {
    function restore(event: PopStateEvent) {
      const entry = event.state?.sharekit
      const next = entry?.session === session.current ? entry.depth : 0
      if (!Number.isInteger(next) || next < 0) return
      const target = returningTo.current
      if (target !== null) {
        if (next > target) {
          history.go(target - next)
          return
        }
        returningTo.current = null
        const action = afterClose.current
        afterClose.current = null
        if (next === 0 && depth.current === 0) action?.()
        if (next === target) {
          // WebKit can reset focus to the page or its fragment target after the
          // panel has already closed. Do not steal focus from a new interaction.
          if (
            depth.current === 0 &&
            (document.activeElement === document.body || document.activeElement?.id === 'equipment')
          ) {
            stack.current[0]?.trigger?.focus({ preventScroll: true })
          }
          for (let i = next + 1; i <= depth.current; i++) push(i)
          return
        }
      }
      if (next > stack.current.length) return
      depth.current = next
      show(stack.current.slice(0, next))
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])

  function open(name: Sheet, item?: Code, trigger: PanelTrigger = null, unit?: string) {
    afterClose.current = null
    const depthBefore = depth.current
    const frames = stack.current.slice(0, depthBefore)
    const parent = frames.at(-1)
    if (parent) parent.scroll = document.querySelector('dialog .panel')?.scrollTop ?? 0
    frames.push({ name, item, trigger, unit, scroll: 0 })
    if (returningTo.current === null) push(frames.length)
    stack.current = frames
    depth.current = frames.length
    show(frames)
  }

  // Changing a unit stays in the same sheet, including after the date picker or Back.
  function chooseUnit(unit: string) {
    const index = depth.current - 1
    const frame = stack.current[index]
    if (frame?.name !== 'details') return
    stack.current[index] = { ...frame, unit }
    show(stack.current.slice(0, depth.current))
  }

  const close = useCallback((all = false) => {
    const before = depth.current
    if (!before) return
    const target = all ? 0 : before - 1
    depth.current = target
    show(stack.current.slice(0, target))
    const pending = returningTo.current
    returningTo.current = pending === null ? target : Math.min(pending, target)
    if (pending === null) history.go(target - before)
  }, [])

  return { current: path.at(-1), previous: path.at(-2), open, chooseUnit, close, afterReturn }
}
