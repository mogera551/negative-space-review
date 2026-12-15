// 確認用の仕組み。vue.global(.prod).js を jsdom の窓で動かし、結果を集める。
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
const CORE = process.env.VUE_CORE || '/home/user/negative-space-review/work/vue/core'
const require = createRequire(path.join(CORE, 'package.json'))
const { JSDOM } = require('jsdom')
const SRC = {
  dev: fs.readFileSync(path.join(CORE, 'packages/vue/dist/vue.global.js'), 'utf8'),
  prod: fs.readFileSync(path.join(CORE, 'packages/vue/dist/vue.global.prod.js'), 'utf8'),
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export function makeEnv(mode) {
  const dom = new JSDOM('<!doctype html><div id="app"></div>', { runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window
  const logs = []
  for (const k of ['warn', 'error', 'log', 'info']) w.console[k] = (...a) => logs.length < 2000 && logs.push(k + ': ' + a.map((x) => (x instanceof Error || (x && x.message)) ? 'Error(' + x.message + ')' : typeof x === 'object' ? safe(x) : String(x)).join(' ').slice(0, 300))
  w.eval(SRC[mode])
  const uncaught = []
  w.addEventListener('error', (e) => { uncaught.push(String(e.error && e.error.message || e.message)); e.preventDefault() })
  return { V: w.Vue, w, logs, uncaught, el: w.document.getElementById('app'), close: () => w.close() }
}
function safe(x) { try { return JSON.stringify(x).slice(0, 120) } catch { return Object.prototype.toString.call(x) } }
const results = []
const onlyIds = process.argv.slice(2)
export async function t(id, fn, { timeout = 3000 } = {}) {
  if (onlyIds.length && !onlyIds.includes(id)) return
  const out = {}
  for (const mode of ['dev', 'prod']) {
    const env = makeEnv(mode)
    const nodeErrs = []
    const onRej = (e) => nodeErrs.push('unhandledRejection: ' + (e && e.message || e))
    const onExc = (e) => nodeErrs.push('uncaughtException: ' + (e && e.message || e))
    process.on('unhandledRejection', onRej); process.on('uncaughtException', onExc)
    let r
    try {
      r = await Promise.race([fn(env), sleep(timeout).then(() => '(時間切れ ' + timeout + 'ms)')])
    } catch (e) { r = 'throw: ' + (e && e.message || e) }
    await sleep(5)
    process.off('unhandledRejection', onRej); process.off('uncaughtException', onExc)
    out[mode] = { r, warn: env.logs.filter((l) => !/You are running a development build/.test(l)).slice(0, 6), unc: [...env.uncaught, ...nodeErrs].slice(0, 4) }
    env.close()
  }
  const same = JSON.stringify(out.dev.r) === JSON.stringify(out.prod.r)
  results.push({ id, ...out, same })
  console.log(id, same ? '' : '[dev≠prod]', JSON.stringify(out.dev.r), same ? '' : ' | prod: ' + JSON.stringify(out.prod.r))
  if (out.dev.warn.length) console.log('   dev warn:', out.dev.warn.join(' / ').slice(0, 400))
  if (out.dev.unc.length || out.prod.unc.length) console.log('   uncaught:', JSON.stringify(out.dev.unc), JSON.stringify(out.prod.unc))
}
export function save(name) {
  const dir = path.join(path.dirname(new URL(import.meta.url).pathname), 'results')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, name + '.json')
  let prev = []
  if (onlyIds.length && fs.existsSync(file)) prev = JSON.parse(fs.readFileSync(file, 'utf8')).filter((x) => !onlyIds.includes(x.id))
  fs.writeFileSync(file, JSON.stringify([...prev, ...results], null, 1))
}
export const tick = (V) => V.nextTick()
