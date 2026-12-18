/** サーバーが 2xx 以外の状態コードを返したときのエラー。 */
export class UploadHttpError extends Error {
  override readonly name = 'UploadHttpError';
  readonly status: number;

  constructor(status: number, statusMessage?: string) {
    super(`Upload failed with HTTP ${status}${statusMessage ? ` ${statusMessage}` : ''}`);
    this.status = status;
  }
}

/** 一定時間ソケットに動きがなかったときのエラー。 */
export class UploadTimeoutError extends Error {
  override readonly name = 'UploadTimeoutError';

  constructor(timeoutMs: number) {
    super(`Upload timed out after ${timeoutMs} ms of inactivity`);
  }
}

/** cancel() で取り消されたときのエラー。name は慣例どおり 'AbortError'。 */
export class UploadCancelledError extends Error {
  override readonly name = 'AbortError';

  constructor() {
    super('Upload was cancelled');
  }
}

/**
 * 送り直す価値のある失敗かどうか。
 * - 取り消し: 送り直さない
 * - HTTP 408 / 425 / 429 / 5xx: 送り直す(一時的な失敗)
 * - その他の HTTP 状態(4xx, 3xx など): 送り直さない(何度送っても同じ結果になるため)
 * - タイムアウト、接続エラーなどの通信エラー: 送り直す
 */
export function isRetryable(error: unknown): boolean {
  if (error instanceof UploadCancelledError) return false;
  if (error instanceof UploadHttpError) {
    const s = error.status;
    return s === 408 || s === 425 || s === 429 || (s >= 500 && s <= 599);
  }
  return true;
}
