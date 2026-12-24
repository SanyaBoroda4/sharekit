import type { RosterSample } from './roster'

// The demo accepts only a sample key. Addresses use a reserved example domain.
export function sampleCSV(sample: RosterSample) {
  const first = [
    'Amara',
    'Theo',
    'Maya',
    'Jules',
    'Samir',
    'Hannah',
    'Leo',
    'Sofia',
    'Noah',
    'Priya',
    'Marcus',
    'Iris',
    'Anya',
    'Mateo',
    'Nina',
    'Owen',
    'Keiko',
    'Eli',
  ]
  const last = [
    'Patel',
    'Rivera',
    'Chen',
    'Brooks',
    'Campbell',
    'Nguyen',
    'Diaz',
    'Walsh',
    'Kim',
    'Okafor',
  ]
  const records = first.flatMap((given, i) =>
    last.map((_, j) => {
      const family = last[(i + j * 3) % last.length]
      return given + ' ' + family + ',' + (given + '.' + family).toLowerCase() + '@example.org'
    }),
  )
  if (sample === 'conflict') records[179] = 'Alex Blake,ada.baker@example.org'
  if (sample === 'duplicate') records[21] = 'Maya Chen, AMARA.PATEL@example.org'
  if (sample === 'malformed') records[6] = 'Leo Nguyen,leo.example.org'
  if (sample === 'roles')
    return ['name,email,role', ...records.map((row) => row + ',member')].join('\n')
  return ['name,email', ...records].join('\n')
}
