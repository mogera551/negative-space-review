// 問い合わせを abortSignal で止めたときの execute の返し方(doc は「拒否しない」と書く)
import { execute, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { a: String b: String }`);
const document = parse('{ a b }');
const rootValue = { a: () => new Promise(r => setTimeout(() => r('A'), 50)), b: 'B' };
{
  const ac = new AbortController(); ac.abort(new Error('already'));
  try { const r = execute({ schema, document, rootValue, abortSignal: ac.signal }); console.log('pre-aborted returned', r); } catch (e) { console.log('pre-aborted: execute THROWS synchronously:', e.message); }
}
{
  const ac = new AbortController();
  const p = execute({ schema, document, rootValue, abortSignal: ac.signal });
  setTimeout(() => ac.abort(new Error('mid-flight')), 10);
  try { console.log('mid-flight resolved', JSON.stringify(await p)); } catch (e) { console.log('mid-flight: promise REJECTS:', e.constructor.name, e.message, 'has partial result?', 'result' in e || Object.keys(e)); }
}
