// 値を JSON にできる形へ写す。undefined とプロパティの有無を区別して残すために、型の札を付ける。
// 部品の中身には頼らない。読むのは、渡された値の自分のプロパティと、よく使われる名前のプロパティだけ。

const KNOWN_FIELDS = [
  'type', 'event', 'data', 'id', 'lastEventId', 'retry', 'origin',
  'name', 'message', 'code', 'status', 'statusCode', 'statusText', 'cause', 'errno', 'syscall',
];

const MAX_STR = 10000;

export function describe(v, depth = 0, seen = new Set()) {
  try {
    return describeInner(v, depth, seen);
  } catch (e) {
    return { t: 'unreadable', err: String(e && e.message) };
  }
}

function describeInner(v, depth, seen) {
  const ty = typeof v;
  if (v === undefined) return { t: 'undefined' };
  if (v === null) return { t: 'null' };
  if (ty === 'string') {
    return v.length > MAX_STR ? { t: 'string', v: v.slice(0, MAX_STR), truncatedFrom: v.length } : { t: 'string', v };
  }
  if (ty === 'number') return Number.isFinite(v) ? { t: 'number', v } : { t: 'number', v: String(v) };
  if (ty === 'boolean') return { t: 'boolean', v };
  if (ty === 'bigint') return { t: 'bigint', v: String(v) };
  if (ty === 'symbol') return { t: 'symbol', v: String(v) };
  if (ty === 'function') return { t: 'function', name: v.name };
  // object
  if (seen.has(v)) return { t: 'circular' };
  seen.add(v);
  const ctor = safeCtorName(v);
  if (depth > 4) return { t: 'object', ctor, truncated: true };

  if (v instanceof Error || (typeof v.message === 'string' && typeof v.stack === 'string')) {
    const out = { t: 'error', ctor, name: safeGet(v, 'name'), message: safeGet(v, 'message') };
    const own = Object.getOwnPropertyNames(v).filter((k) => k !== 'stack' && k !== 'message');
    const props = {};
    for (const k of own) props[k] = describe(safeGet(v, k), depth + 1, seen);
    for (const k of ['code', 'cause', 'status', 'statusCode', 'errno', 'syscall']) {
      if (!(k in props) && k in v) props[k] = describe(safeGet(v, k), depth + 1, seen);
    }
    out.props = props;
    const st = safeGet(v, 'stack');
    if (typeof st === 'string') out.stackHead = st.split('\n').slice(0, 4).join('\n');
    return out;
  }
  if (Array.isArray(v)) return { t: 'array', items: v.slice(0, 200).map((x) => describe(x, depth + 1, seen)), length: v.length };
  // 二巡目で直した: はじめは `v instanceof Headers` と書いていたが、大域の Headers に初めて触ると Node が fetch の実装(undici)を
  // その場で読み込み、createEventStream の戻りと on の登録の間に約 14ms の同期の遅れを確かめの側が足していた。
  // 大域の Headers には触らず、コンストラクタの名前で見分ける。
  if (ctor === 'Headers' && typeof v.entries === 'function') {
    return { t: 'headers', entries: [...v.entries()] };
  }
  if (v instanceof Map) {
    return { t: 'map', entries: [...v.entries()].slice(0, 100).map(([k, x]) => [describe(k, depth + 1, seen), describe(x, depth + 1, seen)]) };
  }
  if (typeof v.then === 'function') {
    return { t: 'thenable', ctor };
  }
  const ownKeys = Object.getOwnPropertyNames(v);
  const props = {};
  for (const k of ownKeys.slice(0, 100)) props[k] = describe(safeGet(v, k), depth + 1, seen);
  // 自分のプロパティでなく、プロトタイプの getter にある値(MessageEvent など)も読む
  const inherited = {};
  for (const k of KNOWN_FIELDS) {
    if (!ownKeys.includes(k) && k in v) inherited[k] = describe(safeGet(v, k), depth + 1, seen);
  }
  const out = { t: 'object', ctor, ownKeys, props };
  if (Object.keys(inherited).length) out.inherited = inherited;
  return out;
}

function safeCtorName(v) {
  try {
    const p = Object.getPrototypeOf(v);
    if (p === null) return 'null-prototype';
    return (p.constructor && p.constructor.name) || 'anonymous';
  } catch {
    return 'unknown';
  }
}

function safeGet(o, k) {
  try {
    return o[k];
  } catch (e) {
    return { __getterThrew: String(e && e.message) };
  }
}
