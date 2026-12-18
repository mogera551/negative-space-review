/**
 * text/event-stream の解析器(SPEC §6)。接続 1 本につき 1 つ作る。
 *
 * ネットワークから切り離した内部モジュール(assumptions A-16)。公開 API ではない。
 * 解析の結果は「項目」の列として返し、配信の可否(状態の確認)は呼び出し側が行う(SPEC-54)。
 */
import { assert } from './assert.js';

/** setTimeout が扱える最大の遅延(SPEC-93)。 */
export const MAX_RETRY_MS = 2147483647;

export interface ParsedMessage {
  readonly event: string;
  readonly data: string;
}

export type ParserItem =
  /** SPEC-51: 空行による配信。message が null なら 'message' は配信しない(SPEC-51 の 2)。 */
  | { readonly kind: 'dispatch'; readonly lastEventId: string; readonly message: ParsedMessage | null }
  /** SPEC-32: retry フィールドの反映。解析した時点で返す。 */
  | { readonly kind: 'retry'; readonly ms: number };

const LF = 0x0a;
const CR = 0x0d;
const BOM = 0xfeff;
const ASCII_DIGITS_ONLY = /^[0-9]+$/;

export class EventStreamParser {
  // SPEC-40: BOM は自前で 1 つだけ取り除く(B-24)ため、復号器には ignoreBOM: true を渡す。
  readonly #decoder = new TextDecoder('utf-8', { ignoreBOM: true });
  #firstCharSeen = false;
  #partialLine = '';
  #previousWasCR = false;
  #dataBuffer = '';
  #eventTypeBuffer = '';
  #idBuffer: string;

  /** @param initialLastEventId SPEC-56: 前の接続までの「最後のイベント ID」を引き継ぐ。 */
  constructor(initialLastEventId: string) {
    this.#idBuffer = initialLastEventId;
  }

  /** バイト列のチャンクを解析する(SPEC-40, SPEC-41)。 */
  feed(chunk: Uint8Array): ParserItem[] {
    // B-23 [操作] fatal: false の decode は例外を投げない(SPEC-91)。不正なバイト列は U+FFFD になる(SPEC-40)。
    const text = this.#decoder.decode(chunk, { stream: true });
    return this.#feedText(text);
  }

  /**
   * ストリームの終わり(SPEC-52)。
   * B-27 状態維持: 終わっていない行は捨てる。
   * B-28 状態維持: 配信していないバッファは捨てる。「最後のイベント ID」も更新しない。
   * 解析器は接続ごとに作り直すため、ここでは何も返さない。
   */
  end(): void {
    this.#partialLine = '';
    this.#dataBuffer = '';
    this.#eventTypeBuffer = '';
  }

