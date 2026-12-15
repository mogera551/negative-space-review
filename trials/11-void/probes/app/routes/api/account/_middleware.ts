import { defineMiddleware } from 'void';
export default defineMiddleware(async (c, next) => { if (c.req.header('x-auth') !== 'ok') return c.text('dir-guard', 401); await next(); });
