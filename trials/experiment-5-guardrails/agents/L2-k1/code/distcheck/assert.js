/** 到達不能の分岐(分類「到達不能」)に入ったことを表す。 */
export class UnreachableError extends Error {
    name = 'UnreachableError';
}
export function assert(condition, message) {
    if (condition) {
        return;
    }
    else {
        throw new UnreachableError(message);
    }
}
export function unreachable(message) {
    throw new UnreachableError(message);
}
export function assertNever(value, message) {
    throw new UnreachableError(`${message}: ${JSON.stringify(value)}`);
}
//# sourceMappingURL=assert.js.map