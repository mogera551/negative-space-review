import { defineHandler } from 'void';
export const GET = defineHandler(() => ({ runs: (globalThis as any).__runs ?? [] }));
