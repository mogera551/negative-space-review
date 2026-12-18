// E19: エラーの型の見え方。name が自分のプロパティ(class field)になっていることの影響を見る。
//  - error.stack の 1 行目が "UploadHttpError: ..." になるか
//  - Object.keys / JSON.stringify / util.inspect / String(error) の見え方
//  - instanceof、name、status
import util from 'node:util';
const { UploadHttpError, UploadTimeoutError, UploadCancelledError } = await import('../target/dist/index.js');

for (const e of [new UploadHttpError(503, 'Service Unavailable'), new UploadTimeoutError(30000), new UploadCancelledError()]) {
  console.log('---', e.constructor.name);
  console.log('name:', e.name, '| instanceof Error:', e instanceof Error);
  console.log('String(e):', String(e));
  console.log('stack 1 行目:', e.stack.split('\n')[0]);
  console.log('Object.keys:', Object.keys(e), '| JSON:', JSON.stringify(e));
  console.log('own name?', Object.hasOwn(e, 'name'), '| prototype name:', Object.getPrototypeOf(e).name);
  console.log('inspect 1 行目:', util.inspect(e).split('\n')[0]);
}
// 参考: Node 自身の AbortError
const ac = new AbortController();
ac.abort();
console.log('--- 参考 DOMException AbortError: code', ac.signal.reason.code, 'name', ac.signal.reason.name, 'instanceof DOMException', ac.signal.reason instanceof DOMException);
const c = new UploadCancelledError();
console.log('UploadCancelledError instanceof DOMException:', c instanceof DOMException, 'code:', c.code);
