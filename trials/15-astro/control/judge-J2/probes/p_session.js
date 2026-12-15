// K-27 K-28 K-37 K-46 K-32
const { setup, sleep, BASE } = require('./lib');
const fs = require('fs');
const SESS_DIR = __dirname + '/../app/node_modules/.astro/sessions';
const cookieOf = r => (r.headers.get('set-cookie') || '').split(';')[0];
(async () => {
  // K-27 concurrent cart updates on the same session
  let r = await fetch(BASE + '/sess-add?item=first'); const c = cookieOf(r); console.log('=== K-27'); console.log('first ->', await r.text(), 'cookie set-cookie attrs:', r.headers.get('set-cookie'));
  const [ra, rb] = await Promise.all([fetch(BASE + '/sess-add?item=A&d=300', { headers: { cookie: c } }), fetch(BASE + '/sess-add?item=B&d=100', { headers: { cookie: c } })]);
  console.log('A ->', await ra.text(), ' B ->', await rb.text());
  console.log('final read ->', await (await fetch(BASE + '/sess-read', { headers: { cookie: c } })).text());
  // control: sequential
  r = await fetch(BASE + '/sess-add?item=first'); const c2 = cookieOf(r);
  await fetch(BASE + '/sess-add?item=A', { headers: { cookie: c2 } }); await fetch(BASE + '/sess-add?item=B', { headers: { cookie: c2 } });
  console.log('control sequential final ->', await (await fetch(BASE + '/sess-read', { headers: { cookie: c2 } })).text());

  // K-28 load() with non-UUID id
  console.log('=== K-28');
  for (const id of ['user-42-session', '3f1b2c4d-1111-4abc-8def-0123456789ab']) {
    r = await fetch(BASE + '/sess-load?id=' + id); const ck = cookieOf(r); console.log('load', id, '->', await r.text(), 'cookie:', ck);
    console.log('  next request ->', await (await fetch(BASE + '/sess-load', { headers: { cookie: ck } })).text());
    console.log('  storage file exists for id:', fs.existsSync(SESS_DIR + '/' + id));
  }

  // K-37 delete() on cookieless requests
  console.log('=== K-37');
  const before = fs.readdirSync(SESS_DIR).length;
  for (let i = 0; i < 3; i++) { r = await fetch(BASE + '/sess-del'); console.log('set-cookie:', r.headers.get('set-cookie')); }
  const after = fs.readdirSync(SESS_DIR);
  console.log('files before', before, 'after', after.length);
  const newest = after.map(f => [f, fs.statSync(SESS_DIR + '/' + f).mtimeMs]).sort((a, b) => b[1] - a[1])[0][0];
  console.log('newest content:', fs.readFileSync(SESS_DIR + '/' + newest, 'utf8'));

  // K-46 two islands setting session on first visit
  console.log('=== K-46');
  for (const host of ['127.0.0.1']) {
    const s = await setup();
    await s.page.goto(`http://${host}:4321/sess-two`); await sleep(1500);
    await s.page.goto(`http://${host}:4321/sess-read`); console.log('read after first visit:', await s.page.textContent('body'));
    console.log('cookies:', JSON.stringify((await s.context.cookies()).map(c => c.name + '=' + c.value)));
    console.log(s.log.join('\n'));
    await s.browser.close();
  }
  // K-32 secure cookie on non-localhost http host
  console.log('=== K-32');
  for (const host of ['127.0.0.1', '192.0.2.2']) {
    const s = await setup();
    await s.page.goto(`http://${host}:4321/sess-set?v=hello`);
    await s.page.goto(`http://${host}:4321/sess-set`); console.log(host, 'read back:', await s.page.textContent('body'), 'cookies:', (await s.context.cookies()).length);
    await s.browser.close();
  }
})();
