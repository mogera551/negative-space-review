// 到達不能の分岐を書くための道具(分岐の規約 4)。
// ここで投げる例外は実装の誤りを意味する。利用者が受け取るべきものではない。

export class UnreachableError extends Error {
  override name = 'UnreachableError';
}

/** 到達不能: condition が偽になることはない。偽なら UnreachableError を投げる。 */
export function assert(condition: boolean, message: string): asserts condition {
  // この分岐は到達不能を検出する仕組みそのもの(台帳の行ではない)。どの行の検出かは message に ID を書く
  if (!condition) {
    throw new UnreachableError(message);
  }
}

/** 到達不能: 判別共用体の全ての場合を扱ったことを型で確かめる。 */
export function assertNever(value: never, message: string): never {
  throw new UnreachableError(message, { cause: value });
}
