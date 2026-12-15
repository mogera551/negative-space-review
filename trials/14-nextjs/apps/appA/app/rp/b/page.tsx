'use cache'
import { bump } from '@/lib/store'
import { tagged } from '@/lib/cached'
export default async function Page() { const s = await tagged('rp-shared'); return <p id="v">PAGE=rp/b N={bump('page:rp/b')} SHARED={s.n} T={Date.now()} ST={s.t}</p> }
