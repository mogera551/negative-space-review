// 5 巡目 c: F-07(同じ関数を別の名前に登録)、F-49(signal.reason)、N-16(後のターンの登録)、
//           X-09(1 つの signal を 11 個以上のストリームで共有したときの警告)、C-22(close リスナーの例外で落ちるとき片付け済みか)
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createEventStream, server, sse, show, sleep } from './lib.mjs';

const warnings = [];
process.on('warning', (w) => warnings.push(w.name + ': ' + w.message.slice(0, 90)));

{ // F-07
  const s0 = await server((q, r) => { sse(r); r.end('data: x\n\n'); });
  const st = createEventStream(s0.url, { retryMs: 5000 });
  const calls = []; const f = (a) => calls.push(a === undefined ? 'noarg' : a.code ?? a.data);
  st.on('message', f).on('error', f).off('message', f);
  await sleep(150); st.close(); s0.close();
  show('F-07 same fn, off only message', calls);
}
{ // F-49
  const ac = new AbortController();
  const st = createEventStream('http://127.0.0.1:9/', { signal: ac.signal, retryMs: 5000 });
  const args = []; st.on('close', (...a) => args.push(a.length));
  ac.abort(new Error('why'));
  show('F-49 close args after abort(reason)', args);
}
{ // N-16
  const s0 = await server((q, r) => { sse(r); r.write('data: x\n\n'); });
  const st = createEventStream(s0.url);
  await sleep(100);
  let opens = 0; st.on('open', () => opens++);
  await sleep(100); st.close(); s0.close();
  show('N-16 late open listener', { opens, state: st.readyState });
}
{ // X-09: 対照として 10 個、次に 11 個
  for (const n of [10, 11]) {
    warnings.length = 0;
    const ac = new AbortController();
    const list = Array.from({ length: n }, () => createEventStream('http://127.0.0.1:9/', { signal: ac.signal, retryMs: 100000 }));
    await sleep(30);
    show('X-09 shared signal x' + n, { warnings: [...warnings] });
    ac.abort();
    show('X-09 all closed', list.every((s) => s.readyState === 'closed'));
  }
}
{ // C-22: 子プロセスで close リスナーが投げ、uncaughtException で落ちる直前の状態を exit で見る
  const idx = pathToFileURL(path.resolve('target/build-test/src/index.js')).href;
  const code = `import {createEventStream} from ${JSON.stringify(idx)}; import {getEventListeners} from 'node:events';
    const ac=new AbortController(); const s=createEventStream('http://127.0.0.1:9/',{signal:ac.signal,retryMs:100000});
    s.on('error',()=>{ s.on('close',()=>{throw new Error('close-boom')}); s.close(); });
    process.on('exit',(c)=>console.log(JSON.stringify({exit:c,state:s.readyState,abortListeners:getEventListeners(ac.signal,'abort').length,resources:process.getActiveResourcesInfo().filter(r=>r!=='TTYWrap')})));`;
  const out = await new Promise((res) => { const c = spawn(process.execPath, ['--input-type=module', '-e', code]); let o = ''; c.stdout.on('data', (d) => (o += d)); const t = setTimeout(() => c.kill(), 8000); c.on('close', (st) => { clearTimeout(t); res({ status: st, out: o.trim() }); }); });
  show('C-22', out);
}
process.exit(0);
