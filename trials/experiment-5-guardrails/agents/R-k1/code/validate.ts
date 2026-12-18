// 引数の検査(SPEC-35, SPEC-36, SPEC-61)と URL の組み立てを見る
import { createUploadQueue } from '../target/src/index.ts';
import { createQueueWith } from '../target/src/queue.ts';

function tryIt(label: string, fn: () => unknown): void {
  try {
    const r = fn();
    console.log(`${label} -> OK ${r === undefined ? '' : String(r)}`);
  } catch (e) {
    console.log(`${label} -> ${(e as Error).name}: ${(e as Error).message}`);
  }
}

const E = 'http://h.test/up';
tryIt('options undefined', () => createUploadQueue(undefined as never));
tryIt('endpoint missing', () => createUploadQueue({} as never));
tryIt('endpoint ftp', () => createUploadQueue({ endpoint: 'ftp://h/x' }));
tryIt('endpoint relative', () => createUploadQueue({ endpoint: '/up' }));
tryIt('endpoint with ?', () => createUploadQueue({ endpoint: 'http://h/up?' }));
tryIt('endpoint with #', () => createUploadQueue({ endpoint: 'http://h/up#' }));
tryIt('endpoint http:h (no //)', () => createUploadQueue({ endpoint: 'http:h.test/up' }));
tryIt('endpoint with tab/newline', () => createUploadQueue({ endpoint: 'http://h.test/u\np' }));
tryIt('endpoint with spaces', () => createUploadQueue({ endpoint: '  http://h.test/up  ' }));
tryIt('concurrency 0', () => createUploadQueue({ endpoint: E, concurrency: 0 }));
tryIt('concurrency 1.5', () => createUploadQueue({ endpoint: E, concurrency: 1.5 }));
tryIt('concurrency NaN', () => createUploadQueue({ endpoint: E, concurrency: NaN }));
tryIt('concurrency Infinity', () => createUploadQueue({ endpoint: E, concurrency: Infinity }));
tryIt('concurrency "2"', () => createUploadQueue({ endpoint: E, concurrency: '2' as never }));
tryIt('concurrency null', () => createUploadQueue({ endpoint: E, concurrency: null as never }));
tryIt('retries -1', () => createUploadQueue({ endpoint: E, retries: -1 }));
tryIt('retries 0', () => createUploadQueue({ endpoint: E, retries: 0 }));
tryIt('retries -0', () => createUploadQueue({ endpoint: E, retries: -0 }));
tryIt('concurrency 2**53 (unsafe int)', () => createUploadQueue({ endpoint: E, concurrency: 2 ** 60 }));

// add の検査。送らないよう一時停止しておく
const urls: string[] = [];
const q = createQueueWith(
  { endpoint: 'http://h.test/up/' },
  {
    transport: (req) => {
      urls.push(`${req.url.href} body=${req.body.byteLength}`);
      return new Promise(() => {});
    },
    timers: { setTimeout: () => 0, clearTimeout: () => {} },
    retryDelayMs: () => 1,
    newId: () => crypto.randomUUID(),
    reportListenerError: () => {},
  },
);
tryIt('add null', () => q.add(null as never));
tryIt('add name number', () => q.add({ name: 1 as never, data: new Uint8Array(1) }));
tryIt('add empty name', () => q.add({ name: '', data: new Uint8Array(1) }));
tryIt('add a//b', () => q.add({ name: 'a//b', data: new Uint8Array(1) }));
tryIt('add /a', () => q.add({ name: '/a', data: new Uint8Array(1) }));
tryIt('add ../a', () => q.add({ name: '../a', data: new Uint8Array(1) }));
tryIt('add lone surrogate', () => q.add({ name: 'a\uD800', data: new Uint8Array(1) }));
tryIt('add ArrayBuffer', () => q.add({ name: 'x', data: new ArrayBuffer(1) as never }));
tryIt('add Uint8ClampedArray', () => q.add({ name: 'x', data: new Uint8ClampedArray(1) as never }));
tryIt('add Int8Array', () => q.add({ name: 'x', data: new Int8Array(1) as never }));
const dv = new DataView(new ArrayBuffer(8));
Object.defineProperty(dv, Symbol.toStringTag, { value: 'Uint8Array' });
tryIt('add DataView(8 bytes) disguised with toStringTag', () => q.add({ name: 'dv', data: dv as never }));
class Tagged extends Uint8Array {
  override get [Symbol.toStringTag](): string {
    return 'Tagged';
  }
}
tryIt('add Uint8Array subclass with own toStringTag', () => q.add({ name: 'sub', data: new Tagged(3) }));
tryIt('add Buffer', () => q.add({ name: 'buf', data: Buffer.from('abc') }));
tryIt('add name with backslash', () => q.add({ name: 'a\\b', data: new Uint8Array(1) }));
tryIt('add name "%2e%2e"', () => q.add({ name: '%2e%2e', data: new Uint8Array(1) }));
tryIt('add name ". "', () => q.add({ name: 'a/. ', data: new Uint8Array(1) }));
tryIt('cancel number', () => q.cancel(1 as never));
tryIt('cancel unknown', () => q.cancel('nope'));
tryIt('on unknown event', () => q.on('idle' as never, () => {}));
tryIt('on non-function', () => q.on('done', 1 as never));
tryIt('on toString', () => q.on('toString' as never, () => {}));
tryIt('on __proto__', () => q.on('__proto__' as never, () => {}));
console.log(urls.join('\n'));
