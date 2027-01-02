import { preload } from 'react-dom'
import { forDate } from '../lib/catalogue'
import { demoOrigin } from '../lib/demo-config'
import Catalogue from './catalogue'
export const dynamic = 'force-dynamic'
export default function Home() {
  preload('/workshop.webp', { as: 'image', fetchPriority: 'high' })
  return <Catalogue initialDays={forDate(new Date())} demo={Boolean(demoOrigin())} />
}
