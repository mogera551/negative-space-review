// 偽の送り手・偽の時計で待ち行列のロジックを見る
import { makeHarness, settle, track } from '../target/test/helpers/fake.ts';

function line(s: string): void {
  console.log(s);
}

// 1. PQ-21 と SPEC-44: 同じ name を 2 つ、concurrency 2
{
  const h = makeHarness({ concurrency: 2 });
  h.queue.add({ name: 'same', data: new Uint8Array(1) });
  h.queue.add({ name: 'same', data: new Uint8Array(1) });
  await settle();
  line(`[1] concurrency=2, 同名 2 件: 送信中 = ${h.transport.pending().length}(PQ-21 の式では min(2,2)=2)`);
}

// 2. done のリスナーで add: onIdle はその項目が終わるまで解決しない(PQ-18)
{
  const h = makeHarness();
  let added = false;
  h.queue.on('done', () => {
    if (!added) {
      added = true;
      h.queue.add({ name: 'second', data: new Uint8Array(1) });
    }
  });
  h.queue.add({ name: 'first', data: new Uint8Array(1) });
  const idle = track(h.queue.onIdle());
  await settle();
  h.transport.pendingFor('first').respond(200);
  await settle();
  line(`[2] first done 後 onIdle resolved=${idle.resolved}, pending=${h.transport.pending().map((a) => a.name).join(',')}`);
  h.transport.pendingFor('second').respond(200);
  await settle();
  line(`[2] second done 後 onIdle resolved=${idle.resolved}`);
}

// 3. 一時停止中に満了した送り直しを cancel、その後 onIdle
{
  const h = makeHarness({ concurrency: 1 });
  const id = h.queue.add({ name: 'a', data: new Uint8Array(1) });
  h.queue.add({ name: 'b', data: new Uint8Array(1) });
  await settle();
  h.transport.pendingFor('a').respond(503);
  await settle();
  h.queue.pause();
  h.timers.fireAll();
  await settle();
  line(`[3] 停止中に満了: pending=${h.transport.pending().length} timers=${h.timers.pending().length}`);
  h.queue.cancel(id);
  await settle();
  line(`[3] 満了済みを cancel 後: pending=${h.transport.pending().length}(停止中なので b は始まらないはず)`);
  const idle = track(h.queue.onIdle());
  await settle();
  line(`[3] onIdle(停止中・b が待ち) resolved=${idle.resolved}`);
  h.queue.resume();
  await settle();
  h.transport.pendingFor('b').respond(200);
  await settle();
  line(`[3] resume して b done: onIdle resolved=${idle.resolved}; events a=${h.eventsFor(id).map((e) => e.type).join(',')}`);
}

// 4. listener の中で他の項目を cancel: その項目の未配信イベントは配られない
{
  const h = makeHarness({ concurrency: 2 });
  const ids: string[] = [];
  h.queue.on('progress', (e) => {
    if (e.id === ids[0]) h.queue.cancel(ids[1] ?? '');
  });
  ids.push(h.queue.add({ name: 'x', data: new Uint8Array(1) }));
  ids.push(h.queue.add({ name: 'y', data: new Uint8Array(1) }));
  await settle();
  line(`[4] y のイベント: ${JSON.stringify(h.eventsFor(ids[1] ?? ''))}; y の試行 aborted=${h.transport.attempts[1]?.aborted}`);
}

// 5. onIdle を空のときに呼ぶ → すぐ。add+cancel を同じ区間で → イベントなし
{
  const h = makeHarness();
  const id = h.queue.add({ name: 'z', data: new Uint8Array(2) });
  h.queue.cancel(id);
  const idle = track(h.queue.onIdle());
  await settle();
  line(`[5] add+cancel 同区間: events=${h.events.length} aborted=${h.transport.attempts[0]?.aborted} idle=${idle.resolved}`);
}

// 6. 送り直しの待ち時間の列
{
  const h = makeHarness({ retries: 8, concurrency: 1 });
  h.queue.add({ name: 'r', data: new Uint8Array(1) });
  await settle();
  const delays: number[] = [];
  for (let i = 0; i < 9; i++) {
    h.transport.pendingFor('r').fail();
    await settle();
    const t = h.timers.pending();
    if (t.length === 0) break;
    delays.push(t[0]!.ms);
    h.timers.fireAll();
    await settle();
  }
  line(`[6] 待ち時間: ${delays.join(',')}; attempts=${h.transport.countFor('r')}; last=${h.events.at(-1)?.type}`);
}

// 7. リスナーがイベントの payload を書き換えると、後のリスナーに見える
{
  const h = makeHarness();
  const seen: number[] = [];
  h.queue.on('progress', (e) => {
    (e as { sent: number }).sent = 999;
  });
  h.queue.on('progress', (e) => seen.push(e.sent));
  h.queue.add({ name: 'm', data: new Uint8Array(1) });
  await settle();
  line(`[7] 2 番目のリスナーが見た sent: ${seen.join(',')}(1 番目が書き換え)`);
}
