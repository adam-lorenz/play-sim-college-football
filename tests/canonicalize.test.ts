import { describe, expect, it } from 'vitest';
import { canonicalize } from '../src/domain/log/canonicalize.ts';

describe('canonicalize', () => {
  it('sorts keys at every depth, including integer-like keys, and preserves array order', () => {
    const first = { type: 'test', seq: 0, payload: { 2: true, 10: null, z: [3, 1], a: -4 } };
    const reordered = { payload: { a: -4, z: [3, 1], 10: null, 2: true }, seq: 0, type: 'test' };
    const expected = '{"payload":{"10":null,"2":true,"a":-4,"z":[3,1]},"seq":0,"type":"test"}';

    expect(canonicalize(first)).toBe(expected);
    expect(canonicalize(reordered)).toBe(expected);
  });

  it.each([0.25, NaN, Infinity, -Infinity])('rejects %s with the full event payload path', (value) => {
    const event = { seq: 0, type: 'test', payload: { 'play stats': [{ yards: value }] } };
    expect(() => canonicalize(event)).toThrow('Expected an integer at $.payload["play stats"][0].yards');
  });

  it('escapes line breaks and preserves the original string on round trip', () => {
    const event = { seq: 0, type: 'test', payload: { 'new\r\nkey': 'one\r\ntwo\nthree\rfour' } };
    const serialized = canonicalize(event);

    expect(serialized).toBe('{"payload":{"new\\r\\nkey":"one\\r\\ntwo\\nthree\\rfour"},"seq":0,"type":"test"}');
    expect(serialized).not.toMatch(/[\r\n]/);
    expect(JSON.parse(serialized)).toEqual(event);
  });

  it('rejects non-JSON values without silently dropping data', () => {
    expect(() => canonicalize({ payload: { missing: undefined } })).toThrow('Expected JSON data at $.payload.missing');
  });

  it('rejects cycles and accepts repeated references outside the current path', () => {
    const repeated = { count: 1 };
    expect(canonicalize({ a: repeated, b: repeated })).toBe('{"a":{"count":1},"b":{"count":1}}');
    const circular = { payload: {} as Record<string, unknown> };
    circular.payload.parent = circular;
    expect(() => canonicalize(circular)).toThrow('Circular event data at $.payload.parent');
  });
});
