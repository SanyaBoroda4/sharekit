import data from './gear.json'

export const gear = data
export type Code = keyof typeof data
export type Slot = { day: number; start: number; end: number }
export type Day = { iso: string; label: string; long: string; earliest: number; today: boolean }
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
export const keys = [...new Set<Code>([...featured, ...(Object.keys(data) as Code[])])]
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

// Synthetic workshop hours. Participants in the demo never see another borrower's data.
export function blocks(unit: string, day: number) {
  const id = unit.slice(0, 3) as Code
  const i = Number(unit.slice(-3))
  if (id === 'CAM' && i === 1) return [[10, 12]]
  if (['PHN', 'TNT'].includes(id) && i === 1) return [[14, 16]]
  if (id === 'FDM' && day === 0) return [[9, 13]]
  if (id === 'VAN') return day % 4 === 0 ? [[9, 18]] : []
  const seed = (keys.indexOf(id) * 11 + day * 7 + i * 3) % 13
  if (seed < 3) return [[9, 12]]
  if (seed === 3)
    return [
      [10, 14],
      [16, 18],
    ]
  if (seed === 4) return [[9, 18]]
  return [[12 + (seed % 4), 14 + (seed % 4)]]
}
export function maintenance(unit: string, day: number) {
  return unit === 'SND-003' || (unit === 'CAM-005' && day === 1)
}
export function free(unit: string, s: Slot) {
  return (
    s.start >= 9 &&
    s.start < s.end &&
    s.end <= 18 &&
    !maintenance(unit, s.day) &&
    !blocks(unit, s.day).some(([a, b]) => a < s.end && s.start < b)
  )
}
export function commonSlot(ids: Code[], s: Slot) {
  if (!ids.length) return null
  for (let h = s.start; h + s.end - s.start <= 18; h++) {
    const test = { ...s, start: h, end: h + s.end - s.start }
    if (ids.every((id) => gear[id].codes.some((c) => free(c, test)))) return test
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
function tag(s: string) {
  return normal(s).replaceAll(' ', '')
}
export function matchCodes(id: Code, q: string) {
  const v = tag(q)
  return v && /^[a-z]{3}\d/.test(v)
    ? gear[id].codes.filter((x) => tag(x).startsWith(v))
    : gear[id].codes
}
export function findGear(q: string): Code[] {
  const v = normal(q)
  if (!v) return keys
  if (/^[a-z]{3}\d/.test(tag(q))) return keys.filter((id) => matchCodes(id, q).length)
  const words = v
    .split(' ')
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
  return keys
    .filter((id) => {
      const g = gear[id]
      const text = normal(
        [id, g.name, g.description, g.category, shortCategory(id), jobs[id]].join(' '),
      )
      return words.every((w) => text.includes(w))
    })
    .sort(
      (a, b) => Number(normal(gear[b].name).includes(v)) - Number(normal(gear[a].name).includes(v)),
    )
}
