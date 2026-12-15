import { after } from 'next/server'
import { Dyn } from '@/lib/dyn'
import { log, sleep } from '@/lib/store'
export default function Page() {
  return <div><p>shell</p><Dyn>{async () => { after(() => log('afterpage after')); await sleep(1000); log('afterpage slow done'); return <p>slow</p> }}</Dyn></div>
}
