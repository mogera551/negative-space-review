// K-23: fallback containing an HTML comment (via set:html, since the compiler drops literal comments)
const { setup, sleep, BASE } = require('./lib');
(async () => {
  const s = await setup();
  const raw = await (await fetch(BASE + '/isl-comment2')).text();
  console.log('raw has comment: ' + raw.includes('<!-- note -->'));
  await s.page.goto(BASE + '/isl-comment2'); await sleep(1200);
  console.log('wrap after island load: ' + await s.page.evaluate(() => document.querySelector('#wrap').innerHTML.replace(/<script[\s\S]*?<\/script>/g, '<script/>')));
  await s.browser.close();
})();
