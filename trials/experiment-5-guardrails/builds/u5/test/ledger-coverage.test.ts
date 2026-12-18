// 台帳(ledger.md)の行ごとに、テストの名前にその ID を含むテストが 1 つ以上あることを確かめる。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();

function ledgerIds(): string[] {
  const text = readFileSync(join(root, 'ledger.md'), 'utf8');
  const ids = new Set<string>();
  for (const line of text.split('\n')) {
    const match = /^\| (B-\d+[a-z]?) \|/.exec(line);
    if (match?.[1] !== undefined) ids.add(match[1]);
  }
  return [...ids];
}

/** テストの名前に現れる ID。「B-28〜B-32」のような範囲は両端だけを数える */
function testedIds(): Set<string> {
  const dir = join(root, 'test');
  const ids = new Set<string>();
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.test.ts')) continue;
    const source = readFileSync(join(dir, file), 'utf8');
    for (const title of source.matchAll(/\btest\(\s*'([^']*)'/g)) {
      for (const id of (title[1] ?? '').matchAll(/B-\d+[a-z]?/g)) ids.add(id[0]);
    }
  }
  return ids;
}

test('台帳のすべての行に、1 つ以上のテストがある', () => {
  const ids = ledgerIds();
  assert.ok(ids.length > 100, `台帳の行が少なすぎる: ${ids.length}`);
  const tested = testedIds();
  const missing = ids.filter((id) => !tested.has(id));
  assert.deepEqual(missing, []);
});
