// 試行 9 確認用 8 回目: まだ動かしていなかった行の小さな確認
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { spawn, execFileSync } from 'node:child_process'
import { mkproj, req, sleep, start, occupy, runAll, vite } from './lib.mjs'
import { chromium } from '/tmp/htmx-work/repo/node_modules/playwright-core/index.mjs'
const short = (s) => String(s).replace(/\s+/g, ' ').slice(0, 200)
const HTML = '<!doctype html><html><body><script type="module" src="/main.js"></script></body></html>'
const PKG = '{"name":"t","private":true,"type":"module"}'
let nextPort = 20500 + (process.pid % 40) * 10
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] })
async function page(port, fn) { const ctx = await browser.newContext(); const pg = await ctx.newPage(); const log = []; let loads = 0; pg.on('console', (m) => log.push(short(m.text()))); pg.on('pageerror', (e) => log.push('PAGEERROR ' + short(e.message))); pg.on('load', () => loads++); await pg.goto(`http://localhost:${port}/`); await sleep(700); try { return await fn({ pg, log, get loads() { return loads } }) } finally { await ctx.close() } }
const probes = {
  // F-38: 条件で囲まない import.meta.hot は本番でどうなるか
  async build_unguarded_hot() {
    const dir = mkproj({ 'index.html': HTML, 'package.json': PKG, 'main.js': `console.log('before')\nimport.meta.hot.accept()\nconsole.log('after')\n` }, 'p8')
    const res = await vite.build({ root: dir, configFile: false, logLevel: 'silent', build: { write: false, minify: false } })
    const code = (Array.isArray(res) ? res[0] : res).output.find((c) => c.type === 'chunk').code
    return { code: code.replace(/\s+/g, ' ').slice(0, 300) }
  },
  // F-42、F-43、F-45: dispose の複数登録、prune と再読み込み、クエリ違いの data
  async hmr_small() {
    const o = {}
    { const A = (n) => `console.log('a v${n}')\nif (import.meta.hot) { import.meta.hot.accept(); import.meta.hot.dispose(() => console.log('dispose 1 of v${n}')); import.meta.hot.dispose(() => console.log('dispose 2 of v${n}')); import.meta.hot.prune(() => { localStorage.setItem('pruned', 'yes') }); import.meta.hot.dispose(() => { localStorage.setItem('disposed', String(Date.now())) }) }\n`
      const dir = mkproj({ 'index.html': HTML, 'package.json': PKG, 'main.js': `import './a.js'\nconsole.log('main, pruned flag:', localStorage.getItem('pruned'), 'disposed flag:', localStorage.getItem('disposed') ? 'set' : null)\n`, 'a.js': A(1) }, 'p8')
      const port = nextPort++; const s = await start(dir, { server: { port, strictPort: true, forwardConsole: false } })
      o.multiple_dispose_and_reload = await page(port, async (x) => { const n = x.log.length; fs.writeFileSync(path.join(dir, 'a.js'), A(2)); await sleep(800); const afterEdit = x.log.slice(n); await x.pg.evaluate(() => { localStorage.removeItem('disposed'); localStorage.removeItem('pruned') }); const n2 = x.log.length; fs.writeFileSync(path.join(dir, 'main.js'), `import './a.js'\nconsole.log('main v2, pruned flag:', localStorage.getItem('pruned'), 'disposed flag:', localStorage.getItem('disposed') ? 'set' : null)\n`); await sleep(1200); return { afterEdit, afterFullReload: x.log.slice(n2).filter((l) => /main|dispose|prune/.test(l)), loads: x.loads } })
      await s.server.close() }
    { const C = (n) => `if (import.meta.hot) { const d = import.meta.hot.data; d.n = (d.n || 0) + 1; console.log('c v${n} as', new URL(import.meta.url).search.replace(/[?&]t=\\d+/, ''), 'data', JSON.stringify(d)); import.meta.hot.accept(); import.meta.hot.dispose((d) => { d.tag = new URL(import.meta.url).search.replace(/[?&]t=\\d+/, '') }) }\n`
      const dir = mkproj({ 'index.html': HTML, 'package.json': PKG, 'main.js': `import './c.js?a'\nimport './c.js?b'\nimport './c.js'\n`, 'c.js': C(1) }, 'p8')
      const port = nextPort++; const s = await start(dir, { server: { port, strictPort: true, forwardConsole: false } })
      o.data_per_query = await page(port, async (x) => { const initial = x.log.filter((l) => /^c v/.test(l)); const n = x.log.length; fs.writeFileSync(path.join(dir, 'c.js'), C(2)); await sleep(900); return { initial, afterEdit: x.log.slice(n).filter((l) => /^c v|hot updated|reload/.test(l)), loads: x.loads } })
      await s.server.close() }
    return o
  },
  // V-01: 繰り上がったポートに HMR のクライアントは追従するか
  async port_fallback_hmr() {
    const dir = mkproj({ 'index.html': HTML, 'package.json': PKG, 'main.js': `console.log('main v1')\nif (import.meta.hot) import.meta.hot.accept()\n` }, 'p8')
    const port = nextPort++; nextPort++
    const occ = await occupy(port, '127.0.0.1')
    const s = await start(dir, { server: { port, forwardConsole: false } })
    const actual = s.port
    const r = await page(actual, async (x) => { const n = x.log.length; fs.writeFileSync(path.join(dir, 'main.js'), `console.log('main v2')\nif (import.meta.hot) import.meta.hot.accept()\n`); await sleep(800); return { configured: port, actual, initial: x.log.slice(0, 4), afterEdit: x.log.slice(n) } })
    await s.server.close(); occ.close()
    return r
  },
  // V-02、F-60: host の設定と CLI、preview の mode
  async cli_small() {
    const o = {}
    const BIN = '/tmp/vite-work/pkg/node_modules/vite/bin/vite.js'
    const dir = mkproj({ 'index.html': HTML, 'package.json': PKG, 'main.js': 'console.log(1)\n', 'vite.config.js': `export default { server: { host: '0.0.0.0', port: 20999 }, plugins: [{ name: 'm', configResolved(c) { console.log('MODE=' + c.mode + ' NODE_ENV=' + process.env.NODE_ENV + ' command=' + c.command + ' isPreview=' + c.isPreview) } }] }` }, 'p8')
    const run = async (args, ms = 1500) => { const c = spawn('node', [BIN, ...args], { cwd: dir, env: { ...process.env, NO_COLOR: '1' }, stdio: ['pipe', 'pipe', 'pipe'] }); let out = ''; c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d)); await sleep(ms); return { c, out: () => out.replace(/\x1b\[[0-9;]*m/g, '').replace(/\s+/g, ' ').slice(0, 260) } }
    const tryConnect = (port, host) => new Promise((res) => { const s = net.connect(port, host, () => { s.destroy(); res('接続できた') }); s.on('error', (e) => res(e.code)) })
    const p1 = nextPort++
    const a = await run(['--host', '127.0.0.1', '--port', String(p1)]); o.config_all_cli_loopback = { '127.0.0.2': await tryConnect(p1, '127.0.0.2'), '127.0.0.1': await tryConnect(p1, '127.0.0.1'), out: a.out() }; a.c.kill('SIGTERM'); await sleep(300)
    execFileSync('node', [BIN, 'build'], { cwd: dir, env: { ...process.env, NO_COLOR: '1' }, stdio: 'pipe' })
    const p2 = nextPort++
    const b = await run(['preview', '--port', String(p2)]); o.preview_mode = b.out(); b.c.kill('SIGTERM'); await sleep(300)
    const p3 = nextPort++
    const c = await run(['preview', '--port', String(p3), '--mode', 'staging']); o.preview_mode_staging = c.out(); c.c.kill('SIGTERM'); await sleep(300)
    return o
  },
  // N-09、V-11: allow の外の HTML、allowedHosts: true と環境変数
  async fs_html_and_hosts() {
    const o = {}
    const outside = '/tmp/vite-work/outside-html-' + process.pid; fs.mkdirSync(outside, { recursive: true }); fs.writeFileSync(path.join(outside, 'page.html'), '<title>OUTSIDE HTML SECRET</title>')
    const dir = mkproj({ 'index.html': HTML, 'package.json': PKG, 'main.js': 'console.log(1)\n' }, 'p8')
    const port = nextPort++; const s = await start(dir, { server: { port, strictPort: true, forwardConsole: false } })
    for (const p of [`/@fs${outside}/page.html`, `/@fs${outside}/page.html?raw`, `/@fs${outside}/page.html?html-proxy&index=0.js`, `/../outside-html-${process.pid}/page.html`]) { const r = await req(port, p, { raw: true, headers: { Accept: 'text/html' } }); o[p.replace(outside, '<outside>')] = `${r.status} ${/OUTSIDE HTML SECRET/.test(r.body) ? '中身あり' : '中身なし'}` }
    await s.server.close()
    return o
  },
}
await runAll(probes, new URL('./results/p8.json', import.meta.url).pathname)
await browser.close()
process.exit(0)
