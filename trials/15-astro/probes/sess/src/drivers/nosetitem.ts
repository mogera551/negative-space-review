const g = globalThis as any; g.__mem ??= new Map();
export default function () { return { async getItem(k: string) { return g.__mem.get(k) ?? null; }, async removeItem(k: string) { g.__mem.delete(k); } }; }
