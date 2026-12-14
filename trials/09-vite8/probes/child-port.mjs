// 1 つの設定でサーバーを起動し、結果を 1 行の JSON で出す。未処理の例外でプロセスが落ちる場合を親が見分けるために子プロセスで動かす。
import { mkproj, start, req } from './lib.mjs'
const cfg = eval('(' + process.argv[2] + ')')
const kind = process.argv[3] || 'dev'
const root = mkproj({ 'index.html': '<h1>hi</h1>', 'dist/index.html': '<h1>dist</h1>' })
process.on('uncaughtException', (e) => { console.log(JSON.stringify({ uncaught: `${e.name}: ${e.message}`.slice(0, 200), code: e.code })); process.exit(7) })
process.on('unhandledRejection', (e) => { console.log(JSON.stringify({ unhandledRejection: `${e?.name}: ${e?.message}`.slice(0, 200), code: e?.code })); process.exit(8) })
try {
  if (kind === 'preview') {
    const { vite } = await import('./lib.mjs')
    const s = await vite.preview({ root, configFile: false, logLevel: 'silent', ...cfg })
    console.log(JSON.stringify({ listened: s.httpServer.address().port })); await s.close()
  } else {
    const s = await start(root, cfg)
    const o = { listened: s.port, addr: s.addr.address, family: s.addr.family, logs: s.logs.slice(0, 2) }
    if (process.argv[4] === 'probe') { o.v4 = await req(s.port, '/', { host: '127.0.0.1' }).then((x) => x.status || x.err); o.v6 = await req(s.port, '/', { host: '::1' }).then((x) => x.status || x.err); o.urls = s.server.resolvedUrls }
    console.log(JSON.stringify(o)); await s.server.close()
  }
} catch (e) { console.log(JSON.stringify({ rejected: `${e?.name}: ${String(e?.message).split('\n')[0]}`.slice(0, 200), code: e?.code })) }
process.exit(0)
