// E3: 引数の検査の細部
const { createUploadQueue } = await import('../target/dist/index.js');

function tryIt(label, fn) {
  try {
    const r = fn();
    console.log(label, '=> ok', r);
  } catch (e) {
    console.log(label, '=>', e.constructor.name, e.message);
  }
}

// options
tryIt('concurrency "2"(文字列)', () => createUploadQueue({ endpoint: 'http://h/', concurrency: '2' }) && 'created');
tryIt('concurrency null', () => createUploadQueue({ endpoint: 'http://h/', concurrency: null }) && 'created');
tryIt('retries "1"', () => createUploadQueue({ endpoint: 'http://h/', retries: '1' }) && 'created');
tryIt('concurrency 1e9', () => createUploadQueue({ endpoint: 'http://h/', concurrency: 1e9 }) && 'created');
tryIt('retries Infinity', () => createUploadQueue({ endpoint: 'http://h/', retries: Infinity }) && 'created');
tryIt('endpoint URL object', () => createUploadQueue({ endpoint: new URL('http://h/') }) && 'created');
tryIt('endpoint "http://"', () => createUploadQueue({ endpoint: 'http://' }) && 'created');
tryIt('endpoint "HTTP://H/x"', () => createUploadQueue({ endpoint: 'HTTP://H/x' }) && 'created');
tryIt('endpoint with user:pass', () => createUploadQueue({ endpoint: 'http://u:p@h/x' }) && 'created');
tryIt('endpoint "file:///tmp"', () => createUploadQueue({ endpoint: 'file:///tmp' }) && 'created');
tryIt('options が配列', () => createUploadQueue([]) && 'created');

const q = createUploadQueue({ endpoint: 'http://127.0.0.1:9/up' });
q.pause();
q.on('failed', () => {});
// add
tryIt('name 孤立サロゲート', () => q.add({ name: 'a\uD800b', data: new Uint8Array(1) }));
tryIt('name "..."', () => q.add({ name: '...', data: new Uint8Array(1) }));
tryIt('name " " (空白)', () => q.add({ name: ' ', data: new Uint8Array(1) }));
tryIt('name "%2e%2e"', () => q.add({ name: '%2e%2e', data: new Uint8Array(1) }));
tryIt('data Uint8ClampedArray', () => q.add({ name: 'x', data: new Uint8ClampedArray(1) }));
tryIt('data DataView', () => q.add({ name: 'x', data: new DataView(new ArrayBuffer(1)) }));
tryIt('data Int8Array', () => q.add({ name: 'x', data: new Int8Array(1) }));
tryIt('data Float64Array', () => q.add({ name: 'x', data: new Float64Array(1) }));
const ab = new ArrayBuffer(8);
const u = new Uint8Array(ab);
structuredClone(ab, { transfer: [ab] }); // 切り離し(detached)
tryIt('data 切り離された Uint8Array', () => q.add({ name: 'x', data: u }));
// on/off
tryIt('on(progress, 関数でない)', () => q.on('progress', 123) && 'registered');
tryIt('off(未知イベント)', () => q.off('nope', () => {}) && 'ok');
let c = 0;
const L = () => c++;
q.on('failed', L);
q.on('failed', L);
const id = q.add({ name: 'dup', data: new Uint8Array(1) });
q.cancel(id);
console.log('同じリスナーを 2 回 on したときの呼ばれた回数:', c);
