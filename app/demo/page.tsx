import { notFound } from 'next/navigation'
import { demoOrigin } from '../../lib/demo-config'
import Workshop from './workshop'
import './workshop.css'
import './directory.css'
import './planner.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Demo accounts · ShareKit' }

export default async function Demo({ searchParams }: { searchParams: Promise<{ peer?: string }> }) {
  if (!demoOrigin()) notFound()
  return <Workshop peer={(await searchParams).peer === '1'} />
}
