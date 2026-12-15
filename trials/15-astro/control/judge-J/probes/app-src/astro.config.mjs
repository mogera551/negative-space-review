import { defineConfig, envField, sessionDrivers } from 'astro/config';
import node from '@astrojs/node';

const drv = process.env.PROBE_DRIVER || 'default';
let session;
if (drv === 'lru2') session = { driver: sessionDrivers.lruCache({ max: 2 }) };
else if (drv === 'lru') session = { driver: sessionDrivers.lruCache({ max: 800 }) };
else if (drv === 'fs') session = { driver: sessionDrivers.fs({ base: '/tmp/probe-fs-sessions' }) };
else if (drv === 'hang' || drv === 'noset' || drv === 'env' || drv === 'slow')
  session = { driver: { entrypoint: new URL(`./src/drv-${drv}.mjs`, import.meta.url) } };

const cfg = {
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  env: {
    schema: {
      REDIS_HOST: envField.string({ context: 'server', access: 'public', default: 'localhost' }),
      SECRET_HOST: envField.string({ context: 'server', access: 'secret', default: 'localhost' }),
    },
  },
  devToolbar: { enabled: false },
};
if (session) cfg.session = session;
if (process.env.PROBE_PREFIX) cfg.serverIslands = { routePrefix: process.env.PROBE_PREFIX };
export default defineConfig(cfg);
