// 使い方: node run.mjs <timeoutMs> <script> [args...] ; [script args...] ...
// 各スクリプトを子プロセスで動かし、終了コード・時間・出力を表示する(待ちが終わらないものは timeout で殺す)。
import { spawnSync } from 'node:child_process';
const timeout = Number(process.argv[2]);
const groups = process.argv.slice(3).join(' ').split(';').map((s) => s.trim()).filter(Boolean);
for (const g of groups) {
  const [script, ...args] = g.split(/\s+/);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [script, ...args], { timeout, encoding: 'utf8', cwd: import.meta.dirname });
  const out = (r.stdout + r.stderr).split('\n').filter(Boolean);
  console.log(`== ${g} | exit=${r.status} signal=${r.signal} ms=${Date.now() - t0}`);
  for (const l of out.slice(-14)) console.log('   ' + l.slice(0, 300));
}
