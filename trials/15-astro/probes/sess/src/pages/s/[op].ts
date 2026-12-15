import type { APIContext } from 'astro';
class Foo { x = 1; }
export const prerender = false;
export async function GET(ctx: APIContext) { return handle(ctx); }
export async function POST(ctx: APIContext) { return handle(ctx); }
async function handle(ctx: APIContext) {
  const s = ctx.session; const q = ctx.url.searchParams; const op = ctx.params.op;
  const out: any = { op, hasSession: s !== undefined };
  try {
    switch (op) {
      case 'set': s.set(q.get('k')!, q.get('v')); out.sid = s.sessionID; break;
      case 'get': out.v = await s.get(q.get('k')!); out.sid = s.sessionID; break;
      case 'setdate': s.set('d', new Date('2024-01-02T00:00:00Z')); s.set('m', new Map([['a', 1]])); break;
      case 'getdate': { const d = await s.get('d'); const m = await s.get('m'); out.d = Object.prototype.toString.call(d); out.m = Object.prototype.toString.call(m); break; }
      case 'destroy-then-set': s.destroy(); s.set('after', 'x'); out.sidAfter = s.sessionID; break;
      case 'destroy-then-get': s.destroy(); out.v = await s.get(q.get('k') ?? 'a'); break;
      case 'regenerate': { const before = s.sessionID ?? (await s.get('__probe'), s.sessionID); await s.regenerate(); out.before = before; out.after = s.sessionID; out.a = await s.get('a'); break; }
      case 'push': { const delay = Number(q.get('delay') ?? 0); const cart = (await s.get('cart')) || []; await new Promise(r => setTimeout(r, delay)); cart.push(q.get('item')); s.set('cart', cart); out.cart = cart; break; }
      case 'mutate-nosave': { const o = (await s.get('obj')) ?? {}; o.mut = 'changed'; if (q.has('other')) s.set('other', 1); break; }
      case 'twice': { const a = await s.get('obj'); const b = await s.get('obj'); out.same = a === b; break; }
      case 'setobj': s.set('obj', { a: 1 }); break;
      case 'getall': out.entries = await s.entries(); out.sid = s.sessionID; break;
      case 'mw': out.v = await s.get('fromMw'); break;
      case 'proto': s.set('__proto__', 'p'); out.after = await s.get('__proto__'); out.keys = [...(await s.keys())]; break;
      case 'emptykey': try { s.set('', 1); out.set = 'ok'; } catch (e: any) { out.set = 'threw:' + e.message; } out.get = await s.get(''); break;
      case 'fn': try { s.set('f', () => 1); out.r = 'ok'; } catch (e: any) { out.r = 'threw:' + e.name + ':' + e.message; } break;
      case 'cls': try { s.set('c', new Foo()); out.r = 'ok'; } catch (e: any) { out.r = 'threw:' + e.message; } break;
      case 'sym': try { s.set('y', Symbol('x')); out.r = 'ok'; } catch (e: any) { out.r = 'threw:' + e.message; } break;
      case 'cyc': { const o: any = { a: 1 }; o.self = o; try { s.set('cyc', o); out.r = 'ok'; } catch (e: any) { out.r = 'threw:' + e.message; } break; }
      case 'getcyc': { const o = await s.get('cyc'); out.r = o && o.self === o; break; }
      case 'ttlset': s.set('t', 'v', { ttl: Number(q.get('ttl') ?? 1) }); break;
    }
  } catch (e: any) { out.error = e.name + ': ' + e.message; }
  return Response.json(out);
}
