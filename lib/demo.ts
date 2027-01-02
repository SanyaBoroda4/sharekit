import { samples, type RosterResult, type RosterSample } from './roster'
import type { Entry, OpenDay, TrainingRequest } from './schedule'
export type Agenda = { today: string; days: OpenDay[]; training: TrainingRequest[] }

export type DemoAction =
  | 'member'
  | 'admin'
  | 'leave'
  | 'reserve'
  | 'cancel'
  | 'reset'
  | 'preview'
  | 'import'
  | 'directory'
export type DemoPerson = {
  id: string
  name: string
  email: string | null
  role: 'member' | 'staff' | 'admin'
  status: 'active' | 'pending' | 'disabled'
  booked: boolean
}
export type RosterCommand = { sample: RosterSample; token?: string }
export type DemoState = { revision: string; requests?: number; renewals?: number } & (
  | { view: 'choose' }
  | ({ name: string; date: string; hour: number | null; bookings: Entry[] } & (
      | {
          view: 'member'
          notice: 'reserved' | 'cancelled' | null
          quickToken: string | null
          quickTimes: number[]
        }
      | {
          view: 'admin'
          agenda: Agenda
          borrower?: string
          pending: number
          people?: DemoPerson[]
          roster?: RosterResult & { sample: RosterSample }
        }
    ))
)

export const times = [12, 14, 16]

export function command(input: unknown) {
  if (!input || typeof input !== 'object' || !('action' in input)) return null
  const action = input.action
  if (
    (action === 'preview' || action === 'import') &&
    'sample' in input &&
    typeof input.sample === 'string' &&
    Object.hasOwn(samples, input.sample)
  ) {
    const sample = input.sample as RosterSample
    if (action === 'preview' && Object.keys(input).length === 2)
      return { action, hour: null, sample }
    if (
      action === 'import' &&
      Object.keys(input).length === 3 &&
      'token' in input &&
      typeof input.token === 'string' &&
      /^[a-f0-9]{64}$/.test(input.token)
    )
      return { action, hour: null, sample, token: input.token }
    return null
  }
  if (
    action === 'reserve' &&
    'hour' in input &&
    typeof input.hour === 'number' &&
    times.includes(input.hour) &&
    Object.keys(input).length === 2
  )
    return { action, hour: input.hour }
  if (
    action === 'cancel' &&
    'token' in input &&
    typeof input.token === 'string' &&
    /^[a-f0-9-]{36}[/][0-9]+$/.test(input.token) &&
    Object.keys(input).length === 2
  )
    return { action, hour: null, token: input.token }
  if (
    typeof action === 'string' &&
    ['member', 'admin', 'leave', 'reset', 'directory'].includes(action) &&
    Object.keys(input).length === 1
  )
    return { action, hour: null }
  return null
}
