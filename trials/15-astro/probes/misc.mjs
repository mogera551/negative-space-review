// S-30(routePrefix と利用者のページの重なり)、N-13(lruCache と複数プロセス)、F-94(public の env を entrypoint で読む)
// それぞれ本番ビルドを作り直して動かす。
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { startServer, sleep } from './lib.mjs';
const here = (p) => new URL(p, import.meta.url).pathname;
const build = (dir, env) => execSync('node node_modules/.bin/astro build', { cwd: here(dir), env: { ...process.env, ...env }, stdio: 'pipe' }).toString();
const out = {};
const islandBody = async (base) => {
  const html = await (await fetch(base + '/')).text();
  const m = html.match(/fetch\("([^"]+)"/) || html.match(/href="(\/[^"]*Avatar[^"]*)"/);
  const url = m ? m[1].replace(/&amp;/g, '&') : null;
  const r = url ? await fetch(base + url) : null;
  return { islandUrl: url && url.slice(0, 40), status: r && r.status, body: r && (await r.text()).slice(0, 120) };
};
// S-30
for (const [label, prefix] of [['重なる prefix /blog/', '/blog/'], ['対照: 既定の prefix', '/_server-islands/']]) {
  build('si2', { SI_PREFIX: prefix });
  const s = await startServer(here('si2'), 'prod', 47371);
  try {
    out[`S-30 ${label} 島`] = await islandBody(s.base);
    const d = await fetch(s.base + '/blog/Avatar'); out[`S-30 ${label} /blog/Avatar を直接`] = d.status + ' ' + (await d.text()).slice(0, 120);
  } finally { s.stop(); }
}
// N-13
for (const drv of ['lru', 'default']) {
  build('sess', { SESS_DRIVER: drv });
  const a = await startServer(here('sess'), 'prod', 47372), b = await startServer(here('sess'), 'prod', 47373);
  try {
    const r1 = await fetch(a.base + '/s/set?k=cart&v=x');
    const ck = (r1.headers.getSetCookie()[0] || '').split(';')[0];
    const ga = await (await fetch(a.base + '/s/get?k=cart', { headers: { cookie: ck } })).json();
    const gb = await (await fetch(b.base + '/s/get?k=cart', { headers: { cookie: ck } })).json();
    out[`N-13 driver=${drv}`] = { sameProcess: ga.v, otherProcess: gb.v };
  } finally { a.stop(); b.stop(); }
}
// F-94
build('sess', { SESS_DRIVER: 'envdriver', REDIS_HOST: 'build-host' });
const env2 = { REDIS_HOST: 'runtime-host', REDIS_SECRET_HOST: 'runtime-secret' };
{
  const { spawn } = await import('node:child_process');
  const p = spawn('node', ['dist/server/entry.mjs'], { cwd: here('sess'), env: { ...process.env, ...env2, PORT: '47375', HOST: '127.0.0.1' }, detached: true });
  let log = ''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
  for (let i = 0; i < 60; i++) { try { await fetch('http://127.0.0.1:47375/s/get?k=a'); break; } catch { await sleep(150); } }
  const r = await fetch('http://127.0.0.1:47375/s/set?k=a&v=1'); await r.text();
  await sleep(300);
  out['F-94 ビルド時 REDIS_HOST=build-host、実行時 REDIS_HOST=runtime-host'] = log.split('\n').filter(l => l.includes('ENV_IN_DRIVER'));
  try { process.kill(-p.pid, 'SIGKILL'); } catch {}
}
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(here('./out/misc-prod.json'), JSON.stringify(out, null, 1));
