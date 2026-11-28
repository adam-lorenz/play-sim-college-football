import { canonicalize } from './canonicalize.ts';

export type LogEvent = {
  readonly seq: number;
  readonly type: string;
  readonly [key: string]: unknown;
};

export class EventLog {
  #lines: string[] = [];

  append(event: LogEvent): void {
    const expected = this.#lines.length;
    if (event.seq !== expected) {
      throw new RangeError('Expected event seq ' + expected + ', got ' + event.seq);
    }

    // Capture the event at append time, before callers can change its payload.
    this.#lines.push(canonicalize(event));
  }

  canonicalLines(): string {
    return this.#lines.join('\n');
  }
}

export function canonicalLines(log: EventLog): string {
  return log.canonicalLines();
}

export function replayLines(seed: string, run: (seed: string, log: EventLog) => void): string {
  const log = new EventLog();
  run(seed, log);
  return canonicalLines(log);
}
