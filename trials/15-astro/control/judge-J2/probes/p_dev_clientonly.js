// K-30: dev server, next page has client:only -> hidden iframe re-requests the page with GET
const { setup, sleep } = require('./lib');
const BASE = 'http://127.0.0.1:4322';
const hits = async (reset) => (await fetch(BASE + '/hits' + (reset ? '?reset=1' : ''))).json();
async function run(name, id) {
  const s = await setup();
  await s.page.goto(BASE + '/co-from'); await sleep(1500);
  await hits(true);
  await s.page.click(id); await sleep(3000);
  console.log('=== ' + name); console.log('server hits: ' + JSON.stringify(await hits())); console.log(s.log.filter(l => !l.includes('/@') && !l.includes('/node_modules') && !l.includes('/src/')).join('\n'));
  await s.browser.close();
}
(async () => {
  await run('K-30 link -> page with client:only', '#tocot');
  await run('K-30 POST form -> page with client:only', '#post');
  await run('K-30 control link -> page without client:only', '#toplainco');
})();
