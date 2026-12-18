// 待ち行列の本体。SPEC-07〜SPEC-41。
//
// 保持する状態(ledger.md §2.1):
// - paused: pause 中かどうか
// - items: 終端の通知を終えていないファイル(追加順)。各ファイルの状態と送り直した回数
// - listeners / idleWaiters
// 導出する状態:
// - 送信中の数: activeCount()(試行中・再送待ち・再送保留の数)
// - idle: items.size === 0(終端のファイルは通知を終えてから items から除く)

import { randomUUID } from 'node:crypto';
import { assert, assertNever } from './assert.js';
import { createAbortError } from './errors.js';
import { ATTEMPT_IDLE_TIMEOUT_MS, CHUNK_SIZE, retryDelayMs } from './policy.js';
import { defaultRequest, sendOnce, type AttemptHandle, type AttemptOutcome, type RequestFn } from './transport.js';
import type {
  UploadFile,
  UploadQueue,
  UploadQueueEventMap,
  UploadQueueEventName,
  UploadQueueListener,
  UploadQueueOptions,
} from './types.js';
import { resolveFile, resolveOptions } from './validate.js';

/** 内部の差し替え口。公開しない(SPEC-41)。テストで時間や送信を短くするために使う。 */
export interface QueueDeps {
  readonly request: RequestFn;
  readonly timeoutMs: number;
  readonly chunkSize: number;
  readonly retryDelayMs: (resendNumber: number) => number;
  readonly reportListenerError: (error: unknown) => void;
  readonly createId: () => string;
}

/** SPEC-37: リスナーの例外は後で非同期に投げ直す。 */
function rethrowAsync(error: unknown): void {
  queueMicrotask(() => {
    throw error;
  });
}

export const defaultDeps: QueueDeps = {
  request: defaultRequest,
  timeoutMs: ATTEMPT_IDLE_TIMEOUT_MS,
  chunkSize: CHUNK_SIZE,
  retryDelayMs,
  reportListenerError: rethrowAsync,
  createId: randomUUID,
};

type ItemState =
  | { readonly kind: 'queued' }
  | { readonly kind: 'sending'; readonly attempt: AttemptHandle }
  | { readonly kind: 'retry-wait'; readonly timer: NodeJS.Timeout }
  | { readonly kind: 'retry-held' }
  | { readonly kind: 'done' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'cancelled' };

interface Item {
  readonly id: string;
  readonly name: string;
  readonly data: Uint8Array;
  readonly url: URL;
  state: ItemState;
  /** 送り直した回数(0 〜 retries)。 */
  resends: number;
}

type ListenerTable = { [K in UploadQueueEventName]: Array<UploadQueueListener<K>> };

/** 送信中(同時送信の枠を使う)か。SPEC-31, SPEC-32。 */
function isActive(state: ItemState): boolean {
  switch (state.kind) {
    case 'sending':
    case 'retry-wait':
    case 'retry-held':
      return true; // B-124: 試行中・再送待ち・再送保留は枠を使う
    case 'queued':
    case 'done':
    case 'failed':
    case 'cancelled':
      return false; // B-124 否定側: 待機中と終端(通知中)は枠を使わない
    default:
      return assertNever(state, 'B-124: unknown item state');
  }
}

function isEventName(value: unknown): value is UploadQueueEventName {
  return value === 'progress' || value === 'done' || value === 'failed';
}

