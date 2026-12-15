import { Suspense } from 'react'
import { connection } from 'next/server'
export function Dyn({ children }: { children: () => Promise<React.ReactNode> }) {
  async function B() { await connection(); return <>{await children()}</> }
  return <Suspense fallback={<p>loading</p>}><B /></Suspense>
}
