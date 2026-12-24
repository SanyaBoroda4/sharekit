// Rehearsal data only. No staff or member directory is imported by the web app.
import { blocks, forDate, gear, keys } from '../../lib/catalogue'

export function northfield() {
  // Monday at 8 am Eastern. Day indices match the visitor's rolling sample schedule.
  const days = forDate(new Date('2026-12-14T13:00:00Z'))
  const staff = [
    { id: 'S01', name: 'Jordan Reyes', role: 'Operations manager' },
    { id: 'S02', name: 'Naomi Brooks', role: 'Desk coordinator' },
    { id: 'S03', name: 'Ravi Chen', role: 'Fabrication technician' },
    { id: 'S04', name: 'Elena Vega', role: 'Volunteer' },
    { id: 'S05', name: 'Finn Patel', role: 'Volunteer' },
    { id: 'S06', name: 'Etta Kim', role: 'Volunteer' },
  ]
  const first = [
    'Ada',
    'Milo',
    'Rowan',
    'Nia',
    'Lena',
    'Jamal',
    'Kai',
    'Avery',
    'Luca',
    'Inez',
    'Sam',
    'Pia',
    'Rosa',
    'Amir',
    'Nell',
  ]
  const last = [
    'Baker',
    'Cruz',
    'Dunn',
    'Evans',
    'Fong',
    'Garcia',
    'Hale',
    'Ito',
    'Khan',
    'Lopez',
    'Morris',
    'Nguyen',
  ]
  const restricted = keys.filter((id) => gear[id].training).flatMap((id) => gear[id].codes)
  const members = Array.from({ length: 180 }, (_, i) => ({
    id: 'M' + String(i + 1).padStart(3, '0'),
    name: first[i % first.length] + ' ' + last[Math.floor(i / first.length)],
    inducted: restricted.filter((tag, n) => (tag === 'VAN-001' ? i % 7 === 0 : (i + n) % 4 === 0)),
    licenceThrough: i % 7 === 0 && i % 3 !== 0 ? '2027-06-30' : '',
  }))

  // One unreturned camcorder, one return more than 24 hours late and one on time.
  const loans = [
    {
      member: 'M001',
      tag: 'VID-003',
      issuedBy: 'S04',
      due: '2026-12-12T15:00-05:00',
      returned: null,
    },
    {
      member: 'M022',
      tag: 'CAM-004',
      issuedBy: 'S02',
      due: '2026-11-12T11:00-05:00',
      returned: '2026-11-13T13:15-05:00',
    },
    {
      member: 'M061',
      tag: 'DRL-002',
      issuedBy: 'S06',
      due: '2026-12-11T16:00-05:00',
      returned: '2026-12-11T15:46-05:00',
    },
  ]
  const history = [
    { date: '2026-11-12', tag: 'CAM-004', member: 'M022', status: 'returned' },
    { date: '2026-11-18', tag: 'SEW-003', member: 'M085', status: 'never collected' },
    { date: '2026-11-19', tag: 'PRJ-001', member: 'M110', status: 'cancelled' },
  ]
  const bookings: {
    tag: string
    member: string
    day: number
    date: string
    start: number
    end: number
  }[] = []
  const counts = members.map((m) => loans.filter((l) => l.member === m.id && !l.returned).length)
  for (const [day, { iso: date }] of days.entries()) {
    const used = new Set<string>()
    // Assign limited licences and inductions first, then spread general use across members.
    const order = [...keys].sort((a, b) => Number(!!gear[b].training) - Number(!!gear[a].training))
    for (const id of order) {
      for (const tag of gear[id].codes) {
        for (const [start, end] of blocks(tag, day)) {
          let pick = -1
          for (const [i, m] of members.entries()) {
            if (counts[i] >= 3 || used.has(m.id)) continue
            if (gear[id].training && !m.inducted.includes(tag)) continue
            if (id === 'VAN' && m.licenceThrough < date) continue
            if (pick < 0 || counts[i] < counts[pick]) pick = i
          }
          if (pick < 0) throw new Error('No eligible sample borrower for ' + tag + ' on ' + date)
          const member = members[pick].id
          bookings.push({ member, tag, day, date, start, end })
          counts[pick]++
          used.add(member)
        }
      }
    }
  }
  return { members, staff, bookings, loans, history }
}
