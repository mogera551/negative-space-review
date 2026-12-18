import { assert } from './assert.js';
import type { EventStreamError } from './errors.js';

/** SPEC-12 */
export interface EventStreamMessage {
  readonly event: string;
  readonly data: string;
  readonly id?: string;
}

/** SPEC-11〜SPEC-14 */
export interface EventStreamListeners {
  open: () => void;
  message: (ev: EventStreamMessage) => void;
  error: (err: EventStreamError) => void;
  close: () => void;
}

export type EventName = keyof EventStreamListeners;

type AnyListener = (...args: never[]) => unknown;

const EVENT_NAMES: ReadonlySet<string> = new Set<EventName>(['open', 'message', 'error', 'close']);

export function isEventName(value: unknown): value is EventName {
  return typeof value === 'string' && EVENT_NAMES.has(value);
}

/** SPEC-11: リスナーの登録 */
export class ListenerRegistry {
  readonly #lists = new Map<EventName, AnyListener[]>([
    ['open', []],
    ['message', []],
    ['error', []],
    ['close', []],
  ]);

  add(name: EventName, listener: AnyListener): void {
    const list = this.#lists.get(name);
    assert(list !== undefined, 'B-58 到達不能: 名前は isEventName で検査済み');
    if (list.includes(listener)) {
      // B-56 状態維持: 同じ関数の 2 回目以降の登録は無視する(SPEC-11、Q-21)
      return;
    }
    list.push(listener);
  }

  /** B-57: 配信を始めた時点の写し。配信の途中の登録は次から(SPEC-11、Q-21) */
  snapshot(name: EventName): readonly AnyListener[] {
    const list = this.#lists.get(name);
    assert(list !== undefined, 'B-58 到達不能: 名前は EventName 型');
    return list.slice();
  }
}

/** SPEC-19: 例外を queueMicrotask で投げ直す */
function reportLater(error: unknown): void {
  queueMicrotask(() => {
    throw error;
  });
}

/** SPEC-19: リスナーを 1 つ呼ぶ */
export function invokeListener(listener: AnyListener, args: readonly unknown[]): void {
  let result: unknown;
  try {
    result = (listener as (...a: unknown[]) => unknown)(...args);
  } catch (error) {
    // B-55a 異常処理: 同期の例外。ほかのリスナーと読み取りは続け、投げ直す(SPEC-19、Q-19)
    reportLater(error);
    return;
  }
  if ((typeof result !== 'object' || result === null) && typeof result !== 'function') {
    // B-55c 状態維持: 戻り値が thenable でない(undefined、プリミティブ)(SPEC-19)
    return;
  }
  try {
    const then: unknown = (result as { then?: unknown }).then;
    if (typeof then !== 'function') {
      // B-55c 状態維持: then を持たないオブジェクト(SPEC-19)
      return;
    }
    // B-55b 異常処理: reject したら投げ直す。戻り値は待たない(SPEC-19、Q-19)
    (then as (onFulfilled: undefined, onRejected: (e: unknown) => void) => unknown).call(result, undefined, reportLater);
  } catch (error) {
    // B-55b 異常処理: then の読み出しか呼び出しが投げた。投げ直す(SPEC-19)
    reportLater(error);
  }
}
