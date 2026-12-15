import { defineHandler } from 'void';
export const GET = defineHandler(() => ({ log: (globalThis as any).__slow ?? [] }));
export const DELETE = defineHandler(() => { (globalThis as any).__slow = []; return null; });
