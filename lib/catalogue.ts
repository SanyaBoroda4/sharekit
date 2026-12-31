import data from './gear.json'
import { conflict, type Busy } from './schedule'

export type Code = keyof typeof data
type Product = Omit<(typeof data)[Code], 'retiredCodes'>
export type Slot = { day: number; start: number; end: number }
export type Availability = {
  role: 'choose' | 'member' | 'admin'
  days: { date: string; first: number }[]
  units: Record<string, { held: boolean; awaiting?: boolean; busy: Busy[] }>
}
export type Day = {
  iso: string
  label: string
  long: string
  earliest: number
  today: boolean
  live?: Availability | null
}
export const groups = [
  'Power tools',
  'Photography',
  'Digital fabrication',
  'Textiles',
  'Audio and presentations',
  'Computing and electronics',
  'Hand tools',
  'Vehicles',
]
export const labels = [
  'Power tools',
  'Photography',
  'Digital fabrication',
  'Textiles',
  'Audio & video',
  'Electronics',
  'Hand tools',
  'Vehicles',
]
export const shortCategory = (id: Code) => labels[groups.indexOf(gear[id].category)]
const featured: Code[] = [
  'DRL',
  'CAM',
  'FDM',
  'SEW',
  'SND',
  'PRJ',
  'REC',
  'BIK',
  'TRI',
  'VAN',
  'KIT',
  'JIG',
]
// Keep the historical tags in the inventory source. Every visitor-facing
// search, count, suggestion and kit uses the same active units.
export function listedInventory(source: Record<Code, Product & { retiredCodes?: string[] }>) {
  const gear = {} as Record<Code, Product>
  const order = new Set<Code>([...featured, ...(Object.keys(source) as Code[])])
  for (const id of order) {
    const { retiredCodes = [], codes, ...product } = source[id]
    gear[id] = { ...product, codes: codes.filter((code) => !retiredCodes.includes(code)) }
  }
  return { gear, keys: [...order].filter((id) => gear[id].codes.length > 0) }
}
export const { gear, keys } = listedInventory(data)
const activeTags = new Set(keys.flatMap((id) => gear[id].codes))
export const zone = 'America/New_York'
export function hour(n: number) {
  return (n % 12 || 12) + (n < 12 ? ' am' : ' pm')
}
export function forDate(now: Date): Day[] {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    hourCycle: 'h23',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(now)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const earliest = Math.max(
    9,
    get('hour') + Number(Boolean(get('minute') || get('second') || now.getMilliseconds())),
  )
  const days: Day[] = []
  for (let off = 0; off <= 14; off++) {
    const date = new Date(Date.UTC(get('year'), get('month') - 1, get('day') + off))
    if (!date.getUTCDay() || (!off && earliest >= 18)) continue
    const long = date.toLocaleDateString('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    })
    days.push({
      iso: date.toISOString().slice(0, 10),
      label: off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : long,
      long,
      earliest: off === 0 ? earliest : 9,
      today: off === 0,
    })
  }
  return days
}
export function slotOptions(d: Day) {
  return Array.from({ length: 18 - d.earliest }, (_, i) => d.earliest + i)
}
export function defaultSlot(days: Day[]): Slot {
  const start = Math.max(10, days[0].earliest)
  return { day: 0, start, end: start + 1 }
}

// Days count open workshop dates from the preview. No personal records enter the catalogue.
export function maintenance(unit: string, day: number) {
  return (
    unit === 'SND-003' ||
    (unit === 'CAM-005' && day === 1) ||
    (unit === 'LSR-001' && day === 3) ||
    (unit === 'BIK-002' && day === 2)
  )
}
export function blocks(unit: string, day: number): [number, number][] {
  if (!activeTags.has(unit) || maintenance(unit, day) || unit === 'VID-003') return []
  const id = unit.slice(0, 3) as Code
  const i = Number(unit.slice(-3))
  if (id === 'CAM' && i === 1) return [[10, 12]]
  // A product photography class takes the stands and tents at different times.
  if (day === 0 && id === 'TNT') return i === 1 ? [[15, 17]] : [[12, 16]]
  if (day === 0 && id === 'PHN') return i === 1 ? [[11, 12]] : [[9, 12]]
  if (id === 'FDM' && day === 0) return [[9, 13]]
  if (id === 'VAN') return day % 4 === 0 ? [[9, 18]] : []
  if (id === 'LSR' && day === 0)
    return [
      [10, 12],
      [14, 16],
    ]
  // Leave quiet days between bookings. The same tag always gives the same demonstration.
  const pattern = (id.charCodeAt(0) + id.charCodeAt(2) * 7 + day * 5 + i * 3) % 17
  if (pattern > 3) return []
  if (gear[id].daily) return [[9, 18]]
  const sessions: [number, number][] = [
    [9, 11],
    [11, 14],
    [13, 17],
    [16, 18],
  ]
  return [sessions[pattern]]
}
export function isDaily(unit: string) {
  return activeTags.has(unit) && gear[unit.slice(0, 3) as Code].daily
}
export function unitStatus(unit: string, s: Slot, days?: Day[]) {
  return statusOn(unit, s, days?.[s.day])
}
export function statusOn(unit: string, s: Slot, day?: Day) {
  if (!activeTags.has(unit)) return 'Unavailable'
  if (day && day.live !== undefined) {
    if (!day.live) return 'Checking'
    const equipment = day.live.units[unit]
    const open = day.live.days.find((d) => d.date === day.iso)
    if (!open || !equipment) return 'Unavailable'
    if (equipment.held) return 'Safety hold'
    if (equipment.awaiting) return 'Awaiting return'
    const { start, end } = isDaily(unit) ? { start: 9, end: 18 } : s
    if (start < open.first) return 'Pickup passed'
    if (start >= end || end > 18) return 'Unavailable'
    const hit = conflict({ date: day.iso, start, end }, equipment.busy)
    if (!hit) return 'Available'
    return hit.state === 'maintenance' ? 'Maintenance' : hit.state === 'out' ? 'On loan' : 'Booked'
  }
  if (maintenance(unit, s.day)) return 'Maintenance'
  if (unit === 'VID-003') return 'Awaiting return'
  if (s.start < 9 || s.start >= s.end || s.end > 18) return 'Unavailable'
  const daily = isDaily(unit)
  if (blocks(unit, s.day).some(([a, b]) => daily || (a < s.end && s.start < b))) return 'Booked'
  if (day && daily && day.earliest > 9) return 'Pickup passed'
  return 'Available'
}
export function free(unit: string, s: Slot, days?: Day[]) {
  return unitStatus(unit, s, days) === 'Available'
}
export function commonSlot(ids: Code[], s: Slot, days?: Day[], query = '') {
  if (!ids.length) return null
  const units = ids.map((id) => matchCodes(id, query))
  for (let h = s.start; h + s.end - s.start <= 18; h++) {
    const test = { ...s, start: h, end: h + s.end - s.start }
    if (units.every((codes) => codes.some((c) => free(c, test, days)))) return test
  }
  return null
}
export const jobs: Record<Code, string> = {
  DRL: 'hang a shelf, put up shelves, mount picture frames, drill holes, assemble furniture',
  CAM: 'take pictures, shoot portraits, photograph products, digital photography, take photos',
  FDM: '3D print a replacement part, make a plastic prototype from an STL file, build a model',
  SEW: 'hem trousers, fix torn jeans, sew clothes, shorten pants, mend curtains, repair fabric',
  TRI: 'steady my camera, take a group picture, night photography, stop camera shake',
  PHN: 'hold a phone, film with a smartphone, hands free video call',
  TNT: 'remove glare and reflections, photograph shiny rings, jewellery, jewelry, online shop product photos',
  LED: 'light a video, illuminate a studio, brighten a portrait, lighting for a photo',
  VID: 'film a video interview, shoot a movie, camcorder',
  ACT: 'record bike rides, action sports, outdoor footage',
  PRJ: 'show slides, project a movie, outdoor movie night, presentation',
  REC: 'record a podcast, capture sound, field recording, interview audio',
  MIC: 'clip on microphones, record two voices, spoken interviews and podcasts',
  SCR: 'project a movie outdoors, screen for a slideshow',
  SPK: 'play music, amplify speech, event sound, PA speaker',
  LSR: 'engrave a sign, etch a design, laser cut wood',
  LRG: '3d print a big model, large prototype',
  VIN: 'make stickers, decals, labels, vinyl lettering',
  LVL: 'hang a shelf, level a picture frame, measure a room, keep a shelf straight',
  KIT: 'fix furniture, hand tools, screwdriver, small repairs, hammer',
  DRV: 'drive long screws, fasten hardware, build a deck',
  JIG: 'cut curved shapes in plywood, cut an opening',
  CIR: 'make straight cuts, cut boards, cut plywood',
  MLT: 'trim a door frame, flush cuts',
  CLP: 'glue boards together, hold a workpiece still',
  VAC: 'clean up wood dust, collect sawdust',
  SND: 'refinish an old table, smooth wood before painting, sand furniture',
  PLN: 'shave a wooden door, flatten a board',
  MIT: 'cut wood at angles, picture frame joints, trim lengths',
  RTR: 'round a wooden edge, carve grooves',
  BIK: 'carry groceries by bicycle, move a few boxes without a car',
  VAN: 'move heavy furniture, transport a sofa, haul bulky supplies',
  LAP: 'use a computer, browse the web, write a document, schoolwork',
  CAD: 'edit video on a computer, graphic design software, computer aided design',
  TAB: 'draw digital art, sketch with a pen, digital illustration',
  MTR: 'measure voltage, electronic circuit, multimeter',
  OSC: 'see signal waveforms, test electronics on the bench',
  EMB: 'embroider a monogram on a shirt, stitch a logo',
  OVR: 'finish fabric edges, serge a seam',
}
function normal(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
// Keep partial tags in the search box. Inside a sentence only a complete
// number is a tag, so "a van 2 hours" can't silently select a unit.
export function assetTag(q: string) {
  const exact = q.match(/\b([a-z]{3})-?(\d{3})\b/i)
  if (exact) return exact[1].toUpperCase() + '-' + exact[2]
  const partial = q.trim().match(/^([a-z]{3})[ -]?(\d+)$/i) ?? q.match(/\b([a-z]{3}) (\d{3})\b/i)
  const id = partial?.[1].toUpperCase() as Code | undefined
  return partial && id && keys.includes(id) ? id + '-' + partial[2] : ''
}
export function matchCodes(id: Code, q: string) {
  const tag = assetTag(q)
  return tag ? gear[id].codes.filter((x) => x.startsWith(tag)) : gear[id].codes
}
const aliases = new Map(
  Object.entries({
    cameras: 'camera',
    drills: 'drill',
    laptops: 'laptop',
    projectors: 'projector',
    tripods: 'tripod',
    printers: 'printer',
    miter: 'mitre',
    saws: 'saw',
    kits: 'kit',
    microphones: 'microphone',
    speakers: 'speaker',
    stands: 'stand',
    sanders: 'sander',
  }),
)
const index = keys.map((id) => {
  const g = gear[id]
  const text = normal(
    [
      id,
      g.name,
      g.description,
      g.contents,
      g.category,
      g.area,
      g.storage,
      shortCategory(id),
      jobs[id],
    ].join(' '),
  )
  return { id, text, name: normal(g.name) }
})
export function findGear(q: string): Code[] {
  const v = normal(q)
  if (!v) return keys
  const tag = assetTag(q)
  if (tag) return keys.filter((id) => gear[id].codes.some((unit) => unit.startsWith(tag)))
  const words = v
    .split(' ')
    .map((w) => aliases.get(w) ?? w)
    .filter(
      (w) =>
        ![
          'a',
          'i',
          'to',
          'the',
          'for',
          'and',
          'my',
          'want',
          'need',
          'with',
          'please',
          'me',
          'an',
          'some',
        ].includes(w),
    )
  if (!words.length) return []
  const phrase = words.join(' ')
  return index
    .filter(({ text }) => words.every((w) => text.includes(w)))
    .sort((a, b) => Number(b.name.includes(phrase)) - Number(a.name.includes(phrase)))
    .map(({ id }) => id)
}
