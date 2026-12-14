// 確認 1: ポート、host、allowedHosts、fs、cors、headers
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import http from 'node:http'
import { vite, mkproj, start, req, occupy, sleep, attempt, runAll } from './lib.mjs'
const BASE = { 'index.html': '<h1>hi</h1><script type="module" src="/src/main.js"></script>', 'src/main.js': 'export const a = 1\n' }
const P = {}

P.port_values = async () => {
  // 子プロセスで 1 つずつ。未処理の例外でプロセスごと落ちる値があるため
  const { execFileSync } = await import('node:child_process')
  const out = {}
  const child = new URL('./child-port.mjs', import.meta.url).pathname
  const run = (cfg, kind) => { try { return JSON.parse(execFileSync('node', [child, cfg, kind || 'dev'], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] }).trim().split('\n').pop()) } catch (e) { const o = String(e.stdout || '').trim().split('\n').pop(); let j = null; try { j = JSON.parse(o) } catch {} return { exit: e.status, signal: e.signal, ...(j || { stderr: String(e.stderr || '').split('\n').filter(Boolean).slice(0, 3).join(' | ').slice(0, 300) }) } } }
  for (const port of ['0', '-1', '65536', '70000', 'NaN', '15173.5', '"15174"', '"abc"', '65535', 'null', 'Infinity', '"0"', 'true'])
    out['server.port ' + port] = run(`{ server: { port: ${port} } }`)
  for (const port of ['0', '-1', '65536', 'NaN', '"abc"', '14173.5'])
    out['preview.port ' + port] = run(`{ preview: { port: ${port} } }`, 'preview')
  for (const [k, v] of Object.entries({ 'ws.port 0': '{ server: { port: 24610, ws: { port: 0 } } }', 'ws.port 65536': '{ server: { port: 24611, ws: { port: 65536 } } }', 'ws.port -1': '{ server: { port: 24612, ws: { port: -1 } } }', 'ws.port same': '{ server: { port: 24613, ws: { port: 24613 } } }', 'ws.port NaN': '{ server: { port: 24614, ws: { port: NaN } } }', 'ws.port "abc"': '{ server: { port: 24615, ws: { port: "abc" } } }', 'hmr.port 24699 + ws.port 24698': '{ server: { port: 24616, hmr: { port: 24699 }, ws: { port: 24698 } } }' }))
    out[k] = run(v)
  return out
}

P.port_in_use = async () => {
  const root = mkproj(BASE)
  const out = {}
  const B = 24100
  const o1 = await occupy(B, '127.0.0.1'); const o2 = await occupy(B + 1, '127.0.0.1')
  out.next = await attempt(async () => { const s = await start(root, { server: { port: B } }); const p = s.port; await s.server.close(); return { listened: p, logs: s.logs } })
  out.strict = await attempt(async () => { const s = await start(root, { server: { port: B, strictPort: true } }); const p = s.port; await s.server.close(); return { listened: p } })
  o1.close(); o2.close()
  // 別のアドレスで使われている場合
  for (const h of ['0.0.0.0', '::', '127.0.0.2']) {
    const o = await attempt(() => occupy(B + 10, h))
    out['occupied_on_' + h] = o.threw ? o : await attempt(async () => { const s = await start(root, { server: { port: B + 10 } }); const p = s.port; const a = s.addr.address; await s.server.close(); return { listened: p, addr: a, logs: s.logs } })
    if (!o.threw) o.close()
    out['occupied_on_' + h + '_strict'] = await attempt(async () => {
      const o = await occupy(B + 11, h)
      try { const s = await start(root, { server: { port: B + 11, strictPort: true } }); const p = s.port; await s.server.close(); return { listened: p, logs: s.logs } } finally { o.close() }
    })
  }
  // 上限
  const top = await attempt(() => occupy(65535, '127.0.0.1'))
  out.top = await attempt(async () => { const s = await start(root, { server: { port: 65535 } }); const p = s.port; await s.server.close(); return { listened: p } })
  if (!top.threw) top.close()
  // 使用中以外の失敗
  out.eaddrnotavail = await attempt(async () => { const s = await start(root, { server: { port: B + 20, host: '192.0.2.1' } }); const p = s.port; await s.server.close(); return { listened: p } })
  out.eaddrnotavail_strict = await attempt(async () => { const s = await start(root, { server: { port: B + 20, host: '192.0.2.1', strictPort: true } }); const p = s.port; await s.server.close(); return { listened: p } })
  return out
}

