import type { TransportResponse } from './transport.ts';
/** 1 回の試行の結果をどう扱うか(SPEC-30)。 */
export type Outcome = {
    readonly kind: 'success';
} | {
    readonly kind: 'retryable';
    readonly error: Error;
} | {
    readonly kind: 'fatal';
    readonly error: Error;
};
export type AttemptResult = {
    readonly ok: true;
    readonly response: TransportResponse;
} | {
    readonly ok: false;
    readonly error: unknown;
};
/** 試行の結果を分類する。取消による中断は、呼ぶ側が先に取り除いておく(B-37)。 */
export declare function classifyResult(result: AttemptResult, url: URL): Outcome;
/** 状態コードを分類する(SPEC-30)。 */
export declare function classifyStatus(status: number, statusText: string, url: URL): Outcome;
