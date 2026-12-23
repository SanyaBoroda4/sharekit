import { useCallback, useEffect, useRef, useState } from 'react'
import type { Code } from '../lib/catalogue'

export type Sheet = 'help' | 'time' | 'filters' | 'ai' | 'menu' | 'details' | 'hours' | 'install'
type Frame = {
  name: Sheet
  item?: Code
  trigger: HTMLButtonElement | null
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
  function push(level: number) {
    history.pushState({ sharekit: { session: session.current, depth: level } }, '')
  }
  useEffect(() => {
    session.current = crypto.randomUUID?.() ?? String(performance.now())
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

  function open(name: Sheet, item?: Code, trigger: HTMLButtonElement | null = null) {
    const depthBefore = depth.current
    const frames = stack.current.slice(0, depthBefore)
    const parent = frames.at(-1)
    if (parent) parent.scroll = document.querySelector('dialog .panel')?.scrollTop ?? 0
    frames.push({ name, item, trigger, scroll: 0 })
    if (returningTo.current === null) push(frames.length)
    stack.current = frames
    depth.current = frames.length
    show(frames)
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

  return { current: path.at(-1), previous: path.at(-2), open, close }
}
