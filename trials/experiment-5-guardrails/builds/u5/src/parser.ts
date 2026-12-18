import { assert } from './assert.js';

/** setTimeout に渡せる最大の値(SPEC-32、SPEC-18) */
export const MAX_TIMER_MS = 2_147_483_647;

/** SPEC-55: 配信する 1 つのイベント */
export interface ParsedEvent {
  readonly type: string;
  readonly data: string;
}

/** 解析器が結果を渡す先(ストリーム本体) */
export interface ParserSink {
  /**
   * 空行ごとに呼ぶ(SPEC-55)。
   * lastEventId は配信の時点の last event ID。一度も id を受け取っていなければ null。
   * event は data バッファが空なら null(配信しない)。
   */
  dispatch(lastEventId: string | null, event: ParsedEvent | null): void;
  /** retry フィールドを解釈した時点で呼ぶ(SPEC-54、SPEC-32) */
  retry(ms: number): void;
  /** false を返したら、残りの行を解釈しない(SPEC-45) */
  isActive(): boolean;
}

const LF = 0x0a;
const CR = 0x0d;
const COLON = 0x3a;
const SPACE = 0x20;
const LINE_END = /[\r\n]/g;
const ASCII_DIGITS = /^[0-9]+$/;

/**
 * text/event-stream の解析器(SPEC-50〜SPEC-58)。接続ごとに 1 つ作る(SPEC-57)。
 */
export class EventStreamParser {
  readonly #sink: ParserSink;
  /**
   * SPEC-50: fatal: false で不正なバイト列を U+FFFD にする。
   * SPEC-51: ignoreBOM: false で、ストリームの先頭の BOM を 1 つだけ取り除く。
   */
  readonly #decoder = new TextDecoder('utf-8', { fatal: false, ignoreBOM: false });
  #line = '';
  #pendingCR = false;
  #data = '';
  #eventType = '';
  #idBuffer: string | null;
  #ended = false;

  /** SPEC-57: last event ID バッファは、新しい接続の始めに last event ID の値に戻す */
  constructor(sink: ParserSink, lastEventId: string | null) {
    this.#sink = sink;
    this.#idBuffer = lastEventId;
  }

  push(chunk: Uint8Array): void {
    assert(!this.#ended, 'B-34 到達不能: 本文の終わりの後にチャンクは来ない');
    if (chunk.length === 0) {
      // B-27 状態維持: 長さ 0 のチャンクは何も生まない(SPEC-50)
      return;
    }
    // B-28 正常処理: 不正なバイト列は U+FFFD(SPEC-50)
    // B-29 正常処理: 境目で分かれたマルチバイト文字は stream: true で次と合わせる(SPEC-50)
    // B-30a/B-30b 正常処理: 先頭の BOM を 1 つだけ取り除く(SPEC-51)
    this.#pushText(this.#decoder.decode(chunk, { stream: true }));
  }

  /**
   * 本文の終わり(SPEC-56)。
   * B-34a 行末のない行、B-34b 閉じられていないフィールド、B-34c 復号の途中のバイトを捨てる。
   */
  end(): void {
    this.#ended = true;
    this.#line = '';
    this.#pendingCR = false;
    this.#data = '';
    this.#eventType = '';
  }

  #pushText(text: string): void {
    let start = 0;
    if (text.length === 0) {
      // B-29 正常処理: 復号の途中のバイトだけで、文字がまだできていない
      return;
    }
    if (this.#pendingCR) {
      this.#pendingCR = false;
      if (text.charCodeAt(0) === LF) {
        // B-31b 正常処理: 前のチャンクの末尾の CR と合わせて 1 つの行末(SPEC-52)
        start = 1;
      }
      // B-31b 否定側(先頭が LF 以外): CR だけで行末だった。行は処理済み(SPEC-52)
    }
    while (start < text.length) {
      if (!this.#sink.isActive()) {
        // B-53 状態維持: リスナーが close() した。残りの行を解釈しない(SPEC-45)
        return;
      }
      LINE_END.lastIndex = start;
      const match = LINE_END.exec(text);
      if (match === null) {
        // B-31a 正常処理: 行の途中でチャンクが終わった。次とつなげる(SPEC-52)
        this.#line += text.slice(start);
        return;
      }
      const end = match.index;
      const line = this.#line + text.slice(start, end);
      this.#line = '';
      const terminator = text.charCodeAt(end);
      if (terminator === LF) {
        // B-32 正常処理: LF
        start = end + 1;
      } else if (terminator === CR) {
        if (end + 1 === text.length) {
          // B-31b 正常処理: CR でチャンクが終わった。次の先頭の LF を待つ(SPEC-52)
          this.#pendingCR = true;
          start = end + 1;
        } else if (text.charCodeAt(end + 1) === LF) {
          // B-32 正常処理: CRLF
          start = end + 2;
        } else {
          // B-32 正常処理: CR だけ
          start = end + 1;
        }
      } else {
        assert(false, 'B-32 到達不能: LINE_END は CR か LF にしか一致しない');
      }
      this.#processLine(line);
    }
  }

