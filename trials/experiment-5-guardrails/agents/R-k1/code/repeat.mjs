// target のテストの一部を繰り返し動かして、落ちる回数を数える
// 使い方: node repeat.mjs <回数> <テストファイル> <名前の正規表現>
import { spawnSync } from 'node:child_process';
const [times, file, pattern] = process.argv.slice(2);
let fails = 0;
const msgs = new Map();
for (let i = 0; i < Number(times); i++) {
  const r = spawnSync(process.execPath, ['--test', `--test-name-pattern=${pattern}`, file], {
    cwd: 'D:/tmp/gm/R-k1/target',
    encoding: 'utf8',
  });
  if (r.status !== 0) {
    fails++;
    const m = (r.stdout.match(/Counterexample: .*|error: .*/g) ?? []).slice(0, 3).join(' | ');
    msgs.set(m, (msgs.get(m) ?? 0) + 1);
  }
}
console.log(`runs=${times} fails=${fails}`);
for (const [m, n] of msgs) console.log(n, m);
