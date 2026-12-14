// 試行 9 確認用 4 回目: 環境変数(.env、mode、HTML の置き換え)と、2 回目までの追いかけ
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import net from 'node:net'
import { spawn, execFileSync } from 'node:child_process'
import { mkproj, req, sleep, start, attempt, runAll, vite } from './lib.mjs'

const BIN = '/tmp/vite-work/pkg/node_modules/vite/bin/vite.js'
const CHILD = new URL('./child-env.mjs', import.meta.url).pathname
function child(spec, env = {}) {
  const e = { ...process.env, ...env }
  for (const k of Object.keys(env)) if (env[k] === undefined) delete e[k]
  delete e.NODE_ENV
  for (const [k, v] of Object.entries(env)) if (v !== undefined) e[k] = v
  try {
    const out = execFileSync('node', [CHILD, JSON.stringify(spec)], { env: e, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] })
    const line = out.split('\n').find((l) => l.startsWith('@@'))
    return line ? JSON.parse(line.slice(2)) : { noOutput: out.slice(0, 300) }
  } catch (err) { return { childFailed: String(err.stderr || err.message).slice(0, 300) } }
}
const MAIN = `console.log("SOME", import.meta.env.VITE_SOME_KEY)
console.log("DB", import.meta.env.DB_PASSWORD)
console.log("MODE", import.meta.env.MODE, "DEV", import.meta.env.DEV, "PROD", import.meta.env.PROD, "SSR", import.meta.env.SSR, "BASE", import.meta.env.BASE_URL)
const k = "VITE_SOME_KEY"; console.log("DYN", import.meta.env[k])
console.log("ALL", JSON.stringify(import.meta.env))
console.log("NODE_ENV", process.env.NODE_ENV)
`
const HTML = (body = '') => `<!doctype html><html><body>${body}<script type="module" src="/main.js"></script></body></html>`
const proj = (files) => mkproj({ 'index.html': HTML(), 'main.js': MAIN, 'package.json': '{"name":"t","private":true,"type":"module"}', ...files }, 'env')
const codeBrief = (c) => (c ?? '').replace(/\n/g, ' ⏎ ').slice(0, 520)

