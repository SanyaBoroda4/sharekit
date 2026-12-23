import { commonSlot, free, isDaily, type Code, type Day, type Slot } from './catalogue'

export function nextOpening(codes: string[], days: Day[], slot: Slot): Slot | null {
  if (!codes.length || codes.some((code) => free(code, slot, days))) return null
  if (codes.every(isDaily)) {
    for (let day = slot.day + 1; day < days.length; day++) {
      const fullDay = { day, start: 9, end: 18 }
      if (codes.some((code) => free(code, fullDay, days))) return fullDay
    }
    return null
  }
  const duration = slot.end - slot.start
  for (let day = slot.day; day < days.length; day++) {
    const earliest = day === slot.day ? slot.start + 1 : days[day].earliest
    for (let start = earliest; start + duration <= 18; start++) {
      const candidate = { day, start, end: start + duration }
      if (codes.some((code) => free(code, candidate, days))) return candidate
    }
  }
  return null
}

// The preview understands a weekday and an optional part of the day.
// Undefined means no supported date request. Null means no matching opening.
export function requestedWindow(
  question: string,
  days: Day[],
  items: Code[],
  duration: number,
): Slot | null | undefined {
  const day = question
    .toLowerCase()
    .match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/)?.[1]
  if (!day || !items.length) return undefined
  const index = days.findIndex((d) => d.long.toLowerCase().startsWith(day.slice(0, 3)))
  if (index === -1) return null
  const start = Math.max(days[index].earliest, /\bafternoon\b/i.test(question) ? 12 : 9)
  const endLimit = /\bmorning\b/i.test(question) ? 12 : 18
  const candidate = commonSlot(items, { day: index, start, end: start + duration }, days)
  return candidate && candidate.end <= endLimit ? candidate : null
}
