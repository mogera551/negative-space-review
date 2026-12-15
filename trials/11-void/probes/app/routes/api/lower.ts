import { defineHandler } from 'void';
export const get = defineHandler(() => ({ lower: true }));
export default defineHandler(() => ({ dflt: true }));
