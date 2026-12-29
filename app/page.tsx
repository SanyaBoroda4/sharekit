import { forDate } from '../lib/catalogue'
import { demoOrigin } from '../lib/demo-config'
import Catalogue from './catalogue'
export const dynamic = 'force-dynamic'
export default function Home() {
  return <Catalogue initialDays={forDate(new Date())} demo={Boolean(demoOrigin())} />
}
