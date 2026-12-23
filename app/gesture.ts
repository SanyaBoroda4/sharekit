// A captured pointer can leave the handle without losing the drag. If the OS
// takes over (native Back, pinch zoom, vertical scrolling), cancel immediately.
export function panelGestures(dialog: HTMLDialogElement, back: () => void, stop: () => void) {
  const face = dialog.querySelector<HTMLElement>('.panel')!
  const shade = dialog.querySelector<HTMLElement>('.shade')!
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  let drag: { x: number; y: number; edge: boolean; pointer: number; distance: number } | null = null

  function reset() {
    if (!drag) return
    drag = null
    face.style.translate = ''
    shade.style.opacity = ''
  }
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return
    const handle = (e.target as Element).closest('.backEdge, .grip, .showpiece')
    if (!handle || !matchMedia('(max-width: 720px)').matches) return
    if (handle.matches('.showpiece') && face.scrollTop > 0) return
    drag = {
      x: e.clientX,
      y: e.clientY,
      edge: handle.matches('.backEdge'),
      pointer: e.pointerId,
      distance: 0,
    }
    handle.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    if (!drag || drag.pointer !== e.pointerId) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    const delta = drag.edge ? dx : dy
    const cross = Math.abs(drag.edge ? dy : dx)
    if (cross > 12 && cross > Math.abs(delta)) return reset()
    if (Math.abs(delta) < 6 && !drag.distance) return
    if (!drag.distance) stop()
    drag.distance = Math.max(0, delta)
    if (!motion.matches) return
    const amount = drag.distance + 'px'
    face.style.translate = drag.edge ? amount + ' 0' : '0 ' + amount
    shade.style.opacity = String(Math.max(0.25, 1 - drag.distance / 360))
  }
  function up(e: PointerEvent) {
    if (!drag || drag.pointer !== e.pointerId) return
    const dismiss = drag.distance >= (drag.edge ? 76 : 92)
    const edge = drag.edge
    const from = face.style.translate
    const opacity = shade.style.opacity
    reset()
    if (!from || !motion.matches || !face.animate) {
      if (dismiss) back()
      return
    }
    const target = edge ? '100vw 0' : '0 100dvh'
    const timing = { duration: 145, easing: 'ease-out', fill: 'forwards' as const }
    const finish = face.animate(
      [{ translate: from }, { translate: dismiss ? target : '0 0' }],
      timing,
    )
    const fade = shade.animate([{ opacity }, { opacity: dismiss ? 0 : 1 }], timing)
    if (dismiss) {
      finish.onfinish = () => {
        if (dialog.open && dialog.isConnected) back()
      }
    } else {
      finish.onfinish = () => {
        finish.cancel()
        fade.cancel()
      }
    }
  }
  dialog.addEventListener('pointerdown', down)
  dialog.addEventListener('pointermove', move)
  dialog.addEventListener('pointerup', up)
  dialog.addEventListener('pointercancel', reset)
  dialog.addEventListener('lostpointercapture', reset)
  return () => {
    reset()
    dialog.removeEventListener('pointerdown', down)
    dialog.removeEventListener('pointermove', move)
    dialog.removeEventListener('pointerup', up)
    dialog.removeEventListener('pointercancel', reset)
    dialog.removeEventListener('lostpointercapture', reset)
  }
}
