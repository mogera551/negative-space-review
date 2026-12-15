import { defineMiddleware } from 'astro:middleware';
globalThis.__log = globalThis.__log || [];
export const onRequest = defineMiddleware(async (ctx, next) => {
  const u = new URL(ctx.request.url);
  if (!u.pathname.startsWith('/api/log')) {
    globalThis.__log.push({
      t: Date.now(), m: ctx.request.method, p: u.pathname + u.search,
      host: ctx.request.headers.get('host'),
      purpose: ctx.request.headers.get('sec-purpose') || ctx.request.headers.get('purpose') || '',
      ct: ctx.request.headers.get('content-type') || '',
      ref: ctx.request.headers.get('referer') || '',
    });
  }
  if (u.pathname === '/pf/logout' || u.searchParams.has('mwsession')) {
    ctx.session?.set('lastVisit', new Date());
  }
  return next();
});
