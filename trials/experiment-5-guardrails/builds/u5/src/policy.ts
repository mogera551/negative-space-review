import { Buffer } from 'node:buffer';
import { assert } from './assert.js';

/** SPEC-24: 応答のステータスで決まる扱い */
export type StatusVerdict = 'accept' | 'retry' | 'close';

/** SPEC-24 */
export function classifyStatus(status: number): StatusVerdict {
  if (status === 200) {
    // B-16 成り立つ側: 受け入れて、Content-Type の検査へ
    return 'accept';
  }
  if (status === 204) {
    // B-16b 異常処理: 閉じる(SPEC-24)
    return 'close';
  }
  if (status === 408 || status === 429) {
    // B-16d 異常処理: 408 と 429 は再接続する(SPEC-24)
    return 'retry';
  }
  if (status >= 500 && status <= 599) {
    // B-16e 異常処理: 5xx は再接続する(SPEC-24)
    return 'retry';
  }
  if (status >= 201 && status <= 299) {
    // B-16a 異常処理: 200 と 204 以外の 2xx は閉じる(SPEC-24)
    return 'close';
  }
  if (status >= 300 && status <= 399) {
    // B-16c 異常処理: fetch が追わなかった 3xx は閉じる(SPEC-24)
    return 'close';
  }
  if (status >= 400 && status <= 499) {
    // B-16d 異常処理: 408 と 429 以外の 4xx は閉じる(SPEC-24)
    return 'close';
  }
  // B-85 異常処理: 200〜599 の外(600 以上。1xx は fetch が返さない)は閉じる(SPEC-24、Q2-01)
  return 'close';
}

/** SPEC-25 */
export function isEventStreamContentType(value: string | null): boolean {
  if (value === null) {
    // B-17a 異常処理: ヘッダーがない
    return false;
  }
  const semicolon = value.indexOf(';');
  // B-17c 正常処理: パラメーターは見ない
  const essence = semicolon === -1 ? value : value.slice(0, semicolon);
  // B-17d 正常処理: 前後の空白を除き、大文字小文字を区別しない
  // B-17b 異常処理: 別の MIME 型なら false
  return essence.trim().toLowerCase() === 'text/event-stream';
}

/** SPEC-26: 空白(U+0020)とタブだけ(空文字を含む)の id */
const BLANK_ID = /^[ \t]*$/;
/** fetch のヘッダー値に入れてはいけない文字 */
const FORBIDDEN_IN_HEADER_VALUE = /[\0\r\n]/;

/** SPEC-27: id を UTF-8 のバイト列にし、1 バイトを 1 文字にする */
export function encodeLastEventId(id: string): string {
  // B-87 正常処理: U+0080 以上はすべて UTF-8 にする(Q2-03)
  // B-67 正常処理: U+0100 以上の文字も、これで Headers が受け付ける値になる(Q-22)
  const encoded = Buffer.from(id, 'utf8').toString('latin1');
  assert(
    !FORBIDDEN_IN_HEADER_VALUE.test(encoded),
    'B-97 到達不能: id は U+0000 を含まず(SPEC-54)、CR と LF は行末なので含まない(SPEC-52)。UTF-8 の多バイト列は 0x80 以上のバイトだけでできている',
  );
  return encoded;
}

/**
 * SPEC-26: 1 回の接続で送るリクエストのヘッダー。
 * userHeaders は生成時に取った写し。lastEventId は一度も id を受け取っていなければ null。
 */
export function buildRequestHeaders(userHeaders: Headers, lastEventId: string | null): Headers {
  const headers = new Headers(userHeaders);
  if (!headers.has('accept')) {
    // B-06 正常処理: 利用者が Accept を指定していなければ付ける(SPEC-26)
    headers.set('accept', 'text/event-stream');
  }
  // B-06 否定側でない: 利用者が指定した Accept はそのまま
  if (lastEventId === null) {
    // B-66a 正常処理: まだ id を受け取っていない。利用者の Last-Event-ID があれば残す(B-05)、なければ付けない(SPEC-26)
    // B-69: 最初の接続は必ずここを通る
    return headers;
  }
  if (BLANK_ID.test(lastEventId)) {
    // B-66b 正常処理: 空文字(リセット)は付けない(SPEC-26、Q-22)
    // B-88 正常処理: 空白とタブだけの id も付けない(SPEC-26、Q2-04)
    // B-89 正常処理: 利用者の値も消す(SPEC-26、Q2-05)
    headers.delete('last-event-id');
    return headers;
  }
  // B-68 正常処理: 前後の空白は fetch が取り除く。制約として受け入れる(SPEC-27、Q-22)
  headers.set('last-event-id', encodeLastEventId(lastEventId));
  return headers;
}
