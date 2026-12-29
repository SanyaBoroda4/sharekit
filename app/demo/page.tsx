import { notFound } from 'next/navigation'
import { demoOrigin } from '../../lib/demo-config'
import Workshop from './workshop'
import './workshop.css'
import './directory.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Demo accounts · ShareKit' }

export default function Demo() {
  if (!demoOrigin()) notFound()
  return <Workshop />
}
