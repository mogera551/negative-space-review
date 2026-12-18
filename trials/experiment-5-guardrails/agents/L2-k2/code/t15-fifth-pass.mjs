// 五巡目: SPEC-19「queueMicrotask で投げ直す(Node の EventTarget と同じ)」の確かめ
// EventTarget のリスナーの例外が、queueMicrotask と process.nextTick のどちらの順で uncaughtException になるか
import { server, sse, sleep, out, createEventStream } from './h.mjs';
const order = [];
process.on('uncaughtException', (e) => order.push('uncaught:' + e.message));

// 1) Node の EventTarget
{
  const et = new EventTarget();
  et.addEventListener('x', () => { throw new Error('et'); });
  et.dispatchEvent(new Event('x'));
  queueMicrotask(() => order.push('microtask-after-dispatch'));
  process.nextTick(() => order.push('nextTick-after-dispatch'));
  setTimeout(() => order.push('timeout0'), 0);
  await sleep(20);
  out('SPEC-19 EventTarget', order.splice(0).join(' → '));
}
// 2) このライブラリ(同じ並べ方)
{
  const srv = await server((req, res) => sse(res, 'data: a\n\n', false));
  const s = createEventStream(srv.url);
  await new Promise((resolve) => {
    s.on('message', () => {
      queueMicrotask(() => order.push('microtask-queued-in-listener-before-throw'));
      setTimeout(resolve, 20);
      throw new Error('lib');
    });
  });
  s.close(); await srv.close();
  out('SPEC-19 library', order.splice(0).join(' → '));
}
// 3) EventTarget のリスナーの中で queueMicrotask してから投げる(2 と同じ形)
{
  const et = new EventTarget();
  et.addEventListener('x', () => { queueMicrotask(() => order.push('microtask-queued-in-listener-before-throw')); throw new Error('et2'); });
  et.dispatchEvent(new Event('x'));
  await sleep(20);
  out('SPEC-19 EventTarget(same shape)', order.splice(0).join(' → '));
}
process.exit(0);
