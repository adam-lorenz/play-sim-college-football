import type { Frozen, NamePack, PackManifest, Packs, RulesPack, UniversePack } from '../../src/domain/packs/types.ts';
import { validatePacks } from './validate.ts';

/** Thrown when a packs directory does not validate; `problems` are the validator's lines. */
export class PackLoadError extends Error {
  readonly problems: readonly string[];

  constructor(directory: string, problems: readonly string[]) {
    super('loadPacks: ' + directory + ' failed validation (' + problems.length
      + (problems.length === 1 ? ' problem' : ' problems') + '):\n' + problems.join('\n'));
    this.name = 'PackLoadError';
    this.problems = problems;
  }
}

/**
 * Freeze `value` and everything reachable from it. An object that is already
 * frozen still has its children visited (a frozen parent can hold a mutable
 * child); `seen` makes each object visited once, so shared or cyclic references
 * end.
 */
export function deepFreeze<T>(value: T, seen: WeakSet<object> = new WeakSet()): Frozen<T> {
  if (value !== null && typeof value === 'object' && !seen.has(value)) {
    seen.add(value);
    for (const key of Reflect.ownKeys(value)) {
      deepFreeze((value as Record<PropertyKey, unknown>)[key], seen);
    }
    Object.freeze(value);
  }
  return value as Frozen<T>;
}

/**
 * Read and validate every pack in `directory` (`pnpm data:validate` rules), then
 * return them typed and deeply frozen: any write throws a `TypeError`. Throws a
 * `PackLoadError` listing every problem if any pack is invalid, so nothing is
 * ever loaded from a pack the validator would fail.
 *
 * This lives outside `src/domain` because it reads files; the domain receives
 * the returned `Frozen<Packs>`.
 */
export function loadPacks(directory: string): Frozen<Packs> {
  const result = validatePacks(directory);
  if (!result.ok) {
    throw new PackLoadError(directory, [...result.problems, ...result.packs.flatMap((pack) => pack.problems)]);
  }
  const manifests: Record<string, PackManifest> = Object.create(null) as Record<string, PackManifest>;
  const universes: Record<string, UniversePack> = Object.create(null) as Record<string, UniversePack>;
  const names: Record<string, NamePack> = Object.create(null) as Record<string, NamePack>;
  const rules: Record<string, RulesPack> = Object.create(null) as Record<string, RulesPack>;
  for (const pack of result.packs) {
    if (!pack.data) {
      throw new Error('loadPacks: ' + pack.pack + ' passed validation without its data');
    }
    const { manifest, content } = pack.data;
    manifests[pack.pack] = manifest;
    switch (manifest.kind) {
      case 'universe':
        universes[pack.pack] = {
          schools: content['schools.json'] as UniversePack['schools'],
          conferences: content['conferences.json'] as UniversePack['conferences'],
        };
        break;
      case 'names':
        names[pack.pack] = content['names.json'] as NamePack;
        break;
      case 'rules':
        rules[pack.pack] = content['rules.json'] as RulesPack;
        break;
      default:
        // The validator only passes kinds with a content schema; a kind that gains
        // one must gain a case here too, or loading fails loudly.
        throw new Error('loadPacks: ' + pack.pack + ' has kind ' + JSON.stringify(manifest.kind)
          + ', which the loader does not read yet');
    }
  }
  return deepFreeze({ manifests, universes, names, rules });
}
