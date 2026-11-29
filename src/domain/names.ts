import type { Frozen, NameEntry, NamePack, SchoolId } from './packs/types.ts';

/**
 * What a school is called in the given name pack (PRD-03 §3.3). Throws on an id
 * the pack does not hold, including ids that name an `Object` prototype member.
 *
 * The active name pack is a world setting; simulation logic never calls this.
 * The simulation, the event log and every golden hash use ids only.
 */
export function resolveName(pack: Frozen<NamePack>, schoolId: SchoolId): Frozen<NameEntry> {
  if (!Object.hasOwn(pack.schools, schoolId)) {
    throw new Error('resolveName: unknown school id ' + JSON.stringify(schoolId));
  }
  return pack.schools[schoolId] as Frozen<NameEntry>;
}
