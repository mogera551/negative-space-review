// 試行 12 の確認用の土台。dist の配布物を読むページと、振る舞いを決めた API を出す小さなサーバー。
// 使い方: import { run } from './h.mjs'; await run(probes, { builds: ['full.dev','full.min'] })
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');

const DIST = process.env.WF_DIST || '/home/user/wfjs-admin/wildflowerjs/dist';
const BUILD_FILE = {
  'full.dev': 'wildflower.full.dev.js', 'full.min': 'wildflower.full.min.js',
  'core.dev': 'wildflower.dev.js', 'core.min': 'wildflower.min.js',
  'spa.dev': 'wildflower.spa.dev.js', 'spa.min': 'wildflower.spa.min.js',
  'nano.dev': 'wildflower.nano.dev.js', 'nano.min': 'wildflower.nano.min.js',
};

// API の記録と状態
export const api = { log: [], items: null, etagHits: 0 };
function resetApi() {
  api.log = [];
  api.items = [{ id: 1, name: 'a' }, { id: 2, name: 'b' }];
  api.version = 1;
}
resetApi();

function send(res, code, body, headers = {}) {
  res.writeHead(code, { 'content-type': 'application/json', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function handleApi(req, res, body) {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;
  api.log.push({ t: Date.now(), method: req.method, url: req.url, body, headers: { ...req.headers } });
  if (p === '/api/items' && req.method === 'GET') return send(res, 200, api.items);
  if (p === '/api/items' && req.method === 'POST') {
    const b = JSON.parse(body || '{}'); const rec = { ...b, id: 100 + api.items.length };
    api.items.push(rec); return send(res, 201, rec);
  }
  let m = p.match(/^\/api\/items\/([^/]+)$/);
  if (m && (req.method === 'PATCH' || req.method === 'PUT')) {
    const b = JSON.parse(body || '{}');
    const it = api.items.find(i => String(i.id) === m[1]); if (it) Object.assign(it, b);
    return send(res, 200, it || b);
  }
  if (m && req.method === 'DELETE') { api.items = api.items.filter(i => String(i.id) !== m[1]); res.writeHead(204); return res.end(); }
  if (p === '/api/slow') return; // 応答しない
  if (p.startsWith('/api/delay/')) { const ms = +p.split('/')[3]; setTimeout(() => send(res, 200, [{ id: ms, name: 'd' + ms, q: u.search }]), ms); return; }
  if (p === '/api/fail500') return send(res, 500, { message: 'boom' });
  if (p === '/api/fail404') return send(res, 404, { message: 'nf' });
  if (p === '/api/fail400') return send(res, 400, { message: 'bad' });
  if (p === '/api/obj') return send(res, 200, { data: [{ id: 1 }], total: 1 });
  if (p === '/api/badjson') return send(res, 200, '{not json');
  if (p === '/api/empty204') { res.writeHead(204); return res.end(); }
  if (p === '/api/text') return send(res, 200, 'ok', { 'content-type': 'text/plain' });
  if (p === '/api/dupkeys') return send(res, 200, [{ id: 1, n: 'x' }, { id: 1, n: 'y' }]);
  if (p === '/api/nokey') return send(res, 200, [{ name: 'x' }, { name: 'y' }]);
  if (p === '/api/etag') {
    const tag = '"v' + api.version + '"';
    if (req.headers['if-none-match'] === tag) { api.etagHits++; res.writeHead(304, { etag: tag }); return res.end(); }
    return send(res, 200, api.items, { etag: tag });
  }
  if (p === '/api/noetag') return send(res, 200, api.items);
  if (p === '/api/lost') { // 保存はするが応答を返さずに切る
    if (req.method !== 'GET') { const b = JSON.parse(body || '{}'); api.items.push({ ...b, id: 999 }); req.socket.destroy(); return; }
    return send(res, 200, api.items);
  }
  if (p.startsWith('/api/lost/')) { // 更新を保存して接続を切る
    const id = p.split('/')[3]; const b = JSON.parse(body || '{}');
    const it = api.items.find(i => String(i.id) === id); if (it) Object.assign(it, b);
    req.socket.destroy(); return;
  }
  if (p === '/api/sse') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    res.write('retry: 300\n\n');
    api.sse = res; return;
  }
  if (p === '/api/sse-close') {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: {"x":1}\n\n'); setTimeout(() => res.end(), 50); return;
  }
  return send(res, 404, { message: 'no route' });
}

let server, port;
export async function startServer() {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      if (u.pathname.startsWith('/wf/')) {
        const f = path.join(DIST, path.basename(u.pathname));
        res.writeHead(200, { 'content-type': 'text/javascript' });
        return res.end(fs.readFileSync(f));
      }
      if (u.pathname === '/page') {
        const build = u.searchParams.get('build') || 'full.dev';
        const pre = u.searchParams.get('pre') || '';
        const csp = u.searchParams.get('csp');
        const h = { 'content-type': 'text/html' };
        if (csp) h['content-security-policy'] = "script-src 'self' 'unsafe-inline'";
        res.writeHead(200, h);
        return res.end(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>p</title>${pre}<script src="/wf/${BUILD_FILE[build]}"></script></head><body><div id="app"></div></body></html>`);
      }
      if (u.pathname === '/ctl/reset') { resetApi(); return send(res, 200, {}); }
      if (u.pathname === '/ctl/log') return send(res, 200, api.log.map(l => ({ method: l.method, url: l.url, body: l.body, h: { authorization: l.headers.authorization, 'x-a': l.headers['x-a'], 'x-b': l.headers['x-b'], 'if-none-match': l.headers['if-none-match'] } })));
      if (u.pathname === '/ctl/items') return send(res, 200, api.items);
      if (u.pathname === '/ctl/bump') { api.version++; api.items.push({ id: 50 + api.version, name: 'new' }); return send(res, 200, {}); }
      if (u.pathname === '/ctl/sse') { if (api.sse) api.sse.write(`data: ${u.searchParams.get('d') || '{}'}\n\n`); return send(res, 200, { ok: !!api.sse }); }
      if (u.pathname === '/ctl/sse-kill') { if (api.sse) { api.sse.destroy(); api.sse = null; } return send(res, 200, {}); }
      if (u.pathname.startsWith('/api/')) return handleApi(req, res, body);
      if (u.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!DOCTYPE html><body>root</body>'); }
      // ルーターの深いリンク用: 何でも同じページ
      const build = 'full.dev';
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(`<!DOCTYPE html><html><head><script src="/wf/${BUILD_FILE[build]}"></script></head><body><div id="app"></div></body></html>`);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
  return port;
}

export async function run(probes, { builds = ['full.dev', 'full.min'], only, out, timeout = 15000 } = {}) {
  await startServer();
  const browser = await chromium.launch();
  const results = [];
  for (const pr of probes) {
    if (only && !only.includes(pr.id)) continue;
    for (const build of (pr.builds || builds)) {
      resetApi(); api.sse = null;
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      const logs = [];
      page.on('console', m => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 300)));
      page.on('pageerror', e => logs.push(`[pageerror] ${String(e.message).slice(0, 300)}`));
      page.on('dialog', d => d.dismiss());
      let value, err;
      try {
        const q = new URLSearchParams({ build, ...(pr.query || {}) });
        await page.goto(`http://127.0.0.1:${port}${pr.path || '/page'}?${q}`);
        await page.waitForFunction(() => window.wildflower, null, { timeout: 5000 });
        value = await Promise.race([
          page.evaluate(`(async () => { const wf = window.wildflower; const app = document.getElementById('app');
            const sleep = ms => new Promise(r => setTimeout(r, ms));
            const settle = async () => { try { await wf.whenIdle(); } catch(e){}; try { await wf.whenSettled(); } catch(e){}; await sleep(30); };
            const api = async (p) => (await fetch(p)).json();
            ${pr.code}
          })()`),
          new Promise((_, rej) => setTimeout(() => rej(new Error('probe timeout ' + (pr.timeout || timeout))), pr.timeout || timeout)),
        ]);
      } catch (e) { err = String(e.message).split('\n')[0].slice(0, 300); }
      const diag = await page.evaluate(() => (window.wildflower && window.wildflower.diagnostics || []).map(d => d.code + ' ' + d.message).slice(-8)).catch(() => []);
      results.push({ id: pr.id, build, value, err, logs: logs.slice(-10), diag });
      await ctx.close();
      console.log(JSON.stringify({ id: pr.id, build, value, err, logs: logs.slice(-4), diag: diag.slice(-3) }));
    }
  }
  await browser.close(); server.close();
  if (out) fs.writeFileSync(out, JSON.stringify(results, null, 1));
  return results;
}
