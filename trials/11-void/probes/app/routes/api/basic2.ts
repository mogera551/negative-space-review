import { basicAuth, defineHandler } from 'void';
// 対照(A-9): 関数が同期で文字列を返す
export const POST = defineHandler(basicAuth({ username: () => 'u', password: () => 'p' }), () => ({ in: 'sync' }));
