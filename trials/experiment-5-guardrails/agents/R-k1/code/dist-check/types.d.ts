/** createUploadQueue の options(SPEC-10〜SPEC-13)。 */
export interface UploadQueueOptions {
    /** 送り先の基点。http: か https: の絶対 URL(SPEC-11, SPEC-35)。 */
    endpoint: string;
    /** 同時に送る本数の上限。1 以上の整数。省略時は 2(SPEC-12)。 */
    concurrency?: number;
    /** 送り直す回数の上限。0 以上の整数。省略時は 3(SPEC-13)。 */
    retries?: number;
}
/** add に渡すファイル(SPEC-14)。 */
export interface UploadFile {
    name: string;
    data: Uint8Array;
}
export interface ProgressEvent {
    id: string;
    sent: number;
    total: number;
}
export interface DoneEvent {
    id: string;
}
export interface FailedEvent {
    id: string;
    error: Error;
}
export interface UploadQueueEventMap {
    progress: ProgressEvent;
    done: DoneEvent;
    failed: FailedEvent;
}
export type UploadQueueEventName = keyof UploadQueueEventMap;
export interface UploadQueue {
    add(file: UploadFile): string;
    cancel(id: string): void;
    pause(): void;
    resume(): void;
    on<E extends UploadQueueEventName>(event: E, listener: (event: UploadQueueEventMap[E]) => void): void;
    onIdle(): Promise<void>;
}
