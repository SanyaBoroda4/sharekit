import { useEffect, useState } from 'react'
import { readDemo } from './demo/read-demo'
import { defaultSlot, forDate, type Availability, type Day, type Slot } from '../lib/catalogue'

export function useAvailability(enabled: boolean) {
  const [status, update] = useState<{
    snapshot: Availability | null
    role: Availability['role'] | null
    failed: boolean
  }>({ snapshot: null, role: null, failed: false })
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
        const data: Availability = await readDemo(lookup, controller.signal)
        if (!['admin', 'member', 'choose'].includes(data.role)) throw new Error()
        if (!stopped && !controller.signal.aborted) {
          update({ snapshot: data, role: data.role, failed: false })
        }
      } catch {
        if (stopped || controller.signal.aborted) return
        // The calendar can fail independently. Verify the account before choosing a homepage.
        let role: Availability['role'] | null = null
        try {
          const view = await readDemo(async (signal) => {
            const response = await fetch('/api/demo', { cache: 'no-store', signal })
            if (!response.ok) return null
            return (await response.json()).view
          }, controller.signal)
          if (view === 'admin' || view === 'member' || view === 'choose') role = view
        } catch {
          // Neither response identifies the current user. Offer a neutral retry.
        }
        if (!stopped && !controller.signal.aborted) {
          update({ snapshot: null, role, failed: true })
        }
      } finally {
        if (!stopped && !controller.signal.aborted) timer = setTimeout(load, 15000)
      }
    }
    const changes =
      'BroadcastChannel' in window ? new BroadcastChannel('sharekit.reviewer') : null
    if (changes) changes.onmessage = load
    void load()
    document.addEventListener('visibilitychange', load)
    window.addEventListener('online', load)
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) void load()
    }
    window.addEventListener('pageshow', restored)
    return () => {
      stopped = true
      changes?.close()
      clearTimeout(timer)
      request?.abort()
      document.removeEventListener('visibilitychange', load)
      window.removeEventListener('online', load)
      window.removeEventListener('pageshow', restored)
    }
  }, [enabled])
  return status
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
