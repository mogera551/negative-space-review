import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import preact from '@astrojs/preact';
// VARIANT env: '' (default probes), 'cpr' (clientPrerender), 'csp-cpr-all' (CSP + clientPrerender + prefetchAll), 'csp-cpr' (CSP + clientPrerender, prefetch: true)
const V = process.env.VARIANT || '';
export default defineConfig({
  output: 'server',
  outDir: V ? `./dist-${V}` : './dist',
  adapter: node({ mode: 'standalone' }),
  integrations: [preact()],
  devToolbar: { enabled: false },
  prefetch: V === 'csp-cpr-all' ? { prefetchAll: true } : true,
  ...(V.includes('csp') ? { security: { csp: true } } : {}),
  experimental: { clientPrerender: V.includes('cpr') },
});
