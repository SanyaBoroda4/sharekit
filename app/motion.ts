// Keep input and focus on the live controls. Motion is decorative and optional.
const ease = 'cubic-bezier(.2,.8,.2,1)'
const canMove = () =>
  typeof Element.prototype.animate === 'function' &&
  typeof Element.prototype.getAnimations === 'function' &&
  matchMedia('(prefers-reduced-motion: no-preference)').matches

function visible(box: DOMRect) {
  return box.width && box.bottom > 0 && box.top < window.innerHeight
}

let clearExit: (() => void) | undefined

export function panelMotion(dialog: HTMLDialogElement, trigger: HTMLButtonElement | null) {
  clearExit?.()
  const panel = dialog.querySelector<HTMLElement>('.panel')!
  const tile = trigger?.closest('.tile')?.querySelector<HTMLImageElement>('.product')
  const source = tile ?? trigger

  function play(layer: HTMLElement, exit: boolean) {
    const face = layer.querySelector<HTMLElement>('.panel')!
    const shade = layer.querySelector<HTMLElement>('.shade')!
    const photo = layer.querySelector<HTMLImageElement>('.showpiece img')
    const from = source?.isConnected && source.getBoundingClientRect()
    const to = photo?.getBoundingClientRect()
    const bounds = face.getBoundingClientRect()
    const connected = from && to && visible(from) && visible(to) && to.top >= bounds.top - 16
    const duration = exit ? 155 : connected ? 280 : 180
    const animations: Animation[] = []
    function move(el: HTMLElement, start: Keyframe, end: Keyframe, delay = 0) {
      animations.push(
        el.animate(exit ? [end, start] : [start, end], {
          duration: duration - delay,
          easing: ease,
          delay: exit ? 0 : delay,
          fill: 'both',
        }),
      )
    }
    move(shade, { opacity: 0 }, { opacity: 1 })
    move(
      face,
      { transform: 'translateY(10px) scale(.975)', opacity: 0 },
      { transform: 'none', opacity: 1 },
      connected ? 50 : 0,
    )
    let flight: HTMLImageElement | undefined
    let surface: HTMLElement | undefined
    if (connected && photo && from && to) {
      // Expand the card behind the photo before the labels appear.
      surface = document.createElement('div')
      surface.className = 'surface'
      surface.style.width = bounds.width + 'px'
      surface.style.height = bounds.height + 'px'
      face.before(surface)
      const x = from.left + from.width / 2 - bounds.left - bounds.width / 2
      const y = from.top + from.height / 2 - bounds.top - bounds.height / 2
      move(
        surface,
        {
          transform: `translate(${x}px, ${y}px) scale(${from.width / bounds.width},${from.height / bounds.height})`,
          opacity: 0.65,
        },
        { transform: 'none', opacity: 1 },
      )
      // object-fit: contain displays a square inside each differently sized frame.
      const size = Math.min(to.width, to.height)
      const scale = Math.min(from.width, from.height) / size
      const dx = from.left + from.width / 2 - to.left - to.width / 2
      const dy = from.top + from.height / 2 - to.top - to.height / 2
      flight = photo.cloneNode() as HTMLImageElement
      flight.className = 'flight'
      flight.alt = ''
      flight.loading = 'eager'
      Object.assign(flight.style, {
        width: size + 'px',
        height: size + 'px',
        left: to.left + (to.width - size) / 2 + 'px',
        top: to.top + (to.height - size) / 2 + 'px',
      })
      layer.append(flight)
      photo.style.opacity = '0'
      if (tile) tile.style.opacity = '0'
      move(
        flight,
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: tile ? 1 : 0 },
        { transform: 'none', opacity: 1 },
      )
    }
    let done = false
    function stop() {
      if (done) return
      done = true
      animations.forEach((a) => a.cancel())
      flight?.remove()
      surface?.remove()
      if (photo) photo.style.opacity = ''
      if (tile) tile.style.opacity = ''
      if (exit) {
        layer.remove()
        clearExit = undefined
      }
    }
    Promise.allSettled(animations.map((a) => a.finished)).then(stop)
    return stop
  }

  const stop = canMove() ? play(dialog, false) : () => {}
  return {
    stop,
    dismiss(close: () => void) {
      // Interruptions go straight back to the catalogue. A completed entrance
      // gets an inert visual exit while the real dialog releases focus immediately.
      const settled = canMove() && !panel.getAnimations().length
      stop()
      if (settled) {
        const layer = document.createElement('div')
        layer.inert = true
        layer.className = 'departing'
        const copy = panel.cloneNode(true) as HTMLElement
        layer.append(dialog.querySelector('.shade')!.cloneNode(), copy)
        document.body.append(layer)
        copy.scrollTop = panel.scrollTop
        clearExit = play(layer, true)
      }
      close()
    },
  }
}

// Measure only on explicit filtering actions. Typing never waits for a grid animation.
export function captureTiles(list: HTMLElement | null) {
  if (!list || !canMove()) return
  const before = new Map<Element, DOMRect>()
  for (const tile of list.querySelectorAll('.tile')) {
    before.set(tile, tile.getBoundingClientRect())
  }
  return () => {
    const tiles = Array.from(list.querySelectorAll('.tile'))
    for (const tile of tiles) tile.getAnimations().forEach((a) => a.cancel())
    const after = tiles.map((tile) => tile.getBoundingClientRect())
    tiles.forEach((tile, i) => {
      const box = after[i]
      if (!visible(box)) return
      const old = before.get(tile)
      const dx = old ? old.left - box.left : 0
      const dy = old ? old.top - box.top : 0
      if (old && !dx && !dy) return
      const nearby = old && visible(old) && Math.abs(dy) < box.height * 1.5
      const start = nearby
        ? { transform: `translate(${dx}px, ${dy}px)`, opacity: 1 }
        : { transform: 'translateY(8px)', opacity: 0.35 }
      tile.animate([start, { transform: 'none', opacity: 1 }], {
        duration: nearby ? 225 : 165,
        easing: ease,
      })
    })
  }
}

export function pulse(button: HTMLButtonElement) {
  if (!canMove()) return
  button
    .querySelector('svg')
    ?.animate(
      [{ transform: 'scale(.82)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }],
      { duration: 210, easing: 'ease-out' },
    )
}
