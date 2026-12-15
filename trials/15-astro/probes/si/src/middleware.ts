import { defineMiddleware } from 'astro:middleware';
const g = globalThis as any;
g.__log ??= [];
export const onRequest = defineMiddleware(async (ctx, next) => {
  const u = new URL(ctx.request.url);
  if (!u.pathname.startsWith('/zlog') && !u.pathname.startsWith('/@') && !u.pathname.startsWith('/node_modules') && !u.pathname.startsWith('/src/') && !u.pathname.startsWith('/_astro')) {
    g.__log.push({ m: ctx.request.method, p: u.pathname + u.search, purpose: ctx.request.headers.get('sec-purpose') || ctx.request.headers.get('purpose') || '', ct: ctx.request.headers.get('content-type') || '' });
  }
  return next();
});
