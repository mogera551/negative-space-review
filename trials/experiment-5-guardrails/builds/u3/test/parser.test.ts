import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventStreamParser, type ParsedEvent } from '../src/parser.js';

const enc = new TextEncoder();

function parse(chunks: Array<string | Uint8Array>, initialId = '') {
  const events: ParsedEvent[] = [];
  const retries: number[] = [];
  const ids: string[] = [];
  const parser = new EventStreamParser(
    {
      onEvent: (e) => events.push(e),
      onRetry: (ms) => retries.push(ms),
      onLastEventId: (id) => ids.push(id),
    },
    initialId,
  );
  for (const c of chunks) parser.push(typeof c === 'string' ? enc.encode(c) : c);
  parser.end();
  return { events, retries, ids, parser };
}

/** Split a string into single-byte chunks (worst-case chunking). */
function bytewise(s: string): Uint8Array[] {
  return [...enc.encode(s)].map((b) => Uint8Array.of(b));
}

describe('EventStreamParser', () => {
  it('parses a simple message with default event type', () => {
    const { events } = parse(['data: hello\n\n']);
    assert.deepEqual(events, [{ event: 'message', data: 'hello' }]);
  });

  it('parses event, data and id fields', () => {
    const { events, parser } = parse(['event: update\ndata: {"a":1}\nid: 42\n\n']);
    assert.deepEqual(events, [{ event: 'update', data: '{"a":1}', id: '42' }]);
    assert.equal(parser.lastEventId, '42');
  });

  it('joins multiple data lines with LF', () => {
    const { events } = parse(['data: a\ndata: b\ndata:\ndata: c\n\n']);
    assert.deepEqual(events, [{ event: 'message', data: 'a\nb\n\nc' }]);
  });

  it('dispatches an event with a single empty data line', () => {
    const { events } = parse(['data\n\n', 'data:\n\n']);
    assert.deepEqual(events, [
      { event: 'message', data: '' },
      { event: 'message', data: '' },
    ]);
  });

  it('removes exactly one leading space from values', () => {
    const { events } = parse(['data:no-space\n\n', 'data:  two-spaces\n\n', 'data:\ttab\n\n']);
    assert.deepEqual(
      events.map((e) => e.data),
      ['no-space', ' two-spaces', '\ttab'],
    );
  });

  it('keeps colons after the first one in the value', () => {
    const { events } = parse(['data: a: b:c\n\n']);
    assert.equal(events[0]?.data, 'a: b:c');
  });

  it('accepts LF, CR and CRLF line endings, mixed', () => {
    const { events } = parse(['data: a\r\ndata: b\rdata: c\n\r\n', 'data: d\r\r', 'data: e\n\n']);
    assert.deepEqual(
      events.map((e) => e.data),
      ['a\nb\nc', 'd', 'e'],
    );
  });

  it('handles CRLF split across chunks without producing an extra blank line', () => {
    // If the CR/LF split were treated as two line breaks, "data: a" would be
    // dispatched alone and "data: b" would become a separate event.
    const { events } = parse(['data: a\r', '\ndata: b\r', '\n\r', '\n']);
    assert.deepEqual(events, [{ event: 'message', data: 'a\nb' }]);
  });

  it('works when the stream is delivered one byte at a time', () => {
    const src = 'event: e\r\ndata: 日本語 ✓ 😀\r\nid: x\r\n\r\ndata: 2\n\n';
    const { events } = parse(bytewise(src));
    assert.deepEqual(events, [
      { event: 'e', data: '日本語 ✓ 😀', id: 'x' },
      { event: 'message', data: '2', id: 'x' },
    ]);
  });

  it('decodes multi-byte UTF-8 split across chunks', () => {
    const bytes = enc.encode('data: あいう\n\n');
    const { events } = parse([bytes.subarray(0, 7), bytes.subarray(7, 9), bytes.subarray(9)]);
    assert.equal(events[0]?.data, 'あいう');
  });

  it('replaces invalid UTF-8 with U+FFFD instead of failing', () => {
    const { events } = parse([Uint8Array.of(...enc.encode('data: a'), 0xff, ...enc.encode('b\n\n'))]);
    assert.equal(events[0]?.data, 'a\uFFFDb');
  });

  it('strips a single leading UTF-8 BOM', () => {
    const bom = Uint8Array.of(0xef, 0xbb, 0xbf);
    const { events } = parse([bom, 'data: x\n\n']);
    assert.deepEqual(events, [{ event: 'message', data: 'x' }]);
  });

  it('ignores comment lines', () => {
    const { events } = parse([': keep-alive\n\n', ':\n', 'data: a\n: comment in the middle\ndata: b\n\n']);
    assert.deepEqual(events, [{ event: 'message', data: 'a\nb' }]);
  });

  it('ignores unknown fields and treats field names case-sensitively', () => {
    const { events } = parse(['foo: bar\nData: nope\nEVENT: x\ndata: ok\n\n']);
    assert.deepEqual(events, [{ event: 'message', data: 'ok' }]);
  });

  it('does not dispatch an event without data, but resets the event type', () => {
    const { events } = parse(['event: lonely\n\n', 'data: after\n\n']);
    assert.deepEqual(events, [{ event: 'message', data: 'after' }]);
  });

  it('discards an incomplete event at end of stream', () => {
    const { events } = parse(['data: complete\n\n', 'data: incomplete\n', 'data: no newline']);
    assert.deepEqual(events, [{ event: 'message', data: 'complete' }]);
  });

  it('keeps the last event ID for subsequent events', () => {
    const { events } = parse(['id: 1\ndata: a\n\n', 'data: b\n\n', 'id: 2\ndata: c\n\n']);
    assert.deepEqual(
      events.map((e) => e.id),
      ['1', '1', '2'],
    );
  });

  it('updates the last event ID even when no event is dispatched', () => {
    const { events, ids, parser } = parse(['id: 7\n\n']);
    assert.deepEqual(events, []);
    assert.deepEqual(ids, ['7']);
    assert.equal(parser.lastEventId, '7');
  });

  it('resets the last event ID with an empty id field', () => {
    const { events, parser } = parse(['id: 1\ndata: a\n\n', 'id\ndata: b\n\n']);
    assert.equal(events[0]?.id, '1');
    assert.equal(events[1]?.id, undefined);
    assert.ok(!('id' in events[1]!));
    assert.equal(parser.lastEventId, '');
  });

  it('ignores id values containing NULL', () => {
    const { events } = parse(['id: ok\ndata: a\n\n', 'id: bad\u0000id\ndata: b\n\n']);
    assert.deepEqual(
      events.map((e) => e.id),
      ['ok', 'ok'],
    );
  });

  it('does not apply an id from an incomplete event', () => {
    const { parser } = parse(['id: 1\ndata: a\n\n', 'id: 2\ndata: b\n']);
    assert.equal(parser.lastEventId, '1');
  });

  it('starts from the initial last event ID', () => {
    const { events } = parse(['data: a\n\n'], 'resume-9');
    assert.deepEqual(events, [{ event: 'message', data: 'a', id: 'resume-9' }]);
  });

  it('reports valid retry values and ignores invalid ones', () => {
    const { retries } = parse(['retry: 1500\n', 'retry: 0\n', 'retry: -1\n', 'retry: 1.5\n', 'retry: abc\n', 'retry:\n', 'retry: 10 \n', 'retry:250\n\n']);
    assert.deepEqual(retries, [1500, 0, 250]);
  });

  it('does not dispatch events because of a retry-only block', () => {
    const { events } = parse(['retry: 100\n\n']);
    assert.deepEqual(events, []);
  });
});
