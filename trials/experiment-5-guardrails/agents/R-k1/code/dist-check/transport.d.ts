/** 1 回の PUT に渡すもの。 */
export interface TransportRequest {
    readonly url: URL;
    readonly body: Uint8Array;
    readonly headers: Readonly<Record<string, string>>;
    readonly signal: AbortSignal;
    /** 送り出したバイト数の累計。Promise が決着した後は呼ばない。 */
    readonly onProgress: (sent: number) => void;
}
export interface TransportResponse {
    readonly status: number;
    readonly statusText: string;
}
/**
 * 1 回の PUT を送る。
 * 応答の状態行を受け取ったら解決する。通信の失敗・時間切れ・中断では reject する。
 */
export type Transport = (request: TransportRequest) => Promise<TransportResponse>;
export declare const DEFAULT_IDLE_TIMEOUT_MS = 30000;
export declare const DEFAULT_CHUNK_SIZE: number;
export interface HttpTransportOptions {
    /** 送り出しも受け取りも進まない時間の上限(SPEC-32)。 */
    readonly idleTimeoutMs: number;
    /** progress を出す区切り(SPEC-39)。 */
    readonly chunkSize: number;
}
/** node:http / node:https で PUT を送る。 */
export declare function createHttpTransport(options: HttpTransportOptions): Transport;
