import http from 'node:http';
import https from 'node:https';
import { UploadCancelledError, UploadHttpError, UploadTimeoutError } from './errors.js';
/** 本文を書き込む単位(バイト)。progress はこの単位ごとに出る。 */
export const CHUNK_SIZE = 64 * 1024;
/** node:http / node:https で `PUT url` を送り、本文に data を載せる。 */
export const httpPut = (url, data, { signal, onProgress, timeoutMs }) => {
    if (signal.aborted)
        return Promise.reject(new UploadCancelledError());
    return new Promise((resolve, reject) => {
        let settled = false;
        const finish = (error) => {
            if (settled)
                return;
            settled = true;
            signal.removeEventListener('abort', onAbort);
            if (error) {
                reject(error);
            }
            else {
                resolve();
            }
        };
        const request = (url.protocol === 'https:' ? https : http).request(url, {
            method: 'PUT',
            headers: {
                'content-type': 'application/octet-stream',
                'content-length': String(data.byteLength),
            },
        });
        const onAbort = () => {
            const error = new UploadCancelledError();
            finish(error);
            request.destroy(error);
        };
        signal.addEventListener('abort', onAbort, { once: true });
        // 決着後に出るエラー(中断後の EPIPE など)は無視する。リスナーは外さない(未処理 'error' で落ちないように)。
        request.on('error', (error) => finish(error));
        request.setTimeout(timeoutMs, () => {
            const error = new UploadTimeoutError(timeoutMs);
            finish(error);
            request.destroy(error);
        });
        request.on('response', (response) => {
            const status = response.statusCode ?? 0;
            response.on('error', (error) => finish(error));
            if (status >= 200 && status < 300) {
                // 応答本文を読み切ってから成功とする(接続を再利用できるように)。
                response.on('end', () => finish());
                response.resume();
            }
            else {
                response.resume();
                finish(new UploadHttpError(status, response.statusMessage));
            }
        });
        let offset = 0;
        const writeNext = () => {
            while (offset < data.byteLength) {
                if (settled)
                    return;
                const end = Math.min(offset + CHUNK_SIZE, data.byteLength);
                const chunk = data.subarray(offset, end);
                offset = end;
                const ok = request.write(chunk, (error) => {
                    if (!error && !settled)
                        onProgress(end);
                });
                if (!ok) {
                    request.once('drain', writeNext);
                    return;
                }
            }
            if (!settled)
                request.end();
        };
        writeNext();
    });
};
//# sourceMappingURL=transport.js.map