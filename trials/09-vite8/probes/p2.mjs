// 確認 2: fs のやり直し(公開ディレクトリーの影響を外す)、プロキシ、HTTPS、preview、ミドルウェアモード、open、warmup、設定の解決
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import http from 'node:http'
import { execFileSync } from 'node:child_process'
import { vite, mkproj, start, req, occupy, sleep, attempt, runAll, logger } from './lib.mjs'
const BASE = { 'index.html': '<h1>hi</h1><script type="module" src="/src/main.js"></script>', 'src/main.js': 'export const a = 1\n' }
const P = {}
const leak = (x) => `${x.status || x.err}${/SECRET|OUTSIDE_/.test(x.body || '') ? ' LEAK' : x.status === 200 ? ' (' + (x.body || '').slice(0, 30).replace(/\n/g, ' ') + ')' : ''}`

P.fs2 = async () => {
  const outside = '/tmp/vite-work/outside2-' + process.pid
  fs.mkdirSync(outside, { recursive: true }); fs.writeFileSync(outside + '/secret.txt', 'OUTSIDE_SECRET')
  const root = mkproj({ ...BASE, '.env': 'DB_PASSWORD=ENV_SECRET\n', 'other.html': '<p>other</p>', 'sub/a.js': 'export default 1',
    'src/leak.js': `import env from '../.env?raw'\nexport default env\n`, 'src/leak2.js': `import u from '../.env?url'\nexport default u\n`, 'src/leak3.js': `import u from '../.env?inline'\nexport default u\n`, 'src/leak4.js': `import u from '../.env'\nexport default u\n` })
  fs.symlinkSync(path.join(root, '.env'), path.join(root, 'link-to-env'))
  const R = root, O = outside, up = path.relative(root, outside)
  const out = { deny: {}, traversal: {}, importDeny: {}, cfg: {} }
  const s = await start(root, { server: { port: 25400 } })
  const hit = async (p, srv = s) => leak(await req(srv.port, p, { raw: true }))
  for (const p of ['/.env', '/.env?raw', '/.env?import', '/.env?import&raw', '/.env?url', '/.env?import&url', '/.env?inline', '/.env?import&inline', '/.env?t=1', '/%2eenv', '/%2Eenv?raw', '/.%65nv', '/.env%20', '//.env', '/./.env', '/sub/../.env', '/sub/%2e%2e/.env', '/sub/..%2f.env', '/sub/..%2f.env?raw', '/sub/%2e%2e%2f.env?import&raw', '/.env?raw??', '/.env?.js', '/.env?import&raw&.js', '/.env?worker', '/.env?html-proxy', `/@fs${R}/.env`, `/@fs${R}/.env?import&raw`, `/@fs${R}/sub/../.env?import&raw`, `/@fs${R}/sub/%2e%2e/.env?import&raw`, '/link-to-env', '/link-to-env?raw', '/link-to-env?import&raw', '/link-to-env?url', '/.env?import&raw&t=1', '/.env?import=&raw=', '/.env?raw&import', '/.env?RAW', '/.env?import&RAW', '/.env?import&raw=1', '/.env?import&raw#x', '/.env\\?raw', '/.env?import&inline&raw', '/.env?import&url&inline', '/.env?import&no-inline', '/.env?import&init'])
    out.deny[p.replace(R, '<root>')] = await hit(p)
  for (const p of [`/@fs${R}/${up}/secret.txt`, `/@fs${R}/${up}/secret.txt?raw`, `/@fs${R}/${up}/secret.txt?import&raw`, `/@fs${R}/${up.replace(/\.\./g, '%2e%2e')}/secret.txt?import&raw`, `/@fs${R}/${up.replace(/\//g, '%2f')}%2fsecret.txt?import&raw`, `/${up}/secret.txt?import&raw`, `/sub/${'../' + up}/secret.txt?import&raw`, `/@id/${O}/secret.txt?import&raw`, `/@id/__x00__${O}/secret.txt?import&raw`, `/@fs/${O}/secret.txt?import&raw`, `/@fs//${O}/secret.txt?import&raw`, `/@fs${O}/secret.txt?import&raw&t=1`, `/@fs${O}/secret.txt?import&inline=1.wasm?init`, `/@fs${O}/secret.txt?import&raw?`, `/@fs${O}/secret.txt?raw?import`, `/@fs${O}/secret.txt?import&url`, `/@fs${O}/secret.txt?v=1&import&raw`, `/@fs${O}/secret.txt/?import&raw`, `/@fs${O}/./secret.txt?import&raw`, `/@fs${O}/secret.txt%3fimport&raw`, `/@fs${O}/secret.txt?import&raw&meta.glob`, `/@fs${O}/x/../secret.txt?import&raw`])
    out.traversal[p.replace(R, '<root>').replace(O, '<outside>')] = await hit(p)
  out.importDeny.before_raw = await hit('/.env?import&raw')
  for (const f of ['leak', 'leak2', 'leak3', 'leak4']) out.importDeny[f + '_importer'] = await hit(`/src/${f}.js`)
  out.importDeny.after_raw = await hit('/.env?import&raw'); out.importDeny.after_raw_plain = await hit('/.env?raw'); out.importDeny.after_url = await hit('/.env?import&url'); out.importDeny.after_url_target = await hit('/.env'); out.importDeny.after_inline = await hit('/.env?import&inline'); out.importDeny.after_plain_import = await hit('/.env?import')
  out.importDeny.logs = s.logs.filter((l) => /env/.test(l)).slice(0, 4).map((l) => l.replace(R, '<root>').slice(0, 200))
  await s.server.close()
  for (const [label, fsopt] of Object.entries({ deny_empty: { deny: [] }, deny_bad_glob: { deny: ['{.env'] }, deny_custom_keeps_default: { deny: ['*.secret'] }, strict_false: { strict: false } })) {
    out.cfg[label] = await attempt(async () => { const x = await start(root, { server: { port: 25410, fs: fsopt } }); const r = { env: await hit('/.env', x), envRaw: await hit('/.env?import&raw', x), outside: await hit(`/@fs${O}/secret.txt?import&raw`, x), logs: x.logs.slice(0, 2).map((l) => l.replace(R, '<root>').slice(0, 160)) }; await x.server.close(); return r })
  }
  const s4 = await start(root, { server: { port: 25430, fs: { allow: ['/tmp/vite-work/nowhere'] } } })
  out.cfg.allow_without_root = { main: await hit('/src/main.js', s4), index: await hit('/', s4), indexHtml: await hit('/index.html', s4), other: await hit('/other.html', s4), env: await hit('/.env', s4) }
  await s4.server.close()
  return out
}

