import { cache } from 'react'
import { Dyn } from '@/lib/dyn'
const store = cache(() => ({ current: null as string | null }))
async function Child() {
  'use cache'
  const s = store()
  const seen = s.current
  s.current = 'set-inside'
  return <span id="child">{String(seen)}</span>
}
export default function Page() {
  return <Dyn>{async () => { const s = store(); s.current = 'from-parent'; const c = await Child(); return <div>{c}<span id="after">{String(store().current)}</span></div> }}</Dyn>
}
