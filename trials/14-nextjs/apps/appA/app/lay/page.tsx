import { Dyn } from '@/lib/dyn'
import { bump } from '@/lib/store'
export default function Page() { return <Dyn>{async () => <span id="pg">PG={bump('lay-page')}</span>}</Dyn> }
