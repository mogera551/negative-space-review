import { defineHandler } from 'void';
import { eventStream } from 'void/sse';
(globalThis as any).__conn ??= {};
export const GET = defineHandler((c) => {
  const m = c.req.query('m') ?? 'x';
  (globalThis as any).__conn[m] = ((globalThis as any).__conn[m] ?? 0) + 1;
  if (m === 'unauth') return c.text('no', 401);
  if (m === 'text') return eventStream(async (s) => { await s.send({ event: 'x', data: 'not json {' }); await s.send({ event: 'x', data: { ok: 1 } }); await s.closed; });
  if (m === 'throwh') return eventStream(async (s) => { await s.send({ event: 'x', data: 1 }); await s.closed; });
  return eventStream(async (s) => { await s.send({ event: 'x', data: 1 }); });
});
