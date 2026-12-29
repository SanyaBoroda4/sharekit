export type DemoAction = 'member' | 'admin' | 'leave' | 'reserve' | 'cancel' | 'reset'
export type DemoState = { revision: string } & (
  | { view: 'choose' }
  | ({ name: string; date: string; hour: number | null } & (
      | { view: 'member'; notice: 'reserved' | 'cancelled' | null }
      | { view: 'admin'; borrower?: string }
    ))
)

export const times = [12, 14, 16]

export function command(input: unknown) {
  if (!input || typeof input !== 'object' || !('action' in input)) return null
  const action = input.action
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
    ['member', 'admin', 'leave', 'cancel', 'reset'].includes(action) &&
    Object.keys(input).length === 1
  )
    return { action, hour: null }
  return null
}
