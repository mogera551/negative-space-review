import { after } from 'next/server'
import { Dyn } from '@/lib/dyn'
import { log } from '@/lib/store'
export default function Page() { return <Dyn>{async () => { after(() => log('afterthrow after')); throw new Error('page-throws') }}</Dyn> }
