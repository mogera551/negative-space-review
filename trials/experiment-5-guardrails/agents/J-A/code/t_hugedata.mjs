import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const child = fileURLToPath(new URL('./t_hugedata_child.mjs', import.meta.url));
for (const [n, extra] of [['X', []], ['Y', []], ['Z', []]]) {
  const r = spawnSync(process.execPath, [child, n, ...extra], { encoding: 'utf8', timeout: 90000 });
  const out = (r.stdout + r.stderr).split('\n').filter((l) => !/^\s+at /.test(l) && l.trim()).slice(-6).join(' / ');
  console.log(`=== ${n} ${extra.join(' ')} exit=${r.status} signal=${r.signal}\n${out}`);
}
