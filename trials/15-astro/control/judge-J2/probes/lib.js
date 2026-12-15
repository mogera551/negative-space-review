const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
async function setup(opts = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext(opts.context || {});
  if (opts.init) await context.addInitScript(opts.init);
  const page = await context.newPage();
  const log = [];
  page.on('request', r => { const u = new URL(r.url()); if (!u.pathname.startsWith('/_astro') && !u.pathname.startsWith('/hits')) log.push(`REQ ${r.method()} ${u.pathname}${u.search} [${r.resourceType()}]${r.headers()['sec-purpose'] ? ' purpose=' + r.headers()['sec-purpose'] : ''}`); });
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || m.text().startsWith('[')) log.push('CONSOLE ' + m.type() + ' ' + m.text()); });
  return { browser, context, page, log };
}
async function hits(reset) { const r = await fetch(BASE + '/hits' + (reset ? '?reset=1' : '')); return r.json(); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = { setup, hits, sleep, BASE };
