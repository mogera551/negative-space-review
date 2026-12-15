import { basicAuth, defineMiddleware } from 'void';
const gate = basicAuth({ username: 'u', password: 'p' });
export default defineMiddleware(async (c, next) => {
  if (c.req.header('x-gate') === '1') return gate(c, next);
  await next();
});
