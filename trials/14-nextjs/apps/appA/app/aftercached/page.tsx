import { Dyn } from '@/lib/dyn'
import { afterInside } from '@/lib/cached'
export default function Page() { return <Dyn>{async () => { const r = await afterInside('page'); return <p id="v">AC n={r.n}</p> }}</Dyn> }
