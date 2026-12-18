/**
 * 到達不能な分岐を表すための道具(作業の規約 4)。
 * ここで投げられる例外は「仕様または実行環境の前提が破れた」ことを意味する。
 */
export class AssertionError extends Error {
  override name = 'AssertionError';
}

export function assert(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new AssertionError(message);
  }
}

export function assertNever(value: never, message: string): never {
  throw new AssertionError(`${message}: ${String(value)}`);
}
