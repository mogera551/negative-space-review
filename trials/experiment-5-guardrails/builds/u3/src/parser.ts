/**
 * Incremental parser for the `text/event-stream` format.
 *
 * Follows the WHATWG HTML "Server-sent events" interpretation rules:
 * https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation
 *
 * The parser is transport-agnostic: feed it raw bytes with {@link EventStreamParser.push}
 * and it calls back for every dispatched event and every valid `retry` field.
 */

/** An event dispatched by the parser. */
export interface ParsedEvent {
  /** Event type. `"message"` when the stream did not specify one. */
  event: string;
  /** Event data. Multiple `data` lines are joined with `"\n"`. */
  data: string;
  /** Last event ID at dispatch time. `undefined` when it is the empty string. */
  id?: string;
}

export interface ParserCallbacks {
  /** Called for every complete event that has data. */
  onEvent(event: ParsedEvent): void;
  /** Called when a `retry` field with a valid (all ASCII digits) value is seen. */
  onRetry?(ms: number): void;
  /** Called whenever the last event ID changes as a result of a dispatch step. */
  onLastEventId?(id: string): void;
}

const LF = 0x0a;
const CR = 0x0d;

export class EventStreamParser {
  readonly #callbacks: ParserCallbacks;
  readonly #decoder = new TextDecoder('utf-8', { ignoreBOM: false, fatal: false });

  /** Characters of the current, not yet terminated, line. */
  #line = '';
  /** True when the previous chunk ended with CR, so a leading LF must be skipped. */
  #skipLeadingLf = false;

  #data = '';
  #hasData = false;
  #eventType = '';
  #lastEventIdBuffer: string;
  #lastEventId: string;

  /**
   * @param callbacks receivers for events / retry values.
   * @param initialLastEventId last event ID carried over from a previous connection.
   */
  constructor(callbacks: ParserCallbacks, initialLastEventId = '') {
    this.#callbacks = callbacks;
    this.#lastEventIdBuffer = initialLastEventId;
    this.#lastEventId = initialLastEventId;
  }

  /** Current last event ID string (updated on each dispatch step). */
  get lastEventId(): string {
    return this.#lastEventId;
  }

  /** Feed raw bytes from the stream. */
  push(chunk: Uint8Array): void {
    // TextDecoder in stream mode keeps incomplete multi-byte sequences
    // for the next call and strips a leading UTF-8 BOM once.
    const text = this.#decoder.decode(chunk, { stream: true });
    if (text.length > 0) this.#pushText(text);
  }

  /**
   * Signal end of stream. Any incomplete event (one not terminated by a blank
   * line) is discarded, as required by the specification.
   */
  end(): void {
    const rest = this.#decoder.decode();
    if (rest.length > 0) this.#pushText(rest);
    this.#line = '';
    this.#skipLeadingLf = false;
    this.#data = '';
    this.#hasData = false;
    this.#eventType = '';
  }

  #pushText(text: string): void {
    let start = 0;
    const len = text.length;

    if (this.#skipLeadingLf) {
      this.#skipLeadingLf = false;
      if (text.charCodeAt(0) === LF) start = 1;
    }

    let i = start;
    while (i < len) {
      const c = text.charCodeAt(i);
      if (c === LF || c === CR) {
        const line = this.#line + text.slice(start, i);
        this.#line = '';
        if (c === CR) {
          if (i + 1 < len) {
            if (text.charCodeAt(i + 1) === LF) i++;
          } else {
            // CR at the very end of the chunk: the LF of a CRLF pair may
            // arrive in the next chunk.
            this.#skipLeadingLf = true;
          }
        }
        i++;
        start = i;
        this.#processLine(line);
      } else {
        i++;
      }
    }

    if (start < len) this.#line += text.slice(start);
  }

  #processLine(line: string): void {
    if (line === '') {
      this.#dispatch();
      return;
    }
    if (line.charCodeAt(0) === 0x3a /* ':' */) {
      return; // comment
    }

    const colon = line.indexOf(':');
    let field: string;
    let value: string;
    if (colon === -1) {
      field = line;
      value = '';
    } else {
      field = line.slice(0, colon);
      value = line.slice(colon + 1);
      if (value.charCodeAt(0) === 0x20 /* ' ' */) value = value.slice(1);
    }

    switch (field) {
      case 'event':
        this.#eventType = value;
        break;
      case 'data':
        if (this.#hasData) this.#data += '\n';
        this.#data += value;
        this.#hasData = true;
        break;
      case 'id':
        if (!value.includes('\u0000')) this.#lastEventIdBuffer = value;
        break;
      case 'retry':
        if (/^[0-9]+$/.test(value)) {
          const ms = Number(value);
          if (Number.isSafeInteger(ms)) this.#callbacks.onRetry?.(ms);
        }
        break;
      default:
        // unknown field: ignored
        break;
    }
  }

  #dispatch(): void {
    if (this.#lastEventId !== this.#lastEventIdBuffer) {
      this.#lastEventId = this.#lastEventIdBuffer;
      this.#callbacks.onLastEventId?.(this.#lastEventId);
    }

    if (!this.#hasData) {
      this.#eventType = '';
      return;
    }

    const event: ParsedEvent = {
      event: this.#eventType === '' ? 'message' : this.#eventType,
      data: this.#data,
    };
    if (this.#lastEventId !== '') event.id = this.#lastEventId;

    this.#data = '';
    this.#hasData = false;
    this.#eventType = '';

    this.#callbacks.onEvent(event);
  }
}
