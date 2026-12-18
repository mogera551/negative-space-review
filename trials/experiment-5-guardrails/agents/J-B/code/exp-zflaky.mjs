// Z の時間に頼るテスト(B-091)を、work/zbuild に作った写しで繰り返し動かす。CPU を埋めた状態でも動かす。
// 使い方: node exp-zflaky.mjs <回数> [load]
import { spawn, spawnSync } from 'node:child_process';
import os from 'node:os';
const [nArg = '10', load] = process.argv.slice(2);
const busy = [];
if (load === 'load') {
  for (let i = 0; i < os.cpus().length * 2; i++) {
    busy.push(spawn(process.execPath, ['-e', 'for(;;){}'], { stdio: 'ignore' }));
  }
}
const file = new URL('zbuild/test/queue.test.js', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
let fail = 0;
for (let i = 0; i < Number(nArg); i++) {
  const r = spawnSync(process.execPath, ['--test', '--test-name-pattern=pause 中は始めない|つながらない送信先', file], { encoding: 'utf8', timeout: 60000 });
  const m = /# fail (\d+)/.exec(r.stdout);
  const p = /# pass (\d+)/.exec(r.stdout);
  if (!m || m[1] !== '0') {
    fail++;
    console.log('run', i, 'fail', m?.[1], (r.stdout.match(/not ok .*/g) ?? []).join(' | ').slice(0, 300));
  } else console.log('run', i, 'pass', p?.[1]);
}
for (const b of busy) b.kill();
console.log('失敗した回', fail, '/', nArg, load === 'load' ? '(CPU 負荷あり)' : '');
