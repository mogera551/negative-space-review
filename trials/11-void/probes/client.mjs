// 確認用: ブラウザ側の行(SSE クライアント、action() の重なり、二重送信)を動かす
import { chromium } from 'playwright';
const B = process.env.B ?? 'http://localhost:5199';
const out = {};
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 120)));
await page.goto(B + '/client');
await page.waitForFunction(() => (window).__action && (window).__connect, null, { timeout: 30000 });
// W-09: start が返るとクライアントは再接続を繰り返すか
out.W09 = await page.evaluate(async () => { let n = 0; const s = window.__connect('/sse/client?m=closes'); s.on('x', () => n++); await new Promise(r => setTimeout(r, 7000)); s.close(); return { messages: n }; });
// W-10: 401 のとき再接続するか、onError が呼ばれるか
out.W10 = await page.evaluate(async () => { let e = 0; const s = window.__connect('/sse/client?m=unauth'); s.onError(() => e++); await new Promise(r => setTimeout(r, 5000)); s.close(); return { errors: e }; });
// C-15: JSON でない data
out.C15 = await page.evaluate(async () => { const got = []; const s = window.__connect('/sse/client?m=text'); s.on('x', (ev) => got.push(ev.data)); await new Promise(r => setTimeout(r, 1500)); s.close(); return { got }; });
// C-13 / C-14: ハンドラーが投げる、ハンドラーの中で外す
out.C13 = await page.evaluate(async () => { const calls = []; const s = window.__connect('/sse/client?m=throwh'); s.on('x', () => { calls.push('h1'); throw new Error('h1-throws'); }); s.on('x', () => calls.push('h2')); await new Promise(r => setTimeout(r, 1500)); s.close(); return { calls }; });
out.C14 = await page.evaluate(async () => { const calls = []; const s = window.__connect('/sse/client?m=throwh'); let off; off = s.on('x', () => { calls.push('h1'); off(); }); s.on('x', () => calls.push('h2')); await new Promise(r => setTimeout(r, 1500)); s.close(); return { calls }; });
// W-11: close の後にハンドラーが呼ばれるか
out.W11 = await page.evaluate(async () => { let n = 0; const s = window.__connect('/sse/client?m=throwh'); s.on('x', () => n++); s.close(); await new Promise(r => setTimeout(r, 1500)); return { afterClose: n }; });
out.conn = await (await fetch(B + '/sse/conn')).json();
// W-14: action() を 2 つ重ねる(/slow のページの上で)
await page.goto(B + '/slow');
await page.waitForFunction(() => window.__action, null, { timeout: 30000 });
await fetch(B + '/api/slowstate', { method: 'DELETE' });
out.W14 = await page.evaluate(async () => { const r = await Promise.allSettled([window.__action('/slow?a'), new Promise(r => setTimeout(r, 100)).then(() => window.__action('/slow?b'))]); return r.map(x => x.status + ':' + (x.status === 'fulfilled' ? JSON.stringify({ ok: x.value.ok }) : String(x.reason?.name) + ' ' + String(x.reason?.message).slice(0, 60))); });
out.W14log = (await (await fetch(B + '/api/slowstate')).json()).log;
// W-15: pending の間にもう一度送信する(Enter キー)
await page.goto(B + '/client');
await page.waitForSelector('input[name=name]');
await fetch(B + '/api/slowstate', { method: 'DELETE' });
await page.fill('input[name=name]', 'ada');
await page.click('#submit');
await page.waitForTimeout(150);
const pendingMid = await page.textContent('#pending');
await page.press('input[name=name]', 'Enter');
await page.waitForTimeout(150);
await page.evaluate(() => document.querySelector('form').requestSubmit());
await page.waitForTimeout(2500);
out.W15 = { pendingMid, log: (await (await fetch(B + '/api/slowstate')).json()).log };
out.pageErrors = errors;
console.log(JSON.stringify(out, null, 1));
await browser.close();
