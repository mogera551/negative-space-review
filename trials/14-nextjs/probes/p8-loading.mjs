// loading.js と流し始めの行を動かす(cacheComponents なしのアプリ)
import http from 'node:http'
import { rec, save } from './h.mjs'
const BASE = process.env.BASE_B || 'http://127.0.0.1:3201'
const OUT = process.argv[2] || 'results/p8-prod.json'
function chunks(path, headers = {}, maxMs = 8000) {
  return new Promise((res) => {
    const t0 = Date.now(); const ch = []; let status, hdr
    const req = http.get(BASE + path, { headers }, (r) => { status = r.statusCode; hdr = r.headers; r.on('data', (d) => ch.push([Date.now() - t0, d.toString()])); r.on('end', () => res({ status, hdr, ch, ended: Date.now() - t0 })) })
    setTimeout(() => { req.destroy(); res({ status, hdr, ch, ended: null, cut: maxMs }) }, maxMs)
  })
}
const firstAt = (r, re) => r.ch.find(([, s]) => re.test(s))?.[0] ?? null
const all = (r) => r.ch.map(([, s]) => s).join('')
{ const r = await chunks('/ld/slowlayout'); rec('F-147', { status: r.status, firstByte: r.ch[0]?.[0], loadingAt: firstAt(r, /LOADING-UI/), layoutAt: firstAt(r, /LAYOUT/), pageAt: firstAt(r, /slowlayout page/) }) }
{ const r = await chunks('/ld/err'); rec('F-148', { status: r.status, loading: /LOADING-UI/.test(all(r)), errorUi: /ERROR-UI|page-err|digest/.test(all(r)) }) }
{ const r = await chunks('/ld/nf'); rec('F-149', { status: r.status, noindex: /noindex/.test(all(r)), loading: /LOADING-UI/.test(all(r)) }) }
{ const r = await chunks('/ld/nf-noload'); rec('F-150', { status: r.status, noindex: /noindex/.test(all(r)) }) }
{ const r = await chunks('/ld/redir'); const a = all(r); rec('F-151', { status: r.status, loc: r.hdr?.location, metaRefresh: /http-equiv="refresh"[^>]*/.exec(a)?.[0], nextRedirect: /NEXT_REDIRECT[^"\\]*/.exec(a)?.[0] }) }
{ const r = await chunks('/ld/loadthrow'); rec('F-154', { status: r.status, page: /LOADTHROW-PAGE/.test(all(r)), len: all(r).length, ended: r.ended }) }
{ const r = await chunks('/ld/asyncload'); rec('F-155', { status: r.status, firstByte: r.ch[0]?.[0], loadingAt: firstAt(r, /ASYNC-LOADING/), pageAt: firstAt(r, /ASYNCLOAD-PAGE/) }) }
{ const bot = await chunks('/ld/meta', { 'user-agent': 'Twitterbot/1.0' }); const hum = await chunks('/ld/meta', { 'user-agent': 'Mozilla/5.0 Chrome/140' })
  const headOf = (r) => { const a = all(r); const i = a.indexOf('</head>'); return i >= 0 && a.slice(0, i).includes('META-TITLE') }
  rec('F-156', { botTitleInHead: headOf(bot), humanTitleInHead: headOf(hum), botFirstByte: bot.ch[0]?.[0], humFirstByte: hum.ch[0]?.[0] }) }
{ const r = await chunks('/ld/clientload'); rec('F-157', { status: r.status, loading: /CLIENT-LOADING/.test(all(r)) }) }
{ const r = await chunks('/ld/never', {}, 20000); rec('W-20', { status: r.status, ended: r.ended, cut: r.cut, lastChunkAt: r.ch.at(-1)?.[0], waiting: /waiting/.test(all(r)) }) }
save(OUT)
