import type { EventStream, EventStreamError, EventStreamMessage } from '../../src/index.js';

/**
 * すべての公開イベントを、配信時の readyState と一緒に文字列で記録する。
 * 形式: 'open@open'、'message:{json}@open'、'error:kind[:status]@state'、'close@closed'
 */
export function record(stream: EventStream): { log: string[]; errors: EventStreamError[]; messages: EventStreamMessage[] } {
  const log: string[] = [];
  const errors: EventStreamError[] = [];
  const messages: EventStreamMessage[] = [];
  stream.on('open', () => log.push(`open@${stream.readyState}`));
  stream.on('message', (m) => {
    messages.push(m);
    log.push(`message:${JSON.stringify(m)}@${stream.readyState}`);
  });
  stream.on('error', (e) => {
    errors.push(e);
    log.push(`error:${e.kind}${e.status === undefined ? '' : `:${e.status}`}@${stream.readyState}`);
  });
  stream.on('close', () => log.push(`close@${stream.readyState}`));
  return { log, errors, messages };
}

export function msg(event: string, data: string, id?: string): string {
  const m: EventStreamMessage = id === undefined ? { event, data } : { event, data, id };
  return `message:${JSON.stringify(m)}@open`;
}
