import { defineConfig } from 'astro/config';
export default defineConfig({ security: { csp: true }, devToolbar: { enabled: false } });
