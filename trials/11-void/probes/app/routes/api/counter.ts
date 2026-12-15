import { defineHandler } from 'void';
let n = 0;
export const GET = defineHandler(() => ({ n: ++n }));
