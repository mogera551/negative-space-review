// S-28: 形式の違う ASTRO_KEY を decodeKey に渡すとどうなるか(build/index.ts L251-252 で同じ関数を通る)
import { decodeKey, createKey, encodeKey } from '../../app/node_modules/@astrojs/runtime/dist/internal/core/encryption.js';
const good = await encodeKey(await createKey());
for (const [label, v] of [['正しい鍵', good], ['短い(3バイト)', 'YWJj'], ['base64 でない', '!!!not-base64!!!'], ['空文字', ''], ['正しい鍵+余分な1文字', good + 'A']]) {
  try { const k = await decodeKey(v); console.log(label.padEnd(20), 'ok', k.algorithm.name, k.algorithm.length); }
  catch (e) { console.log(label.padEnd(20), 'threw', e.name, String(e.message).slice(0, 80)); }
}