export function createUploadQueueWith(options: UploadQueueOptions, deps: QueueDeps): UploadQueue {
  const config = resolveOptions(options);
  const attemptConfig = { request: deps.request, timeoutMs: deps.timeoutMs, chunkSize: deps.chunkSize };
  const items = new Map<string, Item>();
  const listeners: ListenerTable = { progress: [], done: [], failed: [] };
  let idleWaiters: Array<() => void> = [];
  let paused = false;

  const activeCount = (): number => {
    let count = 0;
    for (const item of items.values()) {
      count += isActive(item.state) ? 1 : 0; // B-124
    }
    return count;
  };

  const emit = <K extends UploadQueueEventName>(event: K, payload: UploadQueueEventMap[K]): void => {
    // B-118 正常処理: 通知の途中で登録されたリスナーは、この通知では呼ばない(仮採用 Q2-06)
    const snapshot: Array<UploadQueueListener<K>> = [...(listeners[event] as Array<UploadQueueListener<K>>)];
    for (const listener of snapshot) {
      try {
        listener(payload); // B-85 状態維持: 返り値(Promise を含む)は待たない
      } catch (error) {
        deps.reportListenerError(error); // B-84 異常処理: 残りのリスナーも呼び、例外は後で投げ直す
      }
    }
  };

  const resolveIdleWaiters = (): void => {
    if (items.size !== 0) {
      // B-93 / B-94 / B-95 / B-96 状態維持: 待機中・送信中・再送待ち・再送保留・通知中のものがある
      return;
    }
    const waiters = idleWaiters;
    idleWaiters = [];
    for (const resolve of waiters) {
      resolve(); // B-92 正常処理: 待っている onIdle() をすべて解決する
    }
  };

  /** 終端の通知の後: 枠が空いたので次を始め、idle なら onIdle() を解決する(SPEC-34)。 */
  const afterTerminal = (): void => {
    pump();
    resolveIdleWaiters(); // B-99 正常処理: 最後の通知のリスナーが戻った後に判定する
  };

  const finishDone = (item: Item): void => {
    item.state = { kind: 'done' };
    emit('done', { id: item.id }); // B-63 正常処理: 成功時に 1 回
    items.delete(item.id);
    afterTerminal();
  };

  const finishFailed = (item: Item, error: Error): void => {
    item.state = { kind: 'failed' };
    emit('failed', { id: item.id, error }); // B-58 異常処理: 諦めたときに 1 回。error は最後の試行のもの(B-90)
    items.delete(item.id);
    afterTerminal();
  };

  const handleFailure = (item: Item, error: Error, retryable: boolean): void => {
    if (!retryable) {
      finishFailed(item, error); // B-55 異常処理: 再送しても結果が変わらない失敗
      return;
    }
    if (item.resends >= config.retries) {
      // B-57 到達不能: 送り直す前に必ず上限を確かめている
      assert(item.resends === config.retries, 'B-57: resends exceeded retries');
      finishFailed(item, error); // B-56 異常処理: 上限に達した
      return;
    }
    // B-56 成り立つ側: 上限内 → 待ってから送り直す。待つ間も枠を持つ(B-60)
    item.resends += 1;
    const delayMs = deps.retryDelayMs(item.resends); // B-59 異常処理: 送り直す前に待つ(SPEC-30)
    const timer: NodeJS.Timeout = setTimeout(() => {
      onRetryTimer(item, timer);
    }, delayMs);
    item.state = { kind: 'retry-wait', timer };
  };

  const onRetryTimer = (item: Item, timer: NodeJS.Timeout): void => {
    const state = item.state;
    // B-62 到達不能: 取消は再送待ちのタイマーを止める(SPEC-33)ので、鳴った時点では同じ再送待ちのまま
    assert(state.kind === 'retry-wait' && state.timer === timer, 'B-62: retry timer fired for an item that is not waiting for it');
    if (paused) {
      item.state = { kind: 'retry-held' }; // B-61 状態維持: pause 中は resume まで送り直さない(SPEC-32)
      return;
    }
    startAttempt(item); // B-61 成り立つ側: 送り直す
  };

  const handleOutcome = (item: Item, outcome: AttemptOutcome): void => {
    switch (outcome.kind) {
      case 'success':
        finishDone(item); // B-54 成り立つ側
        return;
      case 'failure':
        handleFailure(item, outcome.error, outcome.retryable); // B-54 異常処理: 再送の判定へ
        return;
      default:
        assertNever(outcome, 'B-125: unknown attempt outcome'); // B-125 到達不能
    }
  };

  const isCurrentAttempt = (item: Item, attempt: AttemptHandle): boolean =>
    item.state.kind === 'sending' && item.state.attempt === attempt;

  const startAttempt = (item: Item): void => {
    // transport は呼び出しの中で同期的に hooks を呼ばない。hooks が走るのは下の代入の後。
    const attempt: AttemptHandle = sendOnce(item.url, item.data, attemptConfig, {
      onProgress: (sent, total) => {
        // B-115 到達不能: transport は打ち切った試行・結果の決まった試行の後で hooks を呼ばない(B-64)
        assert(isCurrentAttempt(item, attempt), 'B-115: progress from a stale attempt');
        emit('progress', { id: item.id, sent, total }); // B-88 正常処理
      },
      onSettled: (outcome) => {
        assert(isCurrentAttempt(item, attempt), 'B-115: outcome from a stale attempt'); // B-115 到達不能
        handleOutcome(item, outcome);
      },
    });
    item.state = { kind: 'sending', attempt };
  };

  /** 待ち行列の中から次に始めるファイルを選ぶ(追加順、SPEC-27)。 */
  const findNextStartable = (): Item | undefined => {
    const busyNames = new Set<string>();
    for (const item of items.values()) {
      if (isActive(item.state)) {
        busyNames.add(item.name); // B-124: 枠を使っている name
      }
      // B-124 否定側: 待機中・通知中の終端の name は「送信中」に数えない
    }
    for (const item of items.values()) {
      if (item.state.kind !== 'queued') {
        continue; // B-109 状態維持: 送信中・再送待ち・再送保留・通知中の終端は候補でない
      }
      if (busyNames.has(item.name)) {
        continue; // B-39 状態維持: 同じ name が送信中 → 前の同名が終わるまで始めない(SPEC-27)
      }
      return item;
    }
    return undefined; // B-37 状態維持: 待ち行列が空、または全部が同名待ち
  };

  /** 開始の契機: add / resume の次のマイクロタスク、終端の通知の後(SPEC-34)。 */
  const pump = (): void => {
    if (paused) {
      return; // B-34 状態維持: pause 中は新しい送信を始めない(SPEC-21)
    }
    // B-36 到達不能: 上限に達したら始めない(B-35)ので、上限を超えることはない
    assert(activeCount() <= config.concurrency, 'B-36: active uploads exceed concurrency');
    for (const item of items.values()) {
      if (item.state.kind === 'retry-held') {
        startAttempt(item); // B-110 異常処理: 保留していた送り直しを始める(枠は持ったまま、SPEC-32)
      }
      // B-110 否定側: 待機中・送信中・再送待ち・通知中の終端 → ここでは何もしない
    }
    while (activeCount() < config.concurrency) {
      const next = findNextStartable();
      if (next === undefined) {
        return; // B-38 状態維持: 始められるものがない(B-37 / B-39)
      }
      startAttempt(next);
    }
    // B-35 状態維持: 送信中の数 = concurrency → これ以上始めない(SPEC-17)
  };

  const add = (file: UploadFile): string => {
    const resolved = resolveFile(config.base, file); // B-21〜B-27, B-108
    const id = deps.createId(); // SPEC-40
    assert(!items.has(id), 'B-32: duplicate id'); // B-32 到達不能
    items.set(id, { id, name: resolved.name, data: resolved.data, url: resolved.url, state: { kind: 'queued' }, resends: 0 });
    // B-33 正常処理: add の中では始めない。次のマイクロタスクで始める(pause 中なら B-34 で止まる: B-30)
    queueMicrotask(pump);
    return id;
  };

  const cancel = (id: string): void => {
    if (typeof id !== 'string') {
      throw new TypeError('cancel: id must be a string'); // B-66 異常処理
    }
    const item = items.get(id);
    if (item === undefined) {
      return; // B-67 状態維持: 未知の id / 別の待ち行列の id / 通知を終えた終端(B-71)
    }
    const state = item.state;
    switch (state.kind) {
      case 'queued':
        break; // B-68 正常処理: 待ち行列から除く(下で取消にする。pump は取消を候補にしない)
      case 'sending':
        state.attempt.abort(); // B-69 / B-74 正常処理: 要求を中断する。中断は再送しない
        break;
      case 'retry-wait':
        clearTimeout(state.timer); // B-70 正常処理: 待ちをやめ、再送しない
        break;
      case 'retry-held':
        break; // B-119 正常処理: 保留中の再送をやめる
      case 'done':
      case 'failed':
        return; // B-71 状態維持: 終端の通知中(リスナーの中からの取消)
      case 'cancelled':
        return; // B-72 状態維持: 二重の取消
      default:
        assertNever(state, 'B-122: unknown item state'); // B-122 到達不能
    }
    item.state = { kind: 'cancelled' };
    // B-117 正常処理: 通知と次の開始は cancel の中で行わず、次のマイクロタスクで行う(仮採用 Q2-05)
    queueMicrotask(() => {
      emit('failed', { id, error: createAbortError() }); // B-73 正常処理: 取消は failed(AbortError)で 1 回
      items.delete(id);
      afterTerminal();
    });
  };

  const pause = (): void => {
    if (paused) {
      return; // B-77 状態維持: すでに pause 中
    }
    paused = true; // B-78 正常処理: 送信中のものは中断しない(A-05)
  };

  const resume = (): void => {
    if (!paused) {
      return; // B-79 状態維持: pause 中でない
    }
    paused = false;
    // B-80 / B-81: resume の中では始めない。次のマイクロタスクで始める(その前に pause されたら B-34 で止まる)
    queueMicrotask(pump);
  };

  const on = <K extends UploadQueueEventName>(event: K, listener: UploadQueueListener<K>): void => {
    if (!isEventName(event)) {
      throw new TypeError(`on: unknown event ${String(event)}; expected 'progress', 'done' or 'failed'`); // B-82 異常処理
    }
    if (typeof listener !== 'function') {
      throw new TypeError('on: listener must be a function'); // B-83 異常処理
    }
    (listeners[event] as Array<UploadQueueListener<K>>).push(listener); // B-86 正常処理: 二重登録も積む
  };

  const onIdle = (): Promise<void> => {
    if (items.size === 0) {
      return Promise.resolve(); // B-91 正常処理: すでに idle
    }
    // B-93〜B-97 状態維持: idle になるまで待つ。上限は置かない(SPEC-38)。reject しない(B-98)
    return new Promise<void>((resolve) => {
      idleWaiters.push(resolve);
    });
  };

  // SPEC-41: これ以外の操作は持たない(B-102)
  return Object.freeze({ add, cancel, pause, resume, on, onIdle });
}
