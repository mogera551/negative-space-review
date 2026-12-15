const g = globalThis as any; g.__mem ??= new Map();
export default function () { return { async getItem(k: string) { return g.__mem.get(k) ?? null; }, async setItem(k: string, v: any) { g.__mem.set(k, v); await new Promise(r => setTimeout(r, 3000)); throw new Error('timeout after write'); }, async removeItem(k: string) { g.__mem.delete(k); } }; }
