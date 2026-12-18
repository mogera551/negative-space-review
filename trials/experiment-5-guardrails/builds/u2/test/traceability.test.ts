// 台帳のすべての行と、SPEC.md 第 7 節のすべての性質に、名前の合うテストがあることを確かめる。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path: string): string => fs.readFileSync(new URL(path, root), 'utf8');

const testFiles = fs
  .readdirSync(new URL('test/', root))
  .filter((name) => name.endsWith('.test.ts') && name !== 'traceability.test.ts')
  .map((name) => read(`test/${name}`));

/** 行頭の見出し「## n.」から次の「## n+1.」までを取り出す。 */
const section = (path: string, n: number): string =>
  read(path).split(new RegExp(`^## ${String(n)}\\. `, 'm'))[1]?.split(new RegExp(`^## ${String(n + 1)}\\. `, 'm'))[0] ?? '';

/** テスト名の先頭にある ID(`test('B-14b: …'` の B-14b)を集める。 */
const testedIds = new Set(testFiles.flatMap((source) => [...source.matchAll(/test\('([A-Z]+-\d+[a-z]?):/g)].map((m) => m[1] ?? '')));

test('台帳(ledger.md 第 2 節)のすべての行に、名前の合うテストがある', () => {
  const text = section('ledger.md', 2);
  const rows = [...text.matchAll(/^\| (B-\d+[a-z]?)/gm)].map((m) => m[1] ?? '');
  assert.ok(rows.length >= 121, `rows: ${String(rows.length)}`);
  const missing = rows.filter((id) => !testedIds.has(id));
  assert.deepEqual(missing, []);
});

test('台帳に仕様未定義の行が残っていない', () => {
  const text = section('ledger.md', 2);
  assert.ok(!/\| 仕様未定義 \|/.test(text));
});

test('SPEC.md 第 7 節のすべての性質(INV・P・PQ)に、名前の合うテストがある', () => {
  const text = section('SPEC.md', 7);
  const ids = new Set([...text.matchAll(/^\| ((?:INV|P|PQ)-\d+) \|/gm)].map((m) => m[1] ?? ''));
  assert.ok(ids.size >= 9 + 13 + 24, `ids: ${String(ids.size)}`);
  const missing = [...ids].filter((id) => !testedIds.has(id));
  assert.deepEqual(missing, []);
});

test('src の分岐のコメントが引く台帳の ID は、すべて台帳にある', () => {
  const ledger = read('ledger.md');
  const sources = fs.readdirSync(new URL('src/', root)).map((name) => read(`src/${name}`));
  const referenced = new Set(sources.flatMap((source) => [...source.matchAll(/B-\d+[a-z]?/g)].map((m) => m[0])));
  const missing = [...referenced].filter((id) => !new RegExp(`^\\| ${id} `, 'm').test(ledger));
  assert.deepEqual(missing, []);
});
