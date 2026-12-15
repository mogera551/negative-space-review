import { defineMiddleware } from 'void';
export default defineMiddleware(async (c, next) => {
  c.set('mwv' as never, ('set-' + c.req.method) as never);
  if (c.req.query('mwthrow')) throw new Error('SECRET-middleware');
  if (c.req.query('mwhttp')) { const { HTTPException } = await import('hono/http-exception'); throw new HTTPException(403, { message: 'mw-403-msg' }); }
  if (c.req.query('mwnf')) return c.notFound();
  await next();
});
