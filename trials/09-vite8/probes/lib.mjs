// 試行 9 の確認用のコードの共通部。配布物 vite@8.4.2 を絶対パスで読み込む。
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
export const VITE = '/tmp/vite-work/pkg/node_modules/vite/dist/node/index.js'
export const vite = await import(VITE)
export const WORK = '/tmp/vite-work/proj'
let seq = 0
export function mkproj(files = {}, name = 'p') {
  const dir = path.join(WORK, `${name}-${process.pid}-${seq++}`)
  fs.mkdirSync(dir, { recursive: true })
  for (const [f, c] of Object.entries(files)) {
    const p = path.join(dir, f)
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(p, c)
  }
  return dir
}
export function logger() {
  const logs = []
  const push = (lvl) => (msg) => logs.push(`[${lvl}] ${String(msg).replace(/\x1b\[[0-9;]*m/g, '').slice(0, 300)}`)
  return { logs, custom: { info: push('info'), warn: push('warn'), warnOnce: push('warn'), error: push('error'), clearScreen() {}, hasErrorLogged: () => false, hasWarned: false } }
}
export async function start(root, config = {}, opts = {}) {
  const lg = logger()
  const server = await vite.createServer({ root, configFile: false, customLogger: lg.custom, clearScreen: false, ...config })
  if (opts.noListen) return { server, logs: lg.logs }
  await server.listen()
  const addr = server.httpServer.address()
  return { server, port: addr.port, addr, logs: lg.logs }
}
export function req(port, p, { headers = {}, method = 'GET', host = '127.0.0.1', timeout = 4000, body, tls = false, noHost = false, raw = false } = {}) {
  return new Promise((resolve) => {
    const mod = tls ? https : http
    const h = { ...headers }
    const o = { host, port, path: p, method, headers: h, rejectUnauthorized: false }
    if (!('Host' in h) && !noHost) h.Host = `localhost:${port}`
    o.setHost = false
    const t0 = Date.now()
    const r = mod.request(o, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const b = Buffer.concat(chunks).toString()
        resolve({ status: res.statusCode, headers: raw ? res.headers : pick(res.headers), body: b.slice(0, raw ? 2000 : 160), len: b.length, ms: Date.now() - t0 })
      })
      res.on('error', (e) => resolve({ status: res.statusCode, err: 'res:' + e.code, ms: Date.now() - t0 }))
      res.on('aborted', () => resolve({ status: res.statusCode, err: 'aborted', ms: Date.now() - t0 }))
    })
    r.setTimeout(timeout, () => { r.destroy(); resolve({ err: 'timeout', ms: Date.now() - t0 }) })
    r.on('error', (e) => resolve({ err: e.code || e.message, ms: Date.now() - t0 }))
    if (body) r.write(body)
    r.end()
  })
}
function pick(h) {
  const o = {}
  for (const k of ['content-type', 'access-control-allow-origin', 'cache-control', 'x-test', 'location', 'vary']) if (h[k]) o[k] = h[k]
  return o
}
export function occupy(port, host) {
  return new Promise((resolve, reject) => {
    const s = net.createServer()
    s.once('error', reject)
    s.listen(port, host, () => resolve(s))
  })
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const uncaught = []
process.on('uncaughtException', (e) => { uncaught.push(`${e?.name}: ${String(e?.message).split('\n')[0].slice(0, 200)}`) })
process.on('unhandledRejection', (e) => { uncaught.push(`(rejection) ${e?.name}: ${String(e?.message).split('\n')[0].slice(0, 200)}`) })
// 例外、未処理の例外、返ってこない場合を区別して記録する
export async function attempt(fn, ms = 15000) {
  const n = uncaught.length
  let timer
  try {
    const r = await Promise.race([fn(), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('(確認用のコードの期限 ' + ms + ' ms までに返らなかった)')), ms) })])
    if (uncaught.length > n) return { result: r, uncaught: uncaught.slice(n) }
    return r
  } catch (e) {
    const o = { threw: `${e?.name}: ${String(e?.message).split('\n')[0].slice(0, 220)}`, code: e?.code }
    if (uncaught.length > n) o.uncaught = uncaught.slice(n)
    return o
  } finally { clearTimeout(timer) }
}
export async function runAll(probes, outFile) {
  const only = process.argv.slice(2)
  const out = fs.existsSync(outFile) && only.length ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {}
  for (const [name, fn] of Object.entries(probes)) {
    if (only.length && !only.includes(name)) continue
    const t0 = Date.now()
    try { out[name] = { result: await fn(), ms: Date.now() - t0 } } catch (e) { out[name] = { error: String(e?.stack || e).slice(0, 600), ms: Date.now() - t0 } }
    console.log('##', name, JSON.stringify(out[name]).length, 'bytes', out[name].ms, 'ms', out[name].error ? 'ERROR' : '')
    fs.writeFileSync(outFile, JSON.stringify(out, null, 1)) // 1 本ごとに書く(途中で止まっても残す)
  }
}
