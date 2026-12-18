// B-026(Z): 接続できない相手でも、close() しないとプロセスが終わらないか / B-082: source map
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
for (const n of ['X', 'Y', 'Z']) {
  const code = `import('file:///D:/tmp/gm/J-A/${n}/dist/index.js').then(m=>{m.createEventStream('http://127.0.0.1:1/',{retryMs:200});});`;
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { timeout: 2500, encoding: 'utf8' });
  console.log(`${n}: exited by itself=${r.signal === null} after ${Date.now() - t0}ms signal=${r.signal}`);
}
const map = JSON.parse(fs.readFileSync('D:/tmp/gm/J-A/Z/dist/client.js.map', 'utf8'));
console.log('Z map sources', map.sources, 'sourcesContent?', 'sourcesContent' in map);
