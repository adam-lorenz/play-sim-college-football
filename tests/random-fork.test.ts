import { expect, test } from 'vitest';
import { createRandom } from '../src/domain/random.ts';
import type { Random } from '../src/domain/random.ts';

function draws(stream: Random, count: number): number[] {
  return Array.from({ length: count }, () => stream.next());
}

test('different fork labels give different sequences', () => {
  const root = createRandom('test');
  expect(draws(root.fork('offense'), 8)).not.toEqual(draws(root.fork('defense'), 8));
});

test('fork sequence is independent of parent and sibling draws', () => {
  const baseline = createRandom('test');
  const expected = draws(baseline.fork('offense'), 1_000);

  const root = createRandom('test');
  draws(root.fork('defense'), 500);
  expect(draws(root.fork('offense'), 1_000)).toEqual(expected);

  draws(root, 500);
  expect(draws(root.fork('offense'), 1_000)).toEqual(expected);
});

test('the same seed and path reproduce exactly without advancing the parent', () => {
  const root = createRandom('test');
  function offense(stream: Random): Random {
    return stream.fork('world-7').fork('season-2027').fork('game-0042').fork('offense');
  }
  const child = offense(root);
  const replay = offense(createRandom('test'));

  expect(root.path).toBe('');
  expect(child.path).toBe('world-7/season-2027/game-0042/offense');
  expect(draws(child, 8)).toEqual(draws(replay, 8));
  expect(root.next()).toBe(createRandom('test').next());
});

test('fork rejects non-string labels rather than coercing them', () => {
  const root = createRandom('test');
  expect(() => root.fork(undefined as never)).toThrow(RangeError);
  expect(() => root.fork(123 as never)).toThrow(RangeError);
});

test('fork rejects labels outside the allowed alphabet', () => {
  const root = createRandom('test');
  for (const label of ['', 'Offense', 'a/b', 'a|b', 'a.b', 'a b', 'a\n']) {
    expect(() => root.fork(label)).toThrow(RangeError);
  }
  expect(root.fork('a0:_-').path).toBe('a0:_-');
});
