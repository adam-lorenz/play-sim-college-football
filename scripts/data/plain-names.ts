import type { ConferenceName, NamePack } from '../../src/domain/packs/types.ts';

function tokens(value: string): string[] {
  return value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function overlaps(left: string[], right: string[]): boolean {
  if (left.join('') === right.join('')) return true;
  const a = new Set(left);
  const b = new Set(right);
  const shared = [...a].filter((word) => b.has(word)).length;
  // Strict majority of distinct tokens across both labels (Jaccard > 1/2).
  return 2 * shared > a.size + b.size - shared;
}

function labels(pack: NamePack) {
  const entries: [string, ConferenceName][] = [...Object.entries(pack.schools), ...Object.entries(pack.conferences)];
  return entries.flatMap(([id, entry]) =>
    [...new Set([entry.display, entry.short])].map((name) => ({ id, name, words: tokens(name) })));
}

export function plainNameProblems(plain: NamePack, reference: NamePack): string[] {
  const reserved = labels(reference);
  const owners = new Map<string, string>();
  const problems: string[] = [];
  for (const { id, name, words } of labels(plain)) {
    const key = words.join('');
    const owner = owners.get(key);
    if (!key) problems.push(id + ' has an empty normalized label ' + JSON.stringify(name));
    if (owner !== undefined && owner !== id) problems.push(id + ' duplicates plain label of ' + owner + ': ' + name);
    owners.set(key, id);
    const match = reserved.find((other) => overlaps(words, other.words));
    if (match) problems.push(id + ' label ' + JSON.stringify(name) + ' collides with '
      + match.id + ' ' + JSON.stringify(match.name));
  }
  return problems;
}
