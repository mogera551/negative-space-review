// 生成時の引数の検査と、fetch が受け付けない url
import { createEventStream, EventStreamError, server, rec, delay, sse } from './lib.mjs';

function tryCreate(label, fn) {
  try {
    const s = fn();
    console.log(label, '=> created, readyState', s.readyState);
    return s;
  } catch (e) {
    console.log(label, '=> throws', e.constructor.name, e.message);
  }
}

const srv = await server((req, res) => { sse(res); res.end('data: x\n\n'); });

// 1. 資格情報つき URL
const urlCred = srv.url.replace('http://', 'http://user:pass@');
const s1 = tryCreate('credentials url', () => createEventStream(urlCred, { retryMs: 50 }));
const l1 = rec(s1);
await delay(400);
s1.close();
console.log('  requests:', srv.requests.length, 'errors:', l1.filter((e) => e[0] === 'error').length, l1.find((e) => e[0] === 'error')?.[1]);

// 2. options が関数、配列
const s2 = tryCreate('options = function', () => createEventStream(srv.url, function () {}));
s2?.close();
const s3 = tryCreate('options = array', () => createEventStream(srv.url, []));
s3?.close();
// 3. headers: null
const s4 = tryCreate('headers = null', () => createEventStream(srv.url, { headers: null }));
s4?.close();
// 4. retryMs -0
const s5 = tryCreate('retryMs = -0', () => createEventStream(srv.url, { retryMs: -0 }));
s5?.close();
// 5. retryMs 2147483647
const s6 = tryCreate('retryMs = 2147483647', () => createEventStream(srv.url, { retryMs: 2147483647 }));
s6?.close();
tryCreate('retryMs = 2147483648', () => createEventStream(srv.url, { retryMs: 2147483648 }));
tryCreate('retryMs = new Number(5)', () => createEventStream(srv.url, { retryMs: new Number(5) }));
tryCreate('retryMs = 5n', () => createEventStream(srv.url, { retryMs: 5n }));
tryCreate('retryMs = NaN', () => createEventStream(srv.url, { retryMs: NaN }));
tryCreate('signal = {}', () => createEventStream(srv.url, { signal: {} }));
tryCreate('signal = null', () => createEventStream(srv.url, { signal: null }));
tryCreate('url = ftp', () => createEventStream('ftp://x/'));
tryCreate('url = relative', () => createEventStream('/x'));
tryCreate('url = 1', () => createEventStream(1));
tryCreate('options = null', () => createEventStream(srv.url, null));
tryCreate('headers bad', () => createEventStream(srv.url, { headers: [['a']] }));
tryCreate('headers = "str"', () => createEventStream(srv.url, { headers: 'abc' }));

// 6. EventStreamError の name と stack
const e = new EventStreamError('HTTP 500', { kind: 'http', status: 500, willRetry: true });
console.log('name:', e.name, '| stack first line:', e.stack.split('\n')[0], '| String(e):', String(e));
console.log('own keys:', Object.keys(e), 'proto name:', Object.getPrototypeOf(e).hasOwnProperty('name'));
const e2 = new EventStreamError('x', { kind: 'end', willRetry: true });
console.log('end has cause prop:', 'cause' in e2, 'status in e2:', 'status' in e2);
srv.close();
await delay(50);
process.exit(0);
