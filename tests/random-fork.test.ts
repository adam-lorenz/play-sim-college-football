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
  const child = root.fork('season-2027').fork('game:0042');
  const replay = createRandom('test').fork('season-2027').fork('game:0042');

  expect(root.path).toBe('');
  expect(child.path).toBe('/season-2027/game:0042');
  expect(draws(child, 8)).toEqual(draws(replay, 8));
  expect(root.next()).toBe(createRandom('test').next());
});

test('fork rejects labels outside the allowed alphabet', () => {
  const root = createRandom('test');
  for (const label of ['', 'Offense', 'a/b', 'a|b', 'a.b', 'a b', 'a\n']) {
    expect(() => root.fork(label)).toThrow(RangeError);
  }
  expect(root.fork('a0:_-').path).toBe('/a0:_-');
});
