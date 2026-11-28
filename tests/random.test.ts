import { expect, test } from 'vitest';
import { createRandom } from '../src/domain/random.ts';

// PRD-02 reference vectors for cyrb128("test|") followed by sfc32.
test('freezes the first eight next values for seed test', () => {
  const rng = createRandom('test');
  expect(Array.from({ length: 8 }, () => rng.next())).toEqual([
    0.5215922619681805,
    0.5148269687779248,
    0.625079600373283,
    0.968644410604611,
    0.9439155738800764,
    0.624751269351691,
    0.3088808497413993,
    0.07482602493837476,
  ]);
});

test('freezes the first eight inclusive integers for seed test', () => {
  const rng = createRandom('test');
  expect(Array.from({ length: 8 }, () => rng.int(0, 99))).toEqual([7, 94, 41, 65, 20, 70, 48, 30]);
});

test('rejects words in the incomplete final bucket', () => {
  const rng = createRandom('test');
  expect(rng.int(0, 0x8000_0000)).toBe(1326633148);
  expect(rng.next()).toBe(0.07482602493837476);
});

test('samples reproducibly across the entire safe integer range', () => {
  const rng = createRandom('test');
  expect(rng.int(Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)).toBe(-7017033752660647);
  expect(rng.next()).toBe(0.625079600373283);
});

test('consumes a word for each degenerate draw', () => {
  const rng = createRandom('test');
  expect(rng.int(-5, -5)).toBe(-5);
  expect(rng.chance(0)).toBe(false);
  expect(rng.chance(1)).toBe(true);
  expect(rng.pick(['only'])).toBe('only');
  expect(rng.weighted([
    { item: 'zero', weight: 0 },
    { item: 'positive', weight: Number.MIN_VALUE },
  ])).toBe('positive');
  expect(rng.next()).toBe(0.624751269351691);
});

test('selects an item with non-uniform weights', () => {
  const rng = createRandom('test');
  expect(rng.weighted([
    { item: 'light', weight: 1 },
    { item: 'heavy', weight: 3 },
    { item: 'zero', weight: 0 },
  ])).toBe('heavy');
});

test('rejects invalid inputs without drawing', () => {
  const rng = createRandom('test');
  expect(() => rng.int(1, 0)).toThrow(RangeError);
  expect(() => rng.int(0.5, 1)).toThrow(RangeError);
  expect(() => rng.int(0, Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  expect(() => rng.chance(-1)).toThrow(RangeError);
  expect(() => rng.chance(2)).toThrow(RangeError);
  expect(() => rng.chance(NaN)).toThrow(RangeError);
  expect(() => rng.pick([])).toThrow(RangeError);
  expect(() => rng.weighted([{ item: 'zero', weight: 0 }])).toThrow(RangeError);
  expect(() => rng.weighted([{ item: 'negative', weight: -1 }])).toThrow(RangeError);
  expect(() => rng.weighted([{ item: 'infinite', weight: Infinity }])).toThrow(RangeError);
  expect(rng.next()).toBe(0.5215922619681805);
});
