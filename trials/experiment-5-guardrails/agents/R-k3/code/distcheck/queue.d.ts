import { type Transport } from './transport.js';
export interface UploadQueueOptions {
    /** 送信先の基点 URL(http: または https:)。各ファイルは `PUT {endpoint}/{name}` で送る。 */
    endpoint: string;
    /** 同時に送る最大本数。1 以上の整数。既定 2。 */
    concurrency?: number;
    /** 失敗したときに送り直す最大回数。0 以上の整数。既定 3(最大 4 回送る)。 */
    retries?: number;
}
export interface UploadFile {
    /** ファイル名。URL の最後の 1 区切りになる(encodeURIComponent で符号化)。 */
    name: string;
    /** 本文。add() 後、送信が終わるまで中身を書き換えないこと(複製はしない)。 */
    data: Uint8Array;
}
export interface ProgressEvent {
    id: string;
    sent: number;
    total: number;
}
export interface DoneEvent {
    id: string;
}
export interface FailedEvent {
    id: string;
    error: Error;
}
export interface UploadQueueEvents {
    progress: ProgressEvent;
    done: DoneEvent;
    failed: FailedEvent;
}
export type UploadQueueEventName = keyof UploadQueueEvents;
export interface UploadQueue {
    /** ファイルを待ち行列の末尾に加え、その id を返す。 */
    add(file: UploadFile): string;
    /** 待ち・送信中・再送待ちのファイルを取り消す。取り消したら true、該当なし(終了済み含む)なら false。 */
    cancel(id: string): boolean;
    /** 新しい送信(再送を含む)を始めないようにする。送信中のものはそのまま続く。 */
    pause(): void;
    /** pause() を解除し、送信を再開する。 */
    resume(): void;
    on<E extends UploadQueueEventName>(event: E, listener: (e: UploadQueueEvents[E]) => void): UploadQueue;
    off<E extends UploadQueueEventName>(event: E, listener: (e: UploadQueueEvents[E]) => void): UploadQueue;
    /** 待ち・送信中・再送待ちのファイルが 1 つもなくなったら解決する。 */
    onIdle(): Promise<void>;
}
/** 実装の差し替え口(テスト用。公開 API には含めない)。 */
export interface QueueInternals {
    transport: Transport;
    /** attempt 回目(1 始まり)の送信が失敗した後、次の送信までの待ち時間(ms)。 */
    retryDelay: (attempt: number) => number;
    /** 無通信タイムアウト(ms)。 */
    timeoutMs: number;
}
export declare const DEFAULT_CONCURRENCY = 2;
export declare const DEFAULT_RETRIES = 3;
export declare const DEFAULT_TIMEOUT_MS = 30000;
/** 100ms, 200ms, 400ms, ... 上限 5 秒。 */
export declare function defaultRetryDelay(attempt: number): number;
export declare function createUploadQueue(options: UploadQueueOptions): UploadQueue;
export declare function createUploadQueueWith(options: UploadQueueOptions, overrides: Partial<QueueInternals>): UploadQueue;
/** `{endpoint}/{name}`。endpoint の末尾の / は 1 つにまとめ、クエリは残し、# 以降は捨てる。 */
export declare function buildUrl(endpoint: URL, name: string): URL;
