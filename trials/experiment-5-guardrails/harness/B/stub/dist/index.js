// 仮の部品(確かめのコードを試すためだけの、ごく素朴な実装)。依頼文の API の形だけを持つ。
import http from 'node:http';
import { EventEmitter } from 'node:events';

export function createUploadQueue({ endpoint, concurrency = 2, retries = 3 }) {
  const em = new EventEmitter();
  const waiting = [];
  const active = new Map();
  let paused = false;
  let seq = 0;
  let idleWaiters = [];

  function checkIdle() {
    if (waiting.length === 0 && active.size === 0) {
      const w = idleWaiters; idleWaiters = [];
      w.forEach((r) => r());
    }
  }
  function pump() {
    while (!paused && active.size < concurrency && waiting.length) {
      const job = waiting.shift();
      send(job);
    }
    checkIdle();
  }
  function send(job) {
    const url = new URL(endpoint + '/' + job.name);
    const req = http.request(url, { method: 'PUT', headers: { 'Content-Length': job.data.length } }, (res) => {
      res.resume();
      res.on('end', () => {
        active.delete(job.id);
        if (res.statusCode >= 200 && res.statusCode < 300) {
          em.emit('progress', { id: job.id, sent: job.data.length, total: job.data.length });
          em.emit('done', { id: job.id });
        } else fail(job, new Error('HTTP ' + res.statusCode));
        pump();
      });
    });
    job.req = req;
    active.set(job.id, job);
    req.on('error', (err) => {
      if (job.cancelled) return;
      active.delete(job.id);
      fail(job, err);
      pump();
    });
    req.end(Buffer.from(job.data));
  }
  function fail(job, error) {
    if (job.attempts < retries) { job.attempts++; waiting.unshift(job); return; }
    em.emit('failed', { id: job.id, error });
  }
  return {
    add({ name, data }) {
      const id = String(++seq);
      waiting.push({ id, name, data, attempts: 0 });
      queueMicrotask(pump);
      return id;
    },
    cancel(id) {
      const i = waiting.findIndex((j) => j.id === id);
      if (i >= 0) waiting.splice(i, 1);
      const a = active.get(id);
      if (a) { a.cancelled = true; a.req.destroy(); active.delete(id); }
      queueMicrotask(pump);
    },
    pause() { paused = true; },
    resume() { paused = false; pump(); },
    on(name, fn) { em.on(name, fn); return this; },
    onIdle() { return new Promise((r) => { idleWaiters.push(r); checkIdle(); }); },
  };
}
