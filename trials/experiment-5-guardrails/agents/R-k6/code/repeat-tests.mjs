// target の npm test を N 回動かして、pass/fail の数を集める(不安定なテストがないか)
import { execSync } from 'node:child_process';
const n = Number(process.argv[2] ?? 5);
for (let i = 0; i < n; i++) {
  let out;
  try {
    out = execSync('npm test', { cwd: new URL('../target/', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    out = (e.stdout ?? '') + (e.stderr ?? '');
  }
  const pass = out.match(/ℹ pass (\d+)/)?.[1];
  const fail = out.match(/ℹ fail (\d+)/)?.[1];
  console.log(`run ${i + 1}: pass=${pass} fail=${fail}`);
  if (fail !== '0') console.log(out.split('\n').filter((l) => l.includes('✖')).join('\n'));
}
