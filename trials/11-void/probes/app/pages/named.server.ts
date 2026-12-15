import { defineHandler } from 'void';
(globalThis as any).__runs ??= [];
export const loader = defineHandler((c) => ({ q: c.req.query(), mwv: c.get('mwv' as never) ?? null }));
export const actions = {
  update: defineHandler((c) => { (globalThis as any).__runs.push('update:' + c.req.method + ':' + new URL(c.req.url).search); }),
  delete: defineHandler(() => { (globalThis as any).__runs.push('delete'); }),
  json: defineHandler((c) => c.json({ custom: true }, 201)),
  value: defineHandler(() => ({ returned: 1 })),
  boom: defineHandler(() => { throw new Error('SECRET-action'); }),
  http5: defineHandler(async () => { const { HTTPException } = await import('hono/http-exception'); throw new HTTPException(503, { message: 'SECRET-503-message' }); }),
};
