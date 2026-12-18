// 解析器の境界の例。dist/parser.js を直接使う。
import { EventStreamParser } from '../target/dist/parser.js';

const enc = new TextEncoder();
function run(chunks, initial = '') {
  const p = new EventStreamParser(initial);
  const out = [];
  for (const c of chunks) out.push(...p.feed(typeof c === 'string' ? enc.encode(c) : Uint8Array.from(c)));
  return out;
}
const show = (name, items) => console.log(name.padEnd(34), JSON.stringify(items));

show('CR | LF split', run(['data: a\r', '\n', '\n']));
show('CR CR LF', run(['data: a\r\r\n']));
show('BOM split over chunks', run([[0xef, 0xbb], [0xbf, ...enc.encode('data: x\n\n')]]));
show('two BOMs', run(['\ufeff\ufeffdata: x\n\n']));
show('BOM only first chunk then data', run(['\ufeff', '\ufeffdata: x\n\n']));
show('invalid utf8', run([[0x64, 0x61, 0x74, 0x61, 0x3a, 0xff, 0x0a, 0x0a]]));
show('retry 01 / 1e3 / -1 / " 5"', run(['retry: 01\nretry: 1e3\nretry: -1\nretry:  5\n']));
show('retry huge', run(['retry: 99999999999999999999999\n']));
show('id with NUL', run(['id: a\u0000b\ndata: x\n\n'], 'prev'));
show('empty id resets', run(['id\ndata: x\n\n'], 'prev'));
show('data no colon', run(['data\n\n']));
show('event without data', run(['event: foo\nid: 7\n\n']));
show('event reset after dispatch', run(['event: foo\ndata: 1\n\ndata: 2\n\n']));
show('field name case', run(['Data: x\nDATA: y\n\n']));
show('tab after colon kept', run(['data:\tx\n\n']));
show('multi-line data', run(['data: a\ndata:\ndata: b\n\n']));
show('comment', run([': hi\ndata: x\n\n']));
show('LF at chunk start after CR-less', run(['data: a', '\n\n']));
show('multibyte split', run([[0x64, 0x61, 0x74, 0x61, 0x3a, 0xe6, 0x97], [0xa5, 0x0a, 0x0a]]));
