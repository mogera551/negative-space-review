import { Dyn } from '@/lib/dyn'
import { actWriteAndCount } from '../actions'
export default function Page() { return <Dyn>{async () => { const r = await actWriteAndCount('direct'); return <p id="v">DIRECT {String(r)}</p> }}</Dyn> }
