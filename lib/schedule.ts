import { hour } from './catalogue'

export type OpenDay = { date: string; first: number }
export type Visit = { date: string; start: number; end: number }
export type Busy = Visit & {
  until: string
  id?: string
  state: 'reserved' | 'maintenance' | 'out'
}
export type Entry = Busy & {
  afterTraining?: boolean
  van: boolean
  id: string
  version: number
  tag: string
  future: boolean
  warning: string | null
  member?: string
  name?: string
}
export type TrainingState = 'missing' | 'valid' | 'expired' | 'changed' | 'revoked'
export type Profile = {
  state: TrainingState
  expires: string | null
  id: string
  name: string
  trained: boolean
  through: string | null
}
export type TrainingRequest = Visit & {
  calendarVersion?: string
  today?: string
  daily?: boolean
  openings?: Visit[]
  blocks?: Pick<Busy, 'date' | 'until' | 'start' | 'end'>[]
  suggestions?: Visit[]
  offers?: Visit[]
  lesson?: Visit
  tag: string
  id: string
  name?: string
  member?: string
  model?: string
  revision: number
  autoBook?: boolean
  reason?: string | null
  status: 'waiting' | 'offered' | 'scheduled' | 'ready' | 'declined' | 'changed'
}
export type Schedule = {
  qualifications?: {
    tag: string
    revision: number
    state: TrainingState
    expires?: string | null
    soon: boolean
  }[]
  history?: { tag: string; revision: number; date: string; granted: boolean }[]
  similar?: string | null
  requests?: TrainingRequest[]
  model?: string
  months?: number
  revision?: number
  state?: TrainingState
  expires?: string | null
  name: string
  desk: boolean
  tag: string
  held: boolean
  training: boolean
  van: boolean
  daily: boolean
  used: number
  looking: boolean
  warning: string | null
  members?: Profile[]
  calendar: { days: OpenDay[]; last: string | null; zone: string }
  busy: Busy[]
  entries: Entry[]
}
export function calendar(today: string) {
  // Keep arithmetic in calendar dates even on the two clock-change weekends.
  const base = new Date(today + 'T12:00:00Z')
  const lead = (base.getUTCDay() + 6) % 7
  return Array.from({ length: 21 }, (_, i) => {
    const offset = i - lead
    const date = new Date(base.getTime() + offset * 86400000).toISOString().slice(0, 10)
    return { date, inRange: offset >= 0 && offset <= 14 }
  })
}

export function matchesMember(name: string | undefined, query: string) {
  const words = (name ?? '').toLowerCase()
  return query
    .toLowerCase()
    .split(/[\s,]+/)
    .every((part) => words.includes(part))
}

export function shortDate(date: string) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}
export const when = (v: Visit) => shortDate(v.date) + ' · ' + hour(v.start) + ' – ' + hour(v.end)
export function conflict<T extends Visit & { until: string }>(v: Visit, blocks: T[]) {
  return blocks.find(
    (s) =>
      (s.date < v.date || (s.date === v.date && s.start < v.end)) &&
      (s.until > v.date || (s.until === v.date && s.end > v.start)),
  )
}
export function alternative(
  current: Visit,
  days: OpenDay[],
  blocks: Busy[],
  daily: boolean,
): Visit | null {
  const length = current.end - current.start
  if (length <= 0 || length > 9) return null
  for (const { date, first } of days) {
    if (date < current.date) continue
    const earliest = Math.max(first, date === current.date ? current.start + 1 : 9)
    if (daily && earliest !== 9) continue
    for (let start = earliest; start + length <= 18; start++) {
      const choice = { date, start, end: start + length }
      if (!conflict(choice, blocks)) return choice
    }
  }
  return null
}
export const message: Record<string, string> = {
  awaiting_return: 'Awaiting return. Check with the desk before booking this unit.',
  denied: 'Your account does not have access. Return to the demo and sign in again.',
  stale_session: 'This demo changed. Return to the account screen and sign in again.',
  invalid: 'Choose whole hours within an open workshop day.',
  stale: 'This booking has changed. Check the latest times before trying again.',
  missing: 'This unit is no longer available.',
  conflict: 'That time was just taken. Check the updated schedule.',
  limit: 'You have three active bookings. Move or cancel an existing one first.',
  hold: 'Safety hold. Contact the desk before using this item.',
  inactive: 'Membership is no longer active.',
  training: 'Training is required before pickup.',
  lesson_changed: 'This request has changed. Check your latest induction time.',
  lesson_order: 'Choose equipment use after the induction ends.',
  session_busy: 'That training time is taken. Choose another time.',
  pending: 'The desk already has your training request.',
  licence:
    'Staff must verify the original driving licence at pickup. It must be valid through the return date.',
  identity: 'Check the original licence against the named driver.',
  key_reused: 'This request changed. Check your reservations before starting again.',
  started: 'Only future reservations can be changed.',
}
