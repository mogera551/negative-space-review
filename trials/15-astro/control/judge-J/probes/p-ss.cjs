const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path, cookie) { const r = await fetch(BASE + path, { headers: cookie ? { cookie } : {} }); const sc = r.headers.getSetCookie(); return { status: r.status, body: await r.text(), sc }; }
const ck = (sc) => (sc.find((c) => c.startsWith('astro-session=')) || '').split(';')[0];
(async () => {
  // establish session
  let r = await get('/ss/push?item=init'); const c = ck(r.sc); console.log('session cookie', c);
  // J01: two concurrent push
  const [a, b] = await Promise.all([get('/ss/push?item=A&delay=200', c), get('/ss/push?item=B&delay=200', c)]);
  console.log('== J01 concurrent push responses', a.body, b.body, 'after:', (await get('/ss/dump', c)).body);
  // control sequential
  r = await get('/ss/push?item=init'); const c2 = ck(r.sc);
  await get('/ss/push?item=A', c2); await get('/ss/push?item=B', c2);
  console.log('== J01 ctrl sequential after:', (await get('/ss/dump', c2)).body);
  // J54: A reads, slow, set('a'); B set('b') quickly; then c
  r = await get('/ss/setkey?k=init'); const c3 = ck(r.sc);
  const pa = get('/ss/setkey?k=a&delay=400&read', c3); await sleep(100);
  await get('/ss/setkey?k=b', c3); await pa; await get('/ss/setkey?k=c', c3);
  console.log('== J54 after A(slow,read) B(fast) C:', (await get('/ss/dump', c3)).body);
  // J54 variant: A doesn't read first (partial)
  r = await get('/ss/setkey?k=init'); const c4 = ck(r.sc);
  const pa2 = get('/ss/setkey?k=a&delay=400', c4); await sleep(100);
  await get('/ss/setkey?k=b', c4); await pa2;
  console.log('== J54 variant A not reading:', (await get('/ss/dump', c4)).body);
  // J45 delete then set
  for (const mode of ['delset', 'deldestroyset', 'setonly', 'loaddelset']) {
    r = await get('/ss/delset?mode=init'); const cc = ck(r.sc);
    const x = await get('/ss/delset?mode=' + mode, cc); const nc = ck(x.sc) || cc;
    console.log('== J45', mode, 'same request:', x.body, 'set-cookie:', x.sc.length ? 'yes' : 'no', 'next request:', (await get('/ss/dump', nc)).body);
  }
  // J55 mutation
  for (const mode of ['none', 'other']) {
    r = await get('/ss/mut?mode=init'); const cc = ck(r.sc);
    await get('/ss/mut?mode=' + mode, cc);
    console.log('== J55', mode, (await get('/ss/dump', cc)).body);
  }
})();
