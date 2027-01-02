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
  if (query.reset === '1')
    return (
      <Workshop
        resetPrompt
        peer={false}
        bookings={false}
        trainingPage={false}
        requestsPage={false}
      />
    )
  const peer = query.peer === '1'
  const training = query.training === '1'
  const requests = !peer && !training && query.requests === '1'
  const bookings = !training && !requests && query.bookings === '1'
  return (
    <Workshop
      peer={peer}
      bookings={bookings}
      trainingPage={training}
      requestsPage={requests}
      requested={training || bookings || requests ? undefined : selection(query)}
    />
  )
}
