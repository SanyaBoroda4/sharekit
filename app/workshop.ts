import { useEffect, useState } from 'react'
import { readDemo } from './demo/read-demo'
import { defaultSlot, forDate, type Availability, type Day, type Slot } from '../lib/catalogue'

export function useAvailability(enabled: boolean) {
  const [snapshot, set] = useState<Availability | null>(null)
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    let request: AbortController | undefined
    async function load() {
      clearTimeout(timer)
      request?.abort()
      if (document.hidden) return
      const controller = new AbortController()
      request = controller
      const lookup = async (signal: AbortSignal) => {
        const res = await fetch('/api/demo?catalogue=1', {
          cache: 'no-store',
          signal,
        })
        if (!res.ok) throw new Error()
        return res.json()
      }
      try {
        const data = await readDemo(lookup, controller.signal)
        if (!stopped && !controller.signal.aborted) {
          set(data)
          fail(false)
        }
      } catch {
        if (!stopped && !controller.signal.aborted) {
          set(null)
          fail(true)
        }
      } finally {
        if (!stopped && !controller.signal.aborted) timer = setTimeout(load, 15000)
      }
    }
    const changes = 'BroadcastChannel' in window ? new BroadcastChannel('sharekit.reviewer') : null
    if (changes) changes.onmessage = load
    void load()
    document.addEventListener('visibilitychange', load)
    window.addEventListener('online', load)
    window.addEventListener('pageshow', load)
    return () => {
      stopped = true
      changes?.close()
      clearTimeout(timer)
      request?.abort()
      document.removeEventListener('visibilitychange', load)
      window.removeEventListener('online', load)
      window.removeEventListener('pageshow', load)
    }
  }, [enabled])
  return { snapshot, failed }
}

// Indexes move when the workshop closes. Carry an actual calendar date across
// refreshes and never leave a selection pointing into a different day.
export function onDate(days: Day[], iso: string, slot: Slot) {
  const day = days.findIndex((date) => date.iso === iso)
  if (day < 0 || slot.start < days[day].earliest) return null
  return { ...slot, day }
}

export function useWorkshop(initialDays: Day[]) {
  const [visit, update] = useState(() => ({
    days: initialDays,
    slot: defaultSlot(initialDays),
    expired: false,
  }))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function refresh() {
      clearTimeout(timer)
      const now = new Date()
      const days = forDate(now)
      update((prior) => {
        const old = prior.days[0]
        const first = days[0]
        if (
          old.iso === first.iso &&
          old.today === first.today &&
          old.earliest === first.earliest &&
          old.label === first.label &&
          prior.days.length === days.length
        )
          return prior
        const slot = onDate(days, prior.days[prior.slot.day].iso, prior.slot)
        return { days, slot: slot ?? defaultSlot(days), expired: prior.expired || !slot }
      })
      // The workshop takes starts on the hour. One tick after that instant
      // the hour just reached is no longer a valid start.
      const hour = 60 * 60 * 1000
      timer = setTimeout(refresh, ((hour - (now.getTime() % hour)) % hour) + 1)
    }
    refresh()
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  function setSlot(slot: Slot) {
    update((prior) => ({ ...prior, slot, expired: false }))
  }
  return { ...visit, setSlot }
}
