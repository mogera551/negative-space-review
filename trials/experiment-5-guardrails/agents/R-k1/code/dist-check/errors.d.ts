/** 試行の時間切れ(SPEC-32)。 */
export declare class TimeoutError extends Error {
    name: string;
}
/** 取消による中断(SPEC-40)。利用者には届かない。 */
export declare class AbortError extends Error {
    name: string;
}
/** 2xx 以外の状態コードによる失敗(SPEC-30, SPEC-38)。 */
export declare class HttpStatusError extends Error {
    name: string;
    constructor(url: URL, status: number, statusText: string);
}
/** 失敗として受け取った値を Error にそろえる。 */
export declare function toError(value: unknown): Error;
