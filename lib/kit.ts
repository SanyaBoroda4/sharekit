import { free, gear, slotOptions, statusOn, type Code, type Day, type Slot } from './catalogue'

// Curated Northfield combinations. Each kit uses at most two companions.
export const companions: Partial<Record<Code, Code[]>> = {
  CAM: ['TRI', 'LED'],
  VID: ['TRI', 'MIC'],
  TRI: ['CAM', 'LED'],
  LED: ['CAM', 'TRI'],
  TNT: ['PHN'],
  PHN: ['TNT'],
  PRJ: ['SCR', 'SPK'],
  SCR: ['PRJ', 'SPK'],
  SPK: ['PRJ', 'SCR'],
  REC: ['MIC'],
  MIC: ['REC'],
  TAB: ['CAD'],
  CAD: ['TAB'],
  DRL: ['LVL', 'KIT'],
  DRV: ['DRL', 'LVL'],
  LVL: ['DRL', 'KIT'],
  KIT: ['LVL', 'DRL'],
  CIR: ['CLP', 'LVL'],
  JIG: ['CLP', 'LVL'],
  SEW: ['OVR'],
  OVR: ['SEW'],
}

export function kitFor(id: Code, units: string[], slot: Slot, days: Day[]) {
  const extras = companions[id]
  if (!extras || slot.start < days[slot.day].earliest) return []
  const kit: { id: Code; tag: string }[] = []
  for (const part of [id, ...extras]) {
    // One individual tag must cover the entire window, including the searched tag.
    const tag = (part === id ? units : gear[part].codes).find((code) => free(code, slot, days))
    if (!tag) return []
    kit.push({ id: part, tag })
  }
  return kit
}

export function timeChoices(units: string[], day: Day, slot: Slot) {
  const duration = slot.end - slot.start
  return slotOptions(day)
    .filter((start) => start + duration <= 18)
    .map((start) => {
      const candidate = { day: slot.day, start, end: start + duration }
      return {
        start,
        count: units.filter((tag) => statusOn(tag, candidate, day) === 'Available').length,
      }
    })
}
