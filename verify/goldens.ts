import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { formatGoldenLogEntry, goldenReasonLength } from './golden-log.ts';

export type Golden = {
  readonly name: string;
  readonly seed: string;
  lines(seed: string): string;
};

type GoldenHash = { seed: string; sha256: string };
type GoldenSnapshot = Record<string, GoldenHash>;

export const goldens: readonly Golden[] = [];

const defaultFiles = {
  snapshot: new URL('./golden.json', import.meta.url),
  log: new URL('./GOLDEN-LOG.md', import.meta.url),
};

export function computeGoldenHashes(registry: readonly Golden[] = goldens): GoldenSnapshot {
  const names = new Set<string>();
  const ordered = [...registry].sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
  return Object.fromEntries(ordered.map(({ name, seed, lines }) => {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name) || names.has(name)) {
      throw new Error('Invalid or duplicate golden name ' + JSON.stringify(name));
    }
    names.add(name);
    const input = lines(seed);
    if (input.includes('\r')) {
      throw new Error('Golden ' + name + ' must use LF line endings');
    }
    return [name, { seed, sha256: createHash('sha256').update(input, 'utf8').digest('hex') }];
  }));
}

export function readGoldenSnapshot(file = defaultFiles.snapshot): GoldenSnapshot {
  return parseSnapshot(readFileSync(file, 'utf8'));
}

function parseSnapshot(source: string): GoldenSnapshot {
  const parsed: unknown = JSON.parse(source);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('golden.json must contain an object keyed by golden name');
  }
  for (const [name, entry] of Object.entries(parsed)) {
    if (typeof entry?.seed !== 'string' || typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(entry.sha256)) {
      throw new Error('Invalid stored golden ' + JSON.stringify(name));
    }
  }
  return parsed as GoldenSnapshot;
}

export function updateGoldenHashes(
  reason: string | undefined,
  registry: readonly Golden[] = goldens,
  files = defaultFiles,
): string[] {
  const explanation = reason?.trim() ?? '';
  if (goldenReasonLength(explanation) < 20) {
    throw new Error('--update-golden requires --reason with at least 20 non-whitespace characters');
  }
  const original = readFileSync(files.snapshot, 'utf8');
  const before = parseSnapshot(original);
  const after = computeGoldenHashes(registry);
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const changed = names.filter((name) => before[name]?.seed !== after[name]?.seed
    || before[name]?.sha256 !== after[name]?.sha256);
  if (changed.length === 0) {
    return [];
  }

  const log = readFileSync(files.log, 'utf8');
  if (!log.endsWith('\n')) {
    throw new Error('GOLDEN-LOG.md must end with a newline before appending');
  }
  const date = new Date().toISOString().slice(0, 10);
  const entries = changed.map((name) => formatGoldenLogEntry(
    date, name, before[name]?.sha256, after[name]?.sha256, explanation,
  ));
  writeFileSync(files.snapshot, JSON.stringify(after, null, 2) + '\n');
  try {
    appendFileSync(files.log, entries.join(''));
  } catch (error) {
    writeFileSync(files.snapshot, original);
    throw error;
  }
  return changed;
}
