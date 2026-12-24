type Point = { clientX: number; clientY: number }
type Axis = 'back' | 'down'
type Drag = { x: number; y: number; edge: boolean; pull: boolean; axis?: Axis; distance: number }

// Handle touch directly. WebKit can hand a pointer stream to the scroll view
// before a pull is recognized. Only cancel the browser's default for a drag
// we have claimed. A native Back, pinch or interrupted contact can cancel it.
function track(
  root: HTMLElement,
  start: (target: Element, atEdge: boolean) => { edge: boolean; pull: boolean },
  paint: (axis: Axis, distance: number) => void,
  finish: (axis: Axis, dismiss: boolean) => void,
) {
  let drag: Drag | undefined
  let pointer: number | undefined
  const small = matchMedia('(max-width: 720px)')

  function cancel() {
    if (drag?.axis) finish(drag.axis, false)
    drag = undefined
    pointer = undefined
  }
  function begin(target: EventTarget | null, point: Point) {
    cancel()
    if (!small.matches || !(target instanceof Element)) return
    const { edge, pull } = start(target, point.clientX <= 52)
    if (edge || pull) drag = { x: point.clientX, y: point.clientY, edge, pull, distance: 0 }
  }
  function move(point: Point, event: Event) {
    if (!drag) return
    const dx = point.clientX - drag.x
    const dy = point.clientY - drag.y
    if (!drag.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return
      if (drag.edge && dx > Math.abs(dy) * 1.2) drag.axis = 'back'
      else if (drag.pull && dy > Math.abs(dx) * 1.2) drag.axis = 'down'
      else return cancel()
    }
    // WebKit can keep delivering movement after scrolling has claimed the
    // default action. A touchcancel, not a non-cancelable move, aborts a pull.
    if (event.type === 'touchmove' && event.cancelable) event.preventDefault()
    drag.distance = Math.max(0, drag.axis === 'back' ? dx : dy)
    paint(drag.axis, drag.distance)
  }
  function end() {
    if (drag?.axis) finish(drag.axis, drag.distance >= (drag.axis === 'back' ? 66 : 72))
    drag = undefined
    pointer = undefined
  }
  function touchStart(e: TouchEvent) {
    if (e.touches.length !== 1) return cancel()
    begin(e.target, e.touches[0])
  }
  function touchMove(e: TouchEvent) {
    if (e.touches.length !== 1) return cancel()
    move(e.touches[0], e)
  }
  function down(e: PointerEvent) {
    // Touch also fires pointer events. Never count both paths.
    if (e.pointerType === 'touch' || !e.isPrimary || e.button !== 0) return
    begin(e.target, e)
    if (drag) pointer = e.pointerId
  }
  function pointerMove(e: PointerEvent) {
    if (pointer !== e.pointerId) return
    move(e, e)
    if (drag?.axis && !root.hasPointerCapture(e.pointerId)) root.setPointerCapture(e.pointerId)
  }
  function up(e: PointerEvent) {
    if (pointer === e.pointerId) end()
  }
  function interrupted(e: PointerEvent) {
    if (pointer === e.pointerId) cancel()
  }
  const listeners = new AbortController()
  const signal = listeners.signal
  root.addEventListener('touchstart', touchStart, { passive: true, signal })
  root.addEventListener('touchmove', touchMove, { passive: false, signal })
  root.addEventListener('touchend', end, { signal })
  root.addEventListener('touchcancel', cancel, { signal })
  root.addEventListener('pointerdown', down, { signal })
  root.addEventListener('pointermove', pointerMove, { signal })
  root.addEventListener('pointerup', up, { signal })
  root.addEventListener('pointercancel', interrupted, { signal })
  root.addEventListener('lostpointercapture', interrupted, { signal })
  return () => listeners.abort()
}

export function panelGestures(dialog: HTMLDialogElement, back: () => void, stop: () => void) {
  const face = dialog.querySelector<HTMLElement>('.panel')!
  const shade = dialog.querySelector<HTMLElement>('.shade')!
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  let settling: Animation[] = []
  let closing = false
  function clear() {
    for (const animation of settling) animation.cancel()
    settling = []
  }
  const cleanup = track(
    dialog,
    (target, edge) => {
      if (closing || target.closest('button, input, select, a, label, textarea, .timeline'))
        return { edge: false, pull: false }
      const grip = target.closest('.grip')
      const pull =
        !!grip ||
        (face.classList.contains('detailPanel') && face.contains(target) && face.scrollTop <= 0)
      return { edge, pull }
    },
    (axis, distance) => {
      clear()
      stop()
      if (!motion.matches) return
      face.style.translate = axis === 'back' ? distance + 'px 0' : '0 ' + distance + 'px'
      shade.style.opacity = String(Math.max(0.25, 1 - distance / 360))
    },
    (axis, dismiss) => {
      const from = face.style.translate
      const opacity = shade.style.opacity
      face.style.translate = ''
      shade.style.opacity = ''
      if (!from || !motion.matches || !face.animate) {
        if (dismiss) back()
        return
      }
      closing = dismiss
      const target = axis === 'back' ? '100vw 0' : '0 100dvh'
      const timing = { duration: 145, easing: 'ease-out', fill: 'forwards' as const }
      const slide = face.animate(
        [{ translate: from }, { translate: dismiss ? target : '0 0' }],
        timing,
      )
      const fade = shade.animate([{ opacity }, { opacity: dismiss ? 0 : 1 }], timing)
      settling = [slide, fade]
      slide.onfinish = () => {
        if (slide !== settling[0]) return
        if (dismiss && dialog.open && dialog.isConnected) back()
        else clear()
      }
    },
  )
  return () => {
    cleanup()
    clear()
  }
}

// A short Saved list can leave the hero and footer on screen. Accept an
// edge swipe there too, without taking gestures away from nested panels.
export function resultsGestures(results: HTMLElement, saved: boolean) {
  const canGoBack = () =>
    !history.state?.sharekit &&
    (saved ? Boolean(history.state?.sharekitSaved) : history.state?.sharekitResults === true)
  return track(
    saved ? document.body : results,
    (target, edge) => ({
      edge:
        edge &&
        canGoBack() &&
        !target.closest('dialog, .categories, .controls, input, select, textarea'),
      pull: false,
    }),
    () => {},
    (_, dismiss) => {
      if (dismiss && canGoBack()) history.back()
    },
  )
}
