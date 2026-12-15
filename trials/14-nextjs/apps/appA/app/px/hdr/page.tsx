import { headers, cookies } from 'next/headers'
import { Dyn } from '@/lib/dyn'
export default function Page() { return <Dyn>{async () => { const h = await headers(); const c = await cookies(); return <pre id="v">{JSON.stringify({ xfp: h.get('x-from-proxy'), xresp: h.get('x-resp-only'), a: c.get('a')?.value ?? null, b: c.get('b')?.value ?? null, rawCookie: h.get('cookie') })}</pre> }}</Dyn> }
