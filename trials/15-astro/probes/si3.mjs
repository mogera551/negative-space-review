// S-27: Referrer-Policy で Referer が無い/オリジンだけのとき、島はページの URL を得られるか
import { startServer, chromium, sleep } from './lib.mjs';
import fs from 'node:fs';
const mode = process.argv[2] || 'dev';
const port = 47361;
const s = await startServer(new URL('./si', import.meta.url).pathname, mode, port);
const out = {};
const b = await chromium.launch();
try {
  for (const pol of ['no-referrer', 'origin', 'strict-origin-when-cross-origin']) {
    const pg = await b.newPage();
    await pg.goto(`${s.base}/noref?pol=${pol}&user=7`);
    await sleep(1500);
    out[`S-27 ${pol}`] = (await pg.textContent('body')).trim();
    await pg.close();
  }
} finally { await b.close(); s.stop(); }
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(new URL(`./out/si3-${mode}.json`, import.meta.url), JSON.stringify(out, null, 1));
