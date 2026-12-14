// 試行 9 確認用 3 回目: CLI の引数と終了コード、起動の排他(ロック)、終了、再起動
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { mkproj, req, occupy, sleep, runAll } from './lib.mjs'

const BIN = '/tmp/vite-work/pkg/node_modules/vite/bin/vite.js'
const strip = (s) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
// CLI を子プロセスで動かす。until に一致する出力が出るか ms が過ぎたら止める(stop: false なら返すだけ)
export function cli(args, { cwd, env = {}, ms = 6000, until = /Local:|ready in/, stop = true, settle = 300 } = {}) {
  return new Promise((resolve) => {
    const child = spawn('node', [BIN, ...args], { cwd, env: { ...process.env, NO_COLOR: '1', ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
    let out = '', err = '', done = false, matched = false
    const t0 = Date.now()
    const finish = (how) => {
      if (done) return
      done = true
      clearTimeout(timer)
      const o = strip(out)
      const m = o.match(/Local:\s+(\S+)/)
      resolve({ how, matched, ms: Date.now() - t0, url: m?.[1], out: o.trim().split('\n').slice(0, 14).join('\n').slice(0, 900), err: strip(err).trim().split('\n').slice(0, 8).join('\n').slice(0, 700), child })
    }
    const check = () => { if (!matched && until && until.test(strip(out))) { matched = true; setTimeout(() => { if (stop) { child.kill('SIGTERM') } else finish('running') }, settle) } }
    child.stdout.on('data', (d) => { out += d; check() })
    child.stderr.on('data', (d) => { err += d })
    child.on('exit', (code, sig) => finish(matched && stop ? `ready, then stopped (${code ?? sig})` : `exit ${code ?? sig}`))
    const timer = setTimeout(() => { if (stop) { child.kill('SIGKILL'); finish('no ready output; killed after ' + ms + ' ms') } else finish('running (no ready output)') }, ms)
  })
}
const brief = (r) => { const { child, ...rest } = r; return rest }
const waitExit = (child, ms = 5000) => new Promise((res) => { if (child.exitCode !== null || child.signalCode) return res(child.exitCode ?? child.signalCode); const t = setTimeout(() => res('still running after ' + ms + ' ms'), ms); child.once('exit', (c, s) => { clearTimeout(t); res(c ?? s) }) })
const base = () => mkproj({ 'index.html': '<!doctype html><script type="module" src="/main.js"></script>', 'main.js': 'console.log(1)\n', 'package.json': '{"name":"t","private":true,"type":"module"}' }, 'cli')

const probes = {
  // K-04、K-29〜K-34、F-15: CLI の引数
  async cli_args() {
    const o = {}
    const cases = {
      'port_abc': ['--port', 'abc'], 'port_0': ['--port', '0'], 'port_-1': ['--port=-1'], 'port_99999': ['--port', '99999'], 'port_5173.5': ['--port', '15173.5'],
      'port_1e4': ['--port', '1e4'], 'port_0x4000': ['--port', '0x4000'], 'port_empty': ['--port', ''], 'port_missing_value': ['--port'], 'port_twice': ['--port', '15301', '--port', '15302'],
      'typo_prot': ['--prot', '15303'], 'typo_strictport': ['--port', '15304', '--strictport'], 'unknown_flag': ['--nope'],
      'logLevel_debug': ['--port', '15305', '--logLevel', 'debug'], 'logLevel_silent': ['--port', '15306', '--logLevel', 'silent'], 'logLevel_INFO': ['--port', '15307', '--logLevel', 'INFO'],
      'mode_empty': ['--port', '15308', '--mode', ''], 'mode_path': ['--port', '15309', '--mode', '../x'], 'mode_local': ['--port', '15310', '--mode', 'local'], 'mode_space': ['--port', '15311', '--mode', 'a b'], 'mode_missing_value': ['--port', '15312', '--mode'],
      'host_eq_false': ['--port', '15313', '--host=false'], 'host_eq_true': ['--port', '15314', '--host=true'], 'host_bare': ['--port', '15315', '--host'], 'host_empty': ['--port', '15316', '--host', ''], 'host_0': ['--port', '15317', '--host', '0'],
      'configLoader_foo': ['--port', '15318', '--configLoader', 'foo'], 'root_missing': ['./nope', '--port', '15319'], 'root_is_file': ['./main.js', '--port', '15320'], 'unknown_command': ['start', '--port', '15321'],
      'cors_flag': ['--port', '15322', '--cors'], 'cors_false': ['--port', '15323', '--cors=false'], 'config_missing': ['--port', '15324', '--config', 'nope.config.js'], 'base_noslash': ['--port', '15325', '--base', 'sub'],
      'open_flag_no_browser': ['--port', '15326', '--open'], 'force': ['--port', '15327', '--force'], 'help': ['--help'], 'version': ['--version'],
    }
    for (const [name, args] of Object.entries(cases)) {
      const dir = base()
      const env = name.startsWith('open') ? { BROWSER: '/nonexistent-browser' } : {}
      const r = await cli(args, { cwd: dir, env, ms: 5000, stop: false, until: /Local:|ready in/, settle: 400 })
      const rec = { how: r.how, url: r.url, out: r.out.slice(0, 260), err: r.err.slice(0, 300) }
      if (r.how.startsWith('running') && r.url) {
        const port = Number(new URL(r.url).port)
        if (name.startsWith('cors')) rec.acao = (await req(port, '/main.js', { headers: { Origin: 'https://evil.example' } })).headers['access-control-allow-origin'] ?? '(なし)'
        if (name.startsWith('mode') || name === 'root_missing' || name === 'unknown_command' || name === 'root_is_file') rec.index = (await req(port, '/')).status
        if (name.startsWith('host')) rec.listen = await new Promise((res) => { const s = net.connect(port, '127.0.0.2', () => { s.destroy(); res('127.0.0.2 でも受ける') }); s.on('error', (e) => res('127.0.0.2 は ' + e.code)) })
      }
      if (r.child.exitCode === null) { r.child.kill('SIGTERM'); rec.exitAfterSigterm = await waitExit(r.child) }
      o[name] = rec
    }
    return o
  },
  // W-04、K-04: strictPort の終了コード、使用中のポートと CLI
  async cli_port_in_use() {
    const o = {}
    const s = await occupy(15400, '127.0.0.1')
    const d1 = base()
    const r1 = await cli(['--port', '15400'], { cwd: d1, stop: false })
    o.fallback = { how: r1.how, url: r1.url, out: r1.out.slice(0, 200) }
    if (r1.child.exitCode === null) { r1.child.kill('SIGTERM'); await waitExit(r1.child) }
    const r2 = await cli(['--port', '15400', '--strictPort'], { cwd: base(), stop: false })
    o.strict = { how: r2.how, err: r2.err.slice(0, 300), out: r2.out.slice(0, 200) }
    if (r2.child.exitCode === null) { r2.child.kill('SIGTERM'); await waitExit(r2.child) }
    s.close()
    return o
  },
  // F-37、W-31、W-32、N-21: 起動の排他
  async lock() {
    const o = {}
    const dir = base()
    const a = await cli(['--port', '15500'], { cwd: dir, stop: false })
    o.first = { how: a.how, url: a.url }
    const lockDir = path.join(dir, 'node_modules/.vite/lock')
    o.lockFiles = fs.existsSync(lockDir) ? fs.readdirSync(lockDir).map((f) => f + ' ' + fs.readFileSync(path.join(lockDir, f), 'utf8').slice(0, 300)) : '(lock ディレクトリーなし)'
    const b = await cli(['--port', '15501'], { cwd: dir, stop: false, ms: 4000 })
    o.second_same = { how: b.how, out: b.out.slice(0, 200), err: b.err.slice(0, 500) }
    if (b.child.exitCode === null) { b.child.kill('SIGTERM'); await waitExit(b.child) }
    const c = await cli(['--port', '15502', '--bypass-lock'], { cwd: dir, stop: false, ms: 4000 })
    o.second_bypass = { how: c.how, url: c.url, err: c.err.slice(0, 300) }
    if (c.child.exitCode === null) { c.child.kill('SIGTERM'); await waitExit(c.child) }
    const d = await cli(['--port', '15503', '--mode', 'staging'], { cwd: dir, stop: false, ms: 4000 })
    o.second_other_mode = { how: d.how, url: d.url, err: d.err.slice(0, 300) }
    if (d.child.exitCode === null) { d.child.kill('SIGTERM'); await waitExit(d.child) }
    const e = await cli(['serve', '--port', '15504'], { cwd: dir, stop: false, ms: 4000 })
    o.second_alias_serve = { how: e.how, url: e.url, err: e.err.slice(0, 200) }
    if (e.child.exitCode === null) { e.child.kill('SIGTERM'); await waitExit(e.child) }
    const f = await cli(['build'], { cwd: dir, stop: false, ms: 8000, until: /built in/ })
    o.build_while_dev = { how: f.how, out: f.out.slice(0, 200), err: f.err.slice(0, 300) }
    if (f.child.exitCode === null) { await waitExit(f.child, 3000) }
    const g = await cli(['preview', '--port', '15505'], { cwd: dir, stop: false, ms: 4000 })
    o.preview_while_dev = { how: g.how, url: g.url, err: g.err.slice(0, 300) }
    if (g.child.exitCode === null) { g.child.kill('SIGTERM'); await waitExit(g.child) }
    // JS API は排他しないか
    const viteMod = await import('/tmp/vite-work/pkg/node_modules/vite/dist/node/index.js')
    try { const s2 = await viteMod.createServer({ root: dir, configFile: false, logLevel: 'silent', server: { port: 15506 } }); await s2.listen(); o.js_api_while_cli = 'JS API の createServer は起動した(ポート ' + s2.httpServer.address().port + ')'; await s2.close() } catch (err) { o.js_api_while_cli = 'threw ' + err.message.slice(0, 200) }
    // 異常終了で残ったロック
    a.child.kill('SIGKILL'); await waitExit(a.child)
    o.lockFiles_after_kill9 = fs.existsSync(lockDir) ? fs.readdirSync(lockDir) : []
    const h = await cli(['--port', '15507'], { cwd: dir, stop: false, ms: 4000 })
    o.after_kill9 = { how: h.how, url: h.url, err: h.err.slice(0, 300) }
    // 正常終了でロックが消えるか
    if (h.child.exitCode === null) { h.child.kill('SIGTERM'); o.sigterm_exit = await waitExit(h.child) }
    o.lockFiles_after_sigterm = fs.existsSync(lockDir) ? fs.readdirSync(lockDir) : []
    // 生きている別のプロセスの pid を書いた偽のロック(pid の再利用にあたる)
    fs.mkdirSync(lockDir, { recursive: true })
    const names = o.lockFiles_after_kill9
    // 同時に 2 つ起動
    const dir2 = base()
    const [x, y] = await Promise.all([cli(['--port', '15510'], { cwd: dir2, stop: false, ms: 5000 }), cli(['--port', '15511'], { cwd: dir2, stop: false, ms: 5000 })])
    o.simultaneous = [{ how: x.how, url: x.url, err: x.err.slice(0, 160) }, { how: y.how, url: y.url, err: y.err.slice(0, 160) }]
    for (const r of [x, y]) if (r.child.exitCode === null) { r.child.kill('SIGTERM'); await waitExit(r.child) }
    // 別の root を引数で渡した 2 つ(同じ cwd)
    const dir3 = base(); const dir4 = base()
    const [p, q] = await Promise.all([cli([dir3, '--port', '15512'], { cwd: dir3, stop: false, ms: 5000 }), cli([dir4, '--port', '15513'], { cwd: dir3, stop: false, ms: 5000 })])
    o.different_roots = [{ how: p.how, url: p.url }, { how: q.how, url: q.url, err: q.err.slice(0, 160) }]
    for (const r of [p, q]) if (r.child.exitCode === null) { r.child.kill('SIGTERM'); await waitExit(r.child) }
    // cacheDir を消せない、書けないとき
    const dir5 = base(); fs.mkdirSync(path.join(dir5, 'node_modules'), { recursive: true }); fs.writeFileSync(path.join(dir5, 'node_modules/.vite'), 'file, not dir')
    const z = await cli(['--port', '15514'], { cwd: dir5, stop: false, ms: 4000 })
    o.cacheDir_is_file = { how: z.how, url: z.url, err: z.err.slice(0, 300) }
    if (z.child.exitCode === null) { z.child.kill('SIGTERM'); await waitExit(z.child) }
    return o
  },
  // W-35: 終了。処理中の要求があるときの SIGTERM、標準入力の q
  async exit_paths() {
    const o = {}
    const dir = base()
    fs.writeFileSync(path.join(dir, 'vite.config.js'), `export default { plugins: [{ name: 'slow', configureServer(s) { s.middlewares.use('/slow', (rq, rs) => { setTimeout(() => rs.end('slow done'), 3000) }) } }] }`)
    const a = await cli(['--port', '15600'], { cwd: dir, stop: false })
    const t0 = Date.now()
    const pending = req(15600, '/slow', { timeout: 8000 })
    await sleep(300)
    a.child.kill('SIGTERM')
    o.sigterm_with_inflight = { exit: await waitExit(a.child, 8000), exitMs: Date.now() - t0, inflight: await pending }
    const b = await cli(['--port', '15601'], { cwd: dir, stop: false })
    const t1 = Date.now(); const pending2 = req(15601, '/slow', { timeout: 8000 }); await sleep(300)
    b.child.stdin.write('q\n')
    o.q_enter_with_inflight = { exit: await waitExit(b.child, 8000), exitMs: Date.now() - t1, inflight: await pending2 }
    const c = await cli(['--port', '15602'], { cwd: dir, stop: false })
    c.child.stdin.end()
    o.stdin_closed = { exit: await waitExit(c.child, 2500) }
    if (c.child.exitCode === null) { c.child.kill('SIGINT'); o.sigint = await waitExit(c.child) }
    const d = await cli(['--port', '15603'], { cwd: dir, stop: false })
    d.child.kill('SIGHUP'); o.sighup = await waitExit(d.child, 3000)
    if (d.child.exitCode === null && !d.child.signalCode) { d.child.kill('SIGKILL') }
    return o
  },
  // F-54、W-36、N-19、P-08、P-12: 再起動
  async restart() {
    const o = {}
    const mk = (extra = '') => { const dir = base(); fs.writeFileSync(path.join(dir, 'vite.config.js'), `export default { ${extra} }`); fs.writeFileSync(path.join(dir, '.env'), 'VITE_A=1\n'); fs.writeFileSync(path.join(dir, 'main.js'), 'console.log(import.meta.env.VITE_A)\n'); return dir }
    const run = async (dir, port, extraArgs = []) => {
      const child = spawn('node', [BIN, '--port', String(port), ...extraArgs], { cwd: dir, env: { ...process.env, NO_COLOR: '1' }, stdio: ['pipe', 'pipe', 'pipe'] })
      let out = ''; child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d))
      for (let i = 0; i < 50 && !/Local:/.test(out); i++) await sleep(100)
      return { child, get out() { return strip(out) }, mark() { const n = out.length; return () => strip(out.slice(n)).trim().split('\n').slice(0, 8).join(' | ').slice(0, 500) } }
    }
    const envVal = async (port) => { const r = await req(port, '/main.js', { raw: true }); return r.err || (r.body.match(/VITE_A["']?\s*:\s*"([^"]*)"/)?.[1] ?? r.body.match(/console\.log\(([^)]*)\)/)?.[1] ?? r.body.slice(0, 120)) }
    // .env を変えたら自動で再起動するか
    { const dir = mk(); const s = await run(dir, 15700); const before = await envVal(15700); const m = s.mark(); fs.writeFileSync(path.join(dir, '.env'), 'VITE_A=2\n'); await sleep(1500)
      o.env_change_default = { before, after: await envVal(15700), log: m() }
      // 不正な設定で再起動
      const m2 = s.mark(); fs.writeFileSync(path.join(dir, 'vite.config.js'), 'export default { server: { port: 15700 } ,,, }'); await sleep(1500)
      o.config_syntax_error = { log: m2(), alive: s.child.exitCode === null, stillServing: (await req(15700, '/main.js')).status ?? 'no response' }
      const m3 = s.mark(); fs.writeFileSync(path.join(dir, 'vite.config.js'), 'export default { }'); await sleep(1500)
      o.config_fixed = { log: m3(), alive: s.child.exitCode === null, serving: (await req(15700, '/main.js')).status ?? 'no response' }
      // 設定が実行時に例外
      const m4 = s.mark(); fs.writeFileSync(path.join(dir, 'vite.config.js'), 'throw new Error("boom in config")'); await sleep(1500)
      o.config_throws = { log: m4(), alive: s.child.exitCode === null, stillServing: (await req(15700, '/main.js')).status ?? 'no response' }
      // 設定のポートを使用中のポートに変える
      const occ = await occupy(15701, '127.0.0.1')
      const m5 = s.mark(); fs.writeFileSync(path.join(dir, 'vite.config.js'), 'export default { server: { port: 15701, strictPort: true } }'); await sleep(1500)
      o.config_port_to_busy_strict = { log: m5(), alive: s.child.exitCode === null, old: (await req(15700, '/main.js')).status ?? 'no response' }
      occ.close()
      // 設定のファイルを消す
      const m6 = s.mark(); fs.rmSync(path.join(dir, 'vite.config.js')); await sleep(1500)
      o.config_deleted = { log: m6(), alive: s.child.exitCode === null, serving: (await req(15700, '/main.js')).status ?? 'no response' }
      s.child.kill('SIGTERM'); await waitExit(s.child) }
    // watch: null のとき
    { const dir = mk('server: { watch: null }'); const s = await run(dir, 15710); const before = await envVal(15710); const m = s.mark(); fs.writeFileSync(path.join(dir, '.env'), 'VITE_A=2\n'); await sleep(1200)
      const afterEnv = await envVal(15710); const l1 = m(); const m2 = s.mark(); fs.writeFileSync(path.join(dir, 'vite.config.js'), 'export default { server: { watch: null }, define: { X: 1 } }'); await sleep(1200)
      const m3 = s.mark(); fs.writeFileSync(path.join(dir, 'main.js'), 'console.log("edited", import.meta.env.VITE_A)\n'); await sleep(800)
      o.watch_null = { before, afterEnv, envLog: l1, configLog: m2(), afterSourceEdit: (await req(15710, '/main.js', { raw: true })).body.slice(0, 60), sourceLog: m3() }
      s.child.kill('SIGTERM'); await waitExit(s.child) }
    // 自動で繰り上がったポートは再起動の後も同じか。処理中のプロキシの要求は再起動でどうなるか
    { const dir = mk(`server: { proxy: { '/api': 'http://127.0.0.1:15790' } }`)
      const http = await import('node:http'); let seen = 0
      const target = http.createServer((rq, rs) => { seen++; setTimeout(() => rs.end('target done'), 2500) }).listen(15790, '127.0.0.1')
      const occ = await occupy(15720, '127.0.0.1'); const s = await run(dir, 15720); const url1 = s.out.match(/Local:\s+(\S+)/)?.[1]
      const pending = req(15721, '/api/x', { timeout: 6000 }); await sleep(300)
      occ.close(); await sleep(100)
      const m = s.mark(); fs.writeFileSync(path.join(dir, '.env'), 'VITE_A=3\n'); await sleep(1500)
      o.restart_port_and_inflight = { url_before: url1, log: m(), on15720: (await req(15720, '/main.js')).status ?? 'no response', on15721: (await req(15721, '/main.js')).status ?? 'no response', inflightProxy: await pending, targetSaw: seen }
      target.close(); s.child.kill('SIGTERM'); await waitExit(s.child) }
    // r + enter の再起動、設定に書いた server.port が変わったとき
    { const dir = mk('server: { port: 15730 }'); const child = spawn('node', [BIN], { cwd: dir, env: { ...process.env, NO_COLOR: '1' }, stdio: ['pipe', 'pipe', 'pipe'] }); let out = ''; child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d))
      for (let i = 0; i < 50 && !/Local:/.test(out); i++) await sleep(100)
      const n = out.length; fs.writeFileSync(path.join(dir, 'vite.config.js'), 'export default { server: { port: 15731 } }'); await sleep(1500)
      o.config_port_changed = { log: strip(out.slice(n)).trim().replace(/\n/g, ' | ').slice(0, 300), old15730: (await req(15730, '/main.js')).status ?? 'no response', new15731: (await req(15731, '/main.js')).status ?? 'no response' }
      child.kill('SIGTERM'); await waitExit(child) }
    return o
  },
}
await runAll(probes, new URL('./results/p3.json', import.meta.url).pathname)
process.exit(0)
