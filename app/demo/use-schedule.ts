import { useCallback, useEffect, useRef, useState } from 'react'
import { message, type Schedule, type Visit } from '../../lib/schedule'

type Command = { op: string; tag: string; [key: string]: unknown }
type Result = {
  booking?: string
  bookingError?: string
  error?: string
  affected?: number
  conflicts?: unknown[]
  version?: number
}
type Saved = (receipt: Result) => void
export type Submit = (action: Command, success: string, saved?: Saved) => Promise<boolean>

// One request key per user decision, retained if the first response is lost.
export function useSchedule(
  revision: string,
  peer: boolean,
  tag: string,
  visit: Visit | null,
  onChange: () => void,
) {
  const [snapshot, setSnapshot] = useState<{
    query: string
    data: Schedule
    tick: number
  } | null>(null)
  const [offline, setOffline] = useState(false)
  const [expired, expire] = useState(false)
  const [result, notify] = useState<{ success: boolean; text: string } | null>(null)
  const [busy, lock] = useState(false)
  const [retry, setRetry] = useState<{
    command: Command
    success: string
    onSaved?: Saved
  } | null>(null)
  const [tick, refresh] = useState(0)
  const writing = useRef(false)
  const current = useRef(0)
  const [client] = useState(() => crypto.randomUUID())
  const watching = !!visit
  const query = JSON.stringify({ op: 'view', client, tag, ...visit })
  const request = useCallback(
    async (command: Command, keepalive = false) => {
      const res = await fetch('/api/demo', {
        method: 'POST',
        cache: 'no-store',
        keepalive,
        headers: { 'content-type': 'application/json', 'x-sharekit-revision': revision },
        body: JSON.stringify({ action: 'booking', peer, request: command }),
        signal: AbortSignal.timeout(6500),
      })
      if (res.status >= 500) throw new Error('Network')
      const body = await res.json()
      if (
        res.status === 401 ||
        body.error === 'stale_session' ||
        (res.status === 403 && command.op === 'view')
      )
        expire(true)
      return body
    },
    [revision, peer],
  )

  useEffect(() => {
    if (expired || busy) return
    let closed = false
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      const sequence = ++current.current
      let delay = 1750
      try {
        const data = await request(JSON.parse(query))
        if (closed || sequence !== current.current) return
        if (data.error) throw new Error(data.error)
        // A visible reservation can start or be checked out while the
        // cancellation prompt is open. Only slow down idle account screens.
        if (!watching && !data.entries?.length && !data.requests?.length) delay = 10000
        setSnapshot({ query, data, tick })
        setOffline(false)
      } catch {
        if (!closed && sequence === current.current) setOffline(true)
      } finally {
        if (!closed && !document.hidden && sequence === current.current)
          timer = setTimeout(poll, delay)
      }
    }
    function resume(event: Event) {
      if (event instanceof PageTransitionEvent && !event.persisted) return
      clearTimeout(timer)
      if (!document.hidden) void poll()
    }
    void poll()
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    window.addEventListener('pageshow', resume)
    return () => {
      closed = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
      window.removeEventListener('pageshow', resume)
    }
  }, [request, query, expired, busy, tick, watching])

  useEffect(() => {
    if (!watching) return
    function leave() {
      void request({ op: 'view', client, tag }, true).catch(() => {})
    }
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      // A late cleanup on tag change can erase the next selection. Unmounted clients expire within six seconds.
    }
  }, [request, client, tag, watching])

  const submit: Submit = async (command, success, onSaved) => {
    if (writing.current) return false
    writing.current = true
    current.current++
    lock(true)
    notify(null)
    const payload = { ...command, key: command.key ?? crypto.randomUUID() }
    try {
      const saved: Result = await request(payload, command.op === 'move')
      setRetry(null)
      if (saved.error) {
        notify({
          success: false,
          text: saved.conflicts?.length
            ? 'Maintenance overlaps ' +
              saved.conflicts.length +
              ' scheduled visit(s). Review the schedule below. No bookings changed.'
            : (message[saved.error] ?? 'Could not save. Review the updated schedule.'),
        })
        return false
      }
      // A member can reopen the list before the follow-up read finishes.
      // Apply only the acknowledged version, never a guess or an older retry.
      const { date, start, end } = command
      const version = saved.version
      if (
        command.op === 'move' &&
        version !== undefined &&
        typeof date === 'string' &&
        typeof start === 'number' &&
        typeof end === 'number'
      ) {
        setSnapshot((snapshot) => {
          if (!snapshot) return snapshot
          const entries = snapshot.data.entries.map((entry) =>
            entry.id === command.id && entry.version === command.version
              ? {
                  ...entry,
                  date,
                  until: date,
                  start,
                  end,
                  version,
                  warning: entry.van ? snapshot.data.warning : null,
                }
              : entry,
          )
          return { ...snapshot, data: { ...snapshot.data, entries } }
        })
      }
      const affected =
        saved.affected === 1 ? '1 booking affected.' : saved.affected + ' bookings affected.'
      notify({
        success: true,
        text: saved.booking
          ? 'Training recorded. Equipment booked and the member notified in ShareKit.' +
            (command.tag.startsWith('VAN-')
              ? ' Check the original driving licence before releasing the keys.'
              : '')
          : saved.bookingError
            ? 'Training recorded. No booking made. The member can review the issue in ShareKit.'
            : command.op === 'hold'
              ? success + ' ' + affected
              : success,
      })
      // Other tabs can still be showing the quick booking or the desk inbox.
      // Only signal a change. Each tab reloads its own authorised state.
      if (command.op !== 'check') onChange()
      onSaved?.(saved)
      return true
    } catch {
      setRetry({ command: payload, success, onSaved })
      notify({
        success: false,
        text: 'Confirmation interrupted. Retry this request to check whether it was saved.',
      })
      return false
    } finally {
      writing.current = false
      lock(false)
      refresh((v) => v + 1)
    }
  }
  return {
    schedule: snapshot?.data,
    ready: !busy && !expired && !offline && snapshot?.query === query && snapshot.tick === tick,
    busy,
    offline,
    expired,
    result,
    submit,
    clear: () => notify(null),
    refresh: () => refresh((v) => v + 1),
    retry: retry ? () => submit(retry.command, retry.success, retry.onSaved) : null,
  }
}
