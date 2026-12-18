import { EventStreamParser } from './parser.js';

/** Anything accepted by `new Headers(...)`: a Headers object, a record, or an array of pairs. */
export type EventStreamHeaders = ConstructorParameters<typeof Headers>[0];

/** Connection state, mirroring `EventSource.readyState`. */
export type ReadyState = 'connecting' | 'open' | 'closed';

/** Payload of the `message` event. */
export interface EventStreamMessage {
  /** Event type (`event:` field). `"message"` when the server did not send one. */
  event: string;
  /** Event data (`data:` lines joined with `"\n"`). */
  data: string;
  /** Last event ID at the time of dispatch. Omitted when it is empty. */
  id?: string;
}

export interface EventStreamOptions {
  /** Extra request headers. `Last-Event-ID` given here is used as the initial last event ID. */
  headers?: EventStreamHeaders;
  /** Initial reconnection delay in milliseconds. Default: 3000. Overridden by the server's `retry:` field. */
  retryMs?: number;
  /** Aborting this signal is equivalent to calling `close()`. */
  signal?: AbortSignal;
}

/** Why an `error` event was emitted. */
export type EventStreamErrorCode =
  /** `fetch()` failed or reading the body failed (DNS, refused, reset, ...). */
  | 'network'
  /** The server ended the response body. */
  | 'disconnected'
  /** The response had a status other than 200. */
  | 'http_status'
  /** The response Content-Type was not `text/event-stream`. */
  | 'content_type';

export class EventStreamError extends Error {
  override readonly name = 'EventStreamError';
  readonly code: EventStreamErrorCode;
  /** HTTP status, for `http_status` / `content_type` errors. */
  readonly status: number | undefined;
  /** `true` if the client will reconnect after this error, `false` if it has closed. */
  readonly willReconnect: boolean;

  constructor(
    code: EventStreamErrorCode,
    message: string,
    init: { status?: number; willReconnect: boolean; cause?: unknown },
  ) {
    super(message, init.cause === undefined ? undefined : { cause: init.cause });
    this.code = code;
    this.status = init.status;
    this.willReconnect = init.willReconnect;
  }
}

export interface EventStreamEventMap {
  open: () => void;
  message: (ev: EventStreamMessage) => void;
  error: (err: EventStreamError) => void;
  close: () => void;
}

export type EventStreamEventName = keyof EventStreamEventMap;

export interface EventStream {
  /** Register a listener. Returns the stream for chaining. */
  on<K extends EventStreamEventName>(name: K, listener: EventStreamEventMap[K]): this;
  /** Remove a listener previously registered with `on`. */
  off<K extends EventStreamEventName>(name: K, listener: EventStreamEventMap[K]): this;
  /** Close the connection permanently. Idempotent. */
  close(): void;
  /** Current connection state. */
  readonly readyState: ReadyState;
  /** Last event ID received (sent as `Last-Event-ID` on reconnect). Empty string if none. */
  readonly lastEventId: string;
  /** The resolved URL being connected to. */
  readonly url: string;
}

export const DEFAULT_RETRY_MS = 3000;

/** HTTP statuses that are treated as temporary: the client reconnects. */
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

type AnyListener = (...args: never[]) => void;

/** Re-throw a listener exception without disturbing the stream (like EventTarget does). */
function reportListenerError(err: unknown): void {
  queueMicrotask(() => {
    throw err;
  });
}

function isEventStreamContentType(value: string | null): boolean {
  if (value === null) return false;
  const essence = value.split(';', 1)[0]!.trim().toLowerCase();
  return essence === 'text/event-stream';
}

