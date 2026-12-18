/** 試行の時間切れ(SPEC-32)。 */
export class TimeoutError extends Error {
    name = 'TimeoutError';
}
/** 取消による中断(SPEC-40)。利用者には届かない。 */
export class AbortError extends Error {
    name = 'AbortError';
}
/** 2xx 以外の状態コードによる失敗(SPEC-30, SPEC-38)。 */
export class HttpStatusError extends Error {
    name = 'HttpStatusError';
    constructor(url, status, statusText) {
        const text = statusText === '' ? '' : ` ${statusText}`;
        super(`PUT ${url.href} failed: HTTP ${String(status)}${text}`, { cause: { status } });
    }
}
/** 失敗として受け取った値を Error にそろえる。 */
export function toError(value) {
    if (value instanceof Error) {
        return value; // B-32 異常処理: 通信の失敗はその Error のまま(SPEC-38)
    }
    else {
        // B-32e 異常処理: Error でない値で失敗した(SPEC-70)。Error に包み、元の値を cause に入れる
        return new Error(`upload attempt failed: ${String(value)}`, { cause: value });
    }
}
//# sourceMappingURL=errors.js.map