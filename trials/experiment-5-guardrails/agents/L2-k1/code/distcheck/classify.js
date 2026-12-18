import { unreachable } from "./assert.js";
import { HttpStatusError, toError } from "./errors.js";
/** 試行の結果を分類する。取消による中断は、呼ぶ側が先に取り除いておく(B-37)。 */
export function classifyResult(result, url) {
    if (result.ok) {
        return classifyStatus(result.response.status, result.response.statusText, url);
    }
    else {
        // B-32 異常処理: 通信の失敗・時間切れは送り直しの対象(SPEC-22b, SPEC-32)
        return { kind: 'retryable', error: toError(result.error) };
    }
}
/** 状態コードを分類する(SPEC-30)。 */
export function classifyStatus(status, statusText, url) {
    if (!Number.isInteger(status) || status < 100 || status > 999) {
        // B-33f 到達不能: HTTP の道具は 3 桁の状態コードだけを渡す(SPEC-71)
        return unreachable(`B-33f: 状態コードが 3 桁の整数でない: ${String(status)}`);
    }
    else if (status >= 600) {
        // B-33e 異常処理: 600〜999 は送り直さない失敗(SPEC-60)
        return { kind: 'fatal', error: new HttpStatusError(url, status, statusText) };
    }
    else if (status < 200) {
        // B-33d 到達不能: 1xx は最終の応答にならない(A-23)
        return unreachable(`B-33d: 1xx が最終の応答として届いた: ${String(status)}`);
    }
    else if (status < 300) {
        // B-33 正常処理: 2xx は成功
        return { kind: 'success' };
    }
    else if (status < 400) {
        // B-33 異常処理: 3xx はリダイレクトを追わず、送り直さない失敗(SPEC-31)
        return { kind: 'fatal', error: new HttpStatusError(url, status, statusText) };
    }
    else if (status < 500) {
        if (status === 408 || status === 425 || status === 429) {
            // B-33b 異常処理: 送り直す 4xx(SPEC-30)
            return { kind: 'retryable', error: new HttpStatusError(url, status, statusText) };
        }
        else {
            // B-33b 異常処理: 408・425・429 を除く 4xx は送り直さない失敗(SPEC-30)
            return { kind: 'fatal', error: new HttpStatusError(url, status, statusText) };
        }
    }
    else {
        // B-33c 異常処理: 5xx は送り直す(SPEC-30)
        return { kind: 'retryable', error: new HttpStatusError(url, status, statusText) };
    }
}
//# sourceMappingURL=classify.js.map