class EventStreamImpl implements EventStream {
  readonly url: string;
  #readyState: ReadyState = 'connecting';
  #retryMs: number;
  #lastEventId: string;
  readonly #baseHeaders: Headers;
  readonly #signal: AbortSignal | undefined;
  readonly #listeners: { [K in EventStreamEventName]: Set<AnyListener> } = {
    open: new Set(),
    message: new Set(),
    error: new Set(),
    close: new Set(),
  };

  /** Aborts the in-flight request of the current connection attempt. */
  #controller: AbortController | undefined;
  #retryTimer: ReturnType<typeof setTimeout> | undefined;
  readonly #onAbort = (): void => this.close();

  constructor(url: string, options: EventStreamOptions) {
    this.url = url;
    this.#retryMs = options.retryMs ?? DEFAULT_RETRY_MS;
    this.#signal = options.signal;

    const headers = new Headers(options.headers);
    this.#lastEventId = headers.get('last-event-id') ?? '';
    headers.delete('last-event-id');
    if (!headers.has('accept')) headers.set('accept', 'text/event-stream');
    if (!headers.has('cache-control')) headers.set('cache-control', 'no-store');
    this.#baseHeaders = headers;

    if (this.#signal !== undefined && !this.#signal.aborted) {
      this.#signal.addEventListener('abort', this.#onAbort, { once: true });
    }

    // Start on a microtask so that listeners registered right after
    // createEventStream() observe every event (including an immediate close).
    queueMicrotask(() => {
      if (this.#readyState === 'closed') return;
      if (this.#signal?.aborted) {
        this.close();
        return;
      }
      void this.#connect();
    });
  }

  get readyState(): ReadyState {
    return this.#readyState;
  }

  get lastEventId(): string {
    return this.#lastEventId;
  }

  on<K extends EventStreamEventName>(name: K, listener: EventStreamEventMap[K]): this {
    const set = this.#listeners[name];
    if (set === undefined) throw new TypeError(`Unknown event name: ${String(name)}`);
    if (typeof listener !== 'function') throw new TypeError('listener must be a function');
    set.add(listener as AnyListener);
    return this;
  }

  off<K extends EventStreamEventName>(name: K, listener: EventStreamEventMap[K]): this {
    this.#listeners[name]?.delete(listener as AnyListener);
    return this;
  }

  close(): void {
    if (this.#readyState === 'closed') return;
    this.#shutdown();
    this.#emit('close');
  }

  /** Move to `closed` and release every resource, without emitting anything. */
  #shutdown(): void {
    this.#readyState = 'closed';
    if (this.#retryTimer !== undefined) {
      clearTimeout(this.#retryTimer);
      this.#retryTimer = undefined;
    }
    this.#controller?.abort();
    this.#controller = undefined;
    this.#signal?.removeEventListener('abort', this.#onAbort);
  }

  #emit<K extends EventStreamEventName>(name: K, ...args: Parameters<EventStreamEventMap[K]>): void {
    // Snapshot so that listeners added/removed during dispatch do not affect this round.
    for (const listener of [...this.#listeners[name]]) {
      try {
        (listener as (...a: unknown[]) => void)(...args);
      } catch (err) {
        reportListenerError(err);
      }
    }
  }

  #buildHeaders(): Headers {
    const headers = new Headers(this.#baseHeaders);
    if (this.#lastEventId !== '') headers.set('last-event-id', this.#lastEventId);
    return headers;
  }

  async #connect(): Promise<void> {
    const controller = new AbortController();
    this.#controller = controller;
    const isCurrent = (): boolean => this.#controller === controller && this.#readyState !== 'closed';

    let response: Response;
    try {
      response = await fetch(this.url, {
        method: 'GET',
        headers: this.#buildHeaders(),
        redirect: 'follow',
        signal: controller.signal,
      });
    } catch (cause) {
      if (!isCurrent()) return;
      this.#reconnect(new EventStreamError('network', `Failed to connect to ${this.url}`, { willReconnect: true, cause }));
      return;
    }

    if (!isCurrent()) {
      await response.body?.cancel().catch(() => {});
      return;
    }

    if (response.status !== 200) {
      await response.body?.cancel().catch(() => {});
      if (!isCurrent()) return;
      const message = `Unexpected HTTP status ${response.status} from ${this.url}`;
      if (RETRYABLE_STATUS.has(response.status)) {
        this.#reconnect(
          new EventStreamError('http_status', message, { status: response.status, willReconnect: true }),
        );
      } else {
        this.#fail(new EventStreamError('http_status', message, { status: response.status, willReconnect: false }));
      }
      return;
    }

    const contentType = response.headers.get('content-type');
    if (!isEventStreamContentType(contentType) || response.body === null) {
      await response.body?.cancel().catch(() => {});
      if (!isCurrent()) return;
      this.#fail(
        new EventStreamError(
          'content_type',
          `Expected Content-Type text/event-stream but got ${contentType ?? '(none)'} from ${this.url}`,
          { status: response.status, willReconnect: false },
        ),
      );
      return;
    }

    this.#readyState = 'open';
    this.#emit('open');
    if (!isCurrent()) {
      await response.body.cancel().catch(() => {});
      return;
    }

    const parser = new EventStreamParser(
      {
        onEvent: (ev) => {
          if (isCurrent()) this.#emit('message', ev);
        },
        onRetry: (ms) => {
          this.#retryMs = ms;
        },
        onLastEventId: (id) => {
          this.#lastEventId = id;
        },
      },
      this.#lastEventId,
    );

    const reader = response.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (!isCurrent()) return;
        if (done) break;
        parser.push(value);
        if (!isCurrent()) return;
      }
    } catch (cause) {
      if (!isCurrent()) return;
      parser.end();
      this.#reconnect(
        new EventStreamError('network', `Connection to ${this.url} was interrupted`, { willReconnect: true, cause }),
      );
      return;
    } finally {
      if (!isCurrent()) reader.cancel().catch(() => {});
      reader.releaseLock();
    }

    parser.end();
    this.#reconnect(
      new EventStreamError('disconnected', `Server closed the connection to ${this.url}`, { willReconnect: true }),
    );
  }

  /** Emit a non-fatal error and schedule a reconnection attempt. */
  #reconnect(err: EventStreamError): void {
    this.#controller = undefined;
    this.#readyState = 'connecting';
    this.#emit('error', err);
    // A listener may have called close().
    if (this.#readyState !== 'connecting') return;
    this.#retryTimer = setTimeout(() => {
      this.#retryTimer = undefined;
      if (this.#readyState !== 'connecting') return;
      void this.#connect();
    }, this.#retryMs);
  }

  /** Emit a fatal error and close. */
  #fail(err: EventStreamError): void {
    this.#shutdown();
    this.#emit('error', err);
    this.#emit('close');
  }
}

/**
 * Open a Server-Sent Events stream.
 *
 * @throws {TypeError} if `url` is not an absolute http(s) URL or `retryMs` is not a non-negative finite number.
 */
export function createEventStream(url: string | URL, options: EventStreamOptions = {}): EventStream {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (cause) {
    throw new TypeError(`Invalid URL: ${String(url)}`, { cause });
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new TypeError(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  if (options.retryMs !== undefined) {
    if (typeof options.retryMs !== 'number' || !Number.isFinite(options.retryMs) || options.retryMs < 0) {
      throw new TypeError('retryMs must be a non-negative finite number');
    }
  }
  if (options.signal !== undefined && !(options.signal instanceof AbortSignal)) {
    throw new TypeError('signal must be an AbortSignal');
  }
  return new EventStreamImpl(parsed.href, options);
}
