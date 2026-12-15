'use client'
import { useState } from 'react'
import { fileCached } from '@/lib/cachedfile'
export default function Client2() {
  const [v, setV] = useState('')
  return <div><button id="fc" onClick={async () => { try { setV(JSON.stringify(await fileCached('c'))) } catch (e: any) { setV('err ' + e.message) } }}>fc</button><pre id="fcout">{v}</pre></div>
}
