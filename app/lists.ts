import { useCallback, useEffect, useRef, useState } from 'react'
import { keys, type Code } from '../lib/catalogue'

const savedKey = 'sharekit.saved.v1'
const savedPrefix = 'sharekit.saved.v2.'
const recentKey = 'sharekit.recent.v1'

// Use the same locks as list edits in other tabs. Clear only ShareKit's lists,
// including legacy bookmarks that could otherwise reappear after a reset.
export async function clearDemoLists() {
  try {
    await Promise.all(
      [savedKey, recentKey].map((key) => {
        function clear() {
          localStorage.removeItem(key)
          if (key === savedKey) {
            for (const item of Object.keys(localStorage)) {
              if (item.startsWith(savedPrefix)) localStorage.removeItem(item)
            }
          }
        }
        return navigator.locks ? navigator.locks.request(key, clear).catch(clear) : clear()
      }),
    )
    return true
  } catch {
    return false
  }
}

function readList(key: string, limit: number) {
  const raw = localStorage.getItem(key)
  let ids: unknown
  try {
    ids = JSON.parse(raw ?? '[]')
  } catch {
    ids = []
  }
  const valid = Array.isArray(ids) ? ids.filter((id): id is Code => keys.includes(id)) : []
  return [...new Set(valid)].slice(0, limit)
}

// Keep the original values until the whole kit has been written. A quota
// failure on the final item must not add the earlier ones on the next visit.
function writeChoices(touched: Code[], next: Code[]) {
  const written: { key: string; before: string | null }[] = []
  try {
    for (const id of touched) {
      const key = savedPrefix + id
      const before = localStorage.getItem(key)
      const value = next.includes(id) ? '1' : '0'
      if (before === value) continue
      localStorage.setItem(key, value)
      written.push({ key, before })
    }
  } catch (error) {
    for (const { key, before } of written.reverse()) {
      try {
        if (before === null) localStorage.removeItem(key)
        else localStorage.setItem(key, before)
      } catch {
        // If access changed mid-save, still try to restore the other items.
      }
    }
    throw error
  }
}

// Refresh from storage on every edit. Keep an in-memory list if storage is unavailable.
function useDeviceList(key: string, limit: number) {
  const [items, show] = useState<Code[]>([])
  const memory = useRef<Code[]>([])
  const unavailable = useRef(false)

  const read = useCallback(() => {
    if (unavailable.current) return memory.current
    try {
      const ids = readList(key, limit)
      if (key !== savedKey) return ids
      // Existing bookmarks remain readable. Each new choice overrides just
      // one entry, including an explicit removal from the original list.
      return keys.filter((id) => {
        const choice = localStorage.getItem(savedPrefix + id)
        return choice === null ? ids.includes(id) : choice === '1'
      })
    } catch {
      return memory.current
    }
  }, [key, limit])
  useEffect(() => {
    function sync(event?: StorageEvent) {
      if (
        event?.key &&
        event.key !== key &&
        !(key === savedKey && event.key.startsWith(savedPrefix))
      )
        return
      memory.current = read()
      show(memory.current)
    }
    const resume = () => sync()
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', resume)
    queueMicrotask(resume)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', resume)
    }
  }, [key, read])
  async function change(edit: ((current: Code[]) => Code[]) | null, touched?: Code[]) {
    function commit() {
      const next = edit ? [...new Set(edit(read()))].slice(0, limit) : []
      try {
        // A tab can acquire the lock before it sees another tab's storage
        // update. Never replace unrelated bookmarks with a stale snapshot.
        if (touched) writeChoices(touched, next)
        else if (next.length) localStorage.setItem(key, JSON.stringify(next))
        else localStorage.removeItem(key)
        unavailable.current = false
      } catch {
        if (touched && touched.length > 1) return false
        unavailable.current = true
      }
      memory.current = next
      show(next)
      return true
    }
    if (!navigator.locks) return commit()
    // A clear needs no read. Delete synchronously so an immediate reload
    // cannot cancel it. Also order the clear after any already queued writers
    // and before the next visit. All read-modify-write edits stay in the lock.
    if (!edit) commit()
    return navigator.locks.request(key, commit).catch(commit)
  }
  return { items, change }
}

export function useRecent() {
  const { items: recent, change } = useDeviceList(recentKey, 6)
  const remember = (id?: Code) => change(id ? (ids) => [id, ...ids] : null)
  return { recent, remember }
}

export function useSaved() {
  const { items: saved, change } = useDeviceList(savedKey, keys.length)
  const save = (items: Code[]) => change((ids) => [...ids, ...items], items)
  const toggle = (id: Code) =>
    saved.includes(id) ? change((ids) => ids.filter((x) => x !== id), [id]) : save([id])
  return { saved, save, toggle }
}