P.host_values = async () => {
  const { execFileSync } = await import('node:child_process')
  const child = new URL('./child-port.mjs', import.meta.url).pathname
  const run = (cfg) => { try { return JSON.parse(execFileSync('node', [child, cfg, 'dev', 'probe'], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] }).trim().split('\n').pop()) } catch (e) { const o = String(e.stdout || '').trim().split('\n').pop(); let j = null; try { j = JSON.parse(o) } catch {} return { exit: e.status, signal: e.signal, ...(j || { stderr: String(e.stderr || '').split('\n').filter(Boolean).slice(0, 3).join(' | ').slice(0, 300) }) } } }
  const out = {}
  for (const host of ['undefined', 'false', 'true', '""', '"localhost"', '"::"', '"0.0.0.0"', '"not a host"', '123', '"127.0.0.1"', '"::1"', 'null'])
    out['host ' + host] = run(`{ server: { port: 24200, host: ${host} } }`)
  return out
}

P.allowed_hosts = async () => {
  const root = mkproj(BASE)
  const out = {}
  const hosts = ['localhost', 'foo.localhost', '127.0.0.1', '[::1]', '192.168.1.5', 'evil.com', 'EVIL.COM', 'evil.com.', 'evil.com:1234', 'a.evil.com', 'sub.test', 'x.sub.test', 'X.Sub.Test', 'other.com', '', 'other.com@evil.com', 'evil.com, other.com']
  const run = async (cfg, label, env) => {
    if (env) process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS = env
    const s = await start(root, { server: { port: 24300, ...cfg } })
    delete process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS
    const r = {}
    for (const h of hosts) { const x = await req(s.port, '/src/main.js', { headers: { Host: h } }); r[h || '(empty)'] = x.status || x.err }
    const nohost = await rawReq(s.port, 'GET /src/main.js HTTP/1.0\r\n\r\n'); r['(no Host, HTTP/1.0)'] = nohost.split('\r\n')[0]
    const xfh = await req(s.port, '/src/main.js', { headers: { Host: 'other.com', 'X-Forwarded-Host': 'localhost' } }); r['other.com + XFH localhost'] = xfh.status
    const blocked = await req(s.port, '/src/main.js', { headers: { Host: 'other.com' }, raw: true }); r.blockedBody = blocked.body.slice(0, 200); r.blockedType = blocked.headers['content-type']
    await s.server.close(); out[label] = r
  }
  const safe = async (cfg, label, env) => { const r = await attempt(() => run(cfg, label, env)); if (r && (r.threw || r.uncaught)) out[label] = { ...(out[label] || {}), problem: r } }
  await safe({ allowedHosts: ['evil.com', '.sub.test'] }, 'list')
  await safe({ allowedHosts: true }, 'true')
  await safe({}, 'default')
  await safe({ allowedHosts: 'evil.com' }, 'string_not_array')
  await safe({ allowedHosts: ['*'] }, 'star')
  await safe({ allowedHosts: [''] }, 'empty_string')
  await safe({ allowedHosts: ['https://evil.com', 'evil.com:1234'] }, 'scheme_and_port')
  await safe({}, 'env_var', ' evil.com , ,x.sub.test,')
  await safe({ allowedHosts: true }, 'true_plus_env', 'evil.com')
  return out
}
function rawReq(port, text, host = '127.0.0.1', wait = 1500) {
  return new Promise((resolve) => {
    const s = net.connect(port, host); let buf = ''
    s.on('data', (d) => (buf += d)); s.on('error', (e) => resolve('ERR ' + e.code)); s.on('close', () => resolve(buf))
    s.on('connect', () => s.write(text)); setTimeout(() => { s.destroy(); resolve(buf) }, wait)
  })
}
P.ws_host_origin = async () => {
  // HMR の WebSocket に、許可されない Host や別の Origin でつなげるか
  const root = mkproj(BASE)
  const s = await start(root, { server: { port: 24350 } })
  const html = await req(s.port, '/@vite/client', { raw: true })
  const client = await new Promise((r) => http.get(`http://127.0.0.1:${s.port}/@vite/client`, { headers: { Host: 'localhost' } }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => r(b)) }))
  const token = (client.match(/wsToken = "([^"]+)"/) || [])[1]
  const up = (host, origin, tok, proto = 'vite-hmr') => rawReq(s.port, `GET /?token=${tok ?? ''} HTTP/1.1\r\nHost: ${host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n${proto ? 'Sec-WebSocket-Protocol: ' + proto + '\r\n' : ''}${origin ? 'Origin: ' + origin + '\r\n' : ''}\r\n`, '127.0.0.1', 800).then((x) => x.split('\r\n')[0] || '(closed, no response)')
  const out = { tokenFound: !!token }
  out['localhost + token'] = await up(`localhost:${s.port}`, `http://localhost:${s.port}`, token)
  out['localhost + no token'] = await up(`localhost:${s.port}`, `http://localhost:${s.port}`, '')
  out['localhost + wrong token'] = await up(`localhost:${s.port}`, `http://localhost:${s.port}`, 'x')
  out['Host other.com + token'] = await up('other.com', `http://localhost:${s.port}`, token)
  out['Origin evil.com + token'] = await up(`localhost:${s.port}`, 'https://evil.com', token)
  out['Origin evil.com + no token'] = await up(`localhost:${s.port}`, 'https://evil.com', '')
  out['no Origin + no token'] = await up(`localhost:${s.port}`, '', '')
  out['no Origin + token'] = await up(`localhost:${s.port}`, '', token)
  out['vite-ping no token'] = await up(`localhost:${s.port}`, 'https://evil.com', '', 'vite-ping')
  await s.server.close()
  return out
}

