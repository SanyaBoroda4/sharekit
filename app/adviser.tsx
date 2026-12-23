'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { ArrowRight, ArrowUpRight, Sparkles } from 'lucide-react'
import {
  gear,
  keys,
  commonSlot,
  free,
  hour,
  type Code,
  type Slot,
  type Day,
} from '../lib/catalogue'
import { requestedWindow } from '../lib/window'
import { guide, type Advice } from '../lib/guide'
export type Reply = Advice & { mode: 'semantic' | 'guided' }
export type Turn = { question: string; userMessage: string; followUp?: string; answer: Reply }
type Props = {
  days: Day[]
  history: Turn[]
  update: (h: Turn[]) => void
  slot: Slot
  stamp: string
  open: (id: Code) => void
  setTime: (s: Slot) => void
}
export default function Adviser({ days, history, update, slot, stamp, open, setTime }: Props) {
  const [text, write] = useState('')
  const [pending, setPending] = useState('')
  const loading = !!pending
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const turn = history.at(-1)
  const reply = turn?.answer
  const previous = loading ? reply?.ask && reply.message : turn?.followUp
  const next = reply && commonSlot(reply.items, slot, days)
  const requested =
    turn && requestedWindow(turn.question, days, turn.answer.items, slot.end - slot.start)
  const offer = requested && (requested.day !== slot.day || requested.start !== slot.start)
  const examples =
    reply?.ask === 'camera'
      ? ['My phone', 'A camera']
      : reply?.ask === 'cut'
        ? ['Straight cuts', 'Curved shapes']
        : ['Hang a shelf', 'Take photos of shiny rings', 'Host a movie night']
  async function ask(value: string) {
    const question = value.trim()
    if (!question || loading) return
    const input = reply?.ask && turn ? (turn.question + ' ' + question).slice(-480) : question
    const controller = new AbortController()
    request.current = controller
    setPending(question)
    write('')
    let result: Reply
    try {
      const res = await fetch('/api/adviser', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: input }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9500)]),
      })
      if (!res.ok) throw new Error()
      result = await res.json()
      if (!Array.isArray(result.items) || !result.items.every((x) => keys.includes(x)))
        throw new Error()
    } catch {
      result = { ...guide(input, []), mode: 'guided' }
    }
    if (controller.signal.aborted) return
    request.current = null
    setPending('')
    update([
      ...history.slice(-3),
      {
        question: input,
        userMessage: question,
        followUp: reply?.ask ? reply.message : undefined,
        answer: result,
      },
    ])
  }
  return (
    <>
      <div className="eyeline assistant">
        <Sparkles size={18} /> ShareKit AI assistant
      </div>
      <h2>What’s your project?</h2>
      {!turn && !loading && (
        <p>Tell me what you want to do. I’ll suggest equipment from Northfield’s catalogue.</p>
      )}
      <div aria-live="polite">
        {(pending || turn) && (
          <div className="exchange">
            {previous && <p className="previous">{previous}</p>}
            <strong key={pending || turn?.userMessage}>{pending || turn?.userMessage}</strong>
          </div>
        )}
        {turn && reply && !loading && (
          <div className="answer">
            <p className="reply">
              <Sparkles aria-hidden="true" size={17} />
              {reply.message}
            </p>
            {requested === null && (
              <p className="note">
                No shared opening for that request. The times below are for your current selection.
              </p>
            )}
            {offer && requested && (
              <button className="link" onClick={() => setTime(requested)}>
                Use {days[requested.day].long}, {hour(requested.start)} – {hour(requested.end)} for
                all items
              </button>
            )}
            {reply.items.map((k) => (
              <button className="suggest" key={k} onClick={() => open(k)}>
                <Image src={'/gear/' + k + '.webp'} width={48} height={48} unoptimized alt="" />
                <span>
                  {gear[k].name}
                  <small>
                    {gear[k].codes.some((u) => free(u, slot, days)) ? 'Available' : 'Unavailable'} ·{' '}
                    {gear[k].daily ? days[slot.day].label + ' · 9 am – 6 pm' : stamp}
                  </small>
                  <small>
                    {gear[k].area}
                    {k === 'VAN'
                      ? ' · Training and licence required'
                      : gear[k].training && ' · Training required'}
                  </small>
                </span>
                <ArrowUpRight size={16} />
              </button>
            ))}
            {!!reply.items.length && !offer && requested !== null && (
              <p className="note">
                {next?.start === slot.start ? (
                  'All shown items have a unit available for your time.'
                ) : next ? (
                  <button className="link" onClick={() => setTime(next)}>
                    Change to {hour(next.start)} – {hour(next.end)} for all items
                  </button>
                ) : (
                  'No shared slot left on this date. Try another day.'
                )}
              </p>
            )}
            <div className="responseFoot">
              <small>
                {reply.mode === 'semantic'
                  ? 'Local AI + catalogue rules'
                  : 'Guided search · AI unavailable'}
              </small>
              <button
                className="link"
                onClick={() => {
                  write('')
                  update([])
                }}
              >
                Start over
              </button>
            </div>
          </div>
        )}
        {loading && (
          <p role="status" className="thinking">
            <span aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            Checking the catalogue…
          </p>
        )}
      </div>
      {(!reply || reply.ask) && !loading && (
        <div className="ideas">
          {examples.map((x) => (
            <button className="secondary" key={x} onClick={() => ask(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
      <form
        className="prompt"
        onSubmit={(e) => {
          e.preventDefault()
          ask(text)
        }}
      >
        <input
          maxLength={300}
          autoComplete="off"
          aria-label="Describe your project"
          placeholder={reply?.ask ? 'Your answer' : 'I want to…'}
          value={text}
          onChange={(e) => write(e.target.value)}
          disabled={loading}
        />
        <button className="submit icon" aria-label="Send" disabled={!text.trim() || loading}>
          <ArrowRight size={21} />
        </button>
      </form>
      <p className="note">
        Demo · Use fictional examples. Suggestions never reserve a tool. Check fees and training
        with staff.
      </p>
    </>
  )
}
