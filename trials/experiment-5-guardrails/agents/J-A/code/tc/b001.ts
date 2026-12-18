// B-001(Y): 名前が union 型のとき、別のイベントのリスナーが型検査を通るか
import { createEventStream, type EventName } from '../../Y/dist/index.js';

const s = createEventStream('http://127.0.0.1:9/');
declare const name: EventName;
const onMessage = (ev: { data: string }) => ev.data;
s.on(name, onMessage); // union: 通るか?
// @ts-expect-error リテラルの 'open' では型エラーになるはず
s.on('open', onMessage);

// 比較: SPEC §2 のオーバーロードの形
interface SpecStream {
  on(name: 'open', listener: () => void): void;
  on(name: 'message', listener: (ev: { event: string; data: string; id?: string }) => void): void;
  on(name: 'error', listener: (err: Error) => void): void;
  on(name: 'close', listener: () => void): void;
}
declare const spec: SpecStream;
// @ts-expect-error オーバーロードでは union の名前は通らない
spec.on(name, onMessage);