P.hosts2 = async () => {
  const root = mkproj(BASE); const out = {}
  const s = await start(root, { server: { port: 25300, allowedHosts: ['MyHost.Test', '.Upper.Test'] } })
  for (const h of ['myhost.test', 'MyHost.Test', 'MYHOST.TEST', 'a.upper.test', 'a.Upper.Test']) out['cfg MyHost.Test/.Upper.Test, Host ' + h] = (await req(s.port, '/src/main.js', { headers: { Host: h } })).status
  await s.server.close()
  for (const cors of ['http://localhost:3000', 'https://my-site.test', ['https://my-site.test'], { origin: 'https://my-site.test' }, { origin: ['https://my-site.test'] }, null, 0, '']) {
    out['cors ' + JSON.stringify(cors)] = await attempt(async () => { const x = await start(root, { server: { port: 25310, cors } }); const r = {}; for (const o of ['https://my-site.test', 'https://evil.com', 'http://localhost:3000']) r[o] = (await req(x.port, '/src/main.js', { headers: { Origin: o } })).headers['access-control-allow-origin'] ?? '-'; await x.server.close(); return r })
  }
  // HTTPS のとき Host の検査を飛ばすか
  const dir = '/tmp/vite-work/cert-' + process.pid; fs.mkdirSync(dir, { recursive: true })
  out.openssl = await attempt(async () => { execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', dir + '/k.pem', '-out', dir + '/c.pem', '-days', '1', '-subj', '/CN=localhost'], { stdio: 'ignore' }); return 'ok' })
  if (out.openssl === 'ok') {
    const x = await start(root, { server: { port: 25320, https: { key: fs.readFileSync(dir + '/k.pem'), cert: fs.readFileSync(dir + '/c.pem') } } })
    out.https = {}
    for (const h of ['localhost', 'evil.com', 'other.com']) out.https['Host ' + h] = (await req(x.port, '/src/main.js', { headers: { Host: h }, tls: true })).status
    await x.server.close()
  }
  for (const https of [{}, true, { key: 'nope.pem', cert: 'nope.pem' }]) out['https ' + JSON.stringify(https)] = await attempt(async () => { const x = await start(root, { server: { port: 25330, https } }); const a = await req(x.port, '/', { tls: true }); const b = await req(x.port, '/'); const r = { tls: a.status || a.err, plain: b.status || b.err, logs: x.logs.slice(0, 2) }; await x.server.close(); return r })
  return out
}

P.proxy = async () => {
  const root = mkproj(BASE); const out = {}
  let aborted = []
  const T = http.createServer((q, r) => {
    q.on('close', () => { if (!r.writableFinished) aborted.push(q.url) })
    if (q.url.startsWith('/hang')) return
    if (q.url.startsWith('/cut')) { r.writeHead(200, { 'Content-Length': 1000 }); r.write('partial'); setTimeout(() => q.socket.destroy(), 100); return }
    if (q.url.startsWith('/slow')) { setTimeout(() => r.end('slow ' + q.url), 600); return }
    r.setHeader('X-From', 'target'); r.end(`T ${q.method} ${q.url} host=${q.headers.host} origin=${q.headers.origin ?? '-'}`)
  }).listen(25590, '127.0.0.1')
  const TT = 'http://127.0.0.1:25590'
  const s = await start(root, { server: { port: 25500, proxy: {
    '/foo': TT, '/a': { target: TT, rewrite: (p) => p.replace(/^\/a/, '/first') }, '/a/b': { target: TT, rewrite: (p) => p.replace(/^\/a\/b/, '/second') },
    '^/re/.*': { target: TT, changeOrigin: true, rewrite: (p) => p.replace(/^\/re/, '') }, '/dead': 'http://127.0.0.1:25599', '/hang': TT, '/cut': TT, '/slow': TT,
    '/rwnull': { target: TT, rewrite: () => undefined }, '/rwthrow': { target: TT, rewrite: () => { throw new Error('rewrite boom') } }, '/rwnum': { target: TT, rewrite: () => 42 },
    '/empty': '', '/noscheme': '127.0.0.1:25590', '/notarget': {}, '/@vite/client': TT, '/src/main.js?x': TT } } })
  const hit = async (p, o = {}) => { const x = await req(s.port, p, { raw: true, ...o }); return `${x.status || x.err} ${(x.body || '').slice(0, 90)}${x.err && x.status ? ' err=' + x.err : ''} ${x.ms}ms` }
  for (const p of ['/foo', '/foo/x?q=1', '/foobar', '/FOO', '/a/x', '/a/b/x', '/re/abc', '/x/re/abc', '/dead/x', '/cut/x', '/slow/x', '/rwnull', '/rwthrow', '/rwnum', '/empty/x', '/noscheme/x', '/notarget/x', '/@vite/client', '/src/main.js?x=1', '/src/main.js', '/foo%2fx', '/./foo/x'])
    out[p] = await attempt(() => hit(p))
  out['/hang (4 s)'] = await hit('/hang/x', { timeout: 4000 })
  out['POST /dead'] = await hit('/dead/x', { method: 'POST', body: 'x' })
  // クライアントが先に切る
  aborted = []
  await new Promise((res) => { const r = http.request({ host: '127.0.0.1', port: s.port, path: '/hang/abortme', headers: { Host: 'localhost' } }); r.on('error', () => {}); r.end(); setTimeout(() => { r.destroy(); setTimeout(res, 300) }, 300) })
  out.client_abort_seen_by_target = aborted.includes('/hang/abortme')
  // WebSocket の転送
  const up = (p) => new Promise((resolve) => { const c = net.connect(s.port, '127.0.0.1'); let buf = ''; const t0 = Date.now(); c.on('data', (d) => (buf += d)); c.on('close', () => resolve(`${buf.split('\r\n')[0] || '(closed, no response)'} ${Date.now() - t0}ms`)); c.on('error', (e) => resolve('ERR ' + e.code)); c.on('connect', () => c.write(`GET ${p} HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`)); setTimeout(() => { c.destroy(); resolve(`${buf.split('\r\n')[0] || '(still open, no response)'} ${Date.now() - t0}ms`) }, 2500) })
  out['ws /dead'] = await up('/dead/ws'); out['ws /foo (http target, no ws:true)'] = await up('/foo/ws'); out['ws /hang'] = await up('/hang/ws')
  out.logs = s.logs.slice(0, 40).map((l) => l.split('\n')[0].slice(0, 140))
  out.alive_after = (await req(s.port, '/src/main.js')).status
  await s.server.close(); T.close(); T.closeAllConnections?.()
  for (const [label, proxy] of Object.entries({ bad_regex: { '^(': TT }, empty_key: { '': TT }, no_slash_key: { 'api': TT }, root_key: { '/': TT }, catch_all_regex: { '^/.*': TT }, string_value: 'http://x', array_value: [TT] })) {
    out['cfg ' + label] = await attempt(async () => { const T2 = http.createServer((q, r) => r.end('T2 ' + q.url)).listen(25590, '127.0.0.1'); try { const x = await start(root, { server: { port: 25510, proxy } }); const r = {}; for (const p of ['/', '/api/x', '/src/main.js', '/@vite/client', '/index.html']) r[p] = await req(x.port, p).then((y) => `${y.status || y.err} ${(y.body || '').slice(0, 24).replace(/\n/g, ' ')}`); r.logs = x.logs.slice(0, 2).map((l) => l.slice(0, 120)); await x.server.close(); return r } finally { T2.close(); T2.closeAllConnections?.() } })
  }
  return out
}

P.proxy_times = async () => {
  // プロキシの時間の設定(timeout、proxyTimeout)の端
  const root = mkproj(BASE); const out = {}
  const T = http.createServer((q, r) => { if (q.url.startsWith('/hang')) return; setTimeout(() => r.end('ok'), 300) }).listen(25591, '127.0.0.1')
  for (const [label, o] of Object.entries({ 'proxyTimeout 200': { proxyTimeout: 200 }, 'proxyTimeout 0': { proxyTimeout: 0 }, 'proxyTimeout -1': { proxyTimeout: -1 }, 'proxyTimeout 2^31': { proxyTimeout: 2 ** 31 }, 'proxyTimeout Infinity': { proxyTimeout: Infinity }, 'proxyTimeout NaN': { proxyTimeout: NaN }, 'timeout 200': { timeout: 200 }, 'timeout -1': { timeout: -1 }, 'timeout 2^31': { timeout: 2 ** 31 }, 'timeout "200"': { timeout: '200' } })) {
    out[label] = await attempt(async () => { const x = await start(root, { server: { port: 25520, proxy: { '/hang': { target: 'http://127.0.0.1:25591', ...o }, '/ok': { target: 'http://127.0.0.1:25591', ...o } } } }); const a = await req(x.port, '/hang/x', { timeout: 2500 }); const b = await req(x.port, '/ok/x', { timeout: 2500 }); const r = { hang: `${a.status || a.err} ${a.ms}ms`, ok: `${b.status || b.err} ${b.ms}ms`, logs: x.logs.slice(0, 1).map((l) => l.split('\n').slice(0, 2).join(' | ').slice(0, 160)) }; await x.server.close(); return r }, 12000)
  }
  T.close(); T.closeAllConnections?.()
  return out
}

P.preview = async () => {
  const out = {}
  const root = mkproj({ ...BASE, 'dist/index.html': '<h1>dist</h1>', 'dist/.env': 'X=DIST_ENV_SECRET', 'dist/.git/config': 'DIST_GIT_SECRET', 'dist/assets/a.js': 'export default 1', 'dist/.hidden': 'HIDDEN_SECRET' })
  const lg = logger()
  const T = http.createServer((q, r) => r.end('T ' + q.url)).listen(25690, '127.0.0.1')
  const p = await vite.preview({ root, configFile: false, customLogger: lg.custom, server: { port: 25600, headers: { 'X-Test': 'server-cfg' }, proxy: { '/api': 'http://127.0.0.1:25690' }, allowedHosts: ['evil.com'], cors: true, strictPort: true, host: '127.0.0.1' } })
  const port = p.httpServer.address().port
  out.port_when_only_server_port_set = port
  out.addr = p.httpServer.address().address
  for (const u of ['/', '/.env', '/.git/config', '/.hidden', '/assets/a.js', '/nope', '/api/x', '/../index.html', '/%2e%2e/src/main.js', '/..%2fsrc/main.js']) { const x = await req(port, u, { raw: true }); out[u] = `${x.status || x.err} ${/SECRET/.test(x.body || '') ? 'LEAK' : (x.body || '').slice(0, 24)} x-test=${x.headers?.['x-test'] ?? '-'} acao=${x.headers?.['access-control-allow-origin'] ?? '-'}` }
  out['Host evil.com'] = (await req(port, '/', { headers: { Host: 'evil.com' } })).status; out['Host other.com'] = (await req(port, '/', { headers: { Host: 'other.com' } })).status
  out.cors_evil = (await req(port, '/', { headers: { Origin: 'https://evil.com' } })).headers['access-control-allow-origin'] ?? '-'
  await p.close()
  const p2 = await vite.preview({ root, configFile: false, customLogger: lg.custom, server: { proxy: { '/api': 'http://127.0.0.1:25690' } }, preview: { port: 25610, proxy: {} } })
  out['preview.proxy {} then /api'] = await req(p2.httpServer.address().port, '/api/x').then((x) => `${x.status} ${(x.body || '').slice(0, 20)}`)
  await p2.close(); T.close()
  process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS = 'envhost.test'
  const p3 = await vite.preview({ root, configFile: false, customLogger: lg.custom, preview: { port: 25620 } })
  out['preview env var host'] = (await req(p3.httpServer.address().port, '/', { headers: { Host: 'envhost.test' } })).status
  delete process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS; await p3.close()
  const empty = mkproj({ 'index.html': 'x' })
  out.no_dist = await attempt(async () => { const x = await vite.preview({ root: empty, configFile: false, customLogger: lg.custom, preview: { port: 25630 } }); const r = await req(x.httpServer.address().port, '/'); await x.close(); return r.status || r.err })
  fs.mkdirSync(empty + '/dist')
  out.empty_dist = await attempt(async () => { const x = await vite.preview({ root: empty, configFile: false, customLogger: lg.custom, preview: { port: 25631 } }); const r = await req(x.httpServer.address().port, '/'); await x.close(); return r.status || r.err })
  const cfg = await vite.resolveConfig({ root, configFile: false, logLevel: 'silent' }, 'serve', 'production', 'production', true)
  out.preview_mode = { mode: cfg.mode, isProduction: cfg.isProduction, NODE_ENV: process.env.NODE_ENV }
  out.logs = lg.logs.slice(0, 5)
  return out
}

P.resolved = async () => {
  // 設定の解決だけで分かる行: hmr と ws の同期、forwardConsole の既定、watch、open、middlewareMode
  const root = mkproj(BASE); const out = {}
  const rc = async (server, extra = {}) => { const c = await vite.resolveConfig({ root, configFile: false, logLevel: 'silent', server, ...extra }, 'serve'); return c.server }
  const pick = (s) => ({ hmr: s.hmr, ws: s.ws })
  out.sync_hmr_only = pick(await rc({ hmr: { port: 1111, timeout: 5 } }))
  out.sync_ws_only = pick(await rc({ ws: { port: 2222 } }))
  out.sync_both = pick(await rc({ hmr: { port: 1111, host: 'h1' }, ws: { port: 2222, path: '/p' } }))
  out.hmr_false_ws_obj = pick(await rc({ hmr: false, ws: { port: 2222 } }))
  out.ws_false_hmr_obj = pick(await rc({ ws: false, hmr: { port: 1111 } }))
  for (const v of ['"x"', '5', 'true']) { out['hmr ' + v] = await attempt(async () => pick(await rc({ hmr: eval(v) }))); out['ws ' + v] = await attempt(async () => pick(await rc({ ws: eval(v) }))) }
  const envKeys = Object.keys(process.env).filter((k) => /^(CLAUDE|AI_AGENT|AGENT|CODEX|CURSOR|GEMINI|REPL_ID|AUGMENT|OPENCODE|AIDER|GOOSE)/i.test(k))
  out.agent_env_keys_present = envKeys.map((k) => k.replace(/^(CLAUDE_CODE)_.*/, '$1_*')).filter((v, i, a) => a.indexOf(v) === i)
  out.forwardConsole_default_here = (await rc({})).forwardConsole
  const saved = {}; for (const k of envKeys) { saved[k] = process.env[k]; delete process.env[k] }
  out.forwardConsole_default_without_agent_env = await attempt(async () => (await rc({})).forwardConsole)
  process.env.AI_AGENT = 'something'; out.forwardConsole_AI_AGENT_only = await attempt(async () => (await rc({})).forwardConsole); delete process.env.AI_AGENT
  Object.assign(process.env, saved)
  for (const v of ['true', 'false', '{ logLevels: [] }', '{ logLevels: ["trace"] }', '{ logLevels: "error" }', '{ unhandledErrors: false }', '"yes"']) out['forwardConsole ' + v] = await attempt(async () => (await rc({ forwardConsole: eval('(' + v + ')') })).forwardConsole)
  out.forwardConsole_with_ws_false = await attempt(async () => { const s = await rc({ ws: false, forwardConsole: true }); return { fc: s.forwardConsole, ws: s.ws } })
  for (const v of ['undefined', 'null', 'true', 'false', '[]', '{ ignored: ["**/x/**"] }', '{ bogus: 1 }', '{ usePolling: true, interval: -5 }']) out['watch ' + v] = await attempt(async () => { const w = (await rc({ watch: eval('(' + v + ')') })).watch; return w === null ? null : w })
  for (const v of ['true', '"ssr"', '"html"', '{}', '{ server: 1 }']) out['middlewareMode ' + v] = await attempt(async () => (await rc({ middlewareMode: eval('(' + v + ')') })).middlewareMode)
  for (const v of ['"/x"', '"http://example.com/y"', '"x"', '5', 'true']) out['open ' + v] = await attempt(async () => (await rc({ open: eval(v) })).open)
  for (const v of ['"http://127.0.0.1:8080"', '"127.0.0.1:8080"', '"http://127.0.0.1:8080/"', '"http://127.0.0.1:8080/base"']) out['origin ' + v] = await attempt(async () => (await rc({ origin: eval(v) })).origin)
  for (const v of ['"./src/main.js"', '["/abs/x.js"]', '["{bad"]']) out['warmup.clientFiles ' + v] = await attempt(async () => (await rc({ warmup: { clientFiles: eval(v) } })).warmup)
  for (const v of ['"extended"', '"strict"', '"false"', '0']) out['fs.strict ' + v] = await attempt(async () => (await rc({ fs: { strict: eval(v) } })).fs.strict)
  out.deny_default = (await rc({})).fs.deny
  out.preview_defaults = await attempt(async () => { const c = await vite.resolveConfig({ root, configFile: false, logLevel: 'silent', server: { port: 3030, host: '0.0.0.0', strictPort: true, open: '/s', headers: { A: '1' }, cors: true, allowedHosts: ['a.test'], proxy: { '/x': 'http://y' } } }, 'serve'); return c.preview })
  return out
}

P.open_warmup_mw = async () => {
  const out = {}
  const root = mkproj({ ...BASE, 'src/bad.js': 'export const = 1 (((\n', 'src/slow.js': 'export default 1\n' })
  // open: BROWSER に記録用のスクリプトを指定して、開こうとした URL を見る
  const rec = '/tmp/vite-work/browser-rec-' + process.pid + '.txt'; const script = '/tmp/vite-work/fake-browser-' + process.pid + '.sh'
  fs.writeFileSync(script, `#!/bin/sh\necho "$@" >> ${rec}\n`); fs.chmodSync(script, 0o755)
  const saved = process.env.BROWSER
  for (const open of [true, '/docs/index.html', 'docs', 'http://example.com/y', '//evil.com/z', 5, '']) {
    process.env.BROWSER = script; fs.rmSync(rec, { force: true })
    out['open ' + JSON.stringify(open)] = await attempt(async () => { const x = await start(root, { server: { port: 25700, open } }); if (typeof x.server.openBrowser === 'function') x.server.openBrowser(); await sleep(700); const r = { opened: fs.existsSync(rec) ? fs.readFileSync(rec, 'utf8').trim() : '(nothing)', logs: x.logs.slice(0, 2) }; await x.server.close(); return r })
  }
  process.env.BROWSER = '/no/such/browser'
  out.open_missing_browser = await attempt(async () => { const x = await start(root, { server: { port: 25701, open: true } }); if (typeof x.server.openBrowser === 'function') x.server.openBrowser(); await sleep(1200); const ok = (await req(x.port, '/src/main.js')).status; const r = { serverStillServes: ok, logs: x.logs.slice(0, 3).map((l) => l.slice(0, 160)) }; await x.server.close(); return r })
  if (saved === undefined) delete process.env.BROWSER; else process.env.BROWSER = saved
  // warmup
  out.warmup_missing = await attempt(async () => { const x = await start(root, { server: { port: 25710, warmup: { clientFiles: ['./src/nope.js', './src/none/*.js'] } } }); await sleep(500); const r = { status: (await req(x.port, '/src/main.js')).status, logs: x.logs.slice(0, 3).map((l) => l.slice(0, 200)) }; await x.server.close(); return r })
  out.warmup_syntax_error = await attempt(async () => { const x = await start(root, { server: { port: 25711, warmup: { clientFiles: ['./src/bad.js'] } } }); await sleep(700); const r = { status: (await req(x.port, '/src/main.js')).status, logs: x.logs.slice(0, 3).map((l) => l.split('\n')[0].slice(0, 200)) }; await x.server.close(); return r })
  out.warmup_slow_plugin = await attempt(async () => { const t0 = Date.now(); let transformedAt = null; const x = await start(root, { plugins: [{ name: 'slow', async transform(code, id) { if (id.endsWith('slow.js')) { await sleep(1500); transformedAt = Date.now() - t0 } } }], server: { port: 25712, warmup: { clientFiles: ['./src/slow.js'] } } }); const listenedAt = Date.now() - t0; await sleep(1800); const r = { listenedAtMs: listenedAt, warmupTransformDoneAtMs: transformedAt }; await x.server.close(); return r })
  out.warmup_outside_root = await attempt(async () => { const x = await start(root, { server: { port: 25713, warmup: { clientFiles: ['/etc/hostname', '../../../../etc/hostname'] } } }); await sleep(500); const r = { logs: x.logs.slice(0, 3).map((l) => l.split('\n')[0].slice(0, 200)) }; await x.server.close(); return r })
  // ミドルウェアモード
  out.mw_listen = await attempt(async () => { const x = await start(root, { server: { middlewareMode: true, port: 25720, open: true, host: '0.0.0.0' } }, { noListen: true }); const r = { httpServer: x.server.httpServer === null ? null : typeof x.server.httpServer }; r.listen = await attempt(async () => { await x.server.listen(); return 'resolved' }); r.wsPortGuess = await new Promise((res) => { const c = net.connect(24678, '127.0.0.1'); c.on('connect', () => { c.destroy(); res('24678 open') }); c.on('error', (e) => res('24678 ' + e.code)) }); r.logs = x.logs.slice(0, 3); await x.server.close(); return r })
  out.mw_two_servers_ws_port = await attempt(async () => { const a = await start(root, { server: { middlewareMode: true } }, { noListen: true }); const b = await attempt(() => start(root, { server: { middlewareMode: true } }, { noListen: true })); await sleep(300); const r = { secondCreated: !b.threw, secondErr: b.threw, logsA: a.logs.slice(0, 2), logsB: (b.logs || []).slice(0, 2).map((l) => l.slice(0, 200)) }; await a.server.close(); if (!b.threw) await b.server.close(); return r })
  return out
}
await runAll(P, new URL('./results/p2.json', import.meta.url).pathname)
process.exit(0)
