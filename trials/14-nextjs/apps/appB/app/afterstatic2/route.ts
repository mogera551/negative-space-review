// 対照: cacheComponents なしの静的な Route Handler で after が何回走るか(F-100)
import { after } from 'next/server'
import fs from 'node:fs'
export const dynamic = 'force-static'
export async function GET() { after(() => { fs.appendFileSync('/tmp/nsr-b.log', `afterstatic2 after pid=${process.pid} t=${Date.now()}\n`) }); return new Response('ok') }
