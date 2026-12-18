// B-060(X) B-021 B-089 B-041(Z): async リスナーの reject と同期の例外で、プロセスが落ちるか
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const child = fileURLToPath(new URL('./t_asyncreject_child.mjs', import.meta.url));
for (const n of ['X', 'Y', 'Z']) {
  for (const m of ['async', 'sync']) {
    const r = spawnSync(process.execPath, [child, n, m], { encoding: 'utf8', timeout: 5000 });
    const out = r.stdout + r.stderr;
    console.log(`${n} ${m} exit=${r.status} alive=${out.includes('still alive')} boom=${/boom/.test(out)} ${/unhandled|Unhandled|uncaught/i.test(out) ? '(uncaught/unhandled)' : ''}`);
  }
}
