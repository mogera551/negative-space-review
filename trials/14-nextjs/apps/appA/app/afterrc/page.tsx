import { cache } from 'react'
import { after } from 'next/server'
import { Dyn } from '@/lib/dyn'
import { bump, log } from '@/lib/store'
const getV = cache(async () => bump('afterrc-body'))
export default function Page() { return <Dyn>{async () => { const v = await getV(); after(async () => { const w = await getV(); log('afterrc v=' + v + ' w=' + w) }); return <p>{v}</p> }}</Dyn> }
