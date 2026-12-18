/** 到達不能の分岐(分類「到達不能」)に入ったことを表す。 */
export declare class UnreachableError extends Error {
    name: string;
}
export declare function assert(condition: boolean, message: string): asserts condition;
export declare function unreachable(message: string): never;
export declare function assertNever(value: never, message: string): never;
