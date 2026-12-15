import { basicAuth, defineHandler } from 'void';
export const GET = defineHandler(basicAuth({ username: '', password: 'pw' }), () => ({ in: 'empty-user' }));
export const PUT = defineHandler(basicAuth({ username: () => { throw new Error('SECRET-cred'); }, password: 'p' }), () => ({ in: 'throw' }));
