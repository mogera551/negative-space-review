// SPEC-95(実行環境の既定のタイムアウト、各 300 秒)を確かめる遅いテストを実行する。約 10 分かかる。
// 使い方: npm run test:slow
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const vitest = require.resolve('vitest/vitest.mjs');
const result = spawnSync(process.execPath, [vitest, 'run', 'test/platform.test.ts'], {
  stdio: 'inherit',
  env: { ...process.env, SSE_SLOW_TESTS: '1' },
});
process.exit(result.status ?? 1);
