// W-14 の対照: 2 つ目の action() を 1 つ目の完了後に呼ぶ(条件は間隔だけ)
import { chromium } from 'playwright';
const B = process.env.B ?? 'http://localhost:5199';
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(B + '/slow');
await page.waitForFunction(() => window.__action, null, { timeout: 30000 });
await fetch(B + '/api/slowstate', { method: 'DELETE' });
const seq = await page.evaluate(async () => { const r = await Promise.allSettled([window.__action('/slow?a'), new Promise(r => setTimeout(r, 1500)).then(() => window.__action('/slow?b'))]); return r.map(x => x.status + ':' + (x.status === 'fulfilled' ? JSON.stringify({ ok: x.value.ok }) : String(x.reason?.name))); });
await page.waitForTimeout(1200);
const log1 = (await (await fetch(B + '/api/slowstate')).json()).log;
await fetch(B + '/api/slowstate', { method: 'DELETE' });
const overlap = await page.evaluate(async () => { const r = await Promise.allSettled([window.__action('/slow?a'), new Promise(r => setTimeout(r, 100)).then(() => window.__action('/slow?b'))]); return r.map(x => x.status + ':' + (x.status === 'fulfilled' ? JSON.stringify({ ok: x.value.ok }) : String(x.reason?.name))); });
await page.waitForTimeout(1200);
const log2 = (await (await fetch(B + '/api/slowstate')).json()).log;
console.log(JSON.stringify({ sequential: seq, log1, overlap, log2 }, null, 1));
await browser.close();
