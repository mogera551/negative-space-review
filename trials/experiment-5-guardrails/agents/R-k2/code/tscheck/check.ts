// 型の確かめ。tsc --noEmit で、エラーになるはずの行にエラーが出るかを見る
import { createEventStream, type EventName, type EventStreamMessage } from '../../target/dist/index.js';

const s = createEventStream('http://127.0.0.1:1/');
s.on('message', (ev) => { const id: string | undefined = ev.id; void id; });
s.on('error', (err) => { void err.kind; void err.cause; });

// (1) 名前が union のとき、message のリスナーを open に渡せてしまうか
const n: EventName = Math.random() > 2 ? 'message' : 'open';
s.on(n, (ev: EventStreamMessage) => { console.log(ev.data); });

// (2) 明らかに誤った組み合わせ(エラーになるべき)
// @ts-expect-error open のリスナーは引数を受け取らない
s.on('open', (ev: EventStreamMessage) => { console.log(ev.data); });
