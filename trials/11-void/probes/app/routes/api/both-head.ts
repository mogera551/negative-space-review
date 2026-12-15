import { defineHandler } from 'void';
export const GET = defineHandler((c) => c.text('from-GET'));
