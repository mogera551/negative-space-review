// 指定したフォルダ(このフォルダの中だけ)を消す。build / test の前に古い出力を残さないため。
import { rmSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';

const root = process.cwd();
for (const arg of process.argv.slice(2)) {
  const target = resolve(root, arg);
  const rel = relative(root, target);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`clean: refusing to remove outside the project: ${arg}`);
  }
  rmSync(target, { recursive: true, force: true });
}
