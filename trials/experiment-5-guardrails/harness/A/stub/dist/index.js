// 確かめのコードを試すための、ごく素朴な仮の部品。依頼文の API の形だけを持つ。
// よく作り込んではいない(行の分け方は \n のみ、エラー処理も粗い)。
import { EventEmitter } from 'node:events';

export function createEventStream(url, opts = {}) {
  const em = new EventEmitter();
  let retryMs = opts.retryMs ?? 3000;
  let lastId;
  let ac = null;
  let timer = null;
  let closed = false;
  em.readyState = 'connecting';

  const finish = () => {
    if (closed) return;
    closed = true;
    em.readyState = 'closed';
    if (timer) clearTimeout(timer);
    if (ac) ac.abort();
    em.emit('close');
  };
  em.close = finish;
  if (opts.signal) {
    if (opts.signal.aborted) queueMicrotask(finish);
    else opts.signal.addEventListener('abort', finish, { once: true });
  }

  const schedule = () => {
    if (closed) return;
    em.readyState = 'connecting';
    timer = setTimeout(connect, retryMs);
  };

  async function connect() {
    if (closed) return;
    ac = new AbortController();
    const headers = { ...(opts.headers || {}), Accept: 'text/event-stream' };
    if (lastId !== undefined) headers['Last-Event-ID'] = lastId;
    try {
      const res = await fetch(url, { headers, signal: ac.signal });
      if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
      em.readyState = 'open';
      em.emit('open');
      const dec = new TextDecoder();
      let buf = '';
      let ev = { event: 'message', data: [] };
      for await (const chunk of res.body) {
        buf += dec.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i);
          buf = buf.slice(i + 1);
          if (line === '') {
            if (ev.data.length) em.emit('message', { event: ev.event, data: ev.data.join('\n'), id: lastId });
            ev = { event: 'message', data: [] };
            continue;
          }
          const c = line.indexOf(':');
          const k = c < 0 ? line : line.slice(0, c);
          const v = c < 0 ? '' : line.slice(c + 1).replace(/^ /, '');
          if (k === 'data') ev.data.push(v);
          else if (k === 'event') ev.event = v;
          else if (k === 'id') lastId = v;
          else if (k === 'retry' && /^\d+$/.test(v)) retryMs = Number(v);
        }
        if (closed) return;
      }
    } catch (err) {
      if (closed) return;
      if (em.listenerCount('error')) em.emit('error', err);
    }
    schedule();
  }
  queueMicrotask(connect);
  return em;
}
