import { defineHandler } from 'void';
const circ: any = {}; circ.self = circ;
export const GET = defineHandler(async (c) => {
  const k = c.req.param('kind');
  switch (k) {
    case 'promise': return Promise.resolve({ a: 1 }) as any;
    case 'bigint': return { n: 1n } as any;
    case 'circular': return circ;
    case 'date': return new Date(0) as any;
    case 'map': return new Map([['a', 1]]) as any;
    case 'zero': return 0;
    case 'false': return false;
    case 'empty': return '';
    case 'stream': return new ReadableStream({ start(ct) { ct.enqueue(new TextEncoder().encode('hi')); ct.close(); } }) as any;
    case 'buffer': return new TextEncoder().encode('hi').buffer as any;
    case 'blob': return new Blob(['hi']) as any;
    case 'null': return null;
    case 'error': throw new Error('SECRET-DETAIL-api');
    case 'string-throw': throw 'SECRET-string';
    case 'null-throw': throw null;
    default: return { k };
  }
});
