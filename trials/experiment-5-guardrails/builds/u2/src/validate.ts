import { unreachable } from './assert.ts';
import type { UploadQueueEventName } from './types.ts';

export const DEFAULT_CONCURRENCY = 2;
export const DEFAULT_RETRIES = 3;

export interface ResolvedOptions {
  /** endpoint の href から末尾の `/` を 1 つ除いたもの(SPEC-35)。 */
  readonly endpointBase: string;
  readonly concurrency: number;
  readonly retries: number;
}

export interface ResolvedFile {
  readonly name: string;
  readonly data: Uint8Array;
  readonly url: URL;
}

const EVENT_NAMES: ReadonlySet<string> = new Set<UploadQueueEventName>(['progress', 'done', 'failed']);

/** createUploadQueue の options を検査する(SPEC-36)。外れていれば TypeError / RangeError。 */
export function resolveOptions(options: unknown): ResolvedOptions {
  if (typeof options !== 'object' || options === null) {
    // B-01 異常処理: undefined / null / 原始値(SPEC-36)
    throw new TypeError('options must be an object');
  } else {
    // B-01 正常処理
  }
  const record = options as Record<string, unknown>;
  const endpoint = record['endpoint'];
  if (typeof endpoint !== 'string') {
    // B-02 異常処理: 欠落 / string でない値(SPEC-36)
    throw new TypeError('options.endpoint must be a string');
  } else {
    // B-02 正常処理
  }
  return {
    endpointBase: resolveEndpoint(endpoint),
    concurrency: resolveInteger('concurrency', record['concurrency'], 1, DEFAULT_CONCURRENCY),
    retries: resolveInteger('retries', record['retries'], 0, DEFAULT_RETRIES),
  };
}

function resolveEndpoint(endpoint: string): string {
  if (endpoint.includes('?') || endpoint.includes('#')) {
    // B-05 異常処理: クエリかフラグメントを含む(SPEC-35)
    throw new TypeError('options.endpoint must not contain a query or a fragment');
  } else {
    // B-05 正常処理
  }
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    // B-03 異常処理: 空文字 / 相対 URL / 解析に失敗(SPEC-35)
    throw new TypeError('options.endpoint must be an absolute http: or https: URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    // B-03 異常処理: http・https 以外のスキーム(SPEC-35)
    throw new TypeError('options.endpoint must be an absolute http: or https: URL');
  } else {
    // B-03 正常処理
  }
  const href = url.href;
  if (href.endsWith('/')) {
    // B-04 正常処理: 末尾の `/` を 1 つ除く(SPEC-35)
    return href.slice(0, -1);
  } else {
    // B-04 正常処理: そのまま
    return href;
  }
}

function resolveInteger(name: string, value: unknown, min: number, fallback: number): number {
  if (value === undefined) {
    // B-06 / B-08 正常処理: 既定値(SPEC-12, SPEC-13)
    return fallback;
  } else if (typeof value !== 'number') {
    // B-07 / B-09 異常処理: number でない値(null を含む)(SPEC-36)
    throw new TypeError(`options.${name} must be a number`);
  } else if (!Number.isInteger(value) || value < min) {
    // B-07 / B-09 異常処理: 値域の外(小数 / NaN / Infinity / 下限より小さい)(SPEC-36)
    throw new RangeError(`options.${name} must be an integer >= ${String(min)}`);
  } else {
    // B-07 / B-09 正常処理
    return value;
  }
}

/** add の引数を検査し、送り先の URL を組み立てる(SPEC-35, SPEC-36)。 */
export function resolveFile(file: unknown, endpointBase: string): ResolvedFile {
  if (typeof file !== 'object' || file === null) {
    // B-11 異常処理(SPEC-36)
    throw new TypeError('file must be an object');
  } else {
    // B-11 正常処理
  }
  const record = file as Record<string, unknown>;
  const name = record['name'];
  if (typeof name !== 'string') {
    // B-12 異常処理(SPEC-36)
    throw new TypeError('file.name must be a string');
  } else {
    // B-12 正常処理
  }
  const path = encodeName(name);
  const data = record['data'];
  if (!isUint8Array(data)) {
    // B-15 異常処理: 欠落 / ArrayBuffer / DataView / 他の TypedArray / string / その他(SPEC-36)
    throw new TypeError('file.data must be a Uint8Array');
  } else {
    // B-15 正常処理(Buffer など派生を含む)
  }
  let url: URL;
  try {
    url = new URL(`${endpointBase}/${path}`);
  } catch {
    // B-31 到達不能: endpoint と name は検査済み(SPEC-35)
    return unreachable('B-31: URL の組み立てに失敗した');
  }
  return { name, data, url };
}

/** name を `/` で区切り、各部分を encodeURIComponent する(SPEC-35)。 */
function encodeName(name: string): string {
  if (name === '') {
    // B-13 異常処理: 空文字(SPEC-35)
    throw new TypeError('file.name must not be empty');
  } else {
    // B-13 正常処理
  }
  const encoded: string[] = [];
  for (const segment of name.split('/')) {
    if (segment === '' || segment === '.' || segment === '..') {
      // B-14c 異常処理: 空の部分 / `.` / `..`(SPEC-35)
      throw new TypeError(`file.name has an invalid path segment: ${JSON.stringify(segment)}`);
    } else {
      // B-14 正常処理: `/` は階層として残し、`?` `#` `%` 空白 ASCII 外の文字などは符号化する(SPEC-35)
    }
    try {
      encoded.push(encodeURIComponent(segment));
    } catch {
      // B-14b 異常処理: 対になっていないサロゲートを含む(SPEC-61)
      throw new TypeError('file.name must be a well-formed Unicode string');
    }
  }
  return encoded.join('/');
}

function isUint8Array(value: unknown): value is Uint8Array {
  return ArrayBuffer.isView(value) && Object.prototype.toString.call(value) === '[object Uint8Array]';
}

/** cancel の id を検査する(SPEC-36)。 */
export function checkId(id: unknown): asserts id is string {
  if (typeof id !== 'string') {
    // B-55 異常処理(SPEC-36)
    throw new TypeError('id must be a string');
  } else {
    // B-55 正常処理
  }
}

/** on の引数を検査する(SPEC-49)。 */
export function checkListener(event: unknown, listener: unknown): asserts event is UploadQueueEventName {
  if (typeof event !== 'string' || !EVENT_NAMES.has(event)) {
    // B-81 異常処理: 他の文字列 / string でない値(SPEC-49)
    throw new TypeError(`unknown event: ${String(event)}`);
  } else {
    // B-81 正常処理
  }
  if (typeof listener !== 'function') {
    // B-82 異常処理(SPEC-49)
    throw new TypeError('listener must be a function');
  } else {
    // B-82 正常処理
  }
}
