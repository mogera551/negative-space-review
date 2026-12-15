const { withPage, sleep, BASE } = require('./lib.cjs');
(async () => {
  console.log(JSON.stringify(await withPage(async (page) => {
    await page.goto(BASE + '/vt/anim');
    await page.evaluate(() => {
      window.res = [];
      document.addEventListener('astro:before-swap', (e) => {
        const names = [...document.querySelectorAll('[data-astro-transition-scope]')].map((el) => [el.id, el.dataset.astroTransitionScope]);
        e.viewTransition.ready.then(() => {
          const r = { dir: document.documentElement.getAttribute('data-astro-transition') };
          for (const [id, n] of names) { const cs = getComputedStyle(document.documentElement, `::view-transition-old(${n})`); r[id] = cs.animationDuration + ' | ' + cs.animationName; }
          const g = getComputedStyle(document.documentElement, `::view-transition-group(${names[2][1]})`); r.groupZ = g.animationDuration;
          window.res.push(r);
        }).catch((err) => window.res.push('ready rejected ' + err));
      });
    });
    await page.click('#next'); await sleep(2500);
    await page.goBack(); await sleep(2500);
    // fallback simulation check
    const sim = await page.evaluate(() => {
      const d = document.documentElement; const out = {};
      for (const dir of ['forward', 'back']) { d.setAttribute('data-astro-transition', dir); d.setAttribute('data-astro-transition-fallback', 'old');
        out[dir] = Object.fromEntries(['s', 'f', 'z', 'n'].map((id) => [id, getComputedStyle(document.getElementById(id)).animationDuration])); }
      d.removeAttribute('data-astro-transition-fallback'); d.removeAttribute('data-astro-transition'); return out;
    });
    return { native: await page.evaluate(() => window.res), sim };
  })));
})();
