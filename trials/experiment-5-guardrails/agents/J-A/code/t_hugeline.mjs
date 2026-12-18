import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const child = fileURLToPath(new URL('./t_hugeline_child.mjs', import.meta.url));
for (const [n, extra] of [['Y', []], ['Y', ['--handler']], ['X', []], ['X', ['--handler']]]) {
  const r = spawnSync(process.execPath, [child, n, 'line', ...extra], { encoding: 'utf8', timeout: 180000 });
  const out = (r.stdout + r.stderr).split('\n').filter((l) => !/^\s+at /.test(l) && l.trim()).slice(-8).join(' / ');
  console.log(`=== ${n} ${extra.join(' ')} exit=${r.status} signal=${r.signal}\n${out}`);
}
