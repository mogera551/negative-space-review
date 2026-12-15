import { defineMiddleware } from 'astro:middleware';
export const onRequest = defineMiddleware(async (ctx, next) => {
  const u = new URL(ctx.request.url);
  if (u.searchParams.has('mw')) ctx.session?.set('fromMw', 'mw-value');
  if (u.searchParams.has('mwvisit')) ctx.session?.set('lastVisit', new Date());
  return next();
});