P.fs = async () => {
  const outside = '/tmp/vite-work/outside-' + process.pid
  fs.mkdirSync(outside, { recursive: true })
  fs.writeFileSync(outside + '/secret.txt', 'OUTSIDE_SECRET'); fs.writeFileSync(outside + '/data.js', 'export const d = "OUTSIDE_DATA"\n'); fs.writeFileSync(outside + '/page.html', '<p>OUTSIDE_HTML</p>')
  const rel = path.relative('/tmp/vite-work/proj/x', outside)
  const root = mkproj({ ...BASE, '.env': 'DB_PASSWORD=ENV_SECRET\nVITE_OK=1\n', '.env.local': 'L=ENV_SECRET', '.envrc': 'X=ENVRC_SECRET', '.env~': 'X=TILDE_SECRET', 'foo.env': 'X=FOOENV_SECRET', '.env.local.bak': 'X=BAK_SECRET', '.npmrc': 'token=NPMRC_SECRET', 'key.pem': 'PEM_SECRET', '.git/config': 'GIT_SECRET', 'public/.env': 'PUBLIC_ENV', 'sub/.env': 'SUB_ENV_SECRET',
    'src/usesOutside.js': `import { d } from '${path.relative(path.join('/tmp/vite-work/proj/x/src'), outside)}/data.js'\nexport default d\n`,
    'src/leak.js': `import env from '../.env?raw'\nexport default env\n`, 'src/leak2.js': `import u from '../.env?url'\nexport default u\n`, 'src/leak3.js': `import u from '../.env?inline'\nexport default u\n` })
  fs.symlinkSync(path.join(root, '.env'), path.join(root, 'link-to-env')); fs.symlinkSync(outside + '/secret.txt', path.join(root, 'link-to-outside.txt'))
  const s = await start(root, { server: { port: 24400 } })
  const R = root, O = outside
  const hit = async (p) => { const x = await req(s.port, p, { raw: true }); const leaked = /SECRET|OUTSIDE_/.test(x.body || ''); return `${x.status || x.err}${leaked ? ' LEAK' : ''}${x.status === 200 && !leaked ? ' (' + (x.body || '').slice(0, 40).replace(/\n/g, ' ') + ')' : ''}` }
  const out = { deny: {}, outside: {}, importRecord: {}, misc: {} }
  for (const p of ['/.env', '/.env?raw', '/.env?import', '/.env?import&raw', '/.env?url', '/.env?import&url', '/.env?inline', '/.env?import&inline', '/.env?t=1', '/.env?raw&t=1', `/@fs${R}/.env`, `/@fs${R}/.env?raw`, `/@fs${R}/.env?import&raw`, '/%2eenv', '/%2Eenv?raw', '/.%65nv', '/.env/', '/.env%00', '/.env%20', '//.env', '/./.env', '/sub/../.env', '/sub/%2e%2e/.env', '/\\.env', '/.ENV', '/.env.local', '/.envrc', '/.env~', '/foo.env', '/.env.local.bak', '/.npmrc', '/key.pem', '/.git/config', '/sub/.env', '/sub/.env?raw', '/link-to-env', '/link-to-env?raw', '/link-to-env?import&raw', '/.env?raw??', '/.env?.js', '/.env?import&raw&.js', '/.env#x?raw', '/.env?worker', '/.env?sharedworker', '/.env?html-proxy', '/@id/.env', `/@id/${R}/.env?raw`, '/.env.js', '/.env?import&?raw'])
    out.deny[p.replace(R, '<root>')] = await hit(p)
  for (const p of [`/@fs${O}/secret.txt`, `/@fs${O}/secret.txt?raw`, `/@fs${O}/secret.txt?import&raw`, `/@fs${O}/secret.txt?url`, `/@fs${O}/secret.txt?import&url`, `/@fs${O}/secret.txt?inline`, `/@fs${O}/secret.txt?import&inline`, `/@fs${R}/../${path.basename(O)}/secret.txt`, `/@fs${R}/%2e%2e/${path.basename(O)}/secret.txt?raw`, `/@fs${R}/..%2f${path.basename(O)}/secret.txt?raw`, `/@id/${O}/secret.txt?raw`, `/@fs${O}/page.html`, `/@fs${O}/data.js`, '/link-to-outside.txt', '/link-to-outside.txt?raw', '/link-to-outside.txt?import&raw', `/@fs/etc/passwd`, `/@fs/etc/passwd?raw`, `/@fs/etc/passwd?import&raw??`, `/@fs${O}/secret.txt?import&raw??`, `/@fs${O}/secret.txt?import&?raw`, `/@fs${O}/secret.txt?.svg?.wasm?init`, `/@fs${O}/secret.txt?raw&.js`])
    out.outside[p.replace(R, '<root>').replace(O, '<outside>')] = await hit(p)
  // import の記録
  out.importRecord.before = await hit(`/@fs${O}/data.js`)
  out.importRecord.importer = await hit('/src/usesOutside.js')
  out.importRecord.afterImport = await hit(`/@fs${O}/data.js`)
  out.importRecord.afterImportRaw = await hit(`/@fs${O}/data.js?raw`)
  out.importRecord.siblingAfterImport = await hit(`/@fs${O}/secret.txt?raw`)
  fs.writeFileSync(path.join(root, 'src/usesOutside.js'), 'export default 1\n'); await sleep(400)
  out.importRecord.importerAfterEdit = await hit('/src/usesOutside.js')
  out.importRecord.afterImportRemoved = await hit(`/@fs${O}/data.js`)
  // 許可されたモジュールが .env を import
  out.misc.leak_importer = await hit('/src/leak.js'); out.misc.leak_then_env_raw = await hit('/.env?import&raw'); out.misc.leak_then_env_raw2 = await hit('/.env?raw')
  out.misc.leak2_importer = await hit('/src/leak2.js'); out.misc.leak3_importer = await hit('/src/leak3.js')
  out.misc.public_env = await hit('/.env'.replace('/.env', '/.env')) // 公開ディレクトリーの .env は root の .env と同じ URL。下で別に見る
  const b403 = await req(s.port, `/@fs${O}/secret.txt`, { raw: true }); out.misc.body403 = b403.body.slice(0, 400).replace(O, '<outside>'); out.misc.type403 = b403.headers['content-type']
  const bdeny = await req(s.port, '/.env', { raw: true }); out.misc.bodyDeny = bdeny.body.slice(0, 300).replace(R, '<root>')
  out.misc.logs = s.logs.slice(0, 6).map((l) => l.replace(R, '<root>').replace(O, '<outside>'))
  await s.server.close()
  // 公開ディレクトリーの .env(root に .env がない場合)
  const root2 = mkproj({ ...BASE, 'public/.env': 'PUBLIC_ENV_SECRET', 'public/.git/config': 'PUBLIC_GIT_SECRET' })
  const s2 = await start(root2, { server: { port: 24410 } })
  out.misc.public_dot_env = (await req(s2.port, '/.env', { raw: true })).body.slice(0, 40) + ' / ' + (await req(s2.port, '/.env')).status
  out.misc.public_git_config = (await req(s2.port, '/.git/config')).status
  await s2.server.close()
  // deny: [] と allow に root を入れない場合
  const s3 = await start(root, { server: { port: 24420, fs: { deny: [] } } })
  out.misc.deny_empty = { env: await req(s3.port, '/.env').then((x) => x.status + ' ' + x.body.slice(0, 30)), envRaw: await req(s3.port, '/.env?raw').then((x) => x.status + ' ' + x.body.slice(0, 50)) }
  await s3.server.close()
  const s4 = await start(root, { server: { port: 24430, fs: { allow: ['/tmp/vite-work/nowhere'] } } })
  out.misc.allow_without_root = { main: (await req(s4.port, '/src/main.js')).status, index: (await req(s4.port, '/')).status, client: (await req(s4.port, '/@vite/client')).status, logs: s4.logs.slice(0, 3) }
  await s4.server.close()
  for (const [label, fsopt] of Object.entries({ allow_string: { allow: O }, allow_glob: { allow: ['/tmp/vite-work/outside-*'] }, allow_missing: { allow: ['/no/such/dir', root] }, deny_string: { deny: '.env' }, deny_bad_glob: { deny: ['{.env'] }, strict_false: { strict: false }, strict_str_false: { strict: 'false' }, strict_str_strict: { strict: 'strict' }, strict_extended: { strict: 'extended' } })) {
    out.misc[label] = await attempt(async () => { const x = await start(root, { server: { port: 24440, fs: fsopt } }); const r = { outside: await req(x.port, `/@fs${O}/secret.txt?raw`).then((y) => y.status), env: await req(x.port, '/.env').then((y) => y.status), main: await req(x.port, '/src/main.js').then((y) => y.status), leak: await req(x.port, '/src/leak.js').then((y) => y.status + (/SECRET/.test(y.body) ? ' LEAK' : '')), logs: x.logs.slice(0, 2).map((l) => l.replace(R, '<root>')) }; await x.server.close(); return r })
  }
  return out
}

