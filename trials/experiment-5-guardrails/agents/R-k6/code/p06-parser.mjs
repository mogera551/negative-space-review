// パーサー単体の境界条件
import { EventStreamParser } from './lib.mjs';
const enc = new TextEncoder();

function run(label, chunks, initial = '', after) {
  const out = [];
  const p = new EventStreamParser({
    onEvent: (e) => out.push(['ev', e]),
    onRetry: (ms) => out.push(['retry', ms]),
    onLastEventId: (id) => out.push(['id', id]),
  }, initial);
  for (const c of chunks) p.push(typeof c === 'string' ? enc.encode(c) : c);
  p.end();
  if (after) { for (const c of after) p.push(enc.encode(c)); }
  console.log(label.padEnd(40), JSON.stringify(out), 'lastEventId=' + JSON.stringify(p.lastEventId));
}

run('BOM split across chunks', [Uint8Array.of(0xef), Uint8Array.of(0xbb, 0xbf), 'data: x\n\n']);
run('two BOMs (2nd must stay)', [Uint8Array.of(0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf), 'data: x\n\n']);
run('BOM then field name', [Uint8Array.of(0xef, 0xbb, 0xbf), 'data: x\n\n']);
run('CR at chunk end then multibyte-partial', ['data: a\r', Uint8Array.of(0xe3), Uint8Array.of(0x81, 0x82), '\n\n']);
run('CR, empty chunk, LF', ['data: a\r', new Uint8Array(0), '\ndata: b\n\n']);
run('lone CR then CR (blank line)', ['data: a\r', '\r']);
run('id with leading 2 spaces', ['id:  x\ndata: a\n\n']);
run('retry huge', ['retry: 99999999999999999999\n\n']);
run('retry 2^31', ['retry: 2147483648\n\n']);
run('retry with + sign', ['retry: +5\n\n']);
run('retry fullwidth digits', ['retry: \uff15\n\n']);
run('field name with trailing space', ['data : x\n\n']);
run('event with empty value resets', ['event: a\nevent:\ndata: x\n\n']);
run('id then incomplete, push after end', ['id: 1\ndata: a\n\nid: 2\ndata: b\n'], '', ['data: c\n\n']);
run('NUL in data kept', ['data: a\u0000b\n\n']);
run('U+2028 not a line break', ['data: a\u2028b\n\n']);
run('NEL 0x85 not a line break', ['data: a\u0085b\n\n']);
run('invalid UTF-8 at end of stream', ['data: a\n\n', Uint8Array.of(0xe3, 0x81)]);
run('initial id, id-only empty block', ['id\n\ndata: x\n\n'], 'start');
