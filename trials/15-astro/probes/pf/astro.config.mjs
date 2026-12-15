import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
const P = process.env.PF || 'none';
const prefetch = { none: undefined, true: true, false: false, viewport: { defaultStrategy: 'viewport' }, allfalse: { prefetchAll: false }, alltrue: { prefetchAll: true }, badstrat: { defaultStrategy: 'hovr' }, cp: true }[P];
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  devToolbar: { enabled: false },
  ...(prefetch === undefined ? {} : { prefetch }),
  experimental: P === 'cp' ? { clientPrerender: true } : {},
});
