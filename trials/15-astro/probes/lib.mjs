import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const { chromium } = require('playwright') ;
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export async function startServer(dir, mode, port) {
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1' };
  const args = mode === 'dev' ? ['node_modules/.bin/astro', 'dev', '--port', String(port), '--host', '127.0.0.1'] : ['dist/server/entry.mjs'];
  const p = spawn('node', args, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let out = '';
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  for (let i = 0; i < 200; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/zlog?clear`); if (r.status < 500) break; } catch {}
    await sleep(150);
  }
  return { proc: p, out: () => out, base: `http://127.0.0.1:${port}`, stop: () => { try { process.kill(-p.pid, 'SIGKILL'); } catch {} ; try { require('node:child_process').execSync(`pkill -9 -f 'dev --port ${port}' || true`); } catch {} } };
}
export async function log(base, clear = true) { return (await fetch(base + '/zlog' + (clear ? '?clear' : ''))).json(); }
