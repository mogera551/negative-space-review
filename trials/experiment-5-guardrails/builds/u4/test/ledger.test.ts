// 台帳とテスト・実装の対応を確かめる。
// - 台帳の各行(B-xx)に、名前にその ID を含むテストが 1 つ以上あること
// - 実装のコメントにある ID が台帳にあること
// - 台帳に「仕様未定義」の行が残っていないこと(実装で埋めない約束: 規約 3)

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (...parts: string[]): string => readFileSync(join(root, ...parts), 'utf8');

const ledger = read('ledger.md');
const ledgerRows = ledger.split('\n').filter((line) => /^\| B-\d+ \|/.test(line));
const ledgerIds = new Set(ledgerRows.map((line) => /^\| (B-\d+) \|/.exec(line)?.[1] ?? ''));

const idsIn = (text: string): Set<string> => new Set(text.match(/B-\d+/g) ?? []);

/** test(...) / describe(...) の名前だけを集める。 */
function testTitles(): string[] {
  const titles: string[] = [];
  for (const file of readdirSync(join(root, 'test')).filter((f) => f.endsWith('.test.ts'))) {
    const source = read('test', file);
    for (const match of source.matchAll(/\b(?:test|describe)\(\s*(['`"])(.*?)\1/g)) {
      titles.push(match[2] ?? '');
    }
  }
  return titles;
}

describe('台帳との対応', () => {
  test('台帳を読める(行がある)', () => {
    assert.ok(ledgerRows.length >= 100, `rows=${ledgerRows.length}`);
  });

  test('台帳の各行に、名前にその ID を含むテストが 1 つ以上ある', () => {
    const covered = new Set<string>();
    for (const title of testTitles()) {
      for (const id of idsIn(title)) {
        covered.add(id);
      }
    }
    const missing = [...ledgerIds].filter((id) => !covered.has(id));
    assert.deepEqual(missing, []);
  });

  test('実装のコメントにある ID はすべて台帳にある', () => {
    const unknown: string[] = [];
    for (const file of readdirSync(join(root, 'src')).filter((f) => f.endsWith('.ts'))) {
      for (const id of idsIn(read('src', file))) {
        if (!ledgerIds.has(id)) {
          unknown.push(`${file}: ${id}`);
        }
      }
    }
    assert.deepEqual(unknown, []);
  });

  test('台帳に「仕様未定義」の行が残っていない', () => {
    const undefinedRows = ledgerRows.filter((line) => line.split('|')[5]?.trim() === '仕様未定義');
    assert.deepEqual(undefinedRows, []);
  });
});
