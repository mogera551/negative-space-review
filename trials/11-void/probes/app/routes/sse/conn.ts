import { defineHandler } from 'void';
export const GET = defineHandler(() => (globalThis as any).__conn ?? {});
