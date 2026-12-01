import type { Conference, ConferenceName, NamePack } from '../../src/domain/packs/types.ts';

// Generic descriptors alone do not establish a reference-name collision.
const generic = new Set(['state', 'university', 'college', 'school', 'conference', 'of', 'the', 'and']);

function tokenForms(value: string): string[][] {
  // Remove spacing accents before compatibility folding turns them into spaces.
  const folded = value.replace(/[\p{Cf}\u00b4\u02b9\u02bb-\u02bd]/gu, '')
    .normalize('NFKD').replace(/\p{M}/gu, '').normalize('NFKC').toLowerCase();
  const split = folded.match(/[\p{L}\p{N}]+/gu) ?? [];
  const joined = folded.replace(/[^\p{L}\p{N}\s]/gu, '').trim().split(/\s+/u).filter(Boolean);
  // Join runs of standalone initials, including the digit in fixture codes like F. S. 2.
  const initials = joined.join(' ').replace(/(?<!\S)(?:[\p{L}\p{N}] )+[\p{L}\p{N}](?!\S)/gu,
    (run) => run.replaceAll(' ', '')).split(' ').filter(Boolean);
  return [split, joined, initials];
}

type Form = { key: string; words: Set<string> };

function overlaps(left: Form, right: Form): boolean {
  if (left.key === right.key) return true;
  let shared = 0;
  let specific = false;
  for (const word of right.words) {
    if (!left.words.has(word)) continue;
    shared++;
    if (!generic.has(word)) specific = true;
  }
  if (!specific) return false;
  if (shared === right.words.size) return true;
  // Strict majority of distinct tokens across both labels (Jaccard > 1/2).
  return 2 * shared > left.words.size + right.words.size - shared;
}

function labels(pack: NamePack) {
  const entries: [string, ConferenceName][] = [...Object.entries(pack.schools), ...Object.entries(pack.conferences)];
  return entries.flatMap(([id, entry]) =>
    [...new Set([entry.display, entry.short])].map((name) => {
      const forms = new Map<string, Form>();
      for (const tokens of tokenForms(name)) {
        const key = tokens.join(' ');
        if (!forms.has(key)) forms.set(key, { key, words: new Set(tokens) });
      }
      return { id, name, forms: [...forms.values()] };
    }));
}

// D38 permits these exact pairs only, against the real school's short label.
function approvedHoopsMatch(id: string, name: string, realId: string, realName: string, reference: NamePack): boolean {
  const real = reference.schools[realId];
  if (!real || real.short !== realName || real.display === realName) return false;
  return (id === 'sch_0023' && name === 'Narragansett Bay' && realId === 'sch_0018' && realName === 'BAY')
    || (id === 'sch_0131' && name === 'Sac River' && realId === 'sch_0183' && realName === 'SAC');
}

export function plainNameProblems(plain: NamePack, reference: NamePack, allowD38 = false): string[] {
  const reserved = labels(reference);
  const owners = new Map<string, string>();
  const problems: string[] = [];
  for (const { id, name, forms } of labels(plain)) {
    const keys = forms.map((form) => form.key);
    if (keys.includes('')) problems.push(id + ' has an empty normalized label ' + JSON.stringify(name));
    for (const key of keys) {
      const owner = owners.get(key);
      if (owner !== undefined && owner !== id) {
        problems.push(id + ' duplicates plain label of ' + owner + ': ' + name);
        break;
      }
    }
    for (const key of keys) owners.set(key, id);
    const match = reserved.find((other) =>
      forms.some((left) => other.forms.some((right) => overlaps(left, right)))
      && !(allowD38 && approvedHoopsMatch(id, name, other.id, other.name, reference)));
    if (match) problems.push(id + ' label ' + JSON.stringify(name) + ' collides with '
      + match.id + ' ' + JSON.stringify(match.name));
  }
  return problems;
}

export function geographicDivisionProblems(plain: NamePack, reference: NamePack, conferences: Conference[]): string[] {
  const problems: string[] = [];
  for (const conference of conferences) {
    const used = new Set<string>();
    for (const { id } of conference.divisions) {
      const real = reference.divisions[id];
      const entry = plain.divisions[id];
      if (!real || !entry || !['East', 'West'].includes(real.display) || real.short !== real.display
        || entry.display !== real.display || entry.short !== real.short) {
        problems.push(id + ' must preserve a sourced East/West display and short label');
      } else if (used.has(entry.short)) {
        problems.push(conference.id + ' repeats division label ' + entry.short);
      } else {
        used.add(entry.short);
      }
    }
  }
  return problems;
}
