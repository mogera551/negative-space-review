import { defineHandler } from 'void';
import { HTTPException } from 'hono/http-exception';
export const loader = defineHandler((c) => {
  const m = c.req.query('m');
  if (m === 'h500') throw new HTTPException(500, { message: 'SECRET-500-message' });
  if (m === 'h200') throw new HTTPException(200 as any, { message: 'two-hundred' });
  if (m === 'h302') throw new HTTPException(302 as any, { message: 'redir' });
  if (m === 'res') throw new HTTPException(418 as any, { res: new Response('custom-res-body', { status: 418 }) });
  if (m === '404') return c.notFound();
  throw new Error('SECRET-loader');
});
