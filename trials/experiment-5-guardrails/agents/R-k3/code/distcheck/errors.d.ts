/** サーバーが 2xx 以外の状態コードを返したときのエラー。 */
export declare class UploadHttpError extends Error {
    readonly name = "UploadHttpError";
    readonly status: number;
    constructor(status: number, statusMessage?: string);
}
/** 一定時間ソケットに動きがなかったときのエラー。 */
export declare class UploadTimeoutError extends Error {
    readonly name = "UploadTimeoutError";
    constructor(timeoutMs: number);
}
/** cancel() で取り消されたときのエラー。name は慣例どおり 'AbortError'。 */
export declare class UploadCancelledError extends Error {
    readonly name = "AbortError";
    constructor();
}
/**
 * 送り直す価値のある失敗かどうか。
 * - 取り消し: 送り直さない
 * - HTTP 408 / 425 / 429 / 5xx: 送り直す(一時的な失敗)
 * - その他の HTTP 状態(4xx, 3xx など): 送り直さない(何度送っても同じ結果になるため)
 * - タイムアウト、接続エラーなどの通信エラー: 送り直す
 */
export declare function isRetryable(error: unknown): boolean;
