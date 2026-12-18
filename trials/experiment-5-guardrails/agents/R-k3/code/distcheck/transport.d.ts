/** 本文を書き込む単位(バイト)。progress はこの単位ごとに出る。 */
export declare const CHUNK_SIZE: number;
export interface PutOptions {
    /** 中断用。abort されると UploadCancelledError で reject する。 */
    signal: AbortSignal;
    /** 本文を OS に渡し終えたバイト数(累計)を知らせる。 */
    onProgress: (sent: number) => void;
    /** ソケットが無通信のままこの時間(ms)たつと UploadTimeoutError で失敗する。 */
    timeoutMs: number;
}
/** 1 回分の送信。成功(2xx)で resolve、それ以外は reject。 */
export type Transport = (url: URL, data: Uint8Array, options: PutOptions) => Promise<void>;
/** node:http / node:https で `PUT url` を送り、本文に data を載せる。 */
export declare const httpPut: Transport;
