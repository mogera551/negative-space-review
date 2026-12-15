const { withPage, sleep, BASE } = require('./lib.cjs');
(async () => {
  console.log('== J28', JSON.stringify(await withPage(async (page) => {
    await page.goto(BASE + '/vt/names');
    const idRule = await page.evaluate(() => getComputedStyle(document.getElementById('c')).viewTransitionName);
    const order = await page.evaluate(() => [...document.querySelectorAll('style')].map((s, i) => (s.textContent.includes('usercss') ? 'user@' + i : s.textContent.includes('astroname') ? 'astro@' + i : null)).filter(Boolean));
    // class selector, same specificity as attribute selector, placed in head before astro? emulate a user stylesheet linked earlier
    await page.evaluate(() => { const st = document.createElement('style'); st.textContent = '.cls{view-transition-name:userclass}'; document.head.prepend(st); document.getElementById('c').classList.add('cls'); document.getElementById('c').removeAttribute('id'); });
    const clsPrepended = await page.evaluate(() => getComputedStyle(document.querySelector('.cls')).viewTransitionName);
    return { idRule, order, clsPrepended };
  })));
  console.log('== J31 manual name equal to auto name', JSON.stringify(await withPage(async (page, { errors }) => {
    await page.goto(BASE + '/vt/anim');
    const autoName = await page.evaluate(() => document.getElementById('s').dataset.astroTransitionScope);
    // emulate a page that also has transition:name equal to the auto name: add an element with that view-transition-name
    await page.evaluate((n) => { const d = document.createElement('div'); d.textContent = 'dup'; d.style.viewTransitionName = n; document.body.prepend(d); window.vt = []; document.addEventListener('astro:before-swap', (e) => { e.viewTransition.ready.then(() => window.vt.push('ready ok')).catch((er) => window.vt.push('ready rejected: ' + er.name + ' ' + er.message)); }); }, autoName);
    await page.click('#next'); await sleep(1500);
    return { autoName, url: page.url(), vt: await page.evaluate(() => window.vt), errors };
  })));
})();
