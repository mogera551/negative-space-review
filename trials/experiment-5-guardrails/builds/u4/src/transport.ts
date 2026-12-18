// 1 回の試行(PUT 要求 1 回)。SPEC-16, SPEC-28, SPEC-29, SPEC-35, SPEC-39。
//
// 約束(queue.ts はこれに依っている):
// - onProgress / onSettled を、sendOnce の呼び出しの中で同期的に呼ばない。
// - onSettled はちょうど 1 回呼ぶ。ただし abort() の後は、onProgress も onSettled も呼ばない。
// - onSettled の後は onProgress を呼ばない。

import http from 'node:http';
import https from 'node:https';
import { assert, assertNever } from './assert.js';
import { createDetachedError, createHttpError, createTimeoutError, toError } from './errors.js';
import { classifyStatus } from './policy.js';
import { isDetached } from './validate.js';

export type AttemptOutcome =
  | { readonly kind: 'success' }
  | { readonly kind: 'failure'; readonly error: Error; readonly retryable: boolean };

export type RequestFn = (url: URL, options: http.RequestOptions) => http.ClientRequest;

export interface AttemptConfig {
  readonly request: RequestFn;
  readonly timeoutMs: number;
  readonly chunkSize: number;
}

export interface AttemptHooks {
  onProgress(sent: number, total: number): void;
  onSettled(outcome: AttemptOutcome): void;
}

export interface AttemptHandle {
  /** 試行を打ち切る。以後、hooks は呼ばれない。 */
  abort(): void;
}

/** SPEC-39: http: は node:http、https: は node:https で送る。 */
export function defaultRequest(url: URL, options: http.RequestOptions): http.ClientRequest {
  if (url.protocol === 'http:') {
    return http.request(url, options); // B-111 正常処理
  }
  // B-111 到達不能: 生成時に http: / https: 以外を拒否している(B-04)
  assert(url.protocol === 'https:', `B-111: unexpected protocol ${url.protocol}`);
  return https.request(url, options); // B-111 正常処理
}

export function sendOnce(url: URL, data: Uint8Array, config: AttemptConfig, hooks: AttemptHooks): AttemptHandle {
  if (isDetached(data)) {
    // B-107 異常処理: data が切り離されている。再送しない(仮採用 Q2-07)
    return failLater(createDetachedError(), hooks);
  }
  let request: http.ClientRequest;
  try {
    request = config.request(url, {
      method: 'PUT',
      headers: {
        'content-type': 'application/octet-stream',
        'content-length': String(data.byteLength),
      },
    });
  } catch (thrown) {
    // B-41 異常処理: 送出時の同期的な例外。再送しない(SPEC-28)
    return failLater(toError(thrown), hooks);
  }
  return runRequest(request, data, config, hooks);
}

/** 再送しない失敗を、次のマイクロタスクで知らせる(同期的に呼ばない約束のため)。 */
function failLater(error: Error, hooks: AttemptHooks): AttemptHandle {
  let aborted = false;
  queueMicrotask(() => {
    if (aborted) {
      return; // B-64 状態維持: 打ち切った試行の結果は捨てる
    }
    hooks.onSettled({ kind: 'failure', error, retryable: false });
  });
  return {
    abort() {
      aborted = true;
    },
  };
}

function runRequest(request: http.ClientRequest, data: Uint8Array, config: AttemptConfig, hooks: AttemptHooks): AttemptHandle {
  const total = data.byteLength;
  let settled = false;
  let bodyFinished = false;
  let offset = 0;
  let sent = 0;
  let timer: NodeJS.Timeout | undefined;

  const settle = (outcome: AttemptOutcome, closeRequest: boolean): void => {
    if (settled) {
      return; // B-64 状態維持: 結果の決まった試行から後で届いたもの(誤り・応答)は捨てる
    }
    settled = true;
    clearTimeout(timer);
    if (closeRequest) {
      // B-113: 本文を書き終える前に応答が届いた / 誤り / タイムアウト → 要求を閉じる
      request.destroy();
    }
    // B-113 否定側: 本文を書き終えた後に応答が届いた → 接続を再利用できるよう閉じない
    hooks.onSettled(outcome);
  };

  const armTimer = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      // B-120 到達不能: 結果が決まった時点でタイマーを止めている
      assert(!settled, 'B-120: attempt timer fired after the attempt was settled');
      // B-44 / B-45 異常処理: 書き込みも応答も進まない。再送の対象(SPEC-29)
      settle({ kind: 'failure', error: createTimeoutError(config.timeoutMs), retryable: true }, true);
    }, config.timeoutMs);
  };

  const writeNext = (): void => {
    if (settled) {
      return; // B-113 / B-74 状態維持: 結果が決まった・打ち切った試行では残りの本文を送らない
    }
    if (offset >= total) {
      // B-123 正常処理: 書く残りがない → 本文を閉じる
      bodyFinished = true;
      request.end(() => {
        if (settled) {
          return; // B-64 状態維持
        }
        if (total === 0) {
          hooks.onProgress(0, 0); // B-89 正常処理: 0 バイトは本文を書き終えた時点で 1 回出す(SPEC-35)
        }
        // B-89 否定側: 1 バイト以上 → 最後の塊の書き込みで sent === total を出し済み
      });
      return;
    }
    // B-123 否定側: 書く残りがある → 次の塊を書く
    const chunk = data.subarray(offset, offset + config.chunkSize);
    offset += chunk.byteLength;
    request.write(chunk, (error) => {
      if (error !== null && error !== undefined) {
        return; // B-114 状態維持: 失敗は request の 'error' で 1 回だけ扱う
      }
      if (settled) {
        return; // B-64 状態維持
      }
      sent += chunk.byteLength;
      armTimer(); // B-44 成り立つ側: 書き込みが進んだので数え直す
      hooks.onProgress(sent, total); // B-88 正常処理
      writeNext();
    });
  };

  request.on('error', (error) => {
    // B-42 / B-43 / B-46 異常処理: 名前解決・接続・TLS の失敗、送信中・応答前の切断。再送の対象
    settle({ kind: 'failure', error, retryable: true }, true);
  });

  request.on('response', (response) => {
    response.on('error', () => {
      // B-52 正常処理: 結果は状態コードで決まっている。読み捨て中の誤りは捨てる
    });
    response.resume(); // SPEC-39: 応答本文は読み捨てる
    const status = response.statusCode;
    // B-112 到達不能: Node のクライアント側の応答は必ず状態コードを持つ
    assert(status !== undefined, 'B-112: client response without status code');
    const verdict = classifyStatus(status);
    switch (verdict) {
      case 'success':
        settle({ kind: 'success' }, !bodyFinished); // B-47 成り立つ側 / B-113
        return;
      case 'retry':
        settle({ kind: 'failure', error: createHttpError(status), retryable: true }, !bodyFinished); // B-48 / B-50 / B-113
        return;
      case 'fail':
        settle({ kind: 'failure', error: createHttpError(status), retryable: false }, !bodyFinished); // B-47 / B-49 / B-51 / B-53 / B-113
        return;
      default:
        assertNever(verdict, 'B-121: unknown status verdict'); // B-121 到達不能
    }
  });

  armTimer();
  writeNext();

  return {
    abort() {
      if (settled) {
        return; // B-64 状態維持: すでに結果が決まっている
      }
      settled = true;
      clearTimeout(timer);
      request.destroy(); // B-69 / B-74: 中断した試行は onSettled を呼ばない(再送されない)
    },
  };
}
