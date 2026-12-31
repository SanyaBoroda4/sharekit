import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { UsersRound } from 'lucide-react'
import { readDemo } from './read-demo'
import type { DemoState } from '../../lib/demo'

export function SwitchAccount() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function switchAccount() {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      // An old menu must never sign out an admin who just switched in another tab.
      const current: DemoState = await readDemo(async (signal) => {
        const response = await fetch('/api/demo', { cache: 'no-store', signal })
        if (!response.ok) throw new Error()
        return response.json()
      })
      if (current.view === 'member') {
        const response = await fetch('/api/demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-ShareKit-Revision': current.revision },
          body: JSON.stringify({ action: 'leave' }),
          signal: AbortSignal.timeout(6500),
        })
        if (!response.ok) throw new Error()
        if ('BroadcastChannel' in window) {
          const channel = new BroadcastChannel('sharekit.reviewer')
          channel.postMessage('refresh')
          channel.close()
        }
      }
      router.replace('/demo')
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <div className="menuAccount">
      <span>Signed in as Member</span>
      <button type="button" onClick={switchAccount} disabled={busy}>
        <UsersRound size={18} /> {busy ? 'Switching…' : 'Switch account'}
      </button>
      {failed && <p role="alert">Couldn’t switch accounts. Check your connection and try again.</p>}
    </div>
  )
}
