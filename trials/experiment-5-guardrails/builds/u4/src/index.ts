// 入口(SPEC-04)。公開するのは createUploadQueue と型だけ(SPEC-06, SPEC-41)。

import { createUploadQueueWith, defaultDeps } from './queue.js';
import type { UploadQueue, UploadQueueOptions } from './types.js';

export type {
  UploadDoneEvent,
  UploadFailedEvent,
  UploadFile,
  UploadProgressEvent,
  UploadQueue,
  UploadQueueEventMap,
  UploadQueueEventName,
  UploadQueueListener,
  UploadQueueOptions,
} from './types.js';

export function createUploadQueue(options: UploadQueueOptions): UploadQueue {
  return createUploadQueueWith(options, defaultDeps);
}
