// 使い方: node run.mjs <script> <argset1> <argset2> ...   (argset は空白区切りを ',' で表す)
import { spawnSync } from 'node:child_process';
const [script, ...sets] = process.argv.slice(2);
for (const s of sets) {
  const args = s.split(',');
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 60000, cwd: new URL('.', import.meta.url) });
  console.log(`=== ${script} ${args.join(' ')} (exit ${r.status}${r.signal ? ' ' + r.signal : ''})`);
  console.log((r.stdout + r.stderr).trim().slice(0, 3000));
}
