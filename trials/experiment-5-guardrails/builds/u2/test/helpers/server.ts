import http from 'node:http';
import type { AddressInfo } from 'node:net';

/** テスト用サーバーが受けた 1 つの要求。 */
export class ServerRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: http.IncomingHttpHeaders;
  readonly rawHeaderNames: string[];
  readonly req: http.IncomingMessage;
  readonly res: http.ServerResponse;
  readonly chunks: Buffer[] = [];
  bodyComplete = false;
  responded = false;
  /** 応答を終える前に接続が切れた。 */
  closedEarly = false;
  closed = false;
  readonly #onChange: () => void;

  constructor(req: http.IncomingMessage, res: http.ServerResponse, onChange: () => void) {
    this.method = req.method ?? '';
    this.url = req.url ?? '';
    this.headers = req.headers;
    this.rawHeaderNames = req.rawHeaders.filter((_, i) => i % 2 === 0).map((name) => name.toLowerCase());
    this.req = req;
    this.res = res;
    this.#onChange = onChange;
    req.on('data', (chunk: Buffer) => {
      this.chunks.push(chunk);
    });
    req.on('end', () => {
      this.bodyComplete = true;
      this.#onChange();
    });
    req.on('error', () => {});
    res.on('close', () => {
      this.closed = true;
      if (!res.writableFinished) {
        this.closedEarly = true;
      }
      this.#onChange();
    });
  }

  get body(): Buffer {
    return Buffer.concat(this.chunks);
  }

  /** まだ応答も切断もしていない。 */
  get open(): boolean {
    return !this.responded && !this.closed;
  }

  respond(status = 200): void {
    if (!this.open) {
      return;
    }
    this.responded = true;
    this.res.statusCode = status;
    this.res.end('ok');
    this.#onChange();
  }

  /** 本文を読み終えてから応答する。 */
  respondAfterBody(status = 200): void {
    if (this.bodyComplete) {
      this.respond(status);
    } else {
      this.req.once('end', () => {
        this.respond(status);
      });
    }
  }

  destroy(): void {
    if (!this.open) {
      return;
    }
    this.responded = true;
    this.req.socket.destroy();
    this.#onChange();
  }
}

export class TestServer {
  readonly requests: ServerRequest[] = [];
  maxOpen = 0;
  /** 要求が届いたときの振る舞い。既定は本文を読み終えてから 200。 */
  onRequest: (request: ServerRequest) => void = (request) => {
    request.respondAfterBody(200);
  };
  readonly #server: http.Server;
  #waiters: Array<() => void> = [];

  private constructor(server: http.Server) {
    this.#server = server;
  }

  static async start(): Promise<TestServer> {
    let instance: TestServer | undefined;
    const server = http.createServer((req, res) => {
      const self = instance;
      if (self === undefined) {
        throw new Error('server not ready');
      }
      const request = new ServerRequest(req, res, () => {
        self.#notify();
      });
      self.requests.push(request);
      self.maxOpen = Math.max(self.maxOpen, self.openCount);
      self.#notify();
      self.onRequest(request);
    });
    instance = new TestServer(server);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    return instance;
  }

  get endpoint(): string {
    const address = this.#server.address() as AddressInfo;
    return `http://127.0.0.1:${String(address.port)}/up`;
  }

  get openCount(): number {
    return this.requests.filter((request) => request.open).length;
  }

  arrivals(path: string): number {
    return this.requests.filter((request) => request.url === path).length;
  }

  /** 条件が成り立つまで待つ。上限を過ぎたら失敗。 */
  async waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (!predicate()) {
      const left = deadline - Date.now();
      if (left <= 0) {
        throw new Error('waitFor timed out');
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, Math.min(left, 20));
        this.#waiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  /** 記録が quietMs 変わらなくなるまで待つ(上限 2 秒)。 */
  async quiet(quietMs = 50, timeoutMs = 2000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const before = this.#snapshot();
      await new Promise<void>((resolve) => setTimeout(resolve, quietMs));
      if (this.#snapshot() === before) {
        return;
      }
      if (Date.now() > deadline) {
        throw new Error('server did not quiet down');
      }
    }
  }

  async close(): Promise<void> {
    this.#server.closeAllConnections();
    await new Promise<void>((resolve) => {
      this.#server.close(() => {
        resolve();
      });
    });
  }

  #snapshot(): string {
    return this.requests
      .map((request) => `${request.url}:${String(request.chunks.length)}:${String(request.responded)}:${String(request.closed)}`)
      .join('|');
  }

  #notify(): void {
    const waiters = this.#waiters;
    this.#waiters = [];
    for (const waiter of waiters) {
      waiter();
    }
  }
}
