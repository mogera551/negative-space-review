import { compileModule } from 'svelte/compiler';
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('./runes.src.js', import.meta.url), 'utf8');
for (const dev of [false, true]) {
  const { js } = compileModule(src, { filename: 'runes.svelte.js', generate: 'client', dev });
  writeFileSync(new URL(`./runes.${dev ? 'dev' : 'prod'}.mjs`, import.meta.url), js.code);
}