P.cors_headers = async () => {
  const root = mkproj(BASE)
  const out = {}
  const origins = ['http://localhost:3000', 'http://foo.localhost', 'http://localhost.evil.com', 'http://127.0.0.1:1', 'http://[::1]:5', 'https://evil.com', 'null', 'http://LOCALHOST:3000', 'http://evil.com:localhost', 'http://user@localhost:3000']
  for (const [label, cors] of Object.entries({ default: undefined, true: true, false: false, star: '*', number: 1, bad: { origin: 5 } })) {
    out[label] = await attempt(async () => {
      const s = await start(root, { server: { port: 24500, ...(cors === undefined ? {} : { cors }) } }); const r = {}
      for (const o of origins) { const x = await req(s.port, '/src/main.js', { headers: { Origin: o } }); r[o] = `${x.status} acao=${x.headers['access-control-allow-origin'] ?? '-'} len=${x.len}` }
      const pre = await req(s.port, '/src/main.js', { method: 'OPTIONS', headers: { Origin: 'https://evil.com', 'Access-Control-Request-Method': 'POST' } }); r.preflight_evil = `${pre.status} acao=${pre.headers['access-control-allow-origin'] ?? '-'}`
      await s.server.close(); return r
    })
  }
  // headers
  const tgt = http.createServer((q, r) => { r.setHeader('X-Test', 'from-target'); r.end('T') }).listen(24590, '127.0.0.1')
  const s = await start(root, { server: { port: 24510, headers: { 'X-Test': 'cfg', 'Cache-Control': 'max-age=999', 'Content-Type': 'text/weird' }, proxy: { '/px': 'http://127.0.0.1:24590' } } })
  out.headers = {}
  for (const p of ['/', '/src/main.js', '/nope.js', '/nope', '/@vite/client', '/px/a', '/src/main.js?raw']) { const x = await req(s.port, p, { raw: true }); out.headers[p] = `${x.status} x-test=${x.headers['x-test'] ?? '-'} cc=${x.headers['cache-control'] ?? '-'} ct=${x.headers['content-type'] ?? '-'}` }
  await s.server.close(); tgt.close()
  for (const [label, headers] of Object.entries({ newline: { 'X-A': 'a\r\nX-B: b' }, badname: { 'bad name': '1' }, array: ['X-A', '1'] })) {
    out['headers_' + label] = await attempt(async () => { const x = await start(root, { server: { port: 24520, headers } }); const r = await req(x.port, '/src/main.js', { raw: true }); const res = { status: r.status || r.err, hdr: Object.keys(r.headers || {}).filter((k) => /^x-|^0|^1/.test(k)), logs: x.logs.slice(0, 2) }; await x.server.close(); return res })
  }
  return out
}
await runAll(P, new URL('./results/p1.json', import.meta.url).pathname)
process.exit(0)
