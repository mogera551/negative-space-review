import { Children } from 'react'
import { Dyn } from '@/lib/dyn'
import { callsAction } from '@/lib/cached'
import { actWriteAndCount } from '../actions'
import { bump } from '@/lib/store'
async function CountKids({ children }: { children: React.ReactNode }) {
  'use cache'
  let n: any
  try { n = Children.count(children) } catch (e: any) { n = 'ERR ' + e.message.slice(0, 100) }
  return <div><span id="kids">KIDS={String(n)}</span>{children}</div>
}
export default function Page() {
  return <Dyn>{async () => {
    const act = actWriteAndCount.bind(null, 'pass')
    const r = await callsAction(act as any)
    const k = bump('pass-render')
    return <div><span id="call">CALL={r}</span><CountKids>{k % 2 ? <i>one</i> : [<i key="1">a</i>, <i key="2">b</i>]}</CountKids><span id="k">K={k}</span></div>
  }}</Dyn>
}
