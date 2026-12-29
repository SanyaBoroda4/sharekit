export type RosterError = { row: number; message: string }
export type RosterResult = {
  total: number
  errors: RosterError[]
  ready?: number
  unchanged?: number
  added?: number
  token?: string
}
export const maxRosterBytes = 65536
export type RosterSample = 'clean' | 'conflict' | 'duplicate' | 'roles' | 'malformed'
export const samples: Record<RosterSample, string> = {
  clean: 'Workshop members',
  conflict: 'Conflicting name',
  duplicate: 'Repeated email',
  roles: 'Extra role column',
  malformed: 'Invalid email',
}

// One physical line per record. Never guess which column holds an identity.
const pair = /^(?:"((?:[^"]|"")*)"|([^",]*)),(?:"((?:[^"]|"")*)"|([^",]*))$/
export function parseRoster(
  csv: string,
): { rows: [string, string][] } | { total: number; errors: RosterError[] } {
  const fail = (message: string, total = 0) => ({ total, errors: [{ row: 1, message }] })
  if (new TextEncoder().encode(csv).length > maxRosterBytes)
    return fail('Keep the file under 64 KiB.')
  const lines = csv.replace(/^\uFEFF/, '').split(/\r\n|\n/)
  const header = lines.shift()
  if (lines.at(-1) === '') lines.pop()
  if (lines.length > 250) return fail('Use at most 250 people per file.', lines.length)
  if (!/^(?:name|"name"),(?:email|"email")$/.test(header ?? ''))
    return fail('Use only name,email in that order. Remove roles and extra columns.', lines.length)
  if (!lines.length) return fail('Include at least one member below the header.')
  const rows: [string, string][] = []
  const errors: RosterError[] = []
  for (const [index, line] of lines.entries()) {
    const fields = pair.exec(line)
    if (!fields || line.includes('\r') || line.includes('\0')) {
      errors.push({ row: index + 2, message: 'Use two columns and check the quotation marks.' })
      continue
    }
    rows.push([
      (fields[1] ?? fields[2]).replaceAll('""', '"'),
      (fields[3] ?? fields[4]).replaceAll('""', '"'),
    ])
  }
  return errors.length ? { total: lines.length, errors } : { rows }
}
