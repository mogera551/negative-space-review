import { randomUUID } from 'node:crypto';
import { UploadCancelledError, isRetryable } from './errors.js';
import { httpPut } from './transport.js';
export const DEFAULT_CONCURRENCY = 2;
export const DEFAULT_RETRIES = 3;
export const DEFAULT_TIMEOUT_MS = 30_000;
/** 100ms, 200ms, 400ms, ... 上限 5 秒。 */
export function defaultRetryDelay(attempt) {
    return Math.min(100 * 2 ** (attempt - 1), 5_000);
}
const DEFAULT_INTERNALS = {
    transport: httpPut,
    retryDelay: defaultRetryDelay,
    timeoutMs: DEFAULT_TIMEOUT_MS,
};
const EVENT_NAMES = ['progress', 'done', 'failed'];
export function createUploadQueue(options) {
    return createUploadQueueWith(options, {});
}
export function createUploadQueueWith(options, overrides) {
    const internals = { ...DEFAULT_INTERNALS, ...overrides };
    const { endpoint, concurrency, retries } = validateOptions(options);
    /** 終わっていない(待ち・送信中・再送待ち)ファイル。 */
    const items = new Map();
    /** 送信を待っている順。 */
    const pending = [];
    let active = 0;
    let paused = false;
    let pumpScheduled = false;
    let idleWaiters = [];
    const listeners = new Map(EVENT_NAMES.map((name) => [name, new Set()]));
    function emit(event, payload) {
        for (const listener of [...listeners.get(event)]) {
            try {
                listener(payload);
            }
            catch (error) {
                // リスナーの例外で待ち行列の状態を壊さない。例外は握りつぶさず、非同期に投げ直す。
                queueMicrotask(() => {
                    throw error;
                });
            }
        }
    }
    function checkIdle() {
        if (items.size > 0 || idleWaiters.length === 0)
            return;
        const waiters = idleWaiters;
        idleWaiters = [];
        for (const resolve of waiters)
            resolve();
    }
    /** 送信開始はマイクロタスクで行う(add() が id を返す前にイベントが出ないように)。 */
    function schedulePump() {
        if (pumpScheduled)
            return;
        pumpScheduled = true;
        queueMicrotask(() => {
            pumpScheduled = false;
            pump();
        });
    }
    function pump() {
        while (!paused && active < concurrency) {
            const item = pending.shift();
            if (!item)
                break;
            start(item);
        }
    }
    function start(item) {
        item.state = 'active';
        item.attempts += 1;
        active += 1;
        const controller = new AbortController();
        item.controller = controller;
        const total = item.data.byteLength;
        const isCurrent = () => items.get(item.id) === item && item.controller === controller;
        emit('progress', { id: item.id, sent: 0, total });
        // リスナーの中で cancel() されたら送らない。
        if (!isCurrent())
            return;
        let promise;
        try {
            promise = internals.transport(item.url, item.data, {
                signal: controller.signal,
                timeoutMs: internals.timeoutMs,
                onProgress: (sent) => {
                    if (isCurrent())
                        emit('progress', { id: item.id, sent, total });
                },
            });
        }
        catch (error) {
            promise = Promise.reject(error);
        }
        promise.then(() => {
            if (!isCurrent())
                return;
            active -= 1;
            delete item.controller;
            items.delete(item.id);
            emit('done', { id: item.id });
            pump();
            checkIdle();
        }, (reason) => {
            if (!isCurrent())
                return;
            active -= 1;
            delete item.controller;
            const error = toError(reason);
            if (item.attempts <= retries && isRetryable(error)) {
                item.state = 'waiting';
                item.timer = setTimeout(() => {
                    delete item.timer;
                    if (items.get(item.id) !== item)
                        return;
                    item.state = 'queued';
                    pending.unshift(item);
                    pump();
                }, internals.retryDelay(item.attempts));
            }
            else {
                items.delete(item.id);
                emit('failed', { id: item.id, error });
            }
            pump();
            checkIdle();
        });
    }
    const queue = {
        add(file) {
            const { name, data } = validateFile(file);
            const id = randomUUID();
            const item = { id, url: buildUrl(endpoint, name), data, state: 'queued', attempts: 0 };
            items.set(id, item);
            pending.push(item);
            schedulePump();
            return id;
        },
        cancel(id) {
            const item = items.get(id);
            if (!item)
                return false;
            items.delete(id);
            switch (item.state) {
                case 'queued': {
                    const index = pending.indexOf(item);
                    if (index !== -1)
                        pending.splice(index, 1);
                    break;
                }
                case 'active':
                    active -= 1;
                    item.controller?.abort();
                    delete item.controller;
                    break;
                case 'waiting':
                    clearTimeout(item.timer);
                    delete item.timer;
                    break;
            }
            emit('failed', { id, error: new UploadCancelledError() });
            schedulePump();
            checkIdle();
            return true;
        },
        pause() {
            paused = true;
        },
        resume() {
            if (!paused)
                return;
            paused = false;
            schedulePump();
        },
        on(event, listener) {
            eventSet(event).add(listener);
            return queue;
        },
        off(event, listener) {
            eventSet(event).delete(listener);
            return queue;
        },
        onIdle() {
            if (items.size === 0)
                return Promise.resolve();
            return new Promise((resolve) => idleWaiters.push(resolve));
        },
    };
    function eventSet(event) {
        const set = listeners.get(event);
        if (!set) {
            throw new TypeError(`Unknown event "${event}". Expected one of: ${EVENT_NAMES.join(', ')}`);
        }
        return set;
    }
    return queue;
}
function validateOptions(options) {
    if (typeof options !== 'object' || options === null) {
        throw new TypeError('options must be an object');
    }
    const { endpoint, concurrency = DEFAULT_CONCURRENCY, retries = DEFAULT_RETRIES } = options;
    if (typeof endpoint !== 'string') {
        throw new TypeError('options.endpoint must be a string');
    }
    let url;
    try {
        url = new URL(endpoint);
    }
    catch {
        throw new TypeError(`options.endpoint is not a valid URL: ${endpoint}`);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new TypeError(`options.endpoint must use http: or https: (got ${url.protocol})`);
    }
    if (!Number.isInteger(concurrency) || concurrency < 1) {
        throw new RangeError(`options.concurrency must be an integer >= 1 (got ${String(concurrency)})`);
    }
    if (!Number.isInteger(retries) || retries < 0) {
        throw new RangeError(`options.retries must be an integer >= 0 (got ${String(retries)})`);
    }
    return { endpoint: url, concurrency, retries };
}
function validateFile(file) {
    if (typeof file !== 'object' || file === null) {
        throw new TypeError('file must be an object');
    }
    const { name, data } = file;
    if (typeof name !== 'string' || name.length === 0) {
        throw new TypeError('file.name must be a non-empty string');
    }
    if (name === '.' || name === '..') {
        // URL の正規化で 1 つ上の階層を指してしまうため受け付けない。
        throw new TypeError(`file.name must not be "${name}"`);
    }
    if (!(data instanceof Uint8Array)) {
        throw new TypeError('file.data must be a Uint8Array');
    }
    return { name, data };
}
/** `{endpoint}/{name}`。endpoint の末尾の / は 1 つにまとめ、クエリは残し、# 以降は捨てる。 */
export function buildUrl(endpoint, name) {
    const url = new URL(endpoint);
    url.hash = '';
    url.pathname = `${url.pathname.replace(/\/+$/, '')}/${encodeURIComponent(name)}`;
    return url;
}
function toError(reason) {
    return reason instanceof Error ? reason : new Error(String(reason));
}
//# sourceMappingURL=queue.js.map