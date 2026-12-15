import { REDIS_HOST, REDIS_SECRET_HOST } from 'astro:env/server';
const g = globalThis as any; g.__mem ??= new Map();
export default function () { console.log('ENV_IN_DRIVER public=' + REDIS_HOST + ' secret=' + REDIS_SECRET_HOST); return { async getItem(k: string) { return g.__mem.get(k) ?? null; }, async setItem(k: string, v: any) { g.__mem.set(k, v); }, async removeItem(k: string) { g.__mem.delete(k); } }; }
