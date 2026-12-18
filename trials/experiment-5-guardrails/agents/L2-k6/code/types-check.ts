// F-52: 型定義で、on のリスナーの引数がイベント名ごとに絞られるか。不正な名前は型エラーになるか。
import { createEventStream, EventStreamError } from '../target/dist/index.js';

const s = createEventStream('http://127.0.0.1:9/');
s.on('error', (err) => {
  const c: 'network' | 'disconnected' | 'http_status' | 'content_type' = err.code; // EventStreamError に絞られていれば通る
  const e: EventStreamError = err;
  void c; void e;
});
s.on('message', (ev) => { const d: string = ev.data; const id: string | undefined = ev.id; void d; void id; });
// @ts-expect-error 4 つ以外の名前は型エラーになるはず
s.on('foo', () => {});
// @ts-expect-error message のリスナーに数値の引数は合わないはず
s.on('message', (n: number) => { void n; });
// @ts-expect-error url は readonly のはず(実行時は書き換えられる: F-09)
s.url = 'x';
s.close();
