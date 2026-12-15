import { Suspense } from 'react'
export const dynamic = 'force-dynamic'
async function Never() { await new Promise(() => {}); return null }
export default function P() { return <div><p>never shell</p><Suspense fallback={<p>waiting</p>}><Never /></Suspense></div> }
