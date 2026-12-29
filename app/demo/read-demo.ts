// Both pages can be the first to load the same HttpOnly workshop cookie.
// Serialise the GET until the browser has received its response headers.
const lock = 'sharekit.demo'

function openGate() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open(lock, 1)
    opening.onupgradeneeded = () => opening.result.createObjectStore('gate')
    opening.onerror = () => reject(opening.error)
    opening.onsuccess = () => resolve(opening.result)
  })
}

// The read and conditional write share a single transaction across tabs.
// Store only the expiry, so a closed tab cannot leave a permanent lock.
function changeGate(db: IDBDatabase, release?: number) {
  return new Promise<number>((resolve, reject) => {
    const tx = db.transaction('gate', 'readwrite')
    const gate = tx.objectStore('gate')
    const current = gate.get(lock)
    let ticket = 0
    current.onsuccess = () => {
      const now = Date.now()
      if (release !== undefined) {
        if (current.result === release) gate.delete(lock)
      } else if (!(current.result > now)) {
        ticket = now + 12000
        gate.put(ticket, lock)
      }
    }
    tx.oncomplete = () => resolve(ticket)
    tx.onabort = () => reject(tx.error)
  })
}

async function fallback<T>(read: () => Promise<T>, signal: AbortSignal) {
  const db = await openGate()
  let ticket = 0
  try {
    while (!signal.aborted) {
      ticket = await changeGate(db)
      if (ticket) return await read()
      await new Promise((resume) => setTimeout(resume, 50))
    }
    throw new Error('Demo request cancelled')
  } finally {
    try {
      if (ticket) await changeGate(db, ticket)
    } finally {
      db.close()
    }
  }
}

export async function readDemo<T>(load: (signal: AbortSignal) => Promise<T>, parent?: AbortSignal) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timer = setTimeout(abort, 10000)
  const signal = controller.signal
  parent?.addEventListener('abort', abort, { once: true })
  if (parent?.aborted) abort()
  const read = () => load(signal)
  try {
    return navigator.locks
      ? await navigator.locks.request(lock, { signal }, read)
      : await fallback(read, signal)
  } finally {
    clearTimeout(timer)
    parent?.removeEventListener('abort', abort)
  }
}
