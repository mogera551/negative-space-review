// 2 巡目: 読んだだけだった行を動かす(F-31 BOM、F-24 gzip、V-21、C-19、C-21、C-12、F-32、W-17 の一部)
import zlib from 'node:zlib';
import { createEventStream, server, sse, rec, show, sleep } from './lib.mjs';

// F-31 / F-32: 再接続した応答の先頭の BOM と、前の接続の途中の行
{
  const s0 = await server((q, r, n) => {
    sse(r);
    if (n === 1) r.end(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('data: 1\n\ndata: partial-'), Buffer.from([0xe3, 0x81])]));
    else r.write(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('data: 2\n\n')]));
  });
  const st = createEventStream(s0.url, { retryMs: 30 }); const log = rec(st);
  await sleep(200); st.close(); s0.close();
  show('F-31/F-32', log.filter((x) => x[0] === 'message').map((x) => x[1].data));
}
// F-24: gzip
{
  const s0 = await server((q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream', 'content-encoding': 'gzip' }); r.end(zlib.gzipSync('data: zipped\n\n')); });
  const st = createEventStream(s0.url, { retryMs: 5000 }); const log = rec(st);
  await sleep(150); st.close(); s0.close();
  show('F-24 gzip', log.map((x) => x[0] + ':' + (x[1]?.data ?? x[1]?.code ?? x[1])));
}
// V-21: 作成後に Headers を書き換える
{
  const s0 = await server((q, r) => { sse(r); r.end(); });
  const h = new Headers({ 'x-a': '1' });
  const st = createEventStream(s0.url, { retryMs: 30, headers: h });
  h.set('x-a', '2');
  await sleep(120); st.close(); s0.close();
  show('V-21', s0.reqs.map((r) => r.headers['x-a']));
}
// C-19 順序 / C-21 同じエラー / C-12 リスナー内で別ストリーム / C-14 戻り値
{
  const s0 = await server((q, r) => { sse(r); r.end('data: x\n\n'); });
  const st = createEventStream(s0.url, { retryMs: 5000 });
  const seq = []; let other;
  st.on('message', () => { seq.push('A'); other = createEventStream(s0.url, { retryMs: 5000 }); return false; });
  st.on('message', () => seq.push('B'));
  st.on('message', () => seq.push('C'));
  let e1, e2;
  st.on('error', (e) => { e1 = e; try { e.code = 'mutated'; } catch (err) { seq.push('assign:' + err.constructor.name); } });
  st.on('error', (e) => { e2 = e; });
  await sleep(150);
  show('C-19/C-21/C-12/C-14', { seq, same: e1 === e2, code2: e2?.code, otherState: other?.readyState, state: st.readyState });
  st.close(); other?.close(); s0.close();
}
process.exit(0);
