import { defineHandler } from 'void';
export const GET = defineHandler(() => ({ after: (globalThis as any).__after ?? null }));
