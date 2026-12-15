import { Dyn } from '@/lib/dyn'
import { taggedDefault } from '@/lib/cached'
export default function Page() { return <Dyn>{async () => { const a = await taggedDefault('px-shared'); const b = await taggedDefault('px-shared'); return <p id="v">CPX {a.n} {b.n}</p> }}</Dyn> }
