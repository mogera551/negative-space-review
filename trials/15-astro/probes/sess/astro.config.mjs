import { defineConfig, sessionDrivers, envField } from 'astro/config';
import node from '@astrojs/node';
const D = process.env.SESS_DRIVER || 'default';
let session;
if (D === 'default') session = process.env.SESS_TTL ? { ttl: Number(process.env.SESS_TTL) } : undefined;
else if (D === 'false') session = false;
else if (D === 'lru') session = { driver: sessionDrivers.lruCache({ max: Number(process.env.LRU_MAX ?? 2) }) };
else session = { driver: { entrypoint: new URL(`./src/drivers/${D}.ts`, import.meta.url) } };
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  devToolbar: { enabled: false },
  security: { checkOrigin: false },
  session,
  env: { schema: { REDIS_HOST: envField.string({ context: 'server', access: 'public', default: 'localhost' }), REDIS_SECRET_HOST: envField.string({ context: 'server', access: 'secret', optional: true }) } },
});
