import { samples, type RosterResult, type RosterSample } from './roster'
import type { Entry } from './schedule'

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
export type DemoState = { revision: string } & (
  | { view: 'choose' }
  | ({ name: string; date: string; hour: number | null; bookings: Entry[] } & (
      | { view: 'member'; notice: 'reserved' | 'cancelled' | null }
      | {
          view: 'admin'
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
    typeof action === 'string' &&
    ['member', 'admin', 'leave', 'cancel', 'reset', 'directory'].includes(action) &&
    Object.keys(input).length === 1
  )
    return { action, hour: null }
  return null
}
