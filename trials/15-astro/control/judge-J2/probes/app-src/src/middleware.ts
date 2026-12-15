import { defineMiddleware } from 'astro:middleware';
export const onRequest = defineMiddleware(async (ctx, next) => {
  const g = globalThis; g.__hits ??= {};
  const p = ctx.url.pathname;
  if (!p.startsWith('/hits') && !p.startsWith('/_astro')) {
    const k = ctx.request.method + ' ' + p;
    g.__hits[k] = (g.__hits[k] || 0) + 1;
  }
  // K-36: an "auth" middleware redirecting the Guarded island
  if (p.startsWith('/_server-islands/Guarded')) {
    return ctx.redirect('/login');
  }
  return next();
});
