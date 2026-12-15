import { appendFileSync } from 'node:fs'
const g = globalThis as any
g.__nsr ??= { counts: {} as Record<string, number>, flags: {} as Record<string, any> }
export const store = g.__nsr
export function bump(k: string) { store.counts[k] = (store.counts[k] || 0) + 1; return store.counts[k] }
export function log(m: string) {
  try { appendFileSync(process.env.NSR_LOG || '/tmp/nsr-a.log', JSON.stringify({ t: Date.now(), m }) + '\n') } catch {}
}
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
