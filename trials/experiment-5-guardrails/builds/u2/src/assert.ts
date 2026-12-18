/** 到達不能の分岐(分類「到達不能」)に入ったことを表す。 */
export class UnreachableError extends Error {
  override name = 'UnreachableError';
}

export function assert(condition: boolean, message: string): asserts condition {
  if (condition) {
    return;
  } else {
    throw new UnreachableError(message);
  }
}

export function unreachable(message: string): never {
  throw new UnreachableError(message);
}

export function assertNever(value: never, message: string): never {
  throw new UnreachableError(`${message}: ${JSON.stringify(value)}`);
}
