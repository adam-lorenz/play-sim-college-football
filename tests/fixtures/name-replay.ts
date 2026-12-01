import type { Frozen, NamePack, UniversePack } from '../../src/domain/packs/types.ts';
import { EventLog } from '../../src/domain/log/event-log.ts';
import { createRandom } from '../../src/domain/random.ts';

type FixtureWorld = { universe: Frozen<UniversePack>; names: Frozen<NamePack> };

/** Fixture-only replay: visit the schools in stable id order and select another id from the universe. */
export function simulateFixture(world: FixtureWorld, seed: string): string {
  const ids = world.universe.schools.map((school) => school.id).sort();
  const rng = createRandom(seed).fork('fixture');
  const log = new EventLog();
  for (const [seq, id] of ids.entries()) {
    log.append({ seq, type: 'fixture-draw', schoolId: id, drawnId: rng.pick(ids) });
  }
  return log.canonicalLines();
}
