// Simulates an auth middleware: island requests from /mw-page without an "auth" cookie are redirected to /c.
export const onRequest = async (ctx, next) => {
  if (ctx.url.pathname.startsWith('/_server-islands/') && (ctx.request.headers.get('referer') || '').includes('/mw-page') && !ctx.cookies.get('auth')) {
    return ctx.redirect('/c');
  }
  return next();
};
