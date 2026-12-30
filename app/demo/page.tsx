import { notFound } from 'next/navigation'
import { demoOrigin } from '../../lib/demo-config'
import { selection, type Query } from '../../lib/booking-link'
import Workshop from './workshop'
import './workshop.css'
import './directory.css'
import './planner.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Demo accounts · ShareKit' }

export default async function Demo({ searchParams }: { searchParams: Promise<Query> }) {
  if (!demoOrigin()) notFound()
  const query = await searchParams
  const peer = query.peer === '1'
  const bookings = !peer && query.bookings === '1'
  return (
    <Workshop
      peer={peer}
      bookings={bookings}
      requested={peer || bookings ? undefined : selection(query)}
    />
  )
}
