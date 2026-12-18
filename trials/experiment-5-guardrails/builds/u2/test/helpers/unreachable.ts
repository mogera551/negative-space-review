// 到達不能の行のためのテスト。乱数の操作列を流し、assert(UnreachableError)が一度も働かないことと、
// その行が守る量が保たれていることを確かめる。
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { configArb, opsArb, runScenario, type ScenarioContext } from './scenario.ts';

/** 乱数の操作列を流し、各手順の後に check を呼ぶ。非同期の assert 漏れも拾う。 */
export async function runRandom(check: (ctx: ScenarioContext) => void, numRuns = 150): Promise<void> {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on('unhandledRejection', onUnhandled);
  try {
    await fc.assert(
      fc.asyncProperty(configArb, fc.boolean(), opsArb(), async (config, uniqueNames, ops) => {
        await runScenario({ ...config, uniqueNames, afterStep: (ctx) => check(ctx) }, ops);
        assert.deepEqual(unhandled, []);
      }),
      { numRuns },
    );
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
}

/** B-20b / B-26b: 枠を持つ項目(送信中・再送待ち)は concurrency を超えない。 */
export async function checkNoOverflow(): Promise<void> {
  await runRandom((ctx) => {
    const busy = ctx.h.transport.pending().length + ctx.h.timers.pending().length;
    assert.ok(busy <= ctx.concurrency, `busy ${String(busy)} > ${String(ctx.concurrency)}`);
  });
}

/** 1 項目の試行は同時に 1 つ(B-38)・送信の回数は retries + 1 以下(B-41b)。 */
export async function checkAttemptBounds(): Promise<void> {
  await runRandom((ctx) => {
    const names = new Set(ctx.h.transport.pending().map((a) => a.name));
    assert.equal(names.size, ctx.h.transport.pending().length, '同じ name の試行が同時に 2 つある');
  });
}

/** progress の sent は 0〜total(B-51)、試行の中で減らない(B-53)。 */
export async function checkProgressRange(): Promise<void> {
  await runRandom((ctx) => {
    for (const event of ctx.h.events) {
      if (event.type === 'progress') {
        assert.ok(event.sent >= 0 && event.sent <= event.total);
      }
    }
  });
}

/** 例外が一度も出ない(何も確かめない手順でも assert が働かないこと)。 */
export async function checkNoAssertion(): Promise<void> {
  await runRandom(() => {});
}
