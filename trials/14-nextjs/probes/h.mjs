// 確認用の共通の仕組み。next start か next dev で動いているアプリに要求を送り、結果を集める。
import fs from 'node:fs'
export const BASE = process.env.BASE || 'http://127.0.0.1:3101'
export const APP = process.env.APP || '/home/user/negative-space-review/work/nextjs/appA'
export const LOG = process.env.NSR_LOG || '/tmp/nsr-a.log'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export async function get(path, opts = {}) {
  const t0 = Date.now()
  const ctl = new AbortController()
  const to = setTimeout(() => ctl.abort(), opts.timeout ?? 15000)
  try {
    const r = await fetch(BASE + path, { redirect: 'manual', ...opts, signal: ctl.signal })
    const text = await r.text()
    let json; try { json = JSON.parse(text) } catch {}
    return { status: r.status, headers: Object.fromEntries(r.headers), text, json, ms: Date.now() - t0 }
  } catch (e) { return { status: 'ERR', error: String(e.cause?.code || e.name || e), ms: Date.now() - t0 } }
  finally { clearTimeout(to) }
}
export const p = async (name, q = {}) => (await get('/api/p/' + name + '?' + new URLSearchParams(q))).json
export function actionIds() {
  const m = JSON.parse(fs.readFileSync(APP + (process.env.DIST || '/.next') + '/server/server-reference-manifest.json', 'utf8')).node
  const out = {}
  for (const [id, v] of Object.entries(m)) if (v.filename === 'app/actions.ts') out[v.exportedName] = id
  return out
}
let ids
export async function act(name, args = [], path = '/act', extraHeaders = {}) {
  ids ??= actionIds()
  if (!ids[name]) throw new Error('no action ' + name)
  const r = await get(path, { method: 'POST', headers: { 'Next-Action': ids[name], Accept: 'text/x-component', 'Content-Type': 'text/plain;charset=UTF-8', 'Next-Router-State-Tree': encodeURIComponent(JSON.stringify(['', { children: [path.slice(1) || '__PAGE__', { children: ['__PAGE__', {}] }] }, null, null, true])), ...extraHeaders }, body: JSON.stringify(args) })
  return { status: r.status, len: r.text?.length, hasPage: /MARK-ACT-PAGE/.test(r.text || ''), text: r.text, headers: r.headers, error: r.error }
}
export function logMark() { try { return fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).length } catch { return 0 } }
export function logsSince(n) { try { return fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).slice(n).map((l) => JSON.parse(l)) } catch { return [] } }
export const results = {}
export function rec(id, v) { results[id] = v; console.log(id, JSON.stringify(v).slice(0, 600)) }
export function save(file) { fs.writeFileSync(file, JSON.stringify(results, null, 1)) }
