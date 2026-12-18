import { randomUUID } from 'node:crypto';
import { assert, assertNever, unreachable } from "./assert.js";
import { classifyResult } from "./classify.js";
import { createHttpTransport, DEFAULT_CHUNK_SIZE, DEFAULT_IDLE_TIMEOUT_MS } from "./transport.js";
import { checkId, checkListener, resolveFile, resolveOptions } from "./validate.js";
export const RETRY_BASE_MS = 250;
export const RETRY_CAP_MS = 10_000;
/** n 回目の送り直しの前の待ち時間: 250 ms × 2^(n−1)、上限 10 秒(SPEC-33)。 */
export function retryDelayMs(resend) {
    // B-44b 到達不能: 送り直しの回数は 1 から数える
    assert(Number.isInteger(resend) && resend >= 1, 'B-44b: resend must be an integer >= 1');
    return Math.min(RETRY_BASE_MS * 2 ** (resend - 1), RETRY_CAP_MS);
}
export function defaultInternals() {
    return {
        transport: createHttpTransport({ idleTimeoutMs: DEFAULT_IDLE_TIMEOUT_MS, chunkSize: DEFAULT_CHUNK_SIZE }),
        timers: {
            setTimeout: (callback, ms) => setTimeout(callback, ms),
            clearTimeout: (handle) => {
                clearTimeout(handle);
            },
        },
        retryDelayMs,
        newId: () => randomUUID(),
        reportListenerError: (error) => {
            // SPEC-50: 後で非同期に投げ直す
            queueMicrotask(() => {
                throw error;
            });
        },
    };
}
export function createUploadQueue(options) {
    return createQueueWith(options, defaultInternals());
}
export function createQueueWith(options, internals) {
    return new UploadQueueImpl(options, internals);
}
class UploadQueueImpl {
    #endpointBase;
    #concurrency;
    #retries;
    #internals;
    #paused = false;
    /** 待ち(add の順)。 */
    #waiting = [];
    /** 枠を持つ項目: 送信中・再送待ち(SPEC-33)。 */
    #active = new Set();
    /** 終わっていない項目: 待ち ∪ 枠を持つ項目。 */
    #byId = new Map();
    #seq = 0;
    #listeners = { progress: [], done: [], failed: [] };
    #deliveries = [];
    #flushScheduled = false;
    #delivering = false;
    #idleWaiters = [];
    constructor(options, internals) {
        const resolved = resolveOptions(options);
        this.#endpointBase = resolved.endpointBase;
        this.#concurrency = resolved.concurrency;
        this.#retries = resolved.retries;
        this.#internals = internals;
    }
    /** 空(SPEC-25, SPEC-46, SPEC-62)。 */
    get #idle() {
        return (this.#waiting.length === 0 && // B-72
            this.#active.size === 0 && // B-73(送信中)・B-74(再送待ち)
            this.#deliveries.length === 0 && // B-91: 未配信のイベントがない(SPEC-62)
            !this.#flushScheduled &&
            !this.#delivering);
    }
    add(file) {
        const resolved = resolveFile(file, this.#endpointBase);
        // B-18 / B-47 正常処理: add の時点で複製する(SPEC-45)
        const data = new Uint8Array(resolved.data);
        const id = this.#internals.newId();
        // B-21 到達不能: id は randomUUID で重ならない(SPEC-43)
        assert(!this.#byId.has(id), `B-21: id が重なった: ${id}`);
        const item = {
            id,
            name: resolved.name,
            url: resolved.url,
            data,
            seq: this.#seq++,
            resends: 0,
            phase: { kind: 'queued' },
        };
        // B-23 正常処理: 長さの上限を置かない(SPEC-53)。B-19 / B-20 は #pump で判定する
        this.#waiting.push(item);
        this.#byId.set(id, item);
        this.#pump();
        // B-22 正常処理: ここではリスナーを呼ばない(SPEC-48)
        return id;
    }
    cancel(id) {
        checkId(id);
        const item = this.#byId.get(id);
        if (item === undefined) {
            // B-56 / B-60 / B-61 状態維持: 知らない id・終わった項目・取消済みは何もしない(SPEC-42)
            return;
        }
        else {
            // B-56 正常処理
        }
        const phase = item.phase;
        switch (phase.kind) {
            case 'queued': {
                // B-57 正常処理: 待ちから外す(SPEC-40)
                const index = this.#waiting.indexOf(item);
                // B-57b 到達不能: 待ちの項目は待ちの並びにある
                assert(index >= 0, 'B-57b: 待ちの項目が待ちの並びにない');
                this.#waiting.splice(index, 1);
                break;
            }
            case 'sending':
                // B-58 正常処理: 中断し、送信中に数えない(SPEC-40)
                this.#active.delete(item);
                phase.attempt.controller.abort();
                break;
            case 'retryWait':
                // B-59 正常処理: 待ちを止める(SPEC-40)
                this.#internals.timers.clearTimeout(phase.timer);
                this.#active.delete(item);
                break;
            case 'retryDue':
                // B-59 正常処理: 一時停止中に満了していた送り直しを取りやめる(SPEC-40)
                this.#active.delete(item);
                break;
            case 'done':
            case 'failed':
            case 'cancelled':
                // B-60b 到達不能: 終わった項目は #byId から外してある
                unreachable(`B-60b: 終わった項目が #byId にある: ${phase.kind}`);
                break;
            default:
                assertNever(phase, 'B-57: 知らない状態');
        }
        item.phase = { kind: 'cancelled' };
        this.#byId.delete(id);
        // B-62 正常処理: イベントは出さない(SPEC-41)
        this.#pump(); // B-63
        this.#scheduleFlush(); // B-64: 空になったかを確かめる
    }
    pause() {
        // B-65 状態維持: 既に一時停止中でも一時停止のまま(SPEC-24a)
        // B-66 状態維持: 送信中には触れない(SPEC-23a)
        this.#paused = true;
    }
    resume() {
        if (!this.#paused) {
            // B-67 状態維持(SPEC-24)
            return;
        }
        else {
            this.#paused = false;
        }
        // B-70 異常処理: 一時停止中に満了した送り直しを add の順に始める(SPEC-34, SPEC-66)
        const due = [...this.#active].filter((item) => item.phase.kind === 'retryDue').sort((a, b) => a.seq - b.seq);
        for (const item of due) {
            this.#startAttempt(item);
        }
        this.#pump(); // B-68 / B-69
    }
    on(event, listener) {
        checkListener(event, listener);
        // B-83 正常処理: 同じ関数も登録した回数だけ呼ぶ(SPEC-49)
        this.#listeners[event].push(listener);
    }
    onIdle() {
        if (this.#idle) {
            // B-75 正常処理: 既に空ならすぐ解決する(SPEC-46)
            return Promise.resolve();
        }
        else {
            // B-75 状態維持: 空になるまで保留する。上限は置かない(SPEC-47)
            return new Promise((resolve) => {
                this.#idleWaiters.push(resolve);
            });
        }
    }
    /** 始めるかの判定(ledger.md 第 2 節 C)。 */
    #pump() {
        for (;;) {
            if (this.#paused) {
                // B-24 / B-19 状態維持: 一時停止中は始めない(SPEC-23)
                return;
            }
            else {
                // B-24 正常処理
            }
            const free = this.#concurrency - this.#active.size;
            // B-20b / B-26b 到達不能(SPEC-21)
            assert(free >= 0, `B-26b: 枠を持つ項目が concurrency を超えた: ${String(this.#active.size)}`);
            if (free === 0) {
                // B-20 / B-26 状態維持: 枠がない(SPEC-21)
                return;
            }
            else {
                // B-26 正常処理
            }
            const next = this.#takeStartable();
            if (next === undefined) {
                // B-25 状態維持: 待ちが空、または待ちが全部同じ name の先行で止まっている(SPEC-44)
                return;
            }
            else {
                // B-28 正常処理: その場で始める(SPEC-51)
                this.#startAttempt(next);
            }
        }
    }
    /** 待ちから、始めてよい最初の項目を取り出す(SPEC-44, SPEC-51)。 */
    #takeStartable() {
        const busyNames = new Set();
        for (const item of this.#active) {
            busyNames.add(item.name);
        }
        for (let index = 0; index < this.#waiting.length; index++) {
            const item = this.#waiting[index];
            // B-27 到達不能: 添字は長さの内側
            assert(item !== undefined, 'B-27: 待ちから undefined を取り出した');
            if (busyNames.has(item.name)) {
                // B-17 状態維持 / B-29 正常処理: 同じ name の先行が終わるまで待ちに残し、後ろを先に見る(SPEC-44)
                continue;
            }
            else {
                // B-29 正常処理: add の順で最初の項目
                this.#waiting.splice(index, 1);
                return item;
            }
        }
        return undefined;
    }
    #startAttempt(item) {
        const attempt = { controller: new AbortController(), lastSent: 0 };
        item.phase = { kind: 'sending', attempt };
        this.#active.add(item);
        // SPEC-39: 試行の最初に sent = 0
        this.#enqueue({ event: 'progress', item, payload: { id: item.id, sent: 0, total: item.data.byteLength } });
        let pending;
        try {
            pending = this.#internals.transport({
                url: item.url,
                body: item.data,
                headers: {
                    'content-type': 'application/octet-stream',
                    'content-length': String(item.data.byteLength),
                },
                signal: attempt.controller.signal,
                onProgress: (sent) => {
                    this.#onProgress(item, attempt, sent);
                },
            }).then((response) => ({ ok: true, response }), (error) => ({ ok: false, error })).then((result) => {
                this.#onResult(item, attempt, result);
            });
        }
        catch (error) {
            // B-32d 異常処理: 呼び出しが同期で例外を投げた(SPEC-69)
            pending = Promise.resolve().then(() => {
                this.#onResult(item, attempt, { ok: false, error });
            });
        }
        void pending;
    }
    #onProgress(item, attempt, sent) {
        const phase = item.phase;
        switch (phase.kind) {
            case 'cancelled':
                // B-54b 状態維持: 中断の後に遅れて届いた進みは捨てる(SPEC-40)
                return;
            case 'sending':
                break;
            case 'queued':
            case 'retryWait':
            case 'retryDue':
            case 'done':
            case 'failed':
                // B-54 到達不能: 決着の後に進みは届かない(Transport の約束)
                unreachable(`B-54: 送信中でない項目の進み: ${phase.kind}`);
                break;
            default:
                assertNever(phase, 'B-54: 知らない状態');
        }
        assert(phase.attempt === attempt, 'B-54: 前の試行の進みが届いた');
        // B-51 到達不能: Transport は 0〜total を返す
        assert(Number.isInteger(sent) && sent >= 0 && sent <= item.data.byteLength, `B-51: sent が範囲外: ${String(sent)}`);
        if (sent > attempt.lastSent) {
            // B-49 正常処理: 進んだら出す(SPEC-39)
            attempt.lastSent = sent;
            this.#enqueue({ event: 'progress', item, payload: { id: item.id, sent, total: item.data.byteLength } });
        }
        else {
            // B-53 状態維持: 進んでいなければ出さない(sent は試行の中で減らない)
        }
    }
    #onResult(item, attempt, result) {
        const phase = item.phase;
        switch (phase.kind) {
            case 'cancelled':
                // B-37 / B-38b 状態維持: 取り消した項目の結果は捨てる(SPEC-40)
                return;
            case 'sending':
                break;
            case 'queued':
            case 'retryWait':
            case 'retryDue':
            case 'done':
            case 'failed':
                // B-38 到達不能: 1 項目の試行は同時に 1 つ(SPEC-22d)
                unreachable(`B-38: 送信中でない項目に結果が届いた: ${phase.kind}`);
                break;
            default:
                assertNever(phase, 'B-38: 知らない状態');
        }
        assert(phase.attempt === attempt, 'B-38: 前の試行の結果が届いた');
        const outcome = classifyResult(result, item.url);
        switch (outcome.kind) {
            case 'success': {
                // B-40 正常処理: 送り直さずに終える(SPEC-22c)
                const total = item.data.byteLength;
                if (attempt.lastSent < total) {
                    // B-94 正常処理: done の前に sent = total を出す(SPEC-67)
                    this.#enqueue({ event: 'progress', item, payload: { id: item.id, sent: total, total } });
                }
                else {
                    // B-94 状態維持: 既に出してある
                }
                this.#finish(item, { kind: 'done' });
                // B-48 正常処理: done を 1 回出す(SPEC-37)
                this.#enqueue({ event: 'done', item, payload: { id: item.id } });
                break;
            }
            case 'retryable':
                if (item.resends < this.#retries) {
                    // B-41 異常処理: 送り直す。待つ間も枠を持つ(SPEC-33)
                    item.resends += 1;
                    const token = {};
                    const timer = this.#internals.timers.setTimeout(() => {
                        this.#onRetryTimer(item, token);
                    }, this.#internals.retryDelayMs(item.resends));
                    item.phase = { kind: 'retryWait', timer, token };
                }
                else {
                    // B-41b 到達不能(SPEC-22a)
                    assert(item.resends === this.#retries, `B-41b: 送り直しが retries を超えた: ${String(item.resends)}`);
                    // B-41 異常処理: 使い切ったのでやめる。B-42: failed を 1 回出す(SPEC-37)
                    this.#fail(item, outcome.error);
                }
                break;
            case 'fatal':
                // B-33 / B-33b / B-33e 異常処理: 送り直さない失敗(SPEC-30)
                this.#fail(item, outcome.error);
                break;
            default:
                assertNever(outcome, 'B-40: 知らない結果');
        }
        this.#pump();
        this.#scheduleFlush();
    }
    #onRetryTimer(item, token) {
        const phase = item.phase;
        if (phase.kind !== 'retryWait' || phase.token !== token) {
            // B-88b 到達不能: 取消は待ちを止めるので、満了は再送待ちの項目にだけ届く
            unreachable(`B-88b: 再送待ちでない項目の満了: ${phase.kind}`);
        }
        else if (this.#paused) {
            // B-45 / B-70 状態維持: 一時停止中は送り直さず、枠を持ったまま resume を待つ(SPEC-34)
            item.phase = { kind: 'retryDue' };
        }
        else {
            // B-45 異常処理: 送り直す(SPEC-22)
            this.#startAttempt(item);
        }
    }
    #fail(item, error) {
        this.#finish(item, { kind: 'failed' });
        this.#enqueue({ event: 'failed', item, payload: { id: item.id, error } });
    }
    #finish(item, phase) {
        assert(this.#active.delete(item), 'B-38: 枠を持たない項目が終わった');
        item.phase = phase;
        this.#byId.delete(item.id);
    }
    #enqueue(delivery) {
        this.#deliveries.push(delivery);
        this.#scheduleFlush();
    }
    #scheduleFlush() {
        if (this.#flushScheduled) {
            return; // 状態維持: 既に予約してある
        }
        else {
            this.#flushScheduled = true;
            queueMicrotask(() => {
                this.#flush();
            });
        }
    }
    /** イベントを配り、空になったら保留中の onIdle を解決する(SPEC-48)。 */
    #flush() {
        this.#flushScheduled = false;
        this.#delivering = true;
        try {
            for (;;) {
                const delivery = this.#deliveries.shift();
                if (delivery === undefined) {
                    break; // 配り終えた
                }
                else if (delivery.item.phase.kind === 'cancelled') {
                    // B-92 状態維持: 取消の前に積まれたイベントは出さない(SPEC-63)
                    continue;
                }
                else {
                    this.#deliver(delivery);
                }
            }
        }
        finally {
            this.#delivering = false;
        }
        if (this.#idle) {
            // B-76 正常処理: 保留中の onIdle をすべて解決する(SPEC-25)
            for (const resolve of this.#idleWaiters.splice(0)) {
                resolve();
            }
        }
        else {
            // B-72 / B-73 / B-74 / B-79 / B-91 状態維持: 空でない
        }
    }
    #deliver(delivery) {
        // B-93 正常処理: 配っている最中に足されたリスナーは、このイベントには呼ばない(SPEC-64)
        const listeners = this.#listeners[delivery.event].slice();
        // B-84 状態維持: リスナーが 0 なら何もしない(SPEC-49)
        for (const listener of listeners) {
            try {
                // B-86 状態維持: 戻り値(Promise を含む)は見ない(SPEC-50)
                listener(delivery.payload);
            }
            catch (error) {
                // B-85 異常処理: 残りのリスナーも呼び、例外は後で投げ直す(SPEC-50)
                this.#internals.reportListenerError(error);
            }
        }
    }
}
//# sourceMappingURL=queue.js.map