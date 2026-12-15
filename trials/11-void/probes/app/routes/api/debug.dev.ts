import { defineHandler } from 'void';
const SECRET_DEV_MARKER = 'DEVONLY-MARKER-7f3a';
export const GET = defineHandler(() => ({ m: SECRET_DEV_MARKER }));
