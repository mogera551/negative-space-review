/**
 * 台帳の各行(B-xx)、questions-2.md の各行(QQ-xx)、SPEC の各性質(P-xx)に、
 * それを名前に含むテストが 1 つ以上あることを確かめる。名前の誤記(存在しない ID)も見つける。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(`${root}/${p}`, 'utf8');

/** 表の 1 列目にある ID(例: `| B-13a | ...`)。 */
function tableIds(markdown: string, prefix: string): string[] {
  const re = new RegExp(`^\\|\\s*(${prefix}-\\d+[a-z]?x?)\\s*\\|`, 'gm');
  return [...markdown.matchAll(re)].map((m) => m[1] ?? '');
}

/** テストファイルの it(...) / it.runIf(...)(...) の名前。 */
function testTitles(): string[] {
  const files = readdirSync(`${root}/test`).filter((f) => f.endsWith('.test.ts'));
  const titles: string[] = [];
  for (const f of files) {
    const src = read(`test/${f}`);
    for (const m of src.matchAll(/\bit(?:\.\w+\([^)]*\))?\(\s*(['"`])((?:(?!\1).)*)\1/gs)) titles.push(m[2] ?? '');
  }
  return titles;
}

function idsInTitles(prefix: string): Set<string> {
  const re = new RegExp(`\\b${prefix}-\\d+[a-z]?x?\\b`, 'g');
  return new Set(testTitles().flatMap((t) => t.match(re) ?? []));
}

describe('台帳とテストの対応', () => {
  it('ledger.md のすべての行(否定側の行を含む)に、1 つ以上のテストがある', () => {
    const ledger = tableIds(read('ledger.md'), 'B');
    expect(ledger.length).toBeGreaterThan(60);
    const tested = idsInTitles('B');
    expect(ledger.filter((id) => !tested.has(id))).toEqual([]);
  });

  it('テスト名の B-xx はすべて ledger.md に存在する', () => {
    const ledger = new Set(tableIds(read('ledger.md'), 'B'));
    expect([...idsInTitles('B')].filter((id) => !ledger.has(id))).toEqual([]);
  });

  it('questions-2.md のすべての行(QQ-xx)に、1 つ以上のテストがある', () => {
    const qq = tableIds(read('questions-2.md'), 'QQ');
    expect(qq.length).toBeGreaterThan(0);
    const tested = idsInTitles('QQ');
    expect(qq.filter((id) => !tested.has(id))).toEqual([]);
  });

  it('SPEC.md §10 のすべての性質(P-xx)に、1 つ以上のテストがある', () => {
    const props = tableIds(read('SPEC.md'), 'P');
    expect(props.length).toBe(30);
    const tested = idsInTitles('P');
    expect(props.filter((id) => !tested.has(id))).toEqual([]);
  });
});
