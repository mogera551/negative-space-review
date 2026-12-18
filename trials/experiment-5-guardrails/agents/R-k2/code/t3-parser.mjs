// 解析器を直接動かす
import { EventStreamParser } from '../target/dist/parser.js';

function run(label, chunks, initialId = null) {
  const out = [];
  const sink = {
    isActive: () => true,
    retry: (ms) => out.push(['retry', ms]),
    dispatch: (id, ev) => out.push(['dispatch', id, ev]),
  };
  const p = new EventStreamParser(sink, initialId);
  for (const c of chunks) p.push(typeof c === 'string' ? new TextEncoder().encode(c) : Uint8Array.from(c));
  p.end();
  console.log(label, JSON.stringify(out));
}

const enc = (s) => [...new TextEncoder().encode(s)];
run('BOM split EF|BB BF', [[0xef], [0xbb, 0xbf, ...enc('data: a\n\n')]]);
run('BOM twice (2nd chunk)', ['\uFEFFdata: a\n\n', '\uFEFFdata: b\n\n']);
run('BOM twice same chunk', ['\uFEFF\uFEFFdata: a\n\n']);
run('CR | LF split', ['data: a\r', '\ndata: b\r\n\r\n']);
run('CR | partial-multibyte | LF', [[...enc('data: a\r')], [0xe3], [0x81, 0x82, 0x0a, ...enc('\n')]]);
run('CR alone then CR', ['data: a\r\rdata: b\r\r']);
run('mixed', ['data:x\n\ndata\n\n:comment\n\nevent: e\ndata: y\nid: 7\n\n']);
run('id NUL', ['id: a\u0000b\ndata: z\n\n']);
run('retry variants', ['retry: 10\nretry:  20\nretry: 3a\nretry:\nretry: 99999999999999999999999\nretry: ０\n']);
run('unterminated at end', ['data: a\n\ndata: b\nid: 9\n']);
run('id only then blank', ['id: 5\n\n']);
run('field with tab', ['data:\tx\n\n']);
run('data empty', ['data\ndata\n\n']);
run('event empty resets', ['event: foo\nevent:\ndata: a\n\n']);
run('CR at end then empty chunk then LF', [[...enc('data: a\r')], [], [0x0a, 0x0a]]);
run('lone surrogate bytes', [[0xed, 0xa0, 0x80, 0x0a]]);
run('invalid split at end', [[...enc('data: a'), 0xe3], [0x0a, 0x0a]]);
run('id with trailing CR?', ['id: abc\r\n\r\n']);
run('U+2028 in data', ['data: a\u2028b\n\n']);
run('initial id kept', ['data: a\n\n'], 'prev');
run('id reset then dispatch', ['id\ndata: a\n\n'], 'prev');
