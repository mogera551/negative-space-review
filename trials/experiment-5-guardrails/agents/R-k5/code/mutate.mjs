// target の src/test を work/mut に写し、src にわざとバグを 1 つずつ入れて vitest を流す。
// target は読むだけ。node_modules は target/node_modules へのジャンクションで参照する。
import { cpSync, rmSync, existsSync, symlinkSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const target = path.resolve(here, '../target');
const mut = path.join(here, 'mut');
if (!existsSync(mut)) {
  for (const f of ['src', 'test', 'SPEC.md', 'package.json', 'tsconfig.json', 'tsconfig.build.json', 'vitest.config.ts']) {
    cpSync(path.join(target, f), path.join(mut, f), { recursive: true });
  }
  symlinkSync(path.join(target, 'node_modules'), path.join(mut, 'node_modules'), 'junction');
}
const orig = {
  index: readFileSync(path.join(target, 'src/index.ts'), 'utf8'),
  parser: readFileSync(path.join(target, 'src/parser.ts'), 'utf8'),
};

const mutants = [
  ['M0 変異なし(基準)', 'index', null, null],
  ['M1 SPEC-54: 項目ごとの状態確認を外す', 'index',
    `        if (!this.#stillOpen(controller)) {\n          // B-44`, `        if (false) {\n          // B-44`],
  ['M2 SPEC-32: retry を切り詰めない', 'parser',
    'const ms = parsed > MAX_RETRY_MS ? MAX_RETRY_MS : parsed;', 'const ms = parsed;'],
  ['M3 SPEC-40: 先頭の BOM を全部取り除く', 'parser',
    "return text.charCodeAt(0) === BOM ? text.slice(1) : text;", "return text.replace(/^\\uFEFF+/, '');"],
  ['M4 SPEC-24a: 408 を一時的としない', 'index',
    '|| status === 408 ||', '||'],
  ['M5 SPEC-65: signal の監視を外さない', 'index',
    "this.#signal?.removeEventListener('abort', this.#onAbort);", ''],
  ['M6 D-4: trim() に戻す', 'index',
    "return head.replace(HTTP_WHITESPACE_AT_ENDS, '').toLowerCase();", 'return head.trim().toLowerCase();'],
  ['M7 SPEC-24/62: 失敗時に error を先に配信', 'index',
    "    this.#enterClosed();\n    this.#emit('error', err);", "    this.#emit('error', err);\n    this.#enterClosed();"],
  ['M8 SPEC-21: 利用者の Accept を上書きしない', 'index',
    "headers.set('accept', 'text/event-stream');", "if (!headers.has('accept')) headers.set('accept', 'text/event-stream');"],
  ['M9 SPEC-51: data なしのブロックで ID を更新しない', 'index',
    "        this.#lastEventId = item.lastEventId;\n        if (item.message === null) {", "        if (item.message === null) {"],
  ['M10 SPEC-74a: 配信中の登録をその配信に入れる', 'index',
    'for (const listener of [...list]) {', 'for (const listener of list) {'],
  ['M11 SPEC-62: 同じ配信の残りのリスナーを CLOSED で止める(F-05 の直し方の候補)', 'index',
    "    for (const listener of [...list]) {\n      try {", "    for (const listener of [...list]) {\n      if (type !== 'close' && this.#state.kind === 'CLOSED' && !(type === 'error' && this.#failing)) break;\n      try {"],
];

for (const [name, file, from, to] of mutants) {
  writeFileSync(path.join(mut, 'src/index.ts'), orig.index);
  writeFileSync(path.join(mut, 'src/parser.ts'), orig.parser);
  if (from !== null) {
    let src = orig[file];
    if (!src.includes(from)) { console.log(name, '=> 置換元が見つからない'); continue; }
    src = src.replace(from, to);
    if (name.startsWith('M11')) {
      src = src.replace('#reconnectMs: number;', '#reconnectMs: number;\n  #failing = false;')
        .replace("    this.#enterClosed();\n    this.#emit('error', err);\n  }", "    this.#enterClosed();\n    this.#failing = true;\n    this.#emit('error', err);\n    this.#failing = false;\n  }");
    }
    writeFileSync(path.join(mut, 'src', `${file}.ts`), src);
  }
  const r = spawnSync(process.execPath, [path.join(mut, 'node_modules/vitest/vitest.mjs'), 'run', '--exclude', 'test/ledger-coverage.test.ts', '--exclude', 'test/integration.test.ts'], { cwd: mut, encoding: 'utf8' });
  const out = (r.stdout + r.stderr).replace(/\x1b\[[0-9;]*m/g, '');
  const summary = out.match(/Tests\s+[^\n]+/)?.[0] ?? '(no summary)';
  const failed = [...out.matchAll(/FAIL\s+(test\/\S+) > ([^\n]+)/g)].map((m) => `${m[1]} > ${m[2].slice(0, 70)}`);
  console.log(`${name}\n   ${summary}${failed.length ? '\n   ' + [...new Set(failed)].slice(0, 4).join('\n   ') : ''}`);
}
writeFileSync(path.join(mut, 'src/index.ts'), orig.index);
writeFileSync(path.join(mut, 'src/parser.ts'), orig.parser);
