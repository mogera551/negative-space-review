import { defineConfig } from 'astro/config';
export default defineConfig({ prefetch: { prefetchAll: true, defaultStrategy: 'tap' }, security: { csp: true }, experimental: { clientPrerender: true }, devToolbar: { enabled: false } });
