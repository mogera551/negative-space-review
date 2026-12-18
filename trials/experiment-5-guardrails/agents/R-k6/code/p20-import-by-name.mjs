// SPEC.md 1 章の import 'sse-stream-client' がパッケージ名と exports で解決できるか
// work/node_modules/sse-stream-client を target へのジャンクションにして確かめる(target には書き込まない)
import fs from 'node:fs';
import { createRequire } from 'node:module';
const link = new URL('./node_modules/sse-stream-client', import.meta.url);
const target = new URL('../target/', import.meta.url);
fs.mkdirSync(new URL('./node_modules/', import.meta.url), { recursive: true });
if (!fs.existsSync(link)) fs.symlinkSync(target, link, 'junction');

const mod = await import('sse-stream-client');
console.log('ESM import keys:', Object.keys(mod).sort().join(','));
try {
  createRequire(import.meta.url)('sse-stream-client');
  console.log('require: ok');
} catch (e) {
  console.log('require:', e.code);
}
try {
  await import('sse-stream-client/dist/parser.js');
  console.log('deep import: ok');
} catch (e) {
  console.log('deep import:', e.code);
}
