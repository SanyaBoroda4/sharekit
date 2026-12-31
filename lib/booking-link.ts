import { gear, keys, type Code } from './catalogue'
import type { Visit } from './schedule'

export type Selection = Visit & { tag: string; item: Code }
export type Query = Record<string, string | string[] | undefined>

export function selection({ unit, date, from, until }: Query): Selection | undefined {
  if (
    typeof unit !== 'string' ||
    typeof date !== 'string' ||
    typeof from !== 'string' ||
    typeof until !== 'string'
  )
    return
  const item = keys.find((id) => gear[id].codes.includes(unit))
  if (!item || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return
  const value = new Date(date + 'T12:00:00Z')
  if (!Number.isFinite(value.getTime()) || value.toISOString().slice(0, 10) !== date) return
  const start = Number(from),
    end = Number(until)
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 9 || end > 18 || start >= end)
    return
  if (gear[item].daily && (start !== 9 || end !== 18)) return
  return { tag: unit, item, date, start, end }
}
