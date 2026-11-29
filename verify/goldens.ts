import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRandom } from '../src/domain/random.ts';
import { cos, exp, ln, powf, sin } from '../src/domain/det-math.ts';
import { formatGoldenLogEntry, goldenReasonLength } from './golden-log.ts';

export type Golden = {
  readonly name: string;
  readonly seed: string;
  lines(seed: string): string;
};

type GoldenHash = { seed: string; sha256: string };
export type GoldenSnapshot = Record<string, GoldenHash>;

function randomSequence(seed: string): string {
  const random = createRandom(seed);
  return Array.from({ length: 10_000 }, () => String(random.next())).join('\n');
}

function forkTree(seed: string): string {
  const root = createRandom(seed);
  const lines: string[] = [];
  for (const first of ['a', 'b']) {
    for (const second of ['a', 'b']) {
      for (const third of ['a', 'b']) {
        const leaf = root.fork(first).fork(second).fork(third);
        lines.push(leaf.path);
        for (let draw = 0; draw < 1_000; draw++) {
          lines.push(String(leaf.next()));
        }
      }
    }
  }
  return lines.join('\n');
}

function detMathTable(): string {
  const rows = Array.from({ length: 65 }, (_, index) => {
    const input = (index - 32) / 8;
    const positive = (index + 1) / 8;
    return [input, positive, exp(input), ln(positive), sin(input), cos(input), powf(positive, input)].join(',');
  });
  const powerCases = [
    [2, 30], [-2, 3], [10, -4], [-2, 1025],
    [2, -1074], [-0, -3], [0.5, 0.5],
  ] as const;
  for (const [base, exponent] of powerCases) {
    const result = powf(base, exponent);
    rows.push(['powf', Object.is(base, -0) ? '-0' : base, exponent, Object.is(result, -0) ? '-0' : result].join(','));
  }
  return rows.join('\n');
}

const requiredGoldenNames = ['det-math-table', 'fork-tree', 'random-sequence', 'toolchain'];

export const goldens: readonly Golden[] = [
  { name: 'random-sequence', seed: 'golden', lines: randomSequence },
  { name: 'fork-tree', seed: 'golden', lines: forkTree },
  { name: 'det-math-table', seed: 'fixed-table', lines: detMathTable },
  { name: 'toolchain', seed: 'abc', lines: (seed) => seed },
];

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

function describeGolden(entry: GoldenHash | undefined): string {
  return entry ? entry.sha256 + ' (seed ' + JSON.stringify(entry.seed) + ')' : '(missing)';
}

export function checkGoldenHashes(
  quick: boolean,
  expected = readGoldenSnapshot(),
  registry: readonly Golden[] = goldens,
): GoldenSnapshot {
  const selected = quick ? registry.filter(({ name }) => name === 'toolchain') : registry;
  if (selected.length === 0) {
    throw new Error('No determinism goldens registered');
  }

  const first = computeGoldenHashes(selected);
  const names = Object.keys(first);
  for (let run = 2; run <= 3; run++) {
    const repeated = computeGoldenHashes(selected);
    for (const name of names) {
      if (first[name]?.sha256 !== repeated[name]?.sha256) {
        throw new Error('golden ' + JSON.stringify(name) + ' changed in run ' + run
          + ': expected ' + describeGolden(first[name]) + ', got ' + describeGolden(repeated[name]));
      }
    }
  }

  const comparedNames = quick ? names : [...new Set([...names, ...Object.keys(expected)])].sort();
  for (const name of comparedNames) {
    const stored = Object.hasOwn(expected, name) ? expected[name] : undefined;
    const actual = Object.hasOwn(first, name) ? first[name] : undefined;
    if (stored?.sha256 !== actual?.sha256 || stored?.seed !== actual?.seed) {
      throw new Error('golden ' + JSON.stringify(name) + ' expected ' + describeGolden(stored)
        + ', got ' + describeGolden(actual));
    }
  }
  return first;
}

export function checkCoreGoldenHashes(quick: boolean, registry: readonly Golden[] = goldens): GoldenSnapshot {
  const registeredNames = new Set(registry.map(({ name }) => name));
  const required = quick ? ['toolchain'] : requiredGoldenNames;
  const missing = required.filter((name) => !registeredNames.has(name));
  if (missing.length !== 0) {
    throw new Error('Required golden not registered: ' + missing.join(', '));
  }
  return checkGoldenHashes(quick, readGoldenSnapshot(), registry);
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
