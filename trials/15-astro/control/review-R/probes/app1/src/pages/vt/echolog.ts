export const GET = () => Response.json(globalThis.__echoLog ?? []);
export const DELETE = () => { globalThis.__echoLog = []; return new Response('ok'); };