  /** SPEC-53 */
  #processLine(line: string): void {
    if (line.length === 0) {
      // B-35 正常処理: 空行で配信する(SPEC-53a)
      this.#dispatch();
      return;
    }
    if (line.charCodeAt(0) === COLON) {
      // B-36 状態維持: コメント(SPEC-53b)
      return;
    }
    const colon = line.indexOf(':');
    let name: string;
    let value: string;
    if (colon === -1) {
      // B-37 正常処理: 行全体が名前、値は空(SPEC-53d)
      name = line;
      value = '';
    } else {
      name = line.slice(0, colon);
      value = line.slice(colon + 1);
      if (value.charCodeAt(0) === SPACE) {
        // B-38b 正常処理: 先頭の U+0020 を 1 つだけ取り除く(SPEC-53c)
        value = value.slice(1);
      }
      // B-38a 正常処理: 先頭が U+0020 でない(タブ、ほかの文字、空の値)ならそのまま(SPEC-53c)
    }
    switch (name) {
      case 'event':
        // B-40a 正常処理: 空の値なら空にする。配信のとき "message"(SPEC-54)
        // B-40b 正常処理: 2 つ目以降は置き換える(SPEC-54)
        this.#eventType = value;
        return;
      case 'data':
        // B-41a 正常処理: 空の値なら LF だけを足す(SPEC-54)
        // B-41b 正常処理: 2 つ目以降は LF でつながる(SPEC-54)
        this.#data += value + '\n';
        return;
      case 'id':
        if (value.includes('\0')) {
          // B-42 状態維持: U+0000 を含む id は無視する(SPEC-54)
          return;
        }
        // B-43 正常処理: 空の値なら空にする(リセット)(SPEC-54)
        this.#idBuffer = value;
        return;
      case 'retry':
        this.#processRetry(value);
        return;
      default:
        // B-39 状態維持: 大文字小文字の違う名前、空白の付いた名前、未知の名前、空の名前は無視する(SPEC-54)
        return;
    }
  }

  /** SPEC-54 retry、SPEC-32 */
  #processRetry(value: string): void {
    if (!ASCII_DIGITS.test(value)) {
      // B-44a 状態維持: 数字以外(+、-、小数点、空白、全角数字、指数表記)を含む(SPEC-54)
      // B-44b 状態維持: 空の値(SPEC-54、Q-13)
      return;
    }
    const parsed = Number(value);
    assert(parsed >= 0, 'B-44a 到達不能: ASCII 数字だけの値は 0 以上');
    let ms: number;
    if (parsed > MAX_TIMER_MS) {
      // B-45 正常処理: 2147483647 にする(SPEC-32)。Number の精度を超える桁(Infinity を含む)もここ
      ms = MAX_TIMER_MS;
    } else {
      // B-45 否定側でない: 0〜2147483647 の整数(B-46: 0 もそのまま)
      ms = parsed;
    }
    // B-47 正常処理: 配信を待たずに反映する(SPEC-54)
    this.#sink.retry(ms);
  }

  /** SPEC-55 */
  #dispatch(): void {
    const lastEventId = this.#idBuffer;
    if (this.#data.length === 0) {
      // B-48 状態維持: data が空なら配信しない。last event ID は更新する(SPEC-55-1、SPEC-55-2)
      this.#eventType = '';
      this.#sink.dispatch(lastEventId, null);
      return;
    }
    assert(this.#data.endsWith('\n'), 'B-49 到達不能: data は必ず LF を付けて足す(SPEC-54)');
    const data = this.#data.slice(0, -1);
    let type: string;
    if (this.#eventType.length === 0) {
      // B-50 正常処理: event type が空なら "message"(SPEC-55-4)
      type = 'message';
    } else {
      // B-50 成り立つ側: event type の値
      type = this.#eventType;
    }
    this.#data = '';
    this.#eventType = '';
    this.#sink.dispatch(lastEventId, { type, data });
  }
}
