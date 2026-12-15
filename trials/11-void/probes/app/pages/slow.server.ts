import { defineHandler } from 'void';
(globalThis as any).__slow ??= [];
export const loader = defineHandler(() => ({ n: (globalThis as any).__slow.length }));
export const actions = {
  default: defineHandler(async (c) => { const t = Date.now(); (globalThis as any).__slow.push('start'); await new Promise(r => setTimeout(r, 800)); (globalThis as any).__slow.push('end'); }),
  a: defineHandler(async () => { (globalThis as any).__slow.push('a-start'); await new Promise(r => setTimeout(r, 800)); (globalThis as any).__slow.push('a-end'); }),
  b: defineHandler(async () => { (globalThis as any).__slow.push('b-start'); await new Promise(r => setTimeout(r, 100)); (globalThis as any).__slow.push('b-end'); }),
};
