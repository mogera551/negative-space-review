import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
export default defineConfig({
  output: process.env.NOADAPTER ? 'static' : 'server',
  adapter: process.env.NOADAPTER ? undefined : node({ mode: 'standalone' }),
  devToolbar: { enabled: false },
  serverIslands: { routePrefix: process.env.SI_PREFIX ?? '/blog/' },
});
