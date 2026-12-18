// slow-test.log に結果が出るまで待つ(最大 9 分)。
import { readFileSync } from 'node:fs';
const path = new URL('./slow-test.log', import.meta.url);
const deadline = Date.now() + 9 * 60 * 1000;
for (;;) {
  const text = readFileSync(path, 'utf8');
  if (text.includes('Test Files') || Date.now() > deadline) {
    console.log(new Date().toISOString());
    console.log(text.replace(/\x1b\[[0-9;]*m/g, '').slice(-2500));
    break;
  }
  await new Promise((r) => setTimeout(r, 5000));
}
