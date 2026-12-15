import { defineHandler } from 'void';
let hits = 0;
export const GET = defineHandler(() => ({ hits: ++hits, body: 'x'.repeat(10) }));