  #feedText(input: string): ParserItem[] {
    const items: ParserItem[] = [];
    const text = this.#stripLeadingBom(input);
    let lineStart = 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      const isLfOfCrLf = this.#previousWasCR && code === LF;
      this.#previousWasCR = code === CR;
      if (isLfOfCrLf) {
        // B-25 正常処理: CR の直後の LF は CRLF の一部(チャンクをまたいでもよい)として読み飛ばす(SPEC-41)。
        lineStart = i + 1;
        continue;
      }
      // B-25 否定側(直前が CR でない / 今の文字が LF でない)は、ここから通常の 1 文字として扱う。
      if (code === CR || code === LF) {
        // B-26 正常処理: 行の終わり(SPEC-41)。
        const line = this.#partialLine + text.slice(lineStart, i);
        this.#partialLine = '';
        lineStart = i + 1;
        this.#processLine(line, items);
      }
      // B-26 否定側(CR でも LF でもない文字)は、行の一部として下の slice で行バッファに入る。
    }
    this.#partialLine += text.slice(lineStart);
    return items;
  }

  /** B-24: その接続で最初に得た文字が BOM なら 1 つだけ取り除く(SPEC-40)。 */
  #stripLeadingBom(text: string): string {
    if (this.#firstCharSeen) {
      // B-24 正常処理: 2 文字目以降の BOM はそのまま残す。
      return text;
    }
    if (text.length === 0) {
      // B-24 状態維持: 多バイト文字の途中で 1 文字目がまだ確定していない。次のチャンクまで判定を待つ。
      return text;
    }
    this.#firstCharSeen = true;
    // B-24 成立側: 取り除く / 否定側(ほかの文字): 正常処理、そのまま使う。
    return text.charCodeAt(0) === BOM ? text.slice(1) : text;
  }

  #processLine(line: string, items: ParserItem[]): void {
    if (line.length === 0) {
      // B-30 正常処理: 空行で配信する(SPEC-42)。
      this.#dispatch(items);
      return;
    }
    // B-30 否定側(1 文字以上): 以下でフィールドまたはコメントとして扱う。
    const first = line[0];
    // B-31x 到達不能: B-30 で空行を取り除いているので line[0] は存在する。
    assert(first !== undefined, 'B-31x: non-empty line has a first character');
    if (first === ':') {
      // B-31 正常処理: コメント行は無視する(SPEC-43)。
      return;
    }
    // B-31 否定側(':' 以外で始まる): フィールドとして処理する(SPEC-44, SPEC-45)。
    const colon = line.indexOf(':');
    // B-32 [操作] indexOf: 成立側は最初の ':' で分ける(SPEC-44)。否定側(-1)は行全体を名前、値を空にする(SPEC-45)。
    const name = colon === -1 ? line : line.slice(0, colon);
    const rawValue = colon === -1 ? '' : line.slice(colon + 1);
    // B-33: 先頭の空白(U+0020)を 1 つだけ取り除く。否定側(ほかの文字・空・タブ)はそのまま(SPEC-44)。
    const value = rawValue.charCodeAt(0) === 0x20 ? rawValue.slice(1) : rawValue;
    this.#processField(name, value, items);
  }

  #processField(name: string, value: string, items: ParserItem[]): void {
    switch (name) {
      case 'event':
        // SPEC-47
        this.#eventTypeBuffer = value;
        return;
      case 'data':
        // SPEC-48
        this.#dataBuffer += `${value}\n`;
        return;
      case 'id':
        if (value.includes('\u0000')) {
          // B-35 状態維持: U+0000 を含む id は無視する(SPEC-49)。
          return;
        }
        // B-35 成立側: 空文字列も含めて置き換える(SPEC-49)。
        this.#idBuffer = value;
        return;
      case 'retry':
        this.#processRetry(value, items);
        return;
      default:
        // B-34 状態維持: 空文字列、大文字小文字違い、BOM 付き、その他の名前は無視する(SPEC-46)。
        return;
    }
  }

  #processRetry(value: string, items: ParserItem[]): void {
    if (!ASCII_DIGITS_ONLY.test(value)) {
      // B-36 状態維持: 空、符号付き、小数、空白入り、全角数字、英字は無視する(SPEC-32)。
      return;
    }
    // B-37 [操作] 整数化: ASCII 数字だけの文字列なので NaN にはならない。桁が多ければ Infinity か精度の落ちた値になる。
    const parsed = Number(value);
    assert(!Number.isNaN(parsed), 'B-37: digits-only string never parses to NaN');
    // B-37: 2147483647 以下ならそのまま、超えるなら切り詰める(SPEC-32、回答 Q-06)。
    const ms = parsed > MAX_RETRY_MS ? MAX_RETRY_MS : parsed;
    items.push({ kind: 'retry', ms });
  }

  /** SPEC-51 */
  #dispatch(items: ParserItem[]): void {
    // SPEC-51 の 1: データバッファが空でも「最後のイベント ID」は更新する。
    const lastEventId = this.#idBuffer;
    const message = this.#takeMessage();
    // SPEC-51 の 5: データバッファとイベント型バッファを空にする(ID バッファは残す)。
    this.#dataBuffer = '';
    this.#eventTypeBuffer = '';
    items.push({ kind: 'dispatch', lastEventId, message });
  }

  #takeMessage(): ParsedMessage | null {
    if (this.#dataBuffer.length === 0) {
      // B-40 状態維持: データバッファが空なら 'message' を配信しない(SPEC-51 の 2)。
      return null;
    }
    // B-41 到達不能: data を追加するたびに LF を付けている(SPEC-48)。
    assert(this.#dataBuffer.charCodeAt(this.#dataBuffer.length - 1) === LF, 'B-41: data buffer ends with LF');
    const data = this.#dataBuffer.slice(0, -1);
    // B-42: 空なら 'message'、空でなければその値(SPEC-51 の 4)。
    const event = this.#eventTypeBuffer.length === 0 ? 'message' : this.#eventTypeBuffer;
    return { event, data };
  }
}
