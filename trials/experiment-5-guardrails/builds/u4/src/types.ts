// 公開の型(SPEC-07〜SPEC-15)。

/** createUploadQueue の引数(SPEC-07)。 */
export interface UploadQueueOptions {
  /** 送信先。各ファイルは PUT {endpoint}/{name} で送る(SPEC-16, SPEC-25)。 */
  endpoint: string;
  /** 同時に送る本数の上限。既定 2(SPEC-17, SPEC-18)。 */
  concurrency?: number;
  /** 送り直す回数の上限。既定 3。0 なら送り直さない(SPEC-19, SPEC-20, SPEC-24)。 */
  retries?: number;
}

/** add の引数(SPEC-08)。data は送信が終わるまで書き換えないこと(SPEC-26)。 */
export interface UploadFile {
  name: string;
  data: Uint8Array;
}

/** 'progress' の引数(SPEC-12, SPEC-35)。単位はバイト。 */
export interface UploadProgressEvent {
  id: string;
  sent: number;
  total: number;
}

/** 'done' の引数(SPEC-13)。 */
export interface UploadDoneEvent {
  id: string;
}

/** 'failed' の引数(SPEC-14, SPEC-36)。 */
export interface UploadFailedEvent {
  id: string;
  error: Error;
}

export interface UploadQueueEventMap {
  progress: UploadProgressEvent;
  done: UploadDoneEvent;
  failed: UploadFailedEvent;
}

export type UploadQueueEventName = keyof UploadQueueEventMap;

export type UploadQueueListener<K extends UploadQueueEventName> = (event: UploadQueueEventMap[K]) => void;

/** createUploadQueue が返す待ち行列(SPEC-08〜SPEC-15, SPEC-41)。 */
export interface UploadQueue {
  add(file: UploadFile): string;
  cancel(id: string): void;
  pause(): void;
  resume(): void;
  on<K extends UploadQueueEventName>(event: K, listener: UploadQueueListener<K>): void;
  onIdle(): Promise<void>;
}