const probes = {
  // V-06、V-07、F-52、F-53: 優先順位
  async env_precedence() {
    const o = {}
    const dir = proj({ '.env': 'VITE_P=env\nVITE_ONLY_ENV=1\nVITE_L=env\nVITE_E=file\n', '.env.local': 'VITE_P=local\nVITE_L=local\n', '.env.development': 'VITE_P=dev\nVITE_L=dev\nVITE_D=dev\n', '.env.development.local': 'VITE_P=devlocal\n' })
    o.files_only = child({ command: 'loadEnv', dir }).env
    o.with_shell = child({ command: 'loadEnv', dir }, { VITE_P: 'shell', VITE_SHELL_ONLY: 'yes', VITE_E: '' }).env
    o.mode_production = child({ command: 'loadEnv', dir, mode: 'production' }).env
    o.mode_empty = child({ command: 'loadEnv', dir, mode: '' })
    o.mode_local = child({ command: 'loadEnv', dir, mode: 'local' })
    o.mode_traversal = child({ command: 'loadEnv', dir: path.join(dir, 'sub-missing'), mode: '/../../x' })
    // シェルにあるだけの VITE_ の変数はクライアントに出るか(dev の import.meta.env)
    const r = child({ command: 'serve', dir }, { VITE_SHELL_ONLY: 'yes', VITE_E: '' })
    o.dev_env_with_shell = r.env
    return o
  },
  // F-55、F-56、F-57、K-36、N-13: 展開
  async env_expand() {
    const o = {}
    const d1 = proj({ '.env': 'KEY=123\nNEW_KEY1=test$foo\nNEW_KEY2=test\\$foo\nNEW_KEY3=test$KEY\nVITE_K1=test$foo\nVITE_K2=test\\$foo\nVITE_K3=test$KEY\n' })
    o.doc_example = child({ command: 'loadEnv', dir: d1, all: ['KEY', 'NEW_KEY1', 'NEW_KEY2', 'NEW_KEY3'] })
    const d2 = proj({ '.env': 'VITE_FOO=foo${VITE_BAR}\nVITE_BAR=bar\n' })
    o.reverse_order = child({ command: 'loadEnv', dir: d2 }).env
    const d3 = proj({ '.env': 'DB_PASSWORD=foobar\nVITE_X=$DB_PASSWORD\nVITE_FROM_LOCAL=${VITE_IN_LOCAL}\nVITE_FROM_MODE=${VITE_IN_MODE}\nVITE_SHELL=$MY_SHELL_SECRET\nVITE_HOME=$HOME\nVITE_UNDEF=a${NOPE}b\nVITE_DEFAULT=${NOPE:-fallback}\nVITE_DEFAULT2=${NOPE-fallback2}\nVITE_SELF=$VITE_SELF\nVITE_SELF2=x${VITE_SELF2}\nVITE_A=$VITE_B\nVITE_B=$VITE_A\nVITE_SQ=\'single $KEYX\'\nVITE_DQ="double $DB_PASSWORD"\nVITE_END=cost$\nVITE_DD=a$$b\nVITE_OPEN=a${b\nVITE_PRICE=$100\nVITE_PW=p@ss$word!\n', '.env.local': 'VITE_IN_LOCAL=fromlocal\n', '.env.development': 'VITE_IN_MODE=frommode\n' })
    o.expansions = child({ command: 'loadEnv', dir: d3 }, { MY_SHELL_SECRET: 'shell-secret-value', HOME: '/home/someone' }).env
    // シェルにある値で .env の値が置き換わる場合の展開(シェルの VITE_BAR を参照)
    o.reverse_with_shell = child({ command: 'loadEnv', dir: d2 }, { VITE_BAR: 'from-shell' }).env
    // 秘密の値が実際にクライアントのコードに出るか
    const r = child({ command: 'build', dir: proj({ '.env': 'DB_PASSWORD=foobar\nVITE_SOME_KEY=$DB_PASSWORD\n' }) })
    o.secret_via_expansion_in_build = /foobar/.test(r.code ?? '') ? 'ビルドの出力に foobar が入った' : 'ビルドの出力に foobar は入っていない'
    return o
  },
  // K-35、K-37、F-51: 書式
  async env_format() {
    const o = {}
    const text = [
      'export VITE_EXPORT=1', 'VITE_SPACES = spaced value ', 'VITE_COLON: colon', 'VITE_SQ=\'single\'', 'VITE_DQ="double"', 'VITE_BT=`back`', 'VITE_MULTI="line1', 'line2"', 'VITE_INLINE=value # comment', 'VITE_HASH=va#lue',
      'VITE_QHASH="va # lue"', 'VITE_DUP=first', 'VITE_DUP=second', 'VITE_EMPTY=', 'VITE_NOEQ', 'VITE_=prefix-only', 'vite_lower=lower', 'VITE-DASH=dash', 'VITE.DOT=dot', 'VITE_UNI=日本語', 'VITE_NL="a\\nb"',
      'VITE_UNCLOSED="never closed', 'VITE_AFTER_UNCLOSED=after', 'VITE_BOOL=true', 'VITE_NUM=123', 'VITE_JSON={"a":1}', ' VITE_LEADING=lead', 'VITE_TAB\t=\ttab', 'VITEX=noUnderscore', 'VITE_EQ=a=b=c',
    ].join('\n') + '\n'
    o.lf = child({ command: 'loadEnv', dir: proj({ '.env': text }) }).env
    const crlf = child({ command: 'loadEnv', dir: proj({ '.env': 'VITE_A=1\r\nVITE_B="two"\r\nVITE_C=three\r\n' }) }).env
    o.crlf = Object.fromEntries(Object.entries(crlf ?? {}).map(([k, v]) => [k, JSON.stringify(v)]))
    o.bom = child({ command: 'loadEnv', dir: proj({ '.env': '﻿VITE_FIRST=1\nVITE_SECOND=2\n' }) }).env
    o.env_is_directory = child({ command: 'loadEnv', dir: (() => { const d = proj({}); fs.mkdirSync(path.join(d, '.env')); return d })() })
    o.envDir_missing = child({ command: 'loadEnv', dir: '/tmp/vite-work/proj/does-not-exist' })
    // 型: 文字列で出るか
    const r = child({ command: 'serve', dir: proj({ '.env': 'VITE_SOME_KEY=123\nVITE_BOOL=true\nDB_PASSWORD=foobar\n' }) })
    o.dev_transform = codeBrief(r.code)
    const b = child({ command: 'build', dir: proj({ '.env': 'VITE_SOME_KEY=123\nVITE_BOOL=true\nDB_PASSWORD=foobar\n' }) })
    o.build_output = codeBrief(b.code)
    return o
  },
  // F-58、F-59、K-38、N-14: HTML の置き換え
  async env_html() {
    const o = {}
    const body = '<h1>%MODE%</h1><p id="a">%VITE_API_URL%</p><p id="b">%NON_EXISTENT%</p><p id="c">%DB_PASSWORD%</p><p id="d">%BASE_URL% %DEV% %PROD% %SSR%</p><p id="e">%vite_api_url% % VITE_API_URL % %%VITE_API_URL%%</p><a id="f" href="%VITE_HREF%">x</a><p id="g">%VITE_HTML%</p><p id="h">%VITE_PCT%</p><!-- %VITE_API_URL% --><script>window.x = "%VITE_JS%"</script><p id="i">100%VITE_API_URL%</p><p id="j">%VITE_EMPTY%</p>'
    const env = 'VITE_API_URL=https://api.test\nDB_PASSWORD=foobar\nVITE_HREF=javascript:alert(1)\nVITE_HTML=<img src=x onerror=alert(1)>\nVITE_PCT=%MODE%\nVITE_JS=";alert(1);//\nVITE_EMPTY=\n'
    const d = mkproj({ 'index.html': HTML(body), 'main.js': 'console.log(1)\n', '.env': env, 'package.json': '{"name":"t","private":true,"type":"module"}' }, 'html')
    const r = child({ command: 'serve', dir: d })
    o.dev = { html: (r.html ?? '').match(/<body>([\s\S]*?)<script type="module"/)?.[1], logs: r.logs }
    const b = child({ command: 'build', dir: d })
    o.build = { html: (b.html ?? '').match(/<body>([\s\S]*?)<\/body>/)?.[1]?.slice(0, 900), logs: b.logs }
    return o
  },
  // F-50、F-60、F-61、F-62、V-08、V-09、V-12: mode と NODE_ENV
  async env_modes() {
    const o = {}
    const pick = (r) => ({ threw: r.threw, mode: r.mode, isProduction: r.isProduction, NODE_ENV_after: r.NODE_ENV, code: codeBrief(r.code).slice(0, 380), logs: r.logs })
    const plain = () => proj({ '.env': 'VITE_SOME_KEY=123\n' })
    o.dev_default = pick(child({ command: 'serve', dir: plain() }))
    o.dev_mode_production = pick(child({ command: 'serve', dir: plain(), mode: 'production' }))
    o.dev_shell_NODE_ENV_production = pick(child({ command: 'serve', dir: plain() }, { NODE_ENV: 'production' }))
    o.dev_dotenv_NODE_ENV_production = pick(child({ command: 'serve', dir: proj({ '.env': 'NODE_ENV=production\nVITE_SOME_KEY=123\n' }) }))
    o.dev_dotenv_mode_NODE_ENV_production = pick(child({ command: 'serve', dir: proj({ '.env.development': 'NODE_ENV=production\n' }) }))
    o.build_default = pick(child({ command: 'build', dir: plain() }))
    o.build_mode_development = pick(child({ command: 'build', dir: plain(), mode: 'development' }))
    o.build_shell_NODE_ENV_development = pick(child({ command: 'build', dir: plain() }, { NODE_ENV: 'development' }))
    o.build_shell_NODE_ENV_other = pick(child({ command: 'build', dir: plain() }, { NODE_ENV: 'other' }))
    o.build_mode_testing_with_file = pick(child({ command: 'build', dir: proj({ '.env.testing': 'NODE_ENV=development\n' }), mode: 'testing' }))
    o.build_dotenv_NODE_ENV_development = pick(child({ command: 'build', dir: proj({ '.env': 'NODE_ENV=development\n' }) }))
    o.build_dotenv_NODE_ENV_other = pick(child({ command: 'build', dir: proj({ '.env': 'NODE_ENV=staging\n' }) }))
    o.build_shell_production_dotenv_development = pick(child({ command: 'build', dir: proj({ '.env': 'NODE_ENV=development\n' }) }, { NODE_ENV: 'production' }))
    o.build_shell_development_dotenv_production = pick(child({ command: 'build', dir: proj({ '.env': 'NODE_ENV=production\n' }) }, { NODE_ENV: 'development' }))
    o.build_mode_empty = pick(child({ command: 'build', dir: plain(), mode: '' }))
    return o
  },
  // V-10: BROWSER
  async env_browser() {
    const o = {}
    const d = proj({ '.env': 'BROWSER=from-dotenv\nBROWSER_ARGS=--from-dotenv\n', '.env.development': 'BROWSER=from-mode-file\n', '.env.local': 'BROWSER=from-local\n' })
    const a = child({ command: 'serve', dir: d }, { BROWSER: undefined, BROWSER_ARGS: undefined }); o.only_files = { BROWSER: a.BROWSER, BROWSER_ARGS: a.BROWSER_ARGS }
    const b = child({ command: 'serve', dir: d }, { BROWSER: 'from-shell' }); o.shell_and_files = { BROWSER: b.BROWSER, BROWSER_ARGS: b.BROWSER_ARGS }
    const c = child({ command: 'serve', dir: d }, { BROWSER: '' }); o.shell_empty = { BROWSER: c.BROWSER }
    return o
  },
  // 追いかけ: プロキシの rewrite の例外と負の時間は CLI のプロセスを落とすか
  async followup_cli_crash() {
    const o = {}
    const run = async (name, cfg, port, pathReq) => {
      const dir = proj({ 'vite.config.js': cfg })
      const c = spawn('node', [BIN, '--port', String(port)], { cwd: dir, env: { ...process.env, NO_COLOR: '1' }, stdio: ['pipe', 'pipe', 'pipe'] })
      let out = ''; c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d))
      for (let i = 0; i < 50 && !/Local:/.test(out); i++) await sleep(100)
      const n = out.length
      const r = await req(port, pathReq, { timeout: 2500 })
      await sleep(400)
      const alive = c.exitCode === null && !c.signalCode
      const after = alive ? (await req(port, '/main.js', { timeout: 2000 })).status ?? 'no response' : '(プロセスは終了済み)'
      o[name] = { request: r.err ?? r.status, exit: alive ? '動いている' : `終了コード ${c.exitCode ?? c.signalCode}`, nextRequest: after, log: out.slice(n).replace(/\x1b\[[0-9;]*m/g, '').trim().split('\n').slice(0, 4).join(' | ').slice(0, 330) }
      if (alive) { c.kill('SIGTERM'); await sleep(200) }
    }
    const target = http.createServer((rq, rs) => rs.end('ok ' + rq.url)).listen(15890, '127.0.0.1')
    await run('rewrite_throws', `export default { server: { proxy: { '/api': { target: 'http://127.0.0.1:15890', rewrite: (p) => { throw new Error('boom in rewrite') } } } } }`, 15801, '/api/x')
    await run('rewrite_returns_number', `export default { server: { proxy: { '/api': { target: 'http://127.0.0.1:15890', rewrite: (p) => 5 } } } }`, 15802, '/api/x')
    await run('proxyTimeout_negative', `export default { server: { proxy: { '/api': { target: 'http://127.0.0.1:15890', proxyTimeout: -1 } } } }`, 15803, '/api/x')
    await run('timeout_string', `export default { server: { proxy: { '/api': { target: 'http://127.0.0.1:15890', timeout: '200' } } } }`, 15804, '/api/x')
    await run('bypass_throws', `export default { server: { proxy: { '/api': { target: 'http://127.0.0.1:15890', bypass: () => { throw new Error('boom in bypass') } } } } }`, 15805, '/api/x')
    await run('configure_throws', `export default { server: { proxy: { '/api': { target: 'http://127.0.0.1:15890', configure: () => { throw new Error('boom in configure') } } } } }`, 15806, '/api/x')
    await run('headers_invalid_value', `export default { server: { headers: { 'X-Test': 'a\\nb' } } }`, 15807, '/main.js')
    await run('port_negative_in_config', `export default { server: { port: -1 } }`, 15808, '/main.js')
    target.close()
    return o
  },
  // 追いかけ: 細かい確認
  async followup_misc() {
    const o = {}
    // W-10: ws: true で転送先が死んでいる、または黙る
    { const silent = net.createServer(() => {}).listen(15891, '127.0.0.1')
      const dir = proj({})
      const { server, port, logs } = await start(dir, { server: { port: 15820, proxy: { '/dead': { target: 'ws://127.0.0.1:15899', ws: true }, '/silent': { target: 'ws://127.0.0.1:15891', ws: true } } } })
      const up = (p, ms = 2500) => new Promise((res) => { const t0 = Date.now(); const s = net.connect(port, '127.0.0.1', () => s.write(`GET ${p} HTTP/1.1\r\nHost: localhost:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`)); let buf = ''; s.on('data', (d) => (buf += d)); s.on('close', () => res({ closedAfterMs: Date.now() - t0, got: buf.slice(0, 80) })); s.on('error', (e) => res({ err: e.code })); setTimeout(() => { res({ stillOpenAfterMs: ms, got: buf.slice(0, 80) }); s.destroy() }, ms) })
      o.ws_proxy_dead_target = await up('/dead'); o.ws_proxy_silent_target = await up('/silent'); o.ws_proxy_logs = logs.filter((l) => /error|proxy/i.test(l)).slice(0, 3)
      await server.close(); silent.close() }
    // /.env?worker などで中身が出ないか
    { const dir = proj({ '.env': 'DB_PASSWORD=foobar-secret\nVITE_SOME_KEY=1\n' })
      const { server, port } = await start(dir, { server: { port: 15821 } })
      o.env_query_leak = {}
      for (const q of ['/.env?worker', '/.env?worker_file&type=module', '/.env?sharedworker', '/.env?worker&inline', '/.env?worker&url', '/.env?import&worker', '/.env?html-proxy&index=0.js', '/.env?direct', '/.env?t=1', '/@id/__x00__/.env', '/.env?import&url']) { const r = await req(port, q, { raw: true }); o.env_query_leak[q] = `${r.status} ${/foobar-secret/.test(r.body) ? '秘密の値あり' : '秘密の値なし'} ${r.body.slice(0, 70).replace(/\n/g, ' ')}` }
      // N-15: 開発中の import.meta.env の中身
      const env = await req(port, '/@vite/env', { raw: true }); const main = await req(port, '/main.js', { raw: true })
      o.dev_env_objects = { viteEnvHasSecret: /foobar-secret/.test(env.body), mainHasSecret: /foobar-secret/.test(main.body), mainEnv: main.body.match(/import\.meta\.env = (\{[^}]*\})/)?.[1] }
      await server.close() }
    // K-07、K-08、K-18、K-19: ws の値がクライアントのコードにどう入るか
    { o.client_values = {}
      const cases = { default: {}, timeout_0: { ws: { timeout: 0 } }, timeout_neg: { ws: { timeout: -5 } }, timeout_2p31: { ws: { timeout: 2 ** 31 } }, timeout_str: { ws: { timeout: '30s' } }, timeout_inf: { ws: { timeout: Infinity } }, clientPort_0: { ws: { clientPort: 0 } }, clientPort_neg: { ws: { clientPort: -1 } }, clientPort_big: { ws: { clientPort: 99999 } }, clientPort_str: { ws: { clientPort: 'abc' } }, protocol_http: { ws: { protocol: 'http' } }, protocol_colon: { ws: { protocol: 'wss:' } }, path_noslash: { ws: { path: 'hmr?x=1' } }, host_url: { ws: { host: 'https://evil.test/x' } }, overlay_str: { ws: { overlay: 'no' } } }
      let p = 15830
      for (const [name, server] of Object.entries(cases)) {
        const r = await attempt(async () => { const s = await start(proj({}), { server: { port: p++, ...server } }); const c = await req(s.port, '/@vite/client', { raw: true, timeout: 5000 }); const full = await new Promise((res) => http.get({ host: '127.0.0.1', port: s.port, path: '/@vite/client', headers: { Host: 'localhost' } }, (rs) => { let b = ''; rs.on('data', (d) => (b += d)); rs.on('end', () => res(b)) })); await s.server.close(); const g = (re) => full.match(re)?.[1]; return { hmrTimeout: g(/const hmrTimeout = ([^;\n]+)/), hmrPort: g(/const hmrPort = ([^;\n]+)/), socketProtocol: g(/const socketProtocol = ([^;\n]+)/), directSocketHost: g(/const directSocketHost = ([^;\n]+)/), serverHost: g(/const serverHost = ([^;\n]+)/), enableOverlay: g(/const enableOverlay = ([^;\n]+)/), warn: s.logs.filter((l) => /warn|error/.test(l)).slice(0, 2) } }, 12000)
        o.client_values[name] = r
      } }
    // K-09、K-22: watch の値を実際に動かす
    { o.watch_runtime = {}
      const cases = { default: undefined, false: false, true: true, array: [], interval_0: { usePolling: true, interval: 0 }, interval_neg: { usePolling: true, interval: -100 }, interval_str: { usePolling: true, interval: '100' }, interval_2p31: { usePolling: true, interval: 2 ** 31 }, ignored_custom: { ignored: ['**/main.js'] } }
      let p = 15860
      for (const [name, watch] of Object.entries(cases)) {
        o.watch_runtime[name] = await attempt(async () => { const dir = proj({}); const s = await start(dir, { server: { port: p++, ...(watch === undefined ? {} : { watch }) } }); let events = 0; s.server.watcher.on('change', () => events++); await req(s.port, '/main.js'); await sleep(400); const cpu0 = process.cpuUsage(); fs.writeFileSync(path.join(dir, 'main.js'), 'console.log("edited")\n'); await sleep(900); const cpu = process.cpuUsage(cpu0); const body = (await req(s.port, '/main.js', { raw: true })).body.slice(0, 40); await s.server.close(); return { changeEvents: events, servedAfterEdit: body.replace(/\n/g, ' '), cpuMsIn900ms: Math.round((cpu.user + cpu.system) / 1000), warn: s.logs.filter((l) => /warn|error/.test(l)).slice(0, 2) } }, 12000)
      } }
    // F-24: node_modules の中と、既定で飛ばすディレクトリー
    { const dir = proj({ 'node_modules/dep/index.js': 'export default 1\n', 'node_modules/dep/package.json': '{"name":"dep","version":"1.0.0","main":"index.js","type":"module"}', 'test-results/a.js': 'export default 1\n', 'sub/a.js': 'export default 1\n' })
      const s = await start(dir, { server: { port: 15880 }, optimizeDeps: { noDiscovery: true, include: [] } }); const seen = []; s.server.watcher.on('change', (f) => seen.push(path.relative(dir, f))); await sleep(400)
      for (const f of ['node_modules/dep/index.js', 'test-results/a.js', 'sub/a.js']) fs.writeFileSync(path.join(dir, f), 'export default 2\n'); await sleep(900)
      o.watch_ignored_default = seen; await s.server.close() }
    // --host '' と --host 0 の待ち受け、--logLevel debug でエラーは出るか
    { const dir = proj({ 'bad.js': 'const = ;\n' })
      const runCli = async (args, port) => { const c = spawn('node', [BIN, '--port', String(port), ...args], { cwd: dir, env: { ...process.env, NO_COLOR: '1' }, stdio: ['pipe', 'pipe', 'pipe'] }); let out = ''; c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d)); await sleep(1500); return { c, get out() { return out.replace(/\x1b\[[0-9;]*m/g, '') } } }
      const tryConnect = (port, host) => new Promise((res) => { const s = net.connect(port, host, () => { s.destroy(); res('接続できた') }); s.on('error', (e) => res(e.code)) })
      const a = await runCli(['--host', ''], 15881); o.cli_host_empty = { '127.0.0.1': await tryConnect(15881, '127.0.0.1'), '127.0.0.2': await tryConnect(15881, '127.0.0.2'), out: a.out.trim().replace(/\n/g, ' | ').slice(0, 160) }; a.c.kill('SIGTERM')
      const b = await runCli(['--host', '0'], 15882); o.cli_host_0 = { '127.0.0.2': await tryConnect(15882, '127.0.0.2'), out: b.out.trim().replace(/\n/g, ' | ').slice(0, 160) }; b.c.kill('SIGTERM')
      const c = await runCli(['--logLevel', 'debug'], 15883); const r = await req(15883, '/bad.js'); await sleep(300); o.cli_logLevel_debug = { badModuleStatus: r.status, output: c.out.trim().slice(0, 200) || '(何も出ない)' }; c.c.kill('SIGTERM')
      const d = await runCli(['--logLevel', 'error'], 15884); const r2 = await req(15884, '/bad.js'); await sleep(300); o.cli_logLevel_error = { badModuleStatus: r2.status, output: d.out.trim().replace(/\n/g, ' | ').slice(0, 200) || '(何も出ない)' }; d.c.kill('SIGTERM')
      await sleep(300) }
    return o
  },
}
await runAll(probes, new URL('./results/p4.json', import.meta.url).pathname)
process.exit(0)
