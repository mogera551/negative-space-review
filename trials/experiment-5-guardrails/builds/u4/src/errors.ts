// failed の error(SPEC-36)。

/** HTTP の状態コードによる失敗(SPEC-36, 仮採用 Q2-08)。 */
export interface HttpError extends Error {
  name: 'HttpError';
  status: number;
}

export function createHttpError(status: number): HttpError {
  const error = new Error(`Upload failed with HTTP status ${status}`) as HttpError;
  error.name = 'HttpError';
  error.status = status;
  return error;
}

/** 試行のタイムアウト(SPEC-29)。 */
export function createTimeoutError(timeoutMs: number): Error {
  const error = new Error(`Upload made no progress and got no response for ${timeoutMs} ms`);
  error.name = 'TimeoutError';
  return error;
}

/** 取消(SPEC-33)。 */
export function createAbortError(): Error {
  const error = new Error('Upload was cancelled');
  error.name = 'AbortError';
  return error;
}

/** 試行の開始時に data が切り離されていた(SPEC-26, 仮採用 Q2-07)。 */
export function createDetachedError(): TypeError {
  return new TypeError('Upload data was detached (its ArrayBuffer was transferred) before it could be sent');
}

/** Error でない値が投げられたときに Error に包む(B-116, 仮採用 Q2-04)。 */
export function toError(thrown: unknown): Error {
  if (thrown instanceof Error) {
    return thrown; // B-116 正常処理: Error はそのまま使う
  }
  // B-116 正常処理(否定側): string / number / null / undefined / Error でない object などは包む
  return new Error('A non-Error value was thrown while starting the request', { cause: thrown });
}
