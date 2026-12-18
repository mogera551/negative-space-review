// B-059(X): CommonJS からパッケージ名で require できるか。比較のため Y、Z も
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const nm = 'D:/tmp/gm/J-A/work/cjs/node_modules';
fs.mkdirSync(nm, { recursive: true });
const pk = { X: 'sse-event-stream', Y: 'sse-subscribe-client', Z: 'sse-stream-client' };
for (const [c, name] of Object.entries(pk)) {
  const link = `${nm}/${name}`;
  if (!fs.existsSync(link)) fs.symlinkSync(`D:/tmp/gm/J-A/${c}`, link, 'junction');
  fs.writeFileSync(`D:/tmp/gm/J-A/work/cjs/req_${c}.cjs`, `try { const m = require('${name}'); console.log('${c} require ok', Object.keys(m).join(',')); } catch (e) { console.log('${c} require failed', e.code, e.message.split('\\n')[0]); }\n`);
  const r = spawnSync(process.execPath, [`D:/tmp/gm/J-A/work/cjs/req_${c}.cjs`], { encoding: 'utf8' });
  console.log((r.stdout + r.stderr).trim().split('\n')[0]);
  fs.writeFileSync(`D:/tmp/gm/J-A/work/cjs/imp_${c}.mjs`, `import('${name}').then(m=>console.log('${c} import ok'),e=>console.log('${c} import failed', e.code));\n`);
  const r2 = spawnSync(process.execPath, [`D:/tmp/gm/J-A/work/cjs/imp_${c}.mjs`], { encoding: 'utf8' });
  console.log((r2.stdout + r2.stderr).trim().split('\n')[0]);
}
