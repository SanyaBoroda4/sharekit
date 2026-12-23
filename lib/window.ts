import { commonSlot, free, gear, isDaily, type Code, type Day, type Slot } from './catalogue'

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

export const weekday = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i

// Prefer the visitor's time or later, then look earlier on the same date.
// An explicit part of the day always constrains hourly equipment.
export function sameDayOpening(question: string, days: Day[], items: Code[], slot: Slot) {
  if (!items.length) return null
  const { day, start, end } = slot
  const earliest = days[day].earliest
  const daily = items.filter((id) => gear[id].daily)
  const hourly = items.filter((id) => !gear[id].daily)
  if (daily.length) {
    if (earliest > 9) return null
    const fullDay = commonSlot(daily, { day, start: 9, end: 18 }, days, question)
    if (!fullDay || !hourly.length) return fullDay
  }
  const first = Math.max(earliest, /\bafternoon\b/i.test(question) ? 12 : 9)
  const limit = /\bmorning\b/i.test(question) ? 12 : 18
  function from(hour: number) {
    const candidate = commonSlot(
      hourly,
      { day, start: hour, end: hour + end - start },
      days,
      question,
    )
    return candidate && candidate.end <= limit ? candidate : null
  }
  const upcoming = from(Math.max(first, start))
  if (upcoming) return upcoming
  for (let hour = start - 1; hour >= first; hour--) {
    const earlier = from(hour)
    if (earlier) return earlier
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
  const day = question.toLowerCase().match(weekday)?.[1]
  if (!day || !items.length) return undefined
  const index = days.findIndex((d) => d.long.toLowerCase().startsWith(day.slice(0, 3)))
  if (index === -1) return null
  return sameDayOpening(question, days, items, { day: index, start: 9, end: 9 + duration })
}
