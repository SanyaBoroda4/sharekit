import { useCallback, useEffect, useRef, useState } from 'react'
import { keys, type Code } from '../lib/catalogue'

// Read through storage on every edit so a background tab never applies an
// action to an old render. Keep an in-memory list if storage is unavailable.
function useDeviceList(key: string, limit: number) {
  const [items, show] = useState<Code[]>([])
  const memory = useRef<Code[]>([])
  const unavailable = useRef(false)

  const read = useCallback(() => {
    if (unavailable.current) return memory.current
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
      if (!Array.isArray(ids)) return []
      return [...new Set(ids.filter((id): id is Code => keys.includes(id)))].slice(0, limit)
    } catch {
      return memory.current
    }
  }, [key, limit])
  useEffect(() => {
    function sync(event?: StorageEvent) {
      if (event?.key && event.key !== key) return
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
  function change(edit: (current: Code[]) => Code[]) {
    function commit() {
      const next = [...new Set(edit(read()))].slice(0, limit)
      memory.current = next
      show(next)
      try {
        if (next.length) localStorage.setItem(key, JSON.stringify(next))
        else localStorage.removeItem(key)
        unavailable.current = false
      } catch {
        unavailable.current = true
      }
    }
    // Tabs that start a write at the same time must read inside the same
    // exclusive lock. Keep local-only browsing usable without Web Locks.
    if (navigator.locks) void navigator.locks.request(key, commit).catch(commit)
    else commit()
  }
  return { items, change }
}

export function useRecent() {
  const { items: recent, change } = useDeviceList('sharekit.recent.v1', 6)
  const remember = (id?: Code) => change((ids) => (id ? [id, ...ids] : []))
  return { recent, remember }
}

export function useSaved() {
  const { items: saved, change } = useDeviceList('sharekit.saved.v1', keys.length)
  const save = (items: Code[]) => change((ids) => [...ids, ...items])
  const toggle = (id: Code) =>
    change((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  return { saved, save, toggle }
}
