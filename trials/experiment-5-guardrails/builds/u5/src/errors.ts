/** SPEC-60: 'error' の種類 */
export type EventStreamErrorKind = 'network' | 'http' | 'content-type' | 'end';

export interface EventStreamErrorInit {
  readonly kind: EventStreamErrorKind;
  readonly willRetry: boolean;
  readonly status?: number;
  readonly cause?: unknown;
}

/** SPEC-13、SPEC-60、SPEC-61 */
export class EventStreamError extends Error {
  override readonly name = 'EventStreamError';
  readonly kind: EventStreamErrorKind;
  /** このあと再接続するなら true、閉じるなら false(SPEC-46) */
  readonly willRetry: boolean;
  /** kind が 'http' と 'content-type' のときだけ持つ(SPEC-60) */
  declare readonly status?: number;

  constructor(message: string, init: EventStreamErrorInit) {
    // SPEC-60: cause は network のときだけ渡される(B-14a、B-23a)。ほかの kind は cause を持たない
    super(message, 'cause' in init ? { cause: init.cause } : undefined);
    this.kind = init.kind;
    this.willRetry = init.willRetry;
    // SPEC-60: status は http と content-type のときだけ持つ(B-16a〜e、B-17a/b、B-85)。network と end は持たない
    if (init.status !== undefined) {
      Object.defineProperty(this, 'status', {
        value: init.status,
        enumerable: true,
        writable: false,
        configurable: false,
      });
    }
  }
}
