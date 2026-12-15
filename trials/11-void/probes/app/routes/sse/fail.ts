import { defineHandler } from 'void';
import { eventStream } from 'void/sse';
export const GET = defineHandler((c) => {
  const m = c.req.query('m');
  if (m === 'interval') return eventStream(async (s) => { await s.closed; }, { keepAlive: { intervalMs: 2 ** 31 } });
  if (m === 'ctrl') return eventStream(async (s) => { await s.closed; }, { keepAlive: { intervalMs: 3000 } });
  if (m === 'big') return eventStream(async (s) => { await s.closed; }, { keepAlive: { intervalMs: 2 ** 31 + 5000 } });
  if (m === 'zero') return eventStream(async (s) => { await s.closed; }, { keepAlive: { intervalMs: 0 } });
  if (m === 'event-nl') return eventStream(async (s) => { await s.send({ event: 'a\ndata: injected', data: 1 }); });
  if (m === 'data-nl') return eventStream(async (s) => { await s.send({ data: 'l1\nl2\r\nl3\rl4' }); await s.comment('c1\ndata: inj'); });
  if (m === 'undef') return eventStream(async (s) => { await s.send({ data: undefined }); });
  if (m === 'retry') return eventStream(async (s) => { await s.send({ retry: -1, data: 1 }); });
  if (m === 'bytes') return eventStream(async (s) => { await s.send({ data: new Uint8Array([1]) }); });
  if (m === 'after') return eventStream(async (s) => { await s.close(); try { await s.comment('x'); return; } catch (e) { (globalThis as any).__after = String(e); } });
  if (m === 'status') return eventStream(async (s) => { await s.send({ data: 1 }); }, { headers: { 'Content-Type': 'text/plain', 'X-Extra': '1' } });
  if (m === 'noreturn') return eventStream(async (s) => { void s.send({ data: 'a' }); void s.send({ data: 'b' }); });
  return c.text('?');
});
