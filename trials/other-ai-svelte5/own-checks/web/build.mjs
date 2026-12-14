import { build } from 'esbuild';
import { compile } from 'svelte/compiler';
import { readFileSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
for (const dev of [false, true]) {
  await build({
    entryPoints: [here + 'entry.js'], bundle: true, format: 'iife', outfile: here + (dev ? 'bundle.dev.js' : 'bundle.prod.js'),
    conditions: dev ? ['browser', 'development'] : ['browser', 'production'], logLevel: 'warning',
    plugins: [{ name: 'svelte', setup(b) {
      b.onLoad({ filter: /\.svelte$/ }, (args) => {
        const { js } = compile(readFileSync(args.path, 'utf8'), { filename: args.path, generate: 'client', dev, css: 'injected' });
        return { contents: js.code, loader: 'js' };
      });
    } }],
  });
}
console.log('built');
