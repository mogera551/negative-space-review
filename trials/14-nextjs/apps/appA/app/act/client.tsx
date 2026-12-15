'use client'
import * as A from '../actions'
import { useState } from 'react'
export default function Client() {
  const [out, setOut] = useState<string[]>([])
  const add = (s: string) => setOut((o) => [...o, s])
  const call = (name: string, ...args: any[]) => async () => {
    const t0 = Date.now()
    try { const r = await (A as any)[name](...args); add(`${name}:ok:${JSON.stringify(r instanceof Map ? ['Map', [...r]] : r)}:${Date.now() - t0}`) }
    catch (e: any) { add(`${name}:err:${e?.message}:${e?.digest ?? ''}:${Date.now() - t0}`) }
  }
  return (
    <div>
      <button id="slowA" onClick={call('actSlow', 'A', 1500)}>slowA</button>
      <button id="slowB" onClick={call('actSlow', 'B', 10)}>slowB</button>
      <button id="never" onClick={call('actNever')}>never</button>
      <button id="throw" onClick={call('actThrow')}>throw</button>
      <button id="map" onClick={call('actReturnMap')}>map</button>
      <button id="cls" onClick={call('actReturnClass')}>cls</button>
      <button id="fn" onClick={call('actReturnFn')}>fn</button>
      <button id="nothing" onClick={call('actNothing')}>nothing</button>
      <button id="write" onClick={call('actWriteAndCount', 'w')}>write</button>
      <button id="arrow" onClick={call('actArrow')}>arrow</button>
      <a id="tohome" href="/">home</a>
      <pre id="out">{out.join('\n')}</pre>
    </div>
  )
}
