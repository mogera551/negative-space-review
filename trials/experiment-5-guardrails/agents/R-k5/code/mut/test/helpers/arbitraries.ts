/** fast-check の生成器(モデルテストと性質テストで共有する)。 */
import fc from 'fast-check';

/** CR と LF を含まない短い値。Unicode(書記素単位)と、境界になりやすい値を混ぜる。 */
export const word = fc.oneof(
  fc.constantFrom('', 'a', 'b c', '日本', 'é', ' lead', 'x:y', '😀', '\uFEFF'),
  fc.string({ unit: 'grapheme', maxLength: 4 }).filter((s) => !/[\r\n]/.test(s)),
);

/** text/event-stream の 1 行(行の終わりは含まない)。不正な行も混ぜる。 */
export const line = fc.oneof(
  word.map((w) => `data: ${w}`),
  word.map((w) => `data:${w}`),
  fc.constant('data'),
  word.map((w) => `id: ${w}`),
  fc.constantFrom('id', 'id: a\u0000b'),
  word.map((w) => `event: ${w}`),
  fc.constantFrom('event: open', 'event: error', 'event: close'),
  fc.integer({ min: 0, max: 60 }).map((n) => `retry: ${n}`),
  fc.constantFrom('retry: x', 'retry: 99999999999', 'retry: -1', 'retry:  5'),
  word.map((w) => `:${w}`),
  fc.constant(''),
  fc.constantFrom('Data: x', 'unknown: y', '\uFEFFdata: z'),
);

export const eol = fc.constantFrom('\n', '\r', '\r\n');

/** 行の列。最後は行の終わりがない(途中の)行で終わることもある。 */
export const sseText = fc
  .tuple(fc.array(fc.tuple(line, eol), { maxLength: 8 }), fc.option(line, { nil: undefined }))
  .map(([lines, tail]) => lines.map(([l, e]) => l + e).join('') + (tail ?? ''));

/** バイト列を任意の位置で分割する。 */
export function splitAt(bytes: Uint8Array, cuts: number[]): Uint8Array[] {
  const points = [...new Set(cuts.map((c) => c % (bytes.length + 1)))].sort((a, b) => a - b);
  const parts: Uint8Array[] = [];
  let prev = 0;
  for (const p of points) {
    parts.push(bytes.slice(prev, p));
    prev = p;
  }
  parts.push(bytes.slice(prev));
  return parts;
}
