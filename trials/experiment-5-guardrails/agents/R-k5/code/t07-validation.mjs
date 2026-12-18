// 生成時の検証(SPEC-02, SPEC-09, SPEC-09a)と on() の検証(SPEC-74a)。
let fetchCalls = 0;
globalThis.fetch = () => { fetchCalls++; return new Promise(() => {}); };
const { createEventStream } = await import('../target/dist/index.js');

function t(name, fn) {
  const before = fetchCalls;
  try {
    const s = fn();
    console.log(name.padEnd(40), 'OK', s?.readyState, 'fetch', fetchCalls - before);
    s?.close?.();
  } catch (e) {
    console.log(name.padEnd(40), e.constructor.name, e.name, '|', e.message, 'fetch', fetchCalls - before);
  }
}
const u = 'http://x.test/';
t('bad url', () => createEventStream('not a url'));
t('ftp scheme', () => createEventStream('ftp://x/'));
t('HTTP upper scheme', () => createEventStream('HTTP://x.test/'));
t('bad url + bad options (order)', () => createEventStream('nope', null));
t('options null', () => createEventStream(u, null));
t('options number', () => createEventStream(u, 5));
t('options function', () => createEventStream(u, () => {}));
t('options array', () => createEventStream(u, []));
t('retryMs "5"', () => createEventStream(u, { retryMs: '5' }));
t('retryMs NaN', () => createEventStream(u, { retryMs: NaN }));
t('retryMs 1.5', () => createEventStream(u, { retryMs: 1.5 }));
t('retryMs -1', () => createEventStream(u, { retryMs: -1 }));
t('retryMs -0', () => createEventStream(u, { retryMs: -0 }));
t('retryMs 2147483647', () => createEventStream(u, { retryMs: 2147483647 }));
t('retryMs 2147483648', () => createEventStream(u, { retryMs: 2147483648 }));
t('retryMs null', () => createEventStream(u, { retryMs: null }));
t('signal null', () => createEventStream(u, { signal: null }));
t('signal {aborted:false}', () => createEventStream(u, { signal: { aborted: false } }));
t('headers bad name', () => createEventStream(u, { headers: { 'a b': '1' } }));
t('headers null', () => createEventStream(u, { headers: null }));
t('headers non-latin1 value', () => createEventStream(u, { headers: { x: '日本' } }));
t('retryMs bad + headers bad (order)', () => createEventStream(u, { retryMs: -1, headers: { 'a b': '1' } }));
t('headers bad + signal bad (order)', () => createEventStream(u, { signal: 1, headers: { 'a b': '1' } }));

const s = createEventStream(u);
for (const [name, fn] of [
  ['on bad type', () => s.on('foo', () => {})],
  ['on bad listener', () => s.on('open', 1)],
  ['on returns', () => s.on('open', () => {})],
]) {
  try { console.log(name.padEnd(40), 'OK ->', fn()); } catch (e) { console.log(name.padEnd(40), e.name, e.message); }
}
try { s.readyState = 'open'; console.log('assign readyState: no throw', s.readyState); } catch (e) { console.log('assign readyState:', e.name, e.message); }
s.close();
process.exit(0);
