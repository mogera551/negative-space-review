export const ALL = async ({ request }) => {
  globalThis.__echoLog ??= [];
  globalThis.__echoLog.push({ m: request.method, u: '/vt/json', body: request.method==='GET'?'':(await request.text()).slice(0,200) });
  return Response.json({ ok: true, method: request.method });
};
