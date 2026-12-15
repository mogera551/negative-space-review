// ブラウザー(Chromium)で動かす行: クライアントから呼ぶ Server Action、use cache の関数、stale time
import { createRequire } from 'node:module'
import { p, rec, save, sleep } from './h.mjs'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:3101'
const OUT = process.argv[2] || 'results/p5-prod.json'
const browser = await chromium.launch()
const out = async (page) => (await page.locator('#out').textContent()) || ''
async function fresh() { const ctx = await browser.newContext(); const page = await ctx.newPage(); const rsc = []; page.on('response', (r) => { const h = r.headers(); if (h['x-nextjs-stale-time'] !== undefined || /_rsc=/.test(r.url())) rsc.push({ url: r.url().replace(BASE, ''), status: r.status(), stale: h['x-nextjs-stale-time'] }) }); await page.goto(BASE + '/act'); await page.waitForSelector('#slowA'); return { ctx, page, rsc } }
// W-13 2 つの action を続けて呼ぶ
{ const { ctx, page } = await fresh(); await page.click('#slowA'); await sleep(50); await page.click('#slowB'); await sleep(2500); rec('W-13', await out(page)); await ctx.close() }
// F-35 クライアントから use cache のファイルの関数を呼ぶ
{ const { ctx, page } = await fresh(); await page.click('#fc'); await sleep(800); const a = await page.locator('#fcout').textContent(); await page.click('#fc'); await sleep(800); const b = await page.locator('#fcout').textContent(); rec('F-35', { a, b }); await ctx.close() }
// C-11/F-95 クライアントに届く例外
{ const { ctx, page } = await fresh(); await page.click('#throw'); await sleep(800); rec('F-95 client', await out(page)); await ctx.close() }
{ const { ctx, page } = await fresh(); await page.click('#map'); await page.click('#cls'); await page.click('#fn'); await sleep(1200); rec('C-12/F-96 client', await out(page)); await ctx.close() }
// W-14 終わらない action(10 秒待つ)
{ const { ctx, page } = await fresh(); await page.click('#never'); await sleep(10000); await page.click('#nothing'); await sleep(1500); rec('W-14', { out: await out(page) }); await ctx.close() }
// W-12 action の途中で別の経路へ移る
{ const { ctx, page } = await fresh(); page.on('pageerror', (e) => rec('W-12 pageerror', String(e))); await page.click('#slowA'); await sleep(200); await page.click('#tohome'); await sleep(2500); rec('W-12', { url: page.url().replace(BASE, ''), body: (await page.textContent('body'))?.slice(0, 100) }); await ctx.close() }
// P-02 要求が届かない
{ const { ctx, page } = await fresh(); await page.route('**/act', (route) => route.request().method() === 'POST' ? route.abort('connectionrefused') : route.continue()); await page.click('#nothing'); await sleep(1500); rec('P-02', await out(page)); await ctx.close() }
// P-01 サーバーは書き込みを終え、応答だけが失われる
{
  await p('reset')
  const { ctx, page } = await fresh(); let posts = 0
  await page.route('**/act', async (route) => { if (route.request().method() !== 'POST') return route.continue(); posts++; await route.fetch(); await route.abort('connectionreset') })
  await page.click('#write'); await sleep(3000)
  rec('P-01', { out: await out(page), postsSeenByBrowser: posts, writesOnServer: (await p('state')).counts['write:w'] }); await ctx.close()
}
// F-25/F-26 stale time の見出し
{ const { ctx, page, rsc } = await fresh(); await page.evaluate(() => { const a = document.createElement('a'); a.href = '/news'; a.id = 'gonews'; a.textContent = 'news'; document.body.appendChild(a) }); await page.goto(BASE + '/'); await sleep(300); await page.goto(BASE + '/act'); await sleep(1500); rec('F-26 seen', rsc.slice(0, 10)); await ctx.close() }
await browser.close()
save(OUT)
