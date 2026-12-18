// 共通の小物: probes.tsv の読み込み、値の直列化、TSV の整形。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const HARNESS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_PROBES_TSV = path.resolve(HARNESS_DIR, '..', 'probes.tsv');

// probes.tsv を読む。問いの本文はそのまま保つ(変えない)。
export function loadProbes(file = process.env.HARNESS_PROBES_TSV || DEFAULT_PROBES_TSV) {
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const header = lines.shift().split('\t');
  const out = [];
  for (const line of lines) {
    const cols = line.split('\t');
    const row = {};
    header.forEach((h, i) => { row[h] = cols[i] ?? ''; });
    const limitText = row['待つ時間の上限'] || '';
    const m = limitText.match(/(\d+(?:\.\d+)?)\s*秒/);
    out.push({
      id: row['id'],
      question: row['問い'],
      situation: row['状況'],
      operation: row['操作'],
      observe: row['観測すること'],
      limitText,
      limitMs: m ? Math.round(Number(m[1]) * 1000) : NaN,
    });
  }
  return out;
}

// 値を JSON にできる形へ写す。部品の返す値・イベントの中身・Error を、
// 中身に頼らず外から見える範囲で記録する。
export function ser(v, depth = 0, seen = new WeakSet(), self = null) {
  try {
    if (v === undefined) return { $: 'undefined' };
    if (v === null) return null;
    const t = typeof v;
    if (t === 'number') return Number.isFinite(v) ? v : { $: 'number', value: String(v) };
    if (t === 'string') return v.length > 2000 ? v.slice(0, 2000) + `…(${v.length}文字)` : v;
    if (t === 'boolean') return v;
    if (t === 'bigint') return { $: 'bigint', value: v.toString() };
    if (t === 'symbol') return { $: 'symbol', value: v.toString() };
    if (t === 'function') return { $: 'function', name: v.name };
    if (self && v === self) return { $: 'queue-self' };
    if (seen.has(v)) return { $: 'circular' };
    seen.add(v);
    if (v instanceof Error || (typeof v.message === 'string' && typeof v.stack === 'string')) {
      const o = {
        $: 'Error',
        instanceofError: v instanceof Error,
        ctor: v.constructor?.name,
        name: safeGet(v, 'name'),
        message: safeGet(v, 'message'),
        code: safeGet(v, 'code'),
        stackHead: String(safeGet(v, 'stack') ?? '').split('\n').slice(0, 3).join(' | '),
      };
      const props = {};
      for (const k of Object.keys(v)) {
        if (k === 'stack' || k === 'message') continue;
        props[k] = depth < 3 ? ser(v[k], depth + 1, seen, self) : { $: 'depth' };
      }
      if (Object.keys(props).length) o.props = props;
      const cause = safeGet(v, 'cause');
      if (cause !== undefined && depth < 3) o.cause = ser(cause, depth + 1, seen, self);
      return o;
    }
    if (ArrayBuffer.isView(v)) {
      const u8 = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      return { $: v.constructor?.name || 'TypedArray', length: v.byteLength, head: Buffer.from(u8.subarray(0, 16)).toString('hex') };
    }
    if (v instanceof ArrayBuffer) return { $: 'ArrayBuffer', length: v.byteLength };
    if (typeof v.then === 'function') return { $: 'thenable', ctor: v.constructor?.name };
    if (Array.isArray(v)) {
      if (depth >= 4) return { $: 'array', length: v.length };
      const a = v.slice(0, 200).map((x) => ser(x, depth + 1, seen, self));
      if (v.length > 200) a.push({ $: 'truncated', length: v.length });
      return a;
    }
    if (depth >= 4) return { $: 'object', ctor: v.constructor?.name };
    const o = {};
    const ctor = v.constructor?.name;
    if (ctor && ctor !== 'Object') o.$ctor = ctor;
    let n = 0;
    for (const k of Object.keys(v)) {
      if (n++ >= 40) { o.$truncated = true; break; }
      o[k] = ser(safeGet(v, k), depth + 1, seen, self);
    }
    return o;
  } catch (e) {
    return { $: 'unserializable', error: String(e) };
  }
}

function safeGet(o, k) {
  try { return o[k]; } catch (e) { return { $: 'getter-threw', error: String(e) }; }
}

// TSV のセルに入れられる形へ(タブ・改行を空白へ)。
export function cell(s) {
  return String(s ?? '').replace(/[\t\r\n]+/g, ' ');
}

export function clip(s, n = 400) {
  s = String(s);
  const chars = Array.from(s);
  return chars.length <= n ? s : chars.slice(0, n - 1).join('') + '…';
}
