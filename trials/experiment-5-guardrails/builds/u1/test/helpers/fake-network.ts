/**
 * テスト用の偽の fetch。要求ごとに、応答・ネットワークエラー・本文の送信・EOF・読み取りエラーを
 * テストから手で起こせる。実際の fetch と同じく、signal の中止で
 * 「応答前なら AbortError で reject」「応答後なら本文のストリームをエラーにする」。
 */
import { vi } from 'vitest';

export type RequestPhase = 'pending' | 'streaming' | 'finished' | 'aborted';

const NULL_BODY_STATUSES = new Set([204, 205, 304]);
const encoder = new TextEncoder();

export class FakeRequest {
  readonly url: string;
  readonly headers: Headers;
  readonly signal: AbortSignal;
  readonly init: RequestInit;
  #phase: RequestPhase = 'pending';
  #resolve: (r: Response) => void;
  #reject: (e: unknown) => void;
  #controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  bodyCancelled = false;

  constructor(url: string, init: RequestInit, resolve: (r: Response) => void, reject: (e: unknown) => void) {
    this.url = url;
    this.init = init;
    this.headers = new Headers(init.headers);
    const signal = init.signal;
    if (!(signal instanceof AbortSignal)) {
      throw new Error('fake fetch: the client must always pass an AbortSignal');
    }
    this.signal = signal;
    this.#resolve = resolve;
    this.#reject = reject;
    if (signal.aborted) {
      this.#onAbort();
    } else {
      signal.addEventListener('abort', () => this.#onAbort(), { once: true });
    }
  }

  get phase(): RequestPhase {
    return this.#phase;
  }

  #onAbort(): void {
    const abortError = new DOMException('This operation was aborted', 'AbortError');
    if (this.#phase === 'pending') {
      this.#phase = 'aborted';
      this.#reject(abortError);
    } else if (this.#phase === 'streaming') {
      this.#phase = 'aborted';
      this.#controller?.error(abortError);
    }
  }

  #expect(phase: RequestPhase, op: string): void {
    if (this.#phase !== phase) {
      throw new Error(`fake fetch: cannot ${op} in phase ${this.#phase}`);
    }
  }

  respond(status = 200, contentType: string | null = 'text/event-stream'): void {
    this.#expect('pending', 'respond');
    const headers = new Headers();
    if (contentType !== null) headers.set('content-type', contentType);
    let body: ReadableStream<Uint8Array> | null = null;
    if (!NULL_BODY_STATUSES.has(status)) {
      body = new ReadableStream<Uint8Array>({
        start: (c) => {
          this.#controller = c;
        },
        cancel: () => {
          this.bodyCancelled = true;
          if (this.#phase === 'streaming') this.#phase = 'finished';
        },
      });
    }
    this.#phase = body === null ? 'finished' : 'streaming';
    this.#resolve(new Response(body, { status, headers }));
  }

  networkError(error: unknown = new TypeError('fetch failed')): void {
    this.#expect('pending', 'fail');
    this.#phase = 'finished';
    this.#reject(error);
  }

  send(chunk: string | Uint8Array): void {
    this.#expect('streaming', 'send');
    this.#controller?.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk);
  }

  end(): void {
    this.#expect('streaming', 'end');
    this.#phase = 'finished';
    this.#controller?.close();
  }

  bodyError(error: unknown = new TypeError('terminated')): void {
    this.#expect('streaming', 'error the body');
    this.#phase = 'finished';
    this.#controller?.error(error);
  }
}

export class FakeNetwork {
  readonly requests: FakeRequest[] = [];
  maxActive = 0;

  readonly fetch = (input: string | URL | Request, init?: RequestInit): Promise<Response> =>
    new Promise<Response>((resolve, reject) => {
      const url = input instanceof Request ? input.url : String(input);
      const req = new FakeRequest(url, init ?? {}, resolve, reject);
      this.requests.push(req);
      this.maxActive = Math.max(this.maxActive, this.active);
    });

  /** 進行中(応答待ちか本文の送信中)の要求の数。 */
  get active(): number {
    return this.requests.filter((r) => r.phase === 'pending' || r.phase === 'streaming').length;
  }

  get last(): FakeRequest {
    const req = this.requests.at(-1);
    if (req === undefined) throw new Error('fake fetch: no request yet');
    return req;
  }
}

/** 偽の fetch と偽のタイマーを入れる。戻り値の関数で元に戻す。 */
export function installFakes(): { net: FakeNetwork; restore: () => void } {
  const net = new FakeNetwork();
  vi.stubGlobal('fetch', net.fetch);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  return {
    net,
    restore: () => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    },
  };
}

/** Promise とストリームの処理が落ち着くまで待つ(setImmediate は偽にしていない)。 */
export async function settle(rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await new Promise<void>((r) => setImmediate(r));
  }
}
