// 入力検証の表(SPEC-24, 25, 26, 33, 37)を総当たりで確かめる。
import vm from 'node:vm';
import { createUploadQueue } from '../target/dist/index.js';

const E = 'http://127.0.0.1:9/up';
function t(label, fn) {
  try {
    const r = fn();
    console.log(`${label} -> ok ${typeof r === 'string' ? '' : JSON.stringify(r)}`);
  } catch (e) {
    console.log(`${label} -> ${e.constructor.name}: ${e.message}`);
  }
}
console.log('== options');
for (const [l, o] of [
  ['undefined', undefined], ['null', null], ['array', []], ['string', 'x'], ['function', () => {}],
  ['endpoint missing', {}], ['endpoint number', { endpoint: 1 }], ['endpoint String obj', { endpoint: new String(E) }],
  ['endpoint relative', { endpoint: '/up' }], ['endpoint ftp', { endpoint: 'ftp://h/' }], ['endpoint ws', { endpoint: 'ws://h/' }],
  ['endpoint fragment', { endpoint: 'http://h/up#x' }], ['endpoint empty fragment', { endpoint: 'http://h/up#' }],
  ['endpoint spaces', { endpoint: '  http://h/up  ' }], ['endpoint HTTP upper', { endpoint: 'HTTP://H/UP' }],
  ['endpoint userinfo', { endpoint: 'http://u:p@h/' }], ['endpoint URL object', { endpoint: new URL(E) }],
  ['concurrency null', { endpoint: E, concurrency: null }], ['concurrency "2"', { endpoint: E, concurrency: '2' }],
  ['concurrency 0', { endpoint: E, concurrency: 0 }], ['concurrency 1.5', { endpoint: E, concurrency: 1.5 }],
  ['concurrency NaN', { endpoint: E, concurrency: NaN }], ['concurrency Infinity', { endpoint: E, concurrency: Infinity }],
  ['concurrency 2^53', { endpoint: E, concurrency: 2 ** 53 }], ['concurrency 2^53-1', { endpoint: E, concurrency: 2 ** 53 - 1 }],
  ['concurrency Number obj', { endpoint: E, concurrency: new Number(2) }], ['concurrency 2n', { endpoint: E, concurrency: 2n }],
  ['retries 0', { endpoint: E, retries: 0 }], ['retries -0', { endpoint: E, retries: -0 }], ['retries -1', { endpoint: E, retries: -1 }],
  ['retries null', { endpoint: E, retries: null }], ['retries -Infinity', { endpoint: E, retries: -Infinity }],
  ['unknown key', { endpoint: E, foo: 1 }],
  ['bad endpoint + bad concurrency', { endpoint: 1, concurrency: 'x' }],
]) t(l, () => { createUploadQueue(o); return 'created'; });

console.log('== add');
const q = createUploadQueue({ endpoint: E });
q.pause();
const foreignU8 = vm.runInNewContext('new Uint8Array(1)');
for (const [l, f] of [
  ['undefined', undefined], ['null', null], ['array', []], ['name missing', { data: new Uint8Array(1) }],
  ['name ""', { name: '', data: new Uint8Array(1) }], ['name "."', { name: '.', data: new Uint8Array(1) }],
  ['name ".."', { name: '..', data: new Uint8Array(1) }], ['name "..."', { name: '...', data: new Uint8Array(1) }],
  ['name lone surrogate', { name: 'a\uD800', data: new Uint8Array(1) }], ['name "a/b"', { name: 'a/b', data: new Uint8Array(1) }],
  ['data Buffer', { name: 'a', data: Buffer.from('x') }], ['data Uint8ClampedArray', { name: 'a', data: new Uint8ClampedArray(1) }],
  ['data Int8Array', { name: 'a', data: new Int8Array(1) }], ['data DataView', { name: 'a', data: new DataView(new ArrayBuffer(1)) }],
  ['data ArrayBuffer', { name: 'a', data: new ArrayBuffer(1) }], ['data string', { name: 'a', data: 'x' }],
  ['data cross-realm Uint8Array', { name: 'a', data: foreignU8 }],
  ['data SharedArrayBuffer view', { name: 'a', data: new Uint8Array(new SharedArrayBuffer(4)) }],
  ['both invalid', { name: 1, data: 1 }],
]) t(l, () => q.add(f));

console.log('== cancel / on');
for (const [l, fn] of [
  ['cancel(undefined)', () => q.cancel(undefined)], ['cancel(1)', () => q.cancel(1)], ['cancel("nope")', () => q.cancel('nope')],
  ['cancel(new String)', () => q.cancel(new String('x'))],
  ['on("progres")', () => q.on('progres', () => {})], ['on("done", 1)', () => q.on('done', 1)], ['on("x", 1)', () => q.on('x', 1)],
  ['on return', () => q.on('done', () => {})], ['pause return', () => q.pause()], ['resume return', () => { const r = q.resume(); q.pause(); return r; }],
  ['add returns uuid', () => /^[0-9a-f-]{36}$/.test(q.add({ name: 'u', data: new Uint8Array(1) }))],
  ['queue keys', () => Object.keys(q)], ['frozen', () => Object.isFrozen(q)],
]) t(l, fn);
process.exit(0);
