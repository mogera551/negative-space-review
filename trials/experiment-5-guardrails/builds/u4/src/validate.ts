// 生成時と追加時の入力検証、送信先 URL の組み立て(SPEC-24〜SPEC-26)。

import { isUint8Array } from 'node:util/types';
import { assert } from './assert.js';
import { DEFAULT_CONCURRENCY, DEFAULT_RETRIES } from './policy.js';

export interface ResolvedOptions {
  /** 検証済みの endpoint(http: か https:、fragment なし)。 */
  readonly base: URL;
  readonly concurrency: number;
  readonly retries: number;
}

export interface ResolvedFile {
  readonly name: string;
  readonly data: Uint8Array;
  readonly url: URL;
}

/** 引数が「object」か(undefined / null / 配列 / プリミティブ値は偽)。 */
function isObjectArgument(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** SPEC-24 */
export function resolveOptions(options: unknown): ResolvedOptions {
  if (!isObjectArgument(options)) {
    // B-01 異常処理: undefined / null / 配列 / プリミティブ値
    throw new TypeError('createUploadQueue: options must be an object');
  }
  const endpoint = options['endpoint'];
  if (typeof endpoint !== 'string') {
    // B-02 異常処理: 欠落 / null / string 以外
    throw new TypeError('createUploadQueue: options.endpoint must be a string');
  }
  return {
    base: parseEndpoint(endpoint),
    concurrency: readCount(options['concurrency'], 'concurrency', DEFAULT_CONCURRENCY, 1),
    // B-18 正常処理: retries の下限は 0。0 は「送り直さない」(SPEC-24)
    retries: readCount(options['retries'], 'retries', DEFAULT_RETRIES, 0),
  };
}

function parseEndpoint(endpoint: string): URL {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch (cause) {
    // B-03 異常処理: 空文字 / 相対パス / URL として不正な文字列(仮採用 Q2-01: TypeError)
    throw new TypeError(`createUploadQueue: options.endpoint is not an absolute URL: ${JSON.stringify(endpoint)}`, { cause });
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    // B-04 異常処理: file: / ftp: / data: / ws: など(仮採用 Q2-01: TypeError)
    throw new TypeError(`createUploadQueue: options.endpoint must use http: or https:, got ${url.protocol}`);
  }
  // fragment があると href に '#' が残る(空の fragment '#' も含む)。パスや query の '#' は %23 になるので紛れない。
  if (url.href.includes('#')) {
    // B-07 異常処理: fragment がある(仮採用 Q2-01: TypeError)
    throw new TypeError('createUploadQueue: options.endpoint must not have a fragment (#...)');
  }
  // B-07 成り立つ側: fragment なし。B-05(末尾の '/')と B-06(query)は buildTargetUrl で扱う
  return url;
}

/**
 * concurrency / retries の検証(SPEC-24)。
 * 行 ID は (concurrency / retries) の順に書く。
 */
function readCount(value: unknown, label: 'concurrency' | 'retries', defaultValue: number, min: number): number {
  if (value === undefined) {
    return defaultValue; // B-08 / B-14 正常処理: キーなし・undefined は既定値
  }
  if (value === null) {
    // B-09 / B-15 異常処理: null は省略と同じに扱わない
    throw new TypeError(`createUploadQueue: options.${label} must be a number or undefined, got null`);
  }
  if (typeof value !== 'number') {
    // B-10 / B-16 異常処理: string / boolean / bigint / object など
    throw new TypeError(`createUploadQueue: options.${label} must be a number, got ${typeof value}`);
  }
  if (Number.isNaN(value)) {
    // B-11 / B-17 異常処理: NaN
    throw new RangeError(`createUploadQueue: options.${label} must be an integer, got NaN`);
  }
  if (!Number.isFinite(value)) {
    // B-13 / B-20 異常処理: Infinity / -Infinity(再試行の上限を守る: 規約 7)
    throw new RangeError(`createUploadQueue: options.${label} must be finite, got ${value}`);
  }
  if (!Number.isInteger(value)) {
    // B-11 / B-17 異常処理: 小数
    throw new RangeError(`createUploadQueue: options.${label} must be an integer, got ${value}`);
  }
  if (value < min) {
    // B-12 / B-19 異常処理: concurrency は 1 未満、retries は 0 未満
    throw new RangeError(`createUploadQueue: options.${label} must be >= ${min}, got ${value}`);
  }
  if (!Number.isSafeInteger(value)) {
    // B-105 / B-106 異常処理: 2^53 - 1 を超える整数
    throw new RangeError(`createUploadQueue: options.${label} must be a safe integer, got ${value}`);
  }
  return value;
}

/** SPEC-25, SPEC-26: add の引数を検証し、送信先 URL を組み立てる。 */
export function resolveFile(base: URL, file: unknown): ResolvedFile {
  if (!isObjectArgument(file)) {
    // B-21 異常処理: undefined / null / 配列 / プリミティブ値
    throw new TypeError('add: argument must be an object { name, data }');
  }
  const name = file['name'];
  const data = file['data'];
  const encodedName = encodeName(name);
  if (!isUint8Array(data)) {
    // B-27 異常処理: ArrayBuffer / DataView / 他の TypedArray / string / Blob / null / 欠落
    throw new TypeError('add: data must be a Uint8Array');
  }
  // B-26 正常処理: Uint8Array と、その派生(Buffer など)
  return { name: encodedName.name, data, url: buildTargetUrl(base, encodedName.encoded) };
}

function encodeName(name: unknown): { name: string; encoded: string } {
  if (typeof name !== 'string') {
    // B-22 異常処理: 欠落 / null / string 以外
    throw new TypeError('add: name must be a string');
  }
  if (name === '') {
    // B-23 異常処理: 空文字(仮採用 Q2-01: TypeError)
    throw new TypeError('add: name must not be empty');
  }
  if (name === '.' || name === '..') {
    // B-24 異常処理: URL の正規化で別の階層を指してしまう(仮採用 Q2-01: TypeError)
    throw new TypeError(`add: name must not be ${JSON.stringify(name)}`);
  }
  try {
    // B-25 正常処理: '/' '?' '#' '%' 空白・非 ASCII などは 1 つのパス区間として符号化する
    return { name, encoded: encodeURIComponent(name) };
  } catch (cause) {
    // B-108 異常処理: 対になっていないサロゲートを含む(仮採用 Q2-02)
    throw new TypeError('add: name cannot be encoded as a URL path segment (it contains a lone surrogate)', { cause });
  }
}

/** SPEC-25 */
export function buildTargetUrl(base: URL, encodedName: string): URL {
  const target = new URL(base.href); // B-06 正常処理: query を保持する(base の写しから作る)
  // B-05 正常処理: パス末尾の '/'(1 個以上)を取り除いてから '/' + name を足す
  target.pathname = `${base.pathname.replace(/\/+$/, '')}/${encodedName}`;
  // B-40 到達不能: name は検証・符号化済みなので、組み立てた URL のパスは必ず name で終わる
  assert(target.pathname.endsWith(`/${encodedName}`), 'B-40: target URL must end with the encoded name');
  return target;
}

/** B-107: data の ArrayBuffer が切り離されているか。SharedArrayBuffer は切り離せない。 */
export function isDetached(data: Uint8Array): boolean {
  const buffer = data.buffer;
  return buffer instanceof ArrayBuffer && buffer.detached;
}
