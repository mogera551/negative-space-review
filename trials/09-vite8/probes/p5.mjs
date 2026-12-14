// 試行 9 確認用 5 回目: ブラウザーでの HMR(Chrome 158、Playwright)。配布物 vite@8.4.2 のサーバーを同じプロセスで起動する
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { mkproj, sleep, start, runAll } from './lib.mjs'
import { chromium } from '/tmp/htmx-work/repo/node_modules/playwright-core/index.mjs'

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] })
const short = (s) => String(s).replace(/\s+/g, ' ').slice(0, 170)
let nextPort = 16000 + (process.pid % 50) * 40
export const hungCloses = []
async function scene(files, config, fn) {
  const dir = mkproj({ 'index.html': '<!doctype html><html><body><script type="module" src="/main.js"></script></body></html>', 'package.json': '{"name":"t","private":true,"type":"module"}', ...files }, 'hmr')
  const port = nextPort++
  const cfg = { ...config, server: { port, strictPort: true, forwardConsole: false, ...(config.server ?? {}) } }
  let s = await start(dir, cfg)
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  const log = []
  let loads = 0
  const sockets = []
  page.on('console', (m) => log.push(short(m.text())))
  page.on('pageerror', (e) => log.push('PAGEERROR ' + short(e.message)))
  page.on('load', () => { loads++; log.push(`(ページの読み込み ${loads} 回目)`) })
  page.on('websocket', (ws) => { const rec = { url: ws.url().replace(/token=[^&]+/, 'token=…'), sent: 0, received: 0, closed: false }; sockets.push(rec); ws.on('framesent', () => rec.sent++); ws.on('framereceived', () => rec.received++); ws.on('close', () => (rec.closed = true)) })
  await page.goto(`http://localhost:${port}/`)
  await sleep(600)
  const api = {
    dir, port, page, log, sockets, cfg,
    get s() { return s }, get loads() { return loads },
    edit(f, c) { fs.writeFileSync(path.join(dir, f), c) },
    async step(fn2, wait = 800) { const n = log.length; const m = s.logs.length; const l0 = loads; await fn2(); await sleep(wait); return { browser: log.slice(n), server: s.logs.slice(m).map(short).slice(0, 6), reloads: loads - l0 } },
    closeNotes: [],
    async stopServer() { const t0 = Date.now(); const r = await Promise.race([s.server.close().then(() => 'closed'), sleep(5000).then(() => 'server.close() が 5 秒で終わらない')]); api.closeNotes.push(`${r} (${Date.now() - t0} ms)`); if (r !== 'closed') { s.server.httpServer?.closeAllConnections?.() ; await sleep(300) } },
    async restartServer(c2 = cfg) { s = await start(dir, c2); return s },
  }
  try { return await fn(api) } finally { await Promise.race([ctx.close().catch(() => {}), sleep(4000)]); const r = await Promise.race([s.server.close().then(() => 'closed', () => 'closed'), sleep(4000).then(() => 'hung')]); if (r === 'hung') { hungCloses.push(Object.keys(files).join(',') + ' @' + port); s.server.httpServer?.closeAllConnections?.() } }
}
const EVENTS = `for (const ev of ['vite:beforeUpdate','vite:afterUpdate','vite:beforeFullReload','vite:beforePrune','vite:invalidate','vite:error','vite:ws:disconnect','vite:ws:connect']) import.meta.hot.on(ev, (p) => console.log('event', ev))\n`
const A = (n, extra = '') => `export const count = ${n}
if (import.meta.hot) {
  console.log('a v${n} run, data', JSON.stringify(import.meta.hot.data))
  import.meta.hot.accept((m) => console.log('accept-cb of v${n}:', m === undefined ? 'undefined' : 'count ' + m.count))
  import.meta.hot.dispose((d) => { console.log('dispose of v${n}'); d.disposed = (d.disposed || 0) + 1 })
}
${extra}`

