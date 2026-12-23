import { useEffect, useState } from 'react'
import { ArrowDownToLine, Share, SquarePlus } from 'lucide-react'

type Prompt = Event & { prompt: () => Promise<unknown> }

export function useInstallation() {
  const [standalone, setStandalone] = useState(false)
  const [install, setInstall] = useState<Prompt | null>(null)
  useEffect(() => {
    const mode = matchMedia('(display-mode: standalone)')
    const check = () =>
      setStandalone(
        mode.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
      )
    const ready = (e: Event) => {
      e.preventDefault()
      setInstall(e as Prompt)
    }
    const done = () => {
      setInstall(null)
      setStandalone(true)
    }
    check()
    mode.addEventListener('change', check)
    window.addEventListener('beforeinstallprompt', ready)
    window.addEventListener('appinstalled', done)
    return () => {
      mode.removeEventListener('change', check)
      window.removeEventListener('beforeinstallprompt', ready)
      window.removeEventListener('appinstalled', done)
    }
  }, [])
  return {
    standalone,
    prompt:
      install &&
      (() => {
        setInstall(null)
        // Keep the manual instructions available if the browser declines the prompt.
        void install.prompt().catch(() => {})
      }),
  }
}

export function Install({ prompt }: { prompt: null | (() => void) }) {
  return (
    <>
      <div className="eyeline">
        <SquarePlus size={18} /> ShareKit
      </div>
      <h2>Add to Home Screen</h2>
      {prompt && (
        <button className="primary full" onClick={prompt}>
          Install ShareKit <ArrowDownToLine size={17} />
        </button>
      )}
      <h3>On iPhone or iPad</h3>
      <p>
        Open this page in Safari. Tap <Share size={16} aria-hidden="true" /> Share, then choose{' '}
        <strong>Add to Home Screen</strong>. Turn on <strong>Open as Web App</strong> if offered and
        tap <strong>Add</strong>.
      </p>
      <h3>On Android or desktop</h3>
      <p>Open your browser menu and choose Install app or Add to Home Screen, if available.</p>
      <p className="note">
        You’ll need an internet connection. This preview may ask you to sign in again.
      </p>
    </>
  )
}
