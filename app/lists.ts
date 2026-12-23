import { useCallback, useEffect, useRef, useState } from 'react'
import { keys, type Code } from '../lib/catalogue'

const savedKey = 'sharekit.saved.v1'
const savedPrefix = 'sharekit.saved.v2.'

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
  function change(edit: ((current: Code[]) => Code[]) | null, touched?: Code[]) {
    function commit() {
      const next = edit ? [...new Set(edit(read()))].slice(0, limit) : []
      memory.current = next
      show(next)
      try {
        // A tab can acquire the lock before it sees another tab's storage
        // update. Never replace unrelated bookmarks with a stale snapshot.
        if (touched) {
          for (const id of touched)
            localStorage.setItem(savedPrefix + id, next.includes(id) ? '1' : '0')
        } else if (next.length) localStorage.setItem(key, JSON.stringify(next))
        else localStorage.removeItem(key)
        unavailable.current = false
      } catch {
        unavailable.current = true
      }
    }
    if (!navigator.locks) return commit()
    // A clear needs no read. Delete synchronously so an immediate reload
    // cannot cancel it. Also order the clear after any already queued writers
    // and before the next visit. All read-modify-write edits stay in the lock.
    if (!edit) commit()
    void navigator.locks.request(key, commit).catch(commit)
  }
  return { items, change }
}

export function useRecent() {
  const { items: recent, change } = useDeviceList('sharekit.recent.v1', 6)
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
