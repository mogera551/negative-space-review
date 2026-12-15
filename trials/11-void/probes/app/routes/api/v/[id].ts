import * as v from 'valibot';
import { defineHandler } from 'void';
const throwing = { '~standard': { version: 1, vendor: 'x', validate() { throw new Error('SECRET-validator'); } } } as any;
const asyncS = { '~standard': { version: 1, vendor: 'x', async validate(x: any) { await new Promise(r => setTimeout(r, 10)); return { issues: [{ message: 'async-fail' }] }; } } } as any;
export const POST = defineHandler.withValidator({
  params: v.object({ id: v.pipe(v.string(), v.regex(/^\d+$/)) }),
  query: v.object({ a: v.optional(v.any()) }),
  body: v.object({ name: v.pipe(v.string(), v.minLength(1)), n: v.optional(v.any()), profile: v.optional(v.any()) }),
})(async (c, { body, query }) => {
  let again: unknown;
  try { again = await c.req.json(); } catch (e) { again = 'reread-failed:' + String(e); }
  return { body, query, again };
});
export const PUT = defineHandler.withValidator({ body: throwing })(() => ({ ok: true }));
export const PATCH = defineHandler.withValidator({ body: asyncS })(() => ({ ok: true }));
export const GET = defineHandler.withValidator({ body: v.object({ x: v.string() }) })(() => ({ ok: true }));
