import { describe, expect, it } from 'vitest';
import { canonicalLines, EventLog, replayLines } from '../src/domain/log/event-log.ts';

describe('EventLog', () => {
  it('starts at zero and rejects gaps and duplicate sequence numbers', () => {
    const log = new EventLog();

    expect(() => log.append({ seq: 1, type: 'test' })).toThrow('Expected event seq 0, got 1');
    log.append({ seq: 0, type: 'test' });
    expect(() => log.append({ seq: 0, type: 'test' })).toThrow('Expected event seq 1, got 0');
    log.append({ seq: 1, type: 'test' });
    expect(canonicalLines(log)).toBe('{"seq":0,"type":"test"}\n{"seq":1,"type":"test"}');
  });

  it('rejects a fractional payload without consuming a sequence number', () => {
    const log = new EventLog();

    expect(() => log.append({ seq: 0, type: 'test', payload: { yards: 0.5 } }))
      .toThrow('Expected an integer at $.payload.yards');
    expect(canonicalLines(log)).toBe('');
    log.append({ seq: 0, type: 'test', payload: { yards: 1 } });
    expect(canonicalLines(log)).toBe('{"payload":{"yards":1},"seq":0,"type":"test"}');
  });

  it('keeps the recorded payload when the caller mutates its input', () => {
    const log = new EventLog();
    const payload = { yards: 4 };

    log.append({ seq: 0, type: 'test', payload });
    payload.yards = 12;
    expect(canonicalLines(log)).toBe('{"payload":{"yards":4},"seq":0,"type":"test"}');
  });
});

describe('replayLines', () => {
  it('replays identical inputs to identical LF-separated lines', () => {
    const run = (seed: string, log: EventLog) => {
      log.append({ type: 'test', seed, seq: 0 });
      log.append({ seq: 1, type: 'test', yards: 5 });
    };

    const first = replayLines('seed\r\none', run);
    expect(first).toBe(replayLines('seed\r\none', run));
    expect(first).toBe('{"seed":"seed\\r\\none","seq":0,"type":"test"}\n{"seq":1,"type":"test","yards":5}');
    expect(first).not.toContain('\r');
    expect(first).not.toBe(replayLines('other', run));
  });
});
