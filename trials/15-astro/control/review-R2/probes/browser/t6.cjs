// misc ClientRouter checks (p1 server on :4321)
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:4321';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('  [pageerror]', e.message));

  console.log('--- H1 head <script> identity kept when same script on next page?');
  await p.goto(B + '/a'); await sleep(300);
  await p.evaluate(() => { window.__heads = [...document.head.querySelectorAll('script')]; window.__evs = []; for (const n of ['astro:before-preparation','astro:after-preparation','astro:before-swap','astro:after-swap','astro:page-load']) document.addEventListener(n, () => window.__evs.push(n)); });
  await p.click('#tob'); await p.waitForURL(B + '/b'); await sleep(400);
  console.log('  same nodes kept:', await p.evaluate(() => [...document.head.querySelectorAll('script')].map((s) => window.__heads.includes(s))));

  console.log('--- E1 same-page hash navigation: lifecycle events?');
  await p.evaluate(() => { window.__evs = []; const a = document.createElement('a'); a.href = '#x'; a.id = 'hash'; a.textContent = 'hash'; document.body.append(a); });
  await p.click('#hash'); await sleep(300);
  console.log('  events:', await p.evaluate(() => window.__evs), ' url:', p.url());

  console.log('--- E2 before-preparation preventDefault on POST form submission');
  const reqs = []; p.on('request', (r) => { if (r.url().includes('/echo')) reqs.push(r.method() + ' ' + r.url()); });
  await p.goto(B + '/forms'); await sleep(300);
  await p.evaluate(() => document.addEventListener('astro:before-preparation', (e) => e.preventDefault()));
  await p.click('#b-enc'); await sleep(800);
  console.log('  requests:', reqs, ' echo:', (await p.textContent('#echo').catch(() => '-')).slice(0, 40));

  console.log('--- E3 change e.to in before-preparation');
  await p.goto(B + '/a'); await sleep(300);
  await p.evaluate(() => document.addEventListener('astro:before-preparation', (e) => { e.to = new URL('/d', location.href); }));
  await p.click('#tob'); await sleep(800);
  console.log('  url:', p.url(), ' h1:', await p.textContent('h1'));

  console.log('--- M1 fade({duration:0}) native view transition: computed duration of ::view-transition-old');
  await p.goto(B + '/anim'); await sleep(300);
  const r = await p.evaluate(() => new Promise((res) => {
    document.addEventListener('astro:before-swap', (e) => {
      e.viewTransition.ready.then(() => {
        const out = {};
        for (const el of document.querySelectorAll('[data-astro-transition-scope]')) {}
        const names = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } }).map((r) => r.cssText).join('\n').match(/view-transition-old\(([^)]+)\)/g) || [];
        for (const n of new Set(names)) { const nm = n.slice('view-transition-old('.length, -1); const cs = getComputedStyle(document.documentElement, '::view-transition-old(' + nm + ')'); out[nm] = cs.animationName + ' | ' + cs.animationDuration; }
        res(out);
      });
    });
    window.__a = document.createElement('a'); __a.href = '/anim?2'; document.body.append(__a); __a.click();
  }));
  console.log(r);
  await b.close();
})();
