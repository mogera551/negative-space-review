import http from 'node:http';
import https from 'node:https';
import { assert, unreachable } from './assert.ts';
import { AbortError, TimeoutError } from './errors.ts';

/** 1 回の PUT に渡すもの。 */
export interface TransportRequest {
  readonly url: URL;
  readonly body: Uint8Array;
  readonly headers: Readonly<Record<string, string>>;
  readonly signal: AbortSignal;
  /** 送り出したバイト数の累計。Promise が決着した後は呼ばない。 */
  readonly onProgress: (sent: number) => void;
}

export interface TransportResponse {
  readonly status: number;
  readonly statusText: string;
}

/**
 * 1 回の PUT を送る。
 * 応答の状態行を受け取ったら解決する。通信の失敗・時間切れ・中断では reject する。
 */
export type Transport = (request: TransportRequest) => Promise<TransportResponse>;

export const DEFAULT_IDLE_TIMEOUT_MS = 30_000;
export const DEFAULT_CHUNK_SIZE = 64 * 1024;

export interface HttpTransportOptions {
  /** 送り出しも受け取りも進まない時間の上限(SPEC-32)。 */
  readonly idleTimeoutMs: number;
  /** progress を出す区切り(SPEC-39)。 */
  readonly chunkSize: number;
}

/** node:http / node:https で PUT を送る。 */
export function createHttpTransport(options: HttpTransportOptions): Transport {
  const { idleTimeoutMs, chunkSize } = options;
  // B-97 到達不能: 既定の組み立ても試験も正の値を渡す
  assert(idleTimeoutMs > 0 && chunkSize > 0, 'B-97: transport options must be positive');

  return (request) =>
    new Promise<TransportResponse>((resolve, reject) => {
      const { url, body, headers, signal, onProgress } = request;
      // B-96 到達不能: 待ち行列は新しい AbortController で試行を始める(SPEC-72)
      assert(!signal.aborted, 'B-96: 中断済みの signal で試行を始めた');

      let settled = false;
      let timer: NodeJS.Timeout | undefined;

      const settle = (action: () => void): void => {
        if (settled) {
          return; // B-95 状態維持: 決着の後の出来事は捨てる(SPEC-68)
        } else {
          settled = true;
          clearTimeout(timer);
          signal.removeEventListener('abort', onAbort);
          action();
        }
      };
      const armTimer = (): void => {
        clearTimeout(timer);
        timer = setTimeout(onTimeout, idleTimeoutMs);
      };
      const onTimeout = (): void => {
        // B-35 / B-36 異常処理: 送り出しも受け取りも idleTimeoutMs 進まない(SPEC-32)
        settle(() => {
          reject(new TimeoutError(`PUT ${url.href} timed out after ${String(idleTimeoutMs)} ms of inactivity`));
        });
        outgoing.destroy();
      };
      const onAbort = (): void => {
        // B-32b: 取消による中断(SPEC-40)。結果は待ち行列が捨てる
        settle(() => {
          reject(new AbortError(`PUT ${url.href} was aborted`));
        });
        outgoing.destroy();
      };

      const transport = url.protocol === 'https:' ? https : url.protocol === 'http:' ? http : undefined;
      if (transport === undefined) {
        // B-03b 到達不能: http: と https: 以外は生成時に TypeError にしてある(SPEC-35)
        unreachable(`B-03b: http: でも https: でもない URL: ${url.href}`);
      }
      const outgoing = transport.request(url, { method: 'PUT', headers, agent: false });
      signal.addEventListener('abort', onAbort);
      armTimer();

      outgoing.on('error', (error) => {
        // B-32 異常処理: 接続の拒否・名前解決の失敗・切断・TLS の失敗・応答の形の誤り(SPEC-22b)
        settle(() => {
          reject(error);
        });
      });
      outgoing.on('response', (incoming) => {
        // B-34: 状態行で成否を決める。本文は読み捨て、読み取りの失敗は無視する(SPEC-31)
        incoming.on('error', () => {
          // B-34 状態維持: 決着済み
        });
        incoming.resume();
        settle(() => {
          resolve({ status: incoming.statusCode ?? 0, statusText: incoming.statusMessage ?? '' });
        });
        // B-95b 異常処理: 本文が来ないまま止まる接続は idleTimeoutMs で切る(SPEC-68)
        outgoing.setTimeout(idleTimeoutMs, () => {
          outgoing.destroy();
        });
      });

      let queued = 0;
      const writeMore = (): void => {
        while (queued < body.byteLength) {
          const end = Math.min(queued + chunkSize, body.byteLength);
          const chunk = body.subarray(queued, end);
          queued = end;
          const more = outgoing.write(chunk, (error) => {
            if (error === null || error === undefined) {
              if (settled) {
                // B-95 状態維持: 決着の後の進みは知らせない(Transport の約束)
              } else {
                armTimer();
                onProgress(end);
              }
            } else {
              // B-32 異常処理: 書き込みの失敗は 'error' で扱う
            }
          });
          if (more) {
            // 状態維持: 続けて書く
          } else {
            outgoing.once('drain', writeMore);
            return;
          }
        }
        outgoing.end();
      };
      writeMore();
    });
}