const probes = {
  // F-39〜F-42、F-49、W-18、W-19、W-29: 自分で受ける accept
  async hmr_accept_self() {
    return scene({ 'main.js': `import { count } from './a.js'\nconsole.log('main run', count)\nif (import.meta.hot) { ${EVENTS} }`, 'a.js': A(1) }, {}, async ({ edit, step, dir, log }) => {
      const o = { initial: [...log] }
      o.edit_ok = await step(() => edit('a.js', A(2)))
      o.syntax_error = await step(() => edit('a.js', A(3, 'const = ;\n')))
      o.fixed = await step(() => edit('a.js', A(4)))
      o.runtime_error = await step(() => edit('a.js', A(5, 'throw new Error("boom at top level")\n')))
      o.fixed2 = await step(() => edit('a.js', A(6)))
      o.import_missing = await step(() => edit('a.js', A(7, 'import "./nope.js"\n')))
      o.fixed3 = await step(() => edit('a.js', A(8)))
      o.deleted = await step(() => fs.rmSync(path.join(dir, 'a.js')), 1200)
      o.recreated = await step(() => edit('a.js', A(9)), 1200)
      o.renamed = await step(() => fs.renameSync(path.join(dir, 'a.js'), path.join(dir, 'a2.js')), 1200)
      return o
    })
  },
  // F-40、F-41: 依存を受ける accept
  async hmr_accept_deps() {
    const main = `import { foo } from './foo.js'\nimport { bar } from './bar.js'\nconsole.log('main run', foo, bar)\nif (import.meta.hot) {\n  import.meta.hot.accept('./foo.js', (n) => console.log('single-cb', n === undefined ? 'undefined' : 'foo ' + n.foo))\n  import.meta.hot.accept(['./foo.js', './bar.js'], (arr) => console.log('array-cb length', arr.length, JSON.stringify(arr.map((m) => (m ? Object.keys(m) : String(m))))))\n  import.meta.hot.on('vite:error', () => console.log('event vite:error'))\n}\n`
    return scene({ 'main.js': main, 'foo.js': 'export const foo = 1\n', 'bar.js': 'export const bar = 1\n' }, {}, async ({ edit, step }) => {
      const o = {}
      o.edit_foo = await step(() => edit('foo.js', 'export const foo = 2\n'))
      o.edit_bar = await step(() => edit('bar.js', 'export const bar = 2\n'))
      o.both = await step(() => { edit('foo.js', 'export const foo = 3\n'); edit('bar.js', 'export const bar = 3\n') })
      o.foo_syntax_error = await step(() => edit('foo.js', 'export const foo = ;\n'))
      o.foo_fixed = await step(() => edit('foo.js', 'export const foo = 5\n'))
      o.foo_runtime_error = await step(() => edit('foo.js', 'export const foo = 6\nthrow new Error("boom in foo")\n'))
      o.foo_fixed2 = await step(() => edit('foo.js', 'export const foo = 7\n'))
      return o
    })
  },
  // F-43〜F-46、V-14、W-34: prune と data
  async hmr_prune_data() {
    const C = (tag) => `// ${tag}\nif (import.meta.hot) {\n  const d = import.meta.hot.data\n  d.n = (d.n || 0) + 1\n  console.log('c run, data', JSON.stringify(d))\n  import.meta.hot.accept()\n  import.meta.hot.dispose((d) => { console.log('c dispose, data', JSON.stringify(d)); d.fromDispose = true })\n  import.meta.hot.prune((d) => console.log('c prune, data', JSON.stringify(d)))\n  import.meta.hot.on('vite:beforePrune', () => console.log('event vite:beforePrune'))\n}\n`
    const M = (imp, tag) => `${imp ? "import './c.js'\n" : ''}console.log('main run ${tag}')\nif (import.meta.hot) import.meta.hot.accept(() => console.log('main accepted'))\n`
    return scene({ 'main.js': M(true, 1), 'c.js': C(1) }, {}, async ({ edit, step, log }) => {
      const o = { initial: [...log] }
      o.edit_c = await step(() => edit('c.js', C(2)))
      o.remove_import = await step(() => edit('main.js', M(false, 2)))
      o.add_import_back = await step(() => edit('main.js', M(true, 3)))
      // data の再代入
      o.reassign_data = await step(() => edit('c.js', `if (import.meta.hot) {\n  try { import.meta.hot.data = { replaced: true }; console.log('reassign did not throw, data', JSON.stringify(import.meta.hot.data)) } catch (e) { console.log('reassign threw', e.message) }\n  import.meta.hot.accept()\n}\n`))
      o.after_reassign = await step(() => edit('c.js', `if (import.meta.hot) {\n  console.log('next instance data', JSON.stringify(import.meta.hot.data))\n  import.meta.hot.accept()\n}\n`))
      // dispose が終わらない、または例外を投げる
      o.dispose_async_slow = await step(() => edit('c.js', `if (import.meta.hot) {\n  console.log('c5 run')\n  import.meta.hot.accept()\n  import.meta.hot.dispose(async () => { console.log('slow dispose start'); await new Promise((r) => setTimeout(r, 1500)); console.log('slow dispose end') })\n}\n`))
      o.edit_while_dispose_slow = await step(() => edit('c.js', `if (import.meta.hot) {\n  console.log('c6 run')\n  import.meta.hot.accept()\n  import.meta.hot.dispose(() => { throw new Error('dispose threw') })\n}\n`), 2200)
      o.edit_after_dispose_throws = await step(() => edit('c.js', `if (import.meta.hot) {\n  console.log('c7 run')\n  import.meta.hot.accept()\n  import.meta.hot.dispose(() => new Promise(() => {}))\n}\n`))
      o.edit_after_dispose_never_resolves = await step(() => edit('c.js', `if (import.meta.hot) {\n  console.log('c8 run')\n  import.meta.hot.accept()\n}\n`), 2000)
      o.edit_once_more = await step(() => edit('c.js', `if (import.meta.hot) {\n  console.log('c9 run')\n  import.meta.hot.accept()\n}\n`), 1200)
      return o
    })
  },
  // F-47、F-48、W-37: invalidate と decline
  async hmr_invalidate() {
    const o = {}
    const INV = (n) => `export const v = ${n}\nif (import.meta.hot) {\n  console.log('a v${n} run')\n  import.meta.hot.accept((m) => { console.log('a accept-cb, invalidating'); import.meta.hot.invalidate('cannot handle v${n}') })\n}\n`
    o.importer_not_accepting = await scene({ 'main.js': `import './a.js'\nconsole.log('main run')\nif (import.meta.hot) import.meta.hot.on('vite:invalidate', (p) => console.log('event vite:invalidate', JSON.stringify(p)))\n`, 'a.js': INV(1) }, {}, async ({ edit, step }) => step(() => edit('a.js', INV(2)), 1200))
    o.importer_accepting = await scene({ 'main.js': `import './a.js'\nconsole.log('main run')\nif (import.meta.hot) import.meta.hot.accept(() => console.log('main accept-cb'))\n`, 'a.js': INV(1) }, {}, async ({ edit, step }) => step(() => edit('a.js', INV(2)), 1200))
    // accept なしで読み込み時に invalidate
    o.invalidate_at_load_without_accept = await scene({ 'main.js': `import './a.js'\nconsole.log('main run')\n`, 'a.js': `console.log('a run')\nif (import.meta.hot) import.meta.hot.invalidate('at load')\n` }, {}, async (x) => { await sleep(2500); return { loadsIn3s: x.loads, log: x.log.slice(0, 8), server: x.s.logs.map(short).slice(0, 4) } })
    // accept ありで読み込み時に invalidate
    o.invalidate_at_load_with_accept = await scene({ 'main.js': `import './a.js'\nconsole.log('main run')\n`, 'a.js': `console.log('a run')\nif (import.meta.hot) { import.meta.hot.accept(); import.meta.hot.invalidate('at load') }\n` }, {}, async (x) => { await sleep(2500); return { loadsIn3s: x.loads, log: x.log.slice(0, 8), server: x.s.logs.map(short).slice(0, 4) } })
    // 輪になった 2 つのモジュールが両方 invalidate
    const CYC = (name, other, n) => `import './${other}.js'\nif (import.meta.hot) {\n  console.log('${name} v${n} run')\n  import.meta.hot.accept(() => { console.log('${name} cb, invalidating'); import.meta.hot.invalidate() })\n}\n`
    o.cycle_both_invalidate = await scene({ 'main.js': `import './a.js'\nconsole.log('main run')\nif (import.meta.hot) import.meta.hot.accept(() => console.log('main accept-cb'))\n`, 'a.js': CYC('a', 'b', 1), 'b.js': CYC('b', 'a', 1) }, {}, async (x) => { const r = await x.step(() => x.edit('a.js', CYC('a', 'b', 2)), 2500); return { browserCount: r.browser.length, first: r.browser.slice(0, 10), server: r.server, reloads: r.reloads } })
    // 自分を受ける親と子が互いに invalidate し続ける
    o.self_and_parent_invalidate = await scene({ 'main.js': `import './a.js'\nconsole.log('main run')\nif (import.meta.hot) import.meta.hot.accept(() => { console.log('main cb, invalidating'); import.meta.hot.invalidate() })\n`, 'a.js': INV(1) }, {}, async (x) => { const r = await x.step(() => x.edit('a.js', INV(2)), 2500); return { browserCount: r.browser.length, first: r.browser.slice(0, 10), server: r.server, reloads: r.reloads } })
    // decline
    o.decline = await scene({ 'main.js': `import './a.js'\nconsole.log('main run')\n`, 'a.js': `console.log('a v1')\nif (import.meta.hot) { import.meta.hot.accept(); import.meta.hot.decline() }\n` }, {}, async ({ edit, step }) => step(() => edit('a.js', `console.log('a v2')\nif (import.meta.hot) { import.meta.hot.accept(); import.meta.hot.decline() }\n`)))
    return o
  },
  // K-41、W-33、P-04、P-05: hot.send
  async hmr_send() {
    const received = []
    const plugin = { name: 'probe', configureServer(server) { server.ws.on('my:ping', (data, client) => { received.push(short(JSON.stringify(data) ?? String(data))); client.send('my:pong', { echo: typeof data === 'string' ? data.length : data }) }) } }
    const main = `if (import.meta.hot) {\n  import.meta.hot.on('my:pong', (d) => console.log('pong', JSON.stringify(d).slice(0, 80)))\n  try { const r = import.meta.hot.send('my:ping', { n: 'at-top-level' }); console.log('send returned', String(r)) } catch (e) { console.log('send threw', e.message) }\n  window.__hot = import.meta.hot\n  import.meta.hot.on('vite:ws:disconnect', () => console.log('event vite:ws:disconnect'))\n  import.meta.hot.on('vite:ws:connect', () => console.log('event vite:ws:connect'))\n}\n`
    return scene({ 'main.js': main }, { plugins: [plugin] }, async (x) => {
      const o = { initial: [...x.log], received_initial: [...received] }
      const send = (expr) => x.page.evaluate(`(async () => { try { const r = window.__hot.send('my:ping', ${expr}); return 'returned ' + String(r) } catch (e) { return 'threw ' + e.name + ': ' + e.message.slice(0, 90) } })()`)
      o.values = {}
      for (const [name, expr] of Object.entries({ fn: '() => 1', circular: '(() => { const a = {}; a.self = a; return a })()', bigint: '10n', undefined: 'undefined', nan: 'NaN', date: 'new Date(0)', map: 'new Map([[1, 2]])', big_1mb: '"x".repeat(1e6)', big_30mb: '"x".repeat(30e6)' })) { process.stderr.write('send ' + name + '\n'); const n = received.length; const r = await Promise.race([send(expr), sleep(8000).then(() => '(8 秒待っても返らない)')]); await sleep(name.startsWith('big_30') ? 2500 : 250); o.values[name] = { call: r, serverGot: received.slice(n) } }
      o.after_values = { log: x.log.slice(o.initial.length).slice(0, 12), sockets: x.sockets.map((s) => ({ closed: s.closed, sent: s.sent })) }
      // イベント名
      o.event_names = {}
      for (const ev of ["''", "'vite:custom'", '123', 'undefined']) o.event_names[ev] = await x.page.evaluate(`(() => { try { window.__hot.send(${ev}, 1); return 'returned' } catch (e) { return 'threw ' + e.message.slice(0, 80) } })()`)
      // 切断中に送る
      const n0 = received.length; const l0 = x.log.length
      await x.stopServer(); o.close_note = x.closeNotes.at(-1); await sleep(1500)
      o.while_down = [await send('{ n: "down-1" }'), await send('{ n: "down-2" }')]
      await sleep(300)
      await x.restartServer({ ...x.cfg, plugins: [plugin] }); await sleep(3500)
      o.after_restart = { serverGot: received.slice(n0), log: x.log.slice(l0), loads: x.loads }
      return o
    })
  },
  // W-12〜W-17、P-01、P-03、P-12: 切断と再接続
  async hmr_disconnect() {
    const o = {}
    const MAIN = (v) => `console.log('main ${v}')\ndocument.title = '${v}'\nif (import.meta.hot) { import.meta.hot.accept(); import.meta.hot.on('vite:ws:disconnect', () => console.log('event vite:ws:disconnect')); import.meta.hot.on('vite:ws:connect', () => console.log('event vite:ws:connect')) }\n`
    o.server_returns_after_edit = await scene({ 'main.js': MAIN('v1') }, {}, async (x) => {
      const r = {}
      const l0 = x.log.length
      await x.stopServer(); await sleep(2500)
      r.while_down = { log: x.log.slice(l0), sockets: x.sockets.length }
      x.edit('main.js', MAIN('v2'))
      const l1 = x.log.length; const loads0 = x.loads
      await x.restartServer(); await sleep(3500)
      r.after_return = { log: x.log.slice(l1), reloads: x.loads - loads0, title: await x.page.title(), sockets: x.sockets.length }
      return r
    })
    o.server_never_returns = await scene({ 'main.js': MAIN('v1') }, {}, async (x) => {
      await x.stopServer(); const s0 = x.sockets.length; const l0 = x.log.length; await sleep(6000)
      return { log: x.log.slice(l0).slice(0, 6), logCount: x.log.length - l0, socketsOpenedIn6s: x.sockets.length - s0 }
    })
    o.other_server_on_same_port = await scene({ 'main.js': MAIN('v1') }, {}, async (x) => {
      await x.stopServer(); await sleep(300)
      let hits = 0; let upgrades = 0
      const other = http.createServer((rq, rs) => { hits++; rs.setHeader('content-type', 'text/html'); rs.end('<title>OTHER SERVER</title>other') })
      other.on('upgrade', (rq, sock) => { upgrades++; sock.destroy() })
      await new Promise((r) => other.listen(x.port, '127.0.0.1', r))
      const loads0 = x.loads; await sleep(5000)
      const out = { reloads: x.loads - loads0, title: await x.page.title(), httpHits: hits, upgradeAttempts: upgrades }
      await new Promise((r) => other.close(r)); other.closeAllConnections?.()
      return out
    })
    // 別の Vite(別のプロジェクト)が同じポートで立った
    o.other_vite_on_same_port = await scene({ 'main.js': MAIN('v1') }, {}, async (x) => {
      await x.stopServer(); await sleep(300)
      const dir2 = mkproj({ 'index.html': '<!doctype html><title>OTHER VITE PROJECT</title><script type="module" src="/main.js"></script>', 'main.js': 'console.log("other project")\n', 'package.json': '{"name":"o","private":true,"type":"module"}' }, 'other')
      const s2 = await start(dir2, { server: { port: x.port, strictPort: true, forwardConsole: false } })
      const loads0 = x.loads; await sleep(4000)
      const out = { reloads: x.loads - loads0, title: await x.page.title() }
      await s2.server.close()
      return out
    })
    return o
  },
  // F-18、N-18: hmr: false、ws: false
  async hmr_off() {
    const o = {}
    const MAIN = (v) => `console.log('main ${v}', 'import.meta.hot is', typeof import.meta.hot)\nif (import.meta.hot) { import.meta.hot.accept(() => console.log('accept-cb')); try { import.meta.hot.send('x', 1); console.log('send returned') } catch (e) { console.log('send threw', e.message) } }\n`
    for (const [name, server] of Object.entries({ default: {}, hmr_false: { hmr: false }, ws_false: { ws: false }, hmr_false_ws_false: { hmr: false, ws: false } })) {
      o[name] = await scene({ 'main.js': MAIN('v1'), 'style.css': 'body { color: red }' }, { server }, async (x) => { const initial = [...x.log]; const r = await x.step(() => x.edit('main.js', MAIN('v2')), 1500); return { initial, afterEdit: r, sockets: x.sockets.map((s) => `${s.url.slice(0, 60)} closed=${s.closed}`), clientHasWs: await x.page.evaluate(() => fetch('/@vite/client').then((r) => r.text()).then((t) => ({ len: t.length, mentionsWebSocket: /new WebSocket/.test(t) }))) } })
    }
    return o
  },
  // W-20、W-21、W-28: 連続した変更、取得が遅いとき
  async hmr_rapid() {
    const o = {}
    o.five_edits_in_50ms = await scene({ 'main.js': `import './a.js'\n`, 'a.js': A(1) }, {}, async (x) => { const r = await x.step(async () => { for (let i = 2; i <= 6; i++) { x.edit('a.js', A(i)); await sleep(10) } }, 1500); return { browser: r.browser, server: r.server, reloads: r.reloads } })
    let delay = 0
    const slow = { name: 'slow', async transform(code, id) { if (id.endsWith('a.js') && delay) { const d = delay; delay = 0; await sleep(d) } return null } }
    o.second_edit_while_first_is_loading = await scene({ 'main.js': `import './a.js'\n`, 'a.js': A(1) }, { plugins: [slow] }, async (x) => { const r = await x.step(async () => { delay = 2000; x.edit('a.js', A(2)); await sleep(500); x.edit('a.js', A(3)) }, 3500); return { browser: r.browser, server: r.server, reloads: r.reloads } })
    // 取得が終わらない
    let hang = false; let release; const gate = new Promise((r) => (release = r))
    const hanger = { name: 'hang', async transform(code, id) { if (id.endsWith('a.js') && hang) { await gate } return null } }
    o.fetch_never_finishes = await scene({ 'main.js': `import './a.js'\nimport './b.js'\n`, 'a.js': A(1), 'b.js': `console.log('b v1')\nif (import.meta.hot) import.meta.hot.accept()\n` }, { plugins: [hanger] }, async (x) => { hang = true; const r1 = await x.step(() => x.edit('a.js', A(2)), 2500); hang = false; const r2 = await x.step(() => x.edit('b.js', `console.log('b v2')\nif (import.meta.hot) import.meta.hot.accept()\n`), 1500); const r3 = await x.step(() => x.edit('a.js', A(3)), 1500); const t0 = Date.now(); const closed = await Promise.race([x.s.server.close().then(() => 'closed'), sleep(3000).then(() => '取得が終わらない変換が残っていると server.close() は 3 秒では終わらない')]); release(); return { a_edit_hanging: r1.browser, then_b_edit: r2.browser, then_a_edit_again: r3.browser, reloads: r1.reloads + r2.reloads + r3.reloads, close_with_pending_transform: closed + ' (' + (Date.now() - t0) + ' ms)' } })
    return o
  },
  // K-39、K-40: accept の書き方
  async hmr_accept_forms() {
    const forms = {
      control: `if (import.meta.hot) import.meta.hot.accept()`,
      alias: `const hot = import.meta.hot\nif (hot) hot.accept()`,
      optional_chain: `import.meta.hot?.accept()`,
      space_before_dot: `if (import.meta.hot) import.meta.hot .accept()`,
      space_before_paren: `if (import.meta.hot) import.meta.hot.accept ()`,
      newline_chain: `if (import.meta.hot) import.meta\n  .hot.accept()`,
      in_comment_only: `// import.meta.hot.accept()`,
      in_string_only: `const s = "import.meta.hot.accept()"`,
      destructured: `if (import.meta.hot) { const { accept } = import.meta.hot; accept.call(import.meta.hot) }`,
      dynamic_dep: `import './g.js'\nconst dep = './g.js'\nif (import.meta.hot) import.meta.hot.accept(dep, () => console.log('dep cb'))`,
      template_dep: 'import "./g.js"\nif (import.meta.hot) import.meta.hot.accept(`./g.js`, () => console.log("dep cb"))',
      missing_dep: `if (import.meta.hot) import.meta.hot.accept('./nope.js', () => console.log('dep cb'))`,
      indirect_dep: `import './h.js'\nif (import.meta.hot) import.meta.hot.accept('./i.js', () => console.log('indirect dep cb'))`,
      not_imported_dep: `if (import.meta.hot) import.meta.hot.accept('./g.js', () => console.log('dep cb'))`,
    }
    const o = {}
    for (const [name, code] of Object.entries(forms)) {
      const src = (v) => `console.log('f ${name} v${v}')\n${code}\n`
      o[name] = await scene({ 'main.js': `import './f.js'\nconsole.log('main run')\n`, 'f.js': src(1), 'g.js': `console.log('g v1')\n`, 'h.js': `import './i.js'\n`, 'i.js': `console.log('i v1')\n` }, {}, async (x) => {
        const initial = x.log.filter((l) => /error|warn|PAGEERROR/i.test(l)); const startup = x.s.logs.filter((l) => /warn|error/.test(l)).map(short)
        const target = name === 'indirect_dep' ? 'i.js' : /dep$/.test(name) && name !== 'missing_dep' ? 'g.js' : 'f.js'
        const r = await x.step(() => x.edit(target, target === 'f.js' ? src(2) : `console.log('${target[0]} v2')\n`), 1000)
        return { edited: target, result: r.reloads ? `全体の再読み込み ${r.reloads} 回` : 'その場で更新、または何も起きない', browser: r.browser.filter((l) => !/connecting|connected/.test(l)).slice(0, 5), server: r.server.slice(0, 2), startupWarnings: [...initial, ...startup].slice(0, 2) }
      })
    }
    return o
  },
  // F-20〜F-22、P-11: forwardConsole
  async forward_console() {
    const o = {}
    const main = `console.log('L1 log'); console.info('I1 info'); console.warn('W1 warn'); console.error('E1 error'); console.debug('D1 debug')\nwindow.go = (what) => {\n  if (what === 'throw') setTimeout(() => { throw new Error('uncaught boom') })\n  if (what === 'reject') Promise.reject(new Error('unhandled rejection boom'))\n  if (what === 'loop') for (let i = 0; i < 3000; i++) console.error('loop error ' + i)\n  if (what === 'circular') { const a = { name: 'circ' }; a.self = a; console.error('circular', a) }\n  if (what === 'huge') console.error('huge', 'x'.repeat(3e6))\n  if (what === 'secret') console.error('token=abc123', document.cookie, { password: 'hunter2' })\n}\n`
    for (const [name, fc] of Object.entries({ default_here: undefined, true: true, false: false, errors_only: { unhandledErrors: true, logLevels: [] }, log_level: { logLevels: ['log'] } })) {
      o[name] = await scene({ 'main.js': main }, { server: fc === undefined ? { forwardConsole: undefined } : { forwardConsole: fc } }, async (x) => {
        const r = { resolved: JSON.stringify(x.s.server.config.server.forwardConsole), initial_server: x.s.logs.map(short).filter((l) => !/ready|Local|Network/.test(l)).slice(0, 8) }
        if (name === 'true') {
          for (const what of ['throw', 'reject', 'circular', 'secret']) { const n = x.s.logs.length; await x.page.evaluate((w) => window.go(w), what); await sleep(400); r[what] = x.s.logs.slice(n).map((l) => String(l).replace(/\s+/g, ' ').slice(0, 260)).slice(0, 3) }
          { const n = x.s.logs.length; const t0 = Date.now(); await x.page.evaluate(() => window.go('loop')); await sleep(1500); r.loop_3000 = { serverLines: x.s.logs.length - n, ms: Date.now() - t0 } }
          { const n = x.s.logs.length; await x.page.evaluate(() => window.go('huge')); await sleep(1500); const got = x.s.logs.slice(n); r.huge_3mb = { serverLines: got.length, firstLen: got[0]?.length, socketsClosed: x.sockets.map((s) => s.closed) } }
          // 切断中の記録
          await x.stopServer(); await sleep(500); await x.page.evaluate(() => console.error('E while down')); await sleep(300)
          const s2 = await x.restartServer(); await sleep(3000); r.error_while_down_then_restart = s2.logs.map(short).filter((l) => /while down/.test(l))
        }
        return r
      })
    }
    return o
  },
  // K-07: ws.timeout の値と ping の頻度
  async ws_timeout_ping() {
    const o = {}
    for (const [name, timeout] of Object.entries({ default: undefined, t_1000: 1000, t_neg: -5, t_2p31: 2 ** 31, t_str: '30s', t_inf: Infinity, t_nan: NaN })) {
      o[name] = await scene({ 'main.js': `console.log('main')\n` }, { server: timeout === undefined ? {} : { ws: { timeout } } }, async (x) => { const s0 = x.sockets.map((s) => s.sent); await sleep(2500); return { framesSentIn2500ms: x.sockets.map((s, i) => s.sent - (s0[i] ?? 0)), sockets: x.sockets.length } })
    }
    return o
  },
  // K-08、K-18、K-19、W-12: クライアントの接続先が不正なとき
  async ws_client_target() {
    const o = {}
    for (const [name, ws] of Object.entries({ clientPort_wrong: { clientPort: 16999 }, clientPort_neg: { clientPort: -1 }, clientPort_str: { clientPort: 'abc' }, protocol_http: { protocol: 'http' }, protocol_colon: { protocol: 'wss:' }, host_wrong: { host: 'no-such-host.invalid' }, path_custom: { path: '/custom-hmr' }, path_noslash: { path: 'hmr' } })) {
      o[name] = await scene({ 'main.js': `console.log('main v1')\nif (import.meta.hot) import.meta.hot.accept()\n` }, { server: { ws } }, async (x) => { await sleep(1500); const r = await x.step(() => x.edit('main.js', `console.log('main v2')\nif (import.meta.hot) import.meta.hot.accept()\n`), 1000); return { log: x.log.slice(0, 7), sockets: x.sockets.map((s) => `${s.url.slice(0, 70)} closed=${s.closed}`), hmrWorks: r.browser.some((l) => /main v2/.test(l)), reloads: x.loads - 1 } })
    }
    return o
  },
}
await runAll(probes, new URL('./results/p5.json', import.meta.url).pathname)
if (hungCloses.length) console.log('server.close() が終わらなかった場面:', hungCloses)
await browser.close()
process.exit(0)
