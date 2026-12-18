import { type Transport } from './transport.ts';
import type { UploadQueue, UploadQueueOptions } from './types.ts';
/** 送り直しの前の待ち時間を測る時計。テストでは差し替える。 */
export interface Timers {
    setTimeout(callback: () => void, ms: number): unknown;
    clearTimeout(handle: unknown): void;
}
/** 公開しない差し込み口。テストと既定の組み立てだけが使う。 */
export interface QueueInternals {
    readonly transport: Transport;
    readonly timers: Timers;
    /** n 回目の送り直しの前に待つ時間(SPEC-33)。 */
    readonly retryDelayMs: (resend: number) => number;
    readonly newId: () => string;
    /** リスナーが投げた例外を知らせる(SPEC-50)。 */
    readonly reportListenerError: (error: unknown) => void;
}
export declare const RETRY_BASE_MS = 250;
export declare const RETRY_CAP_MS = 10000;
/** n 回目の送り直しの前の待ち時間: 250 ms × 2^(n−1)、上限 10 秒(SPEC-33)。 */
export declare function retryDelayMs(resend: number): number;
export declare function defaultInternals(): QueueInternals;
export declare function createUploadQueue(options: UploadQueueOptions): UploadQueue;
export declare function createQueueWith(options: UploadQueueOptions, internals: QueueInternals): UploadQueue;
