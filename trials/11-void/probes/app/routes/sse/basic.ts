import { defineHandler } from 'void';
import { eventStream } from 'void/sse';
(globalThis as any).__sse ??= {};
export const GET = defineHandler((c) => {
  const mode = c.req.query('mode') ?? 'signal';
  const tag = c.req.query('tag') ?? 'x';
  const st = ((globalThis as any).__sse[tag] = { ticks: 0, closed: false, sendErrors: 0 });
  return eventStream(async (stream) => {
    await stream.send({ event: 'ready', data: { tag } });
    const timer = setInterval(() => {
      st.ticks++;
      void stream.send({ event: 'tick', data: st.ticks }).catch(() => { st.sendErrors++; return stream.close(); });
    }, 100);
    await stream.closed;
    st.closed = true;
    clearInterval(timer);
  }, mode === 'signal' ? { signal: c.req.raw.signal } : mode === 'nokeep' ? { keepAlive: false } : {});
});
