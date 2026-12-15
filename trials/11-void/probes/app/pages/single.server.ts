import { defineHandler } from 'void';
export const loader = defineHandler((c) => { if (c.req.query('lfail')) throw new Error('SECRET-loader-after'); return { ok: 1 }; });
export const action = defineHandler(() => {});
