// node run.mjs script.mjs case1 case2 ... : 子プロセスで 1 件ずつ動かし、出力と終了コードを並べる。
import { spawnSync } from 'node:child_process';
const [script, ...cases] = process.argv.slice(2);
for (const c of cases) {
  const args = c.split(':');
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 60000 });
  const out = (r.stdout + r.stderr).split('\n').filter((l) => l && !l.includes('ExperimentalWarning') && !l.includes('--trace-warnings')).slice(0, 8).join('\n');
  console.log(`--- ${c} exit=${r.status}\n${out}`);
}
