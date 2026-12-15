import { Suspense } from 'react'
import { connection } from 'next/server'
import { tagged } from '@/lib/cached'
import { bump } from '@/lib/store'
import Client from './client'
import Client2 from './client2'

async function Body() {
  await connection()
  const v = await tagged('act-page')
  const other = await tagged('act-other')
  const cookieVal = (await (await import('next/headers')).cookies()).get('vc')?.value ?? 'none'
  return <div><span id="mark">MARK-ACT-PAGE render={bump('act-page-render')} tagged={v.n} other={other.n} vc={cookieVal}</span><Client /><Client2 /></div>
}
export default function Page() { return <Suspense fallback={<p>loading</p>}><Body /></Suspense> }
