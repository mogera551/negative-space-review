export function GET({ session }) { session.delete('flash'); return new Response('ok'); }
