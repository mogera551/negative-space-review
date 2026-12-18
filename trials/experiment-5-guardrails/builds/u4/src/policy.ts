// 数値の既定値と、状態コード・再送間隔の決まり。

/** SPEC-18 */
export const DEFAULT_CONCURRENCY = 2;
/** SPEC-20 */
export const DEFAULT_RETRIES = 3;
/** SPEC-29: 無通信タイムアウト */
export const ATTEMPT_IDLE_TIMEOUT_MS = 30_000;
/** SPEC-35: 本文を書く塊の大きさ */
export const CHUNK_SIZE = 64 * 1024;
/** SPEC-30 */
export const RETRY_BASE_DELAY_MS = 500;
/** SPEC-30 */
export const RETRY_MAX_DELAY_MS = 10_000;

/** SPEC-30: n 回目(1 始まり)の送り直しの前に待つミリ秒。 */
export function retryDelayMs(resendNumber: number): number {
  return Math.min(RETRY_BASE_DELAY_MS * 2 ** (resendNumber - 1), RETRY_MAX_DELAY_MS);
}

export type StatusVerdict = 'success' | 'retry' | 'fail';

/** SPEC-28: 状態コードの扱い。 */
export function classifyStatus(status: number): StatusVerdict {
  if (status >= 200 && status <= 299) {
    return 'success'; // B-47 正常処理(成り立つ側): 2xx は成功
  }
  if (status === 408 || status === 429) {
    return 'retry'; // B-48 異常処理: 再送する
  }
  if (status >= 500 && status <= 599) {
    return 'retry'; // B-50 異常処理: 再送する
  }
  if (status >= 300 && status <= 399) {
    return 'fail'; // B-47 異常処理: 3xx はリダイレクトを追わず、再送しない
  }
  if (status >= 400 && status <= 499) {
    return 'fail'; // B-49, B-53 異常処理: 408・429 以外の 4xx(411, 415 を含む)は再送しない
  }
  // B-51 異常処理: 規格外(100 未満、最終応答として届いた 1xx、600 以上)は再送しない
  return 'fail';
}
