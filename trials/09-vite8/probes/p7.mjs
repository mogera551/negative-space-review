// 試行 9 確認用 7 回目: 2 つの当たりの確かめ直し
//  (1) --force で作り直した依存が、次の普通の起動でブラウザーのキャッシュの古い内容に戻るか
//  (2) 短い間隔の 2 回の書き込みで、最後の内容が取りこぼされるか
import fs from 'node:fs'
import path from 'node:path'
import { mkproj, req, sleep, start, runAll } from './lib.mjs'
import { chromium } from '/tmp/htmx-work/repo/node_modules/playwright-core/index.mjs'

const short = (s) => String(s).replace(/\s+/g, ' ').slice(0, 200)
const HTML = '<!doctype html><html><body><script type="module" src="/main.js"></script></body></html>'
let nextPort = 19500 + (process.pid % 40) * 10
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] })

const probes = {
  async stale_dep_after_force_then_normal_start() {
    const dir = mkproj({ 'index.html': HTML, 'package.json': '{"name":"t","private":true,"type":"module"}', 'main.js': `import { x } from 'dep-esm'\nconsole.log('main sees', x)\n`, 'node_modules/dep-esm/package.json': '{"name":"dep-esm","version":"1.0.0","type":"module","main":"index.js"}', 'node_modules/dep-esm/index.js': 'export const x = "esm-v1"\n', 'node_modules/.package-lock.json': '{"name":"t","lockfileVersion":3,"packages":{}}' }, 'stale')
    const port = nextPort++
    const ctx = await browser.newContext(); const page = await ctx.newPage(); const log = []
    page.on('console', (m) => { if (/main sees/.test(m.text())) log.push(m.text()) })
    const steps = []
    const session = async (label, config, visit = true) => {
      let depHits = 0; const urls = []
      const plugin = { name: 'count', configureServer(sv) { sv.middlewares.use((rq, rs, next) => { if (/deps\/dep-esm/.test(rq.url)) { depHits++; urls.push(rq.url) } next() }) } }
      const s = await start(dir, { ...config, plugins: [plugin], server: { port, strictPort: true, forwardConsole: false } })
      await sleep(400)
      const rec = { label }
      if (visit) { const n = log.length; const reqUrls = []; const onReq = (r) => { if (/deps\/dep-esm/.test(r.url())) reqUrls.push(r.url().replace(/^http:\/\/localhost:\d+/, '')) }; page.on('request', onReq); await page.goto(`http://localhost:${port}/`); await sleep(1200); page.off('request', onReq); rec.browser = log.slice(n); rec.browserRequested = reqUrls; rec.serverSawDepRequests = depHits }
      const direct = await req(port, '/main.js', { raw: true }); const depUrl = direct.body.match(/"(\/node_modules\/\.vite\/deps\/dep-esm\.js[^"]*)"/)?.[1]
      const dep = depUrl ? await req(port, depUrl, { raw: true }) : null
      rec.serverNow = { depUrl, content: dep?.body.match(/esm-v\d+/)?.[0], cacheControl: dep?.headers['cache-control'] }
      rec.log = s.logs.filter((l) => /optimiz|Forced/i.test(l)).map(short).slice(0, 2)
      await s.server.close(); steps.push(rec)
    }
    await session('0 初回の起動(キャッシュを作る。ブラウザーは開かない)', {}, false)
    await session('1 普通の起動。ブラウザーで開く', {})
    fs.writeFileSync(path.join(dir, 'node_modules/dep-esm/index.js'), 'export const x = "esm-v2"\n')
    await session('2 依存を書き換えて普通に起動(文書どおり古いまま)', {})
    await session('3 --force にあたる設定で起動', { optimizeDeps: { force: true } })
    await session('4 次の普通の起動', {})
    await session('5 もう一度、普通の起動', {})
    await ctx.close()
    return steps
  },
  async rapid_two_writes_with_request_between() {
    const o = {}
    for (const gap of [10, 30, 45, 60, 100, 200]) {
      const detail = []; let stale = 0
      for (let t = 0; t < 6; t++) {
        const dir = mkproj({ 'index.html': HTML, 'main.js': `export const v = "v1"\n`, 'package.json': '{"name":"t","private":true,"type":"module"}' }, 'rapid2')
        const port = nextPort++; const s = await start(dir, { server: { port, strictPort: true, forwardConsole: false } })
        await req(port, '/main.js'); await sleep(250)
        let events = 0
        const firstEvent = new Promise((res) => s.server.watcher.on('change', () => { events++; if (events === 1) res(Date.now()) }))
        fs.writeFileSync(path.join(dir, 'main.js'), `export const v = "v2"\n`)
        const tEvent = await Promise.race([firstEvent, sleep(1500).then(() => null)])
        const mid = (await req(port, '/main.js', { raw: true })).body.match(/"(v\d)"/)?.[1]
        const wait = gap - (Date.now() - (tEvent ?? Date.now())); if (wait > 0) await sleep(wait)
        fs.writeFileSync(path.join(dir, 'main.js'), `export const v = "v3"\n`)
        await sleep(1300)
        const late = (await req(port, '/main.js', { raw: true })).body.match(/"(v\d)"/)?.[1]
        if (late !== 'v3') stale++
        detail.push(`${mid}→${late} (監視のイベント ${events} 回)`)
        await s.server.close()
      }
      o[`second_write_${gap}ms_after_first_event`] = { stale: `${stale}/6`, detail }
    }
    return o
  },
  async rapid_two_writes_browser() {
    const o = {}
    const A = (n) => `export const count = ${n}\nconsole.log('a v${n} run')\nif (import.meta.hot) import.meta.hot.accept()\n`
    for (const gap of [15, 30, 80]) {
      const detail = []; let stale = 0
      for (let t = 0; t < 5; t++) {
        const dir = mkproj({ 'index.html': HTML, 'main.js': `import './a.js'\n`, 'a.js': A(1), 'package.json': '{"name":"t","private":true,"type":"module"}' }, 'rapid3')
        const port = nextPort++; const s = await start(dir, { server: { port, strictPort: true, forwardConsole: false } })
        const ctx = await browser.newContext(); const page = await ctx.newPage(); const runs = []
        page.on('console', (m) => { const x = m.text().match(/a v(\d) run/); if (x) runs.push('v' + x[1]) })
        await page.goto(`http://localhost:${port}/`); await sleep(500)
        fs.writeFileSync(path.join(dir, 'a.js'), A(2)); await sleep(gap); fs.writeFileSync(path.join(dir, 'a.js'), A(3))
        await sleep(1500)
        const served = (await req(port, '/a.js', { raw: true })).body.match(/count = (\d)/)?.[1]
        if (runs.at(-1) !== 'v3') stale++
        detail.push(`ブラウザー ${runs.join('→')}、サーバーの配信 v${served}`)
        await ctx.close(); await s.server.close()
      }
      o[`gap_${gap}ms`] = { browser_not_on_last_write: `${stale}/5`, detail }
    }
    return o
  },
}
await runAll(probes, new URL('./results/p7.json', import.meta.url).pathname)
await browser.close()
process.exit(0)
