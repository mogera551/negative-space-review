/**
 * テストの判定に使う参照用の解析器。SPEC §6 を、ストリーム処理なし(全文を一度に)で素直に書いたもの。
 * 実装(src/parser.ts)とは独立に書いてある。
 */
export const MAX = 2147483647;

export type RefItem =
  | { kind: 'dispatch'; lastEventId: string; message: { event: string; data: string } | null }
  | { kind: 'retry'; ms: number };

/** 復号済みの全文 text(BOM を含みうる)から、行の終わりまで届いている部分を解析する。 */
export function referenceParse(text: string, initialId: string): RefItem[] {
  const t = text.startsWith('\uFEFF') ? text.slice(1) : text;
  const items: RefItem[] = [];
  let data: string[] = [];
  let hasData = false;
  let eventType = '';
  let id = initialId;
  const re = /\r\n|\r|\n/g;
  let start = 0;
  for (let m = re.exec(t); m !== null; m = re.exec(t)) {
    const line = t.slice(start, m.index);
    start = m.index + m[0].length;
    if (line === '') {
      items.push({
        kind: 'dispatch',
        lastEventId: id,
        message: hasData ? { event: eventType === '' ? 'message' : eventType, data: data.join('\n') } : null,
      });
      data = [];
      hasData = false;
      eventType = '';
      continue;
    }
    if (line.startsWith(':')) continue;
    const idx = line.indexOf(':');
    const name = idx < 0 ? line : line.slice(0, idx);
    let value = idx < 0 ? '' : line.slice(idx + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (name === 'event') eventType = value;
    else if (name === 'data') {
      data.push(value);
      hasData = true;
    } else if (name === 'id') {
      if (!value.includes('\0')) id = value;
    } else if (name === 'retry') {
      if (/^[0-9]+$/.test(value)) items.push({ kind: 'retry', ms: Math.min(Number(value), MAX) });
    }
  }
  return items;
}

/** SPEC-22: UTF-8 のバイト列を latin1 の文字列にした値。 */
export function latin1OfUtf8(value: string): string {
  return Buffer.from(value, 'utf8').toString('latin1');
}

/** SPEC-22: 期待する Last-Event-ID ヘッダーの値(Headers は前後のタブと空白を取り除く)。空なら付かない(null)。 */
export function expectedLastEventIdHeader(id: string): string | null {
  return id === '' ? null : latin1OfUtf8(id).replace(/^[\t ]+|[\t ]+$/g, '');
}

/** SPEC-23: Content-Type の essence(';' より前を、HTTP の空白を除いて小文字にしたもの)。 */
export function essenceOf(contentType: string): string {
  return (contentType.split(';')[0] ?? '').replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '').toLowerCase();
}
