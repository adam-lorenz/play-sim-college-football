import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { loadPacks } from '../scripts/data/load.ts';
import { resolveName } from '../src/domain/names.ts';
import { simulateFixture } from './fixtures/name-replay.ts';

const packs = loadPacks(fileURLToPath(new URL('./fixtures/packs/valid/', import.meta.url)));
const universe = packs.universes['universe-fixture']!;
const real = { universe, names: packs.names['names-fixture']! };
const plain = { universe, names: packs.names['names-plain']! };
const seed = 'fixture-name-invariance';

function hash(lines: string): string {
  return createHash('sha256').update(lines, 'utf8').digest('hex');
}

test('switching active name packs preserves the replay hash', () => {
  expect(universe.schools.length).toBeGreaterThan(1);
  for (const { id } of universe.schools) {
    expect(resolveName(real.names, id).display).not.toBe(resolveName(plain.names, id).display);
  }
  const realLines = simulateFixture(real, seed);
  const plainLines = simulateFixture(plain, seed);
  expect(hash(plainLines), 'name-pack replay hash mismatch').toBe(hash(realLines));
  expect(plainLines).toBe(realLines);
});

test('the replay records each school id and responds to its seeded inputs', () => {
  const ids = universe.schools.map((school) => school.id).sort();
  const lines = simulateFixture(real, seed);
  const events = lines.split('\n').map((line) => JSON.parse(line));
  expect(events.map((event) => event.schoolId)).toEqual(ids);
  for (const event of events) expect(ids).toContain(event.drawnId);
  expect(hash(simulateFixture(real, seed + '-alternate'))).not.toBe(hash(lines));
});
