// 1 つの条件で dev の変換結果かビルドの出力を取り、1 行の JSON で返す(環境変数を汚さないよう子プロセスで動かす)
import fs from 'node:fs'
import path from 'node:path'
const spec = JSON.parse(process.argv[2])
const vite = await import('/tmp/vite-work/pkg/node_modules/vite/dist/node/index.js')
const out = {}
const logs = []
const push = (l) => (m) => logs.push(`[${l}] ${String(m).replace(/\x1b\[[0-9;]*m/g, '').slice(0, 240)}`)
const customLogger = { info: push('info'), warn: push('warn'), warnOnce: push('warn'), error: push('error'), clearScreen() {}, hasErrorLogged: () => false, hasWarned: false }
try {
  if (spec.command === 'loadEnv') {
    out.env = vite.loadEnv(spec.mode ?? 'development', spec.dir, spec.prefixes ?? 'VITE_')
    if (spec.all) out.all = Object.fromEntries(Object.entries(vite.loadEnv(spec.mode ?? 'development', spec.dir, '')).filter(([k]) => spec.all.includes(k)))
  } else if (spec.command === 'serve') {
    const server = await vite.createServer({ root: spec.dir, configFile: false, customLogger, ...(spec.mode !== undefined ? { mode: spec.mode } : {}), server: { middlewareMode: true, ws: false }, ...(spec.config ?? {}) })
    const r = await server.transformRequest('/main.js')
    out.code = r?.code?.slice(0, spec.codeLen ?? 700)
    out.env = server.config.env
    out.mode = server.config.mode
    out.isProduction = server.config.isProduction
    out.NODE_ENV = process.env.NODE_ENV
    out.BROWSER = process.env.BROWSER
    out.BROWSER_ARGS = process.env.BROWSER_ARGS
    if (fs.existsSync(path.join(spec.dir, 'index.html'))) out.html = (await server.transformIndexHtml('/index.html', fs.readFileSync(path.join(spec.dir, 'index.html'), 'utf8'))).replace(/<script type="module" src="\/@vite\/client"><\/script>\s*/, '').slice(0, 1200)
    await server.close()
  } else if (spec.command === 'build') {
    const res = await vite.build({ root: spec.dir, configFile: false, customLogger, ...(spec.mode !== undefined ? { mode: spec.mode } : {}), build: { write: false, minify: false, modulePreload: false }, ...(spec.config ?? {}) })
    const o = Array.isArray(res) ? res[0] : res
    for (const c of o.output) { if (c.type === 'chunk') out.code = (out.code ?? '') + c.code.slice(0, spec.codeLen ?? 900); else if (c.fileName.endsWith('.html')) out.html = String(c.source).slice(0, 1200) }
    out.NODE_ENV = process.env.NODE_ENV
  }
} catch (e) { out.threw = `${e?.name}: ${String(e?.message).split('\n')[0].slice(0, 260)}` }
if (logs.length) out.logs = logs.slice(0, 6)
console.log('@@' + JSON.stringify(out))
process.exit(0)
