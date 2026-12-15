const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
async function j(path, opts) { const r = await fetch(BASE + path, opts); return r.json(); }
async function clearLogs() { await fetch(BASE + '/api/log', { method: 'DELETE' }); await fetch(BASE + '/api/echo', { method: 'DELETE' }); }
async function logs() { return j('/api/log'); }
async function echos() { return j('/api/echo'); }
async function withPage(fn, ctxOpts = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('[astro]')) errors.push('console.' + m.type() + ': ' + m.text()); });
  try { return await fn(page, { ctx, browser, errors }); } finally { await browser.close(); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = { BASE, j, clearLogs, logs, echos, withPage, sleep, chromium };
