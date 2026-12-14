// 試行 9 確認用 6 回目: 依存の事前バンドルと、5 回目までの追いかけ
import fs from 'node:fs'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { mkproj, req, sleep, start, attempt, runAll, vite } from './lib.mjs'
import { chromium } from '/tmp/htmx-work/repo/node_modules/playwright-core/index.mjs'

const short = (s) => String(s).replace(/\s+/g, ' ').slice(0, 200)
const pkg = (name, type, code) => ({ [`node_modules/${name}/package.json`]: JSON.stringify({ name, version: '1.0.0', main: 'index.js', ...(type === 'esm' ? { type: 'module' } : {}) }), [`node_modules/${name}/index.js`]: code })
const DEPS = { ...pkg('dep-esm', 'esm', 'export const x = "esm-v1"\n'), ...pkg('dep-cjs', 'cjs', 'module.exports = { y: "cjs-v1" }\n'), ...pkg('dep-late', 'esm', 'export const z = "late-v1"\n'), ...pkg('dep-bad', 'esm', 'export const = ;\n') }
const HTML = '<!doctype html><html><body><script type="module" src="/main.js"></script></body></html>'
const LOCK = JSON.stringify({ name: 't', lockfileVersion: 3, packages: {} })
const MAIN = `import { x } from 'dep-esm'\nimport cjs from 'dep-cjs'\nconsole.log('main', x, cjs.y)\n`
const proj = (files = {}) => mkproj({ 'index.html': HTML, 'package.json': '{"name":"t","private":true,"type":"module"}', 'package-lock.json': LOCK, 'main.js': MAIN, ...DEPS, ...files }, 'dep')
let nextPort = 18000 + (process.pid % 40) * 40
const full = (port, p, timeout = 5000) => req(port, p, { raw: true, timeout })
const imports = (body) => [...(body ?? '').matchAll(/from\s+"([^"]+)"|import\s+"([^"]+)"/g)].map((m) => m[1] ?? m[2])
async function look(port, { timeout = 6000 } = {}) {
  const m = await full(port, '/main.js', timeout)
  const imps = imports(m.body)
  const out = { main: m.err ?? m.status, mainMs: m.ms, imports: imps }
  out.deps = {}
  for (const i of imps.filter((u) => /dep-|linked/.test(u))) { const r = await full(port, i, timeout); out.deps[i] = `${r.err ?? r.status} ${r.headers?.['cache-control'] ?? ''} ${r.ms} ms | ${(r.body ?? '').replace(/\s+/g, ' ').slice(0, 110)}` }
  return out
}
const warnings = (logs) => logs.filter((l) => !/ready in|Local:|Network:/.test(l)).map(short).slice(0, 6)
async function run(files, config, fn) {
  const dir = proj(files)
  const port = nextPort++
  const r = await attempt(async () => { const s = await start(dir, { ...config, server: { port, strictPort: true, forwardConsole: false, ...(config.server ?? {}) } }); try { return await fn({ s, port, dir }) } finally { await Promise.race([s.server.close(), sleep(4000)]) } }, 40000)
  return r
}
let browser
async function withPage(port, fn) {
  browser ??= await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] })
  const ctx = await browser.newContext(); const page = await ctx.newPage(); const log = []; let loads = 0
  page.on('console', (m) => log.push(short(m.text()))); page.on('pageerror', (e) => log.push('PAGEERROR ' + short(e.message))); page.on('load', () => { loads++; log.push(`(ページの読み込み ${loads} 回目)`) })
  const reqs = []; page.on('request', (r) => { if (/dep-|deps\//.test(r.url())) reqs.push(r.url().replace(/^http:\/\/localhost:\d+/, '')) })
  await page.goto(`http://localhost:${port}/`); await sleep(1200)
  try { return await fn({ page, log, reqs, get loads() { return loads } }) } finally { await Promise.race([ctx.close(), sleep(3000)]) }
}

const probes = {
  // F-67、dep:79: 基本の形とキャッシュのヘッダー
  async dep_baseline() {
    const o = {}
    o.dev = await run({}, {}, async ({ s, port, dir }) => {
      const a = await look(port)
      const dep = a.imports.find((i) => /dep-esm/.test(i)) ?? ''
      const noV = await full(port, dep.replace(/\?v=.*/, '')); const wrongV = await full(port, dep.replace(/\?v=.*/, '?v=deadbeef'))
      return { ...a, without_v: `${noV.status} ${noV.headers?.['cache-control'] ?? ''}`, wrong_v: `${wrongV.status} ${wrongV.headers?.['cache-control'] ?? ''} ${(wrongV.body ?? '').slice(0, 60)}`, cacheDir: fs.existsSync(path.join(dir, 'node_modules/.vite/deps')) ? fs.readdirSync(path.join(dir, 'node_modules/.vite/deps')).slice(0, 8) : '(なし)', logs: warnings(s.logs) }
    })
    const dir = proj({})
    await vite.build({ root: dir, configFile: false, logLevel: 'silent', build: { write: false } })
    o.build_creates_cache = fs.existsSync(path.join(dir, 'node_modules/.vite/deps')) ? 'build でも deps のキャッシュができた' : 'build では deps のキャッシュはできない'
    return o
  },
  // W-22: 初回の事前バンドルが失敗する
  async dep_first_run_failure() {
    return run({ 'main.js': `import { x } from 'dep-esm'\nimport { b } from 'dep-bad'\nconsole.log(x, b)\n` }, {}, async ({ s, port }) => { await sleep(800); const a = await look(port); await sleep(500); const again = await look(port); return { first: a, second: again, logs: warnings(s.logs) } })
  },
  // W-23: 事前バンドルの進行中に来た要求
  async dep_in_progress() {
    const o = {}
    const slow = (ms) => ({ name: 'slow-dep', async load(id) { if (id.includes('dep-esm')) await sleep(ms); return null } })
    o.slow_3s = await run({}, { optimizeDeps: { rolldownOptions: { plugins: [slow(3000)] } } }, async ({ s, port }) => { const t0 = Date.now(); const a = await look(port, { timeout: 9000 }); return { totalMs: Date.now() - t0, ...a, logs: warnings(s.logs) } })
    let release; const gate = new Promise((r) => (release = r))
    o.never_finishes = await run({}, { optimizeDeps: { rolldownOptions: { plugins: [{ name: 'hang-dep', async load(id) { if (id.includes('dep-esm')) await gate; return null } }] } } }, async ({ s, port }) => { const t0 = Date.now(); const m = await full(port, '/main.js', 9000); const r = { main: m.err ?? m.status, mainMs: Date.now() - t0, imports: imports(m.body) }; const dep = r.imports.find((i) => /dep-esm/.test(i)); if (dep) { const d = await full(port, dep, 9000); r.dep = `${d.err ?? d.status} ${d.ms} ms` } r.logs = warnings(s.logs); release(); return r })
    return o
  },
  // F-72、W-24、W-25、P-09: 起動後に新しい依存が見つかる
  async dep_new_after_start() {
    const o = {}
    o.raw = await run({ 'main.js': `import { x } from 'dep-esm'\nconsole.log('main', x)\n` }, {}, async ({ s, port, dir }) => {
      const before = await look(port); const oldUrl = before.imports.find((i) => /dep-esm/.test(i))
      const n = s.logs.length
      fs.writeFileSync(path.join(dir, 'main.js'), `import { x } from 'dep-esm'\nimport { z } from 'dep-late'\nconsole.log('main', x, z)\n`)
      await sleep(300); const during = await look(port); await sleep(1500); const after = await look(port)
      const old = await full(port, oldUrl)
      return { before, during, after, old_url_after: `${oldUrl} → ${old.status} ${old.headers?.['cache-control'] ?? ''} ${(old.body ?? '').slice(0, 80)}`, logs: s.logs.slice(n).map(short).slice(0, 8) }
    })
    // ブラウザーで: 走査では見つからない依存(変数の動的 import の先)を起動後に見つける
    o.browser_cold_start = await run({ 'main.js': `import { x } from 'dep-esm'\nconsole.log('main', x)\nconst p = '/lazy' + '.js'\nimport(/* @vite-ignore */ p).then((m) => console.log('lazy loaded', m.z))\n`, 'lazy.js': `export { z } from 'dep-late'\nimport cjs from 'dep-cjs'\nconsole.log('lazy run', cjs.y)\n` }, {}, async ({ s, port }) => withPage(port, async (pg) => { await sleep(2500); return { loads: pg.loads, log: pg.log.slice(0, 14), depRequests: pg.reqs.slice(0, 10), server: warnings(s.logs) } }))
    // 連鎖: 再読み込みのたびに 1 つずつ新しい依存が見つかる
    const chainDeps = {}; for (let i = 1; i <= 4; i++) Object.assign(chainDeps, pkg('chain-' + i, 'esm', `export const c = ${i}\n`))
    const chainFiles = { ...chainDeps, 'main.js': `const p = '/c1' + '.js'\nimport(/* @vite-ignore */ p)\n` }
    for (let i = 1; i <= 4; i++) chainFiles[`c${i}.js`] = `import { c } from 'chain-${i}'\nconsole.log('c${i} run', c)\n${i < 4 ? `const p = '/c${i + 1}' + '.js'\nimport(/* @vite-ignore */ p)\n` : ''}`
    o.browser_chain_of_4 = await run(chainFiles, {}, async ({ s, port }) => withPage(port, async (pg) => { await sleep(6000); return { loads: pg.loads, log: pg.log.filter((l) => /run|読み込み|error|Error/.test(l)).slice(0, 20), server: s.logs.filter((l) => /optimiz|reload/.test(l)).map(short).slice(0, 12) } }))
    return o
  },
  // F-72、P-09: 新しい依存が既存の依存と共通の部分を持つとき(再読み込みが要る場合)
  async dep_shared_chunk() {
    const o = {}
    const shared = { ...pkg('dep-shared', 'esm', 'export const state = { id: Math.random().toString(36).slice(2, 8) }\n'), ...pkg('dep-a', 'esm', `import { state } from 'dep-shared'\nexport const a = () => 'a sees ' + state.id\n`), ...pkg('dep-b', 'esm', `import { state } from 'dep-shared'\nexport const b = () => 'b sees ' + state.id\n`) }
    const files = { ...shared, 'main.js': `import { a } from 'dep-a'\nconsole.log('main:', a())\nwindow.loadLazy = () => { const p = '/lazy' + '.js'; return import(/* @vite-ignore */ p) }\nsetTimeout(() => window.loadLazy(), 600)\n`, 'lazy.js': `import { b } from 'dep-b'\nimport { a } from 'dep-a'\nconsole.log('lazy:', a(), '/', b())\n` }
    for (const hold of [true, false]) {
      o['hold_' + hold] = await run(files, { optimizeDeps: { holdUntilCrawlEnd: hold } }, async ({ s, port }) => withPage(port, async (pg) => { await sleep(3500); return { loads: pg.loads, log: pg.log.filter((l) => /main:|lazy:|読み込み|rror|reload/.test(l)).slice(0, 12), depRequests: pg.reqs.slice(0, 12), server: s.logs.filter((l) => /optimiz|reload/.test(l)).map(short).slice(0, 6) } }))
    }
    // ブラウザーなしで: 古い版のクエリの要求は、再バンドルの後どうなるか
    o.old_query_after_rebundle = await run(files, {}, async ({ s, port }) => { const before = await look(port); const oldUrl = before.imports.find((i) => /dep-a/.test(i)); await full(port, '/lazy.js'); await sleep(1500); const after = await look(port); const old = await full(port, oldUrl); const lazy = await full(port, '/lazy.js'); return { before: before.imports, after: after.imports, lazyImports: imports(lazy.body), old_url: `${oldUrl} → ${old.status} ${old.headers?.['cache-control'] ?? ''} ${(old.body ?? '').replace(/\s+/g, ' ').slice(0, 90)}`, server: s.logs.filter((l) => /optimiz|reload/.test(l)).map(short).slice(0, 6) } })
    return o
  },
  // W-22 の追いかけ: 事前バンドルの失敗は CLI でどう見えるか
  async dep_failure_cli() {
    const BIN = '/tmp/vite-work/pkg/node_modules/vite/bin/vite.js'
    const dir = proj({ 'main.js': `import { x } from 'dep-esm'\nimport { b } from 'dep-bad'\nconsole.log(x, b)\n` })
    const port = nextPort++
    const c = spawn('node', [BIN, '--port', String(port)], { cwd: dir, env: { ...process.env, NO_COLOR: '1' }, stdio: ['pipe', 'pipe', 'pipe'] }); let out = ''; c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d))
    await sleep(2000)
    const alive1 = c.exitCode === null
    const m = alive1 ? await full(port, '/main.js', 3000) : null
    const dep = m ? imports(m.body).find((i) => /dep-esm/.test(i)) : null
    const d = dep ? await full(port, dep, 5000) : null
    await sleep(300)
    const r = { aliveAfterStart: alive1, main: m ? (m.err ?? m.status) : '(終了済み)', goodDep: d ? `${d.err ?? d.status} ${d.ms} ms` : '(なし)', aliveAfterRequests: c.exitCode === null, exitCode: c.exitCode, output: out.replace(/\x1b\[[0-9;]*m/g, '').trim().replace(/\s+/g, ' ').slice(0, 600) }
    if (c.exitCode === null) c.kill('SIGTERM')
    return r
  },
  // V-13、F-69、N-23、F-71: include、exclude、noDiscovery、disabled
  async dep_options() {
    const o = {}
    const cases = { include_and_exclude_same: { include: ['dep-esm'], exclude: ['dep-esm'] }, exclude_cjs: { exclude: ['dep-cjs'] }, noDiscovery_no_include: { noDiscovery: true }, noDiscovery_include_cjs: { noDiscovery: true, include: ['dep-cjs'] }, disabled_true: { disabled: true }, disabled_dev: { disabled: 'dev' }, disabled_false: { disabled: false }, force_true: { force: true } }
    for (const [name, optimizeDeps] of Object.entries(cases)) {
      o[name] = await run({}, { optimizeDeps }, async ({ s, port }) => { await sleep(500); const a = await look(port); const r = { imports: a.imports, deps: a.deps, logs: warnings(s.logs) }; if (/exclude_cjs|noDiscovery_no_include|disabled_true/.test(name)) r.browser = await withPage(port, async (pg) => pg.log.filter((l) => !/connect|404/.test(l)).slice(0, 4)); return r })
    }
    return o
  },
  // K-43、K-44、F-68: include と entries の書き間違い
  async dep_bad_values() {
    const o = {}
    const cases = { include_unresolvable: { include: ['nope-pkg'] }, include_trailing_gt: { include: ['dep-esm >'] }, include_leading_gt: { include: ['> dep-esm'] }, include_nested_missing: { include: ['dep-esm > nope'] }, include_empty_string: { include: [''] }, include_string: { include: 'dep-esm' }, exclude_string: { exclude: 'dep-cjs' }, entries_no_match: { entries: 'nomatch/**/*.html' }, entries_absolute: { entries: '/etc/hostname' }, entries_bang: { entries: '!' }, entries_empty: { entries: '' }, entries_number: { entries: 5 } }
    for (const [name, optimizeDeps] of Object.entries(cases)) {
      o[name] = await run({}, { optimizeDeps }, async ({ s, port }) => { await sleep(600); const a = await look(port); return { main: a.main, imports: a.imports.map((i) => i.replace(/\?v=.*/, '?v=…')), depStatus: Object.values(a.deps).map((d) => d.slice(0, 40)), logs: warnings(s.logs) } })
    }
    o.no_html_at_all = await attempt(async () => { const dir = proj({}); fs.rmSync(path.join(dir, 'index.html')); const port = nextPort++; const s = await start(dir, { server: { port, strictPort: true, forwardConsole: false } }); await sleep(600); const a = await look(port); await s.server.close(); return { main: a.main, imports: a.imports.map((i) => i.replace(/\?v=.*/, '?v=…')), logs: warnings(s.logs) } }, 20000)
    return o
  },
  // F-65、F-66、F-70、N-22、P-10: キャッシュと版のクエリ
  async dep_cache() {
    const o = {}
    const dir = proj({})
    const once = async (label, config = {}) => { const port = nextPort++; const s = await start(dir, { ...config, server: { port, strictPort: true, forwardConsole: false } }); await sleep(400); const a = await look(port); const url = a.imports.find((i) => /dep-esm/.test(i)) ?? ''; const body = Object.entries(a.deps).find(([k]) => /dep-esm/.test(k))?.[1] ?? ''; await s.server.close(); o[label] = { v: url.match(/v=([^&]+)/)?.[1], content: body.match(/esm-v\d+/)?.[0], log: s.logs.filter((l) => /optimiz|Re-optim|Forced/i.test(l)).map(short).slice(0, 2) } }
    await once('run1_cold')
    await once('run2_warm_nothing_changed')
    fs.writeFileSync(path.join(dir, 'node_modules/dep-esm/index.js'), 'export const x = "esm-v2"\n')
    await once('run3_dep_edited_no_force')
    await once('run4_dep_edited_force', { optimizeDeps: { force: true } })
    await once('run5_force_again', { optimizeDeps: { force: true } })
    fs.writeFileSync(path.join(dir, 'node_modules/dep-esm/index.js'), 'export const x = "esm-v3"\n')
    fs.writeFileSync(path.join(dir, 'node_modules/dep-esm/package.json'), JSON.stringify({ name: 'dep-esm', version: '2.0.0', main: 'index.js', type: 'module' }))
    await once('run6_dep_version_bumped_lock_unchanged')
    fs.writeFileSync(path.join(dir, 'package-lock.json'), LOCK + '\n')
    await once('run7_lockfile_whitespace_changed')
    fs.writeFileSync(path.join(dir, 'node_modules/dep-esm/index.js'), 'export const x = "esm-v4"\n')
    fs.writeFileSync(path.join(dir, 'yarn.lock'), '# yarn lockfile v1\n')
    await once('run8_second_lockfile_added')
    fs.writeFileSync(path.join(dir, 'node_modules/dep-esm/index.js'), 'export const x = "esm-v5"\n')
    fs.writeFileSync(path.join(dir, 'yarn.lock'), '# yarn lockfile v1\n# changed\n')
    await once('run9_second_lockfile_changed')
    fs.rmSync(path.join(dir, 'package-lock.json')); fs.rmSync(path.join(dir, 'yarn.lock'))
    fs.writeFileSync(path.join(dir, 'node_modules/dep-esm/index.js'), 'export const x = "esm-v6"\n')
    await once('run10_no_lockfile')
    fs.writeFileSync(path.join(dir, 'node_modules/dep-esm/index.js'), 'export const x = "esm-v7"\n')
    await once('run11_no_lockfile_dep_edited')
    await once('run12_config_define_changed', { define: { __X__: '1' } })
    await once('run13_config_optimizeDeps_changed', { optimizeDeps: { include: ['dep-late'] } })
    return o
  },
  // F-63、F-64: リンクした依存
  async dep_linked() {
    const dir = proj({ 'packages/linked-esm/package.json': '{"name":"linked-esm","version":"1.0.0","type":"module","main":"index.js"}', 'packages/linked-esm/index.js': 'export const l = "linked-esm-v1"\n', 'packages/linked-cjs/package.json': '{"name":"linked-cjs","version":"1.0.0","main":"index.js"}', 'packages/linked-cjs/index.js': 'module.exports = { l: "linked-cjs-v1" }\n', 'main.js': `import { l } from 'linked-esm'\nimport lc from 'linked-cjs'\nconsole.log('main', l, lc.l)\n` })
    fs.symlinkSync(path.join(dir, 'packages/linked-esm'), path.join(dir, 'node_modules/linked-esm')); fs.symlinkSync(path.join(dir, 'packages/linked-cjs'), path.join(dir, 'node_modules/linked-cjs'))
    const port = nextPort++
    const s = await start(dir, { server: { port, strictPort: true, forwardConsole: false } }); await sleep(500)
    const a = await look(port); const b = await withPage(port, async (pg) => pg.log.filter((l) => !/connect|404/.test(l)).slice(0, 4))
    // リンクした依存を変えたら
    const n = s.logs.length; fs.writeFileSync(path.join(dir, 'packages/linked-esm/index.js'), 'export const l = "linked-esm-v2"\n'); await sleep(800)
    const after = await look(port)
    await s.server.close()
    return { imports: a.imports, deps: a.deps, browser: b, after_edit: { deps: after.deps, log: s.logs.slice(n).map(short).slice(0, 3) }, logs: warnings(s.logs.slice(0, n)) }
  },
  // W-26: holdUntilCrawlEnd と、終わらない走査
  async dep_hold() {
    const o = {}
    for (const hold of [true, false]) {
      let release; const gate = new Promise((r) => (release = r))
      o['hold_' + hold] = await run({ 'main.js': `import { x } from 'dep-esm'\nimport './slow.js'\nconsole.log('main', x)\n`, 'slow.js': `console.log('slow')\n` }, { optimizeDeps: { holdUntilCrawlEnd: hold }, plugins: [{ name: 'hang', async transform(code, id) { if (id.endsWith('slow.js')) await gate; return null } }] }, async ({ s, port }) => {
        const t0 = Date.now(); const m = await full(port, '/main.js', 8000); const slowReq = full(port, '/slow.js', 9000); const dep = imports(m.body).find((i) => /dep-esm/.test(i)); const d = dep ? await full(port, dep, 7000) : null
        const r = { main: `${m.err ?? m.status} ${m.ms} ms`, dep: d ? `${d.err ?? d.status} ${d.ms} ms` : '(import なし)', totalMs: Date.now() - t0, logs: warnings(s.logs) }
        release(); await slowReq; return r
      })
    }
    return o
  },
  // 追いかけ: 短い間隔の連続した書き込みで、最後の内容が取りこぼされるか(サーバーだけで確かめる)
  async followup_rapid_writes() {
    const o = {}
    for (const gap of [5, 20, 40, 70, 150]) {
      let stale = 0; const detail = []
      for (let t = 0; t < 6; t++) {
        const dir = mkproj({ 'index.html': HTML, 'main.js': `export const v = "v1"\n`, 'package.json': '{"name":"t","private":true,"type":"module"}' }, 'rapid')
        const port = nextPort++; const s = await start(dir, { server: { port, strictPort: true, forwardConsole: false } })
        await full(port, '/main.js'); await sleep(250)
        fs.writeFileSync(path.join(dir, 'main.js'), `export const v = "v2"\n`); await sleep(gap); fs.writeFileSync(path.join(dir, 'main.js'), `export const v = "v3"\n`)
        await sleep(100); const early = (await full(port, '/main.js')).body.match(/"(v\d)"/)?.[1]
        await sleep(1200); const late = (await full(port, '/main.js')).body.match(/"(v\d)"/)?.[1]
        if (late !== 'v3') stale++
        detail.push(`${early}→${late}`)
        await s.server.close()
      }
      o[`gap_${gap}ms`] = { stale_after_1300ms: `${stale}/6`, served_at_100ms_then_1300ms: detail }
    }
    return o
  },
  // 追いかけ: dispose が終わらないと、ほかのモジュールの更新も止まるか。大きな送信の後の close
  async followup_browser() {
    const o = {}
    const mod = (name, v, extra = '') => `console.log('${name} v${v}')\nif (import.meta.hot) { import.meta.hot.accept(); ${extra} }\n`
    { const dir = mkproj({ 'index.html': HTML, 'package.json': '{"name":"t","private":true,"type":"module"}', 'main.js': `import './a.js'\nimport './b.js'\n`, 'a.js': mod('a', 1, 'import.meta.hot.dispose(() => new Promise(() => {}))'), 'b.js': mod('b', 1) }, 'fu')
      const port = nextPort++; const s = await start(dir, { server: { port, strictPort: true, forwardConsole: false } })
      o.dispose_never_resolves = await withPage(port, async (pg) => { const n = pg.log.length; fs.writeFileSync(path.join(dir, 'a.js'), mod('a', 2)); await sleep(1500); const afterA = pg.log.slice(n); const n2 = pg.log.length; fs.writeFileSync(path.join(dir, 'b.js'), mod('b', 2)); await sleep(1500); return { after_a_edit: afterA, after_b_edit: pg.log.slice(n2), reloads: pg.loads - 1 } })
      await Promise.race([s.server.close(), sleep(4000)]) }
    { const dir = mkproj({ 'index.html': HTML, 'package.json': '{"name":"t","private":true,"type":"module"}', 'main.js': `import './a.js'\nimport './b.js'\n`, 'a.js': mod('a', 1, 'import.meta.hot.dispose(() => { throw new Error("dispose threw") })'), 'b.js': mod('b', 1) }, 'fu')
      const port = nextPort++; const s = await start(dir, { server: { port, strictPort: true, forwardConsole: false } })
      o.dispose_throws = await withPage(port, async (pg) => { const n = pg.log.length; fs.writeFileSync(path.join(dir, 'a.js'), mod('a', 2)); await sleep(1200); const afterA = pg.log.slice(n); const n2 = pg.log.length; fs.writeFileSync(path.join(dir, 'b.js'), mod('b', 2)); await sleep(1200); const afterB = pg.log.slice(n2); const n3 = pg.log.length; fs.writeFileSync(path.join(dir, 'a.js'), mod('a', 3)); await sleep(1200); return { after_a_edit: afterA, after_b_edit: afterB, after_a_edit_again: pg.log.slice(n3), reloads: pg.loads - 1 } })
      await Promise.race([s.server.close(), sleep(4000)]) }
    // server.close() は、接続中のブラウザーがいるとき、大きな送信の後に終わるか
    for (const big of [false, true]) {
      const dir = mkproj({ 'index.html': HTML, 'package.json': '{"name":"t","private":true,"type":"module"}', 'main.js': `window.__hot = import.meta.hot\n` }, 'fu')
      const port = nextPort++; const got = []
      const s = await start(dir, { plugins: [{ name: 'p', configureServer(sv) { sv.ws.on('my:ping', (d) => got.push(typeof d === 'string' ? d.length : 1)) } }], server: { port, strictPort: true, forwardConsole: false } })
      o['close_after_send_' + (big ? '30mb' : 'small')] = await withPage(port, async (pg) => { await pg.page.evaluate((b) => window.__hot.send('my:ping', b ? 'x'.repeat(30e6) : 'x'), big); await sleep(big ? 2500 : 300); const t0 = Date.now(); const r = await Promise.race([s.server.close().then(() => 'closed'), sleep(6000).then(() => '6 秒で終わらない')]); return { serverGot: got, close: `${r} (${Date.now() - t0} ms)` } })
      s.server.httpServer?.closeAllConnections?.()
    }
    return o
  },
  // 追いかけ: 一覧にない logLevel でエラーは出るか、%VITE_TYPO% の警告
  async followup_cli_misc() {
    const o = {}
    const BIN = '/tmp/vite-work/pkg/node_modules/vite/bin/vite.js'
    for (const level of ['debug', 'info', 'error']) {
      const dir = mkproj({ 'index.html': HTML, 'main.js': `import './nope.js'\n`, 'package.json': '{"name":"t","private":true,"type":"module"}' }, 'lvl')
      const port = nextPort++
      const c = spawn('node', [BIN, '--port', String(port), '--logLevel', level], { cwd: dir, env: { ...process.env, NO_COLOR: '1' }, stdio: ['pipe', 'pipe', 'pipe'] }); let out = ''; c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d))
      await sleep(1500); const r = await req(port, '/main.js'); await sleep(400)
      o['logLevel_' + level] = { status: r.status ?? r.err, output: out.replace(/\x1b\[[0-9;]*m/g, '').trim().replace(/\s+/g, ' ').slice(0, 220) || '(何も出ない)' }
      c.kill('SIGTERM'); await sleep(200)
    }
    const CHILD = new URL('./child-env.mjs', import.meta.url).pathname
    const dir = mkproj({ 'index.html': '<!doctype html><html><body><p>%VITE_TYPO%</p><p>%NON_EXISTENT%</p><script type="module" src="/main.js"></script></body></html>', 'main.js': 'console.log(1)\n', '.env': 'VITE_REAL=1\n', 'package.json': '{"name":"t","private":true,"type":"module"}' }, 'typo')
    for (const command of ['serve', 'build']) { const out = execFileSync('node', [CHILD, JSON.stringify({ command, dir })], { encoding: 'utf8' }); const j = JSON.parse(out.split('\n').find((l) => l.startsWith('@@')).slice(2)); o['html_typo_' + command] = { html: (j.html ?? '').match(/<p>.*<\/p>/)?.[0], logs: (j.logs ?? []).filter((l) => /warn/.test(l)) } }
    return o
  },
}
await runAll(probes, new URL('./results/p6.json', import.meta.url).pathname)
await browser?.close()
process.exit(0)
