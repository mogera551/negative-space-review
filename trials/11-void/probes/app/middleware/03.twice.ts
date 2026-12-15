import { defineMiddleware } from 'void';
// 対照: 同じ「next() を 2 回呼ぶ」「何も返さない」をグローバル middleware(Hono の合成)で行う
export default defineMiddleware(async (c, next) => {
  const m = c.req.query('gmw');
  if (m === 'twice') { await next(); await next(); return; }
  if (m === 'none') { return; }
  if (m === 'obj') { return { short: true } as any; }
  await next();
});
