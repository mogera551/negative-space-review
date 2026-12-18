/**
 * 到達不能の分岐を書くための道具(分岐の規約 4)。
 * ここで投げる例外は実装の誤りを表し、利用者が扱うものではない。
 */
export class InvariantError extends Error {
  override readonly name = 'InvariantError';
}

export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new InvariantError(message);
  }
}

export function assertNever(value: never, message: string): never {
  throw new InvariantError(`${message}: ${String(value)}`);
}

export function unreachable(message: string): never {
  throw new InvariantError(message);
}
