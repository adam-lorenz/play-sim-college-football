import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { packChecksum } from '../scripts/data/json.ts';
import { loadPacks } from '../scripts/data/load.ts';
import { validatePacks } from '../scripts/data/validate.ts';
import type { ValidationResult } from '../scripts/data/validate.ts';
import type { PackSource } from '../src/domain/packs/types.ts';
import { checkDataPacks } from '../verify/invariants/data-packs.ts';

const packs = fileURLToPath(new URL('../data/packs/', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures/packs/', import.meta.url));
const cli = fileURLToPath(new URL('../scripts/data-validate.ts', import.meta.url));
const releaseNull = ' is null (--release needs every rules value sourced)';

/** A made-up source for test edits only; it says nothing about the real rules. */
const testSource: PackSource = { label: 'Test source', url: 'https://example.com/rules', retrieved: '2026-11-29' };

function allProblems(result: ValidationResult): string[] {
  return [...result.problems, ...result.packs.flatMap((pack) => pack.problems)];
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function isSlot(value: unknown): value is { value: unknown; source: unknown } {
  return value !== null && typeof value === 'object' && Object.keys(value).sort().join() === 'source,value';
}

/** Every JSON path in `value` at which a sourced slot or a bare value is null, written independently of the validator. */
function nullPaths(value: unknown, at = ''): string[] {
  if (value === null) {
    return [at];
  }
  if (typeof value !== 'object') {
    return [];
  }
  if (isSlot(value)) {
    return value.value === null || value.source === null ? [at] : [];
  }
  return Object.entries(value).flatMap(([key, child]) => nullPaths(child, at + '/' + key));
}

/** Every sourced-slot path in `value`. */
function slotPaths(value: unknown, at = ''): string[] {
  if (isSlot(value)) {
    return [at];
  }
  if (value === null || typeof value !== 'object') {
    return [];
  }
  return Object.entries(value).flatMap(([key, child]) => slotPaths(child, at + '/' + key));
}

describe('the committed rules-2027 pack (S3.7 done-when)', () => {
  const rules = readJson(join(packs, 'rules-2027', 'rules.json'));

  test('has a slot for every rules field the PRD sketch and register D24 name, at both levels', () => {
    const level = ['seasonWeeks', 'regularSeasonGames', 'byesPerTeam', 'rosterLimit', 'scholarshipLimit', 'bowlGames',
      'playoff/field', 'playoff/autoBids', 'playoff/firstRoundByes'];
    expect(slotPaths(rules).sort()).toEqual([
      ...level.map((field) => '/levels/FBS/' + field),
      ...level.map((field) => '/levels/FCS/' + field),
      '/overtime/startYardLine',
      '/overtime/twoPointShootoutFromPeriod',
      '/overtime/twoPointTryRequiredFromPeriod',
    ].sort());
  });

  test('pnpm data:validate passes without --release', () => {
    expect(allProblems(validatePacks(packs))).toEqual([]);
    const result = spawnSync(process.execPath, [cli], { encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('PASS rules-2027 (rules)');
    expect(result.stdout).toMatch(/^DATA VALIDATE PASS \(\d+ packs?\)$/m);
  });

  test('--release fails on exactly the null rules values, one line each, and only while any remain', () => {
    const expected = nullPaths(rules).map((path) => 'rules-2027/rules.json: ' + path + releaseNull);
    const result = validatePacks(packs, { release: true });
    // Other packs (the universe's unannounced title games, D31) have their own release test.
    expect(result.packs.find((pack) => pack.pack === 'rules-2027')?.problems).toEqual(expected);
    expect(result.ok).toBe(allProblems(result).length === 0);

    const cliResult = spawnSync(process.execPath, [cli, '--release'], { encoding: 'utf8' });
    expect(cliResult.status).toBe(result.ok ? 0 : 1);
    for (const line of expected) {
      expect(cliResult.stdout).toContain('FAIL ' + line + '\n');
    }
  });

  test('the I-002 invariant passes on the committed packs', () => {
    expect(() => checkDataPacks()).not.toThrow();
  });

  test('loadPacks returns it, typed and frozen', () => {
    const loaded = loadPacks(packs);
    const pack = loaded.rules['rules-2027'];
    expect(pack).toEqual(rules);
    expect(loaded.manifests['rules-2027']?.kind).toBe('rules');
    expect(Object.getPrototypeOf(loaded.rules)).toBeNull();
    expect(() => { (pack!.overtime.startYardLine as { value: number | null }).value = 25; }).toThrow(TypeError);
    expect(() => { (pack!.levels as Record<string, unknown>).D2 = {}; }).toThrow(TypeError);
  });
});

describe('rules checks on a scratch packs directory', () => {
  let root: string;
  const rulesPath = (): string => join(root, 'rules-2027', 'rules.json');

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'gridiron-rules-'));
    cpSync(join(packs, 'rules-2027'), join(root, 'rules-2027'), { recursive: true });
  });

  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  /** Edit rules.json and re-seal the manifest checksum, so only the edit is wrong. */
  function editRules(edit: (rules: Record<string, Record<string, unknown>>) => void): void {
    const rules = readJson(rulesPath()) as Record<string, Record<string, unknown>>;
    edit(rules);
    writeFileSync(rulesPath(), JSON.stringify(rules, null, 2) + '\n');
    const manifestPath = join(root, 'rules-2027', 'manifest.json');
    const manifest = readJson(manifestPath) as Record<string, unknown>;
    manifest.checksum = packChecksum({ 'rules.json': rules });
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  }

  /** Fill every slot with a placeholder test value and source (test data only, never committed). */
  function fillAll(value: unknown): void {
    if (value === null || typeof value !== 'object') {
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      if (isSlot(child)) {
        (value as Record<string, unknown>)[key] = { value: 1, source: { ...testSource } };
      } else {
        fillAll(child);
      }
    }
  }

  function overtime(rules: Record<string, Record<string, unknown>>): Record<string, unknown> {
    return rules.overtime!;
  }

  function problems(release = false): string[] {
    return allProblems(validatePacks(root, { release }));
  }

  test('with every value sourced, both modes pass and the CLI exits 0 with --release', () => {
    editRules(fillAll);
    expect(problems()).toEqual([]);
    expect(problems(true)).toEqual([]);
    const result = spawnSync(process.execPath, [cli, '--release', root], { encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('DATA VALIDATE --release PASS (1 pack)');
  });

  test('one unsourced value fails --release only, naming that value', () => {
    editRules((rules) => {
      fillAll(rules);
      overtime(rules).startYardLine = { value: null, source: null };
    });
    expect(problems()).toEqual([]);
    expect(problems(true)).toEqual(['rules-2027/rules.json: /overtime/startYardLine' + releaseNull]);
    const result = spawnSync(process.execPath, [cli, root, '--release'], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('DATA VALIDATE --release FAIL (1 problem, 1 pack)');
  });

  test('a value without its source, or a source without its value, fails in both modes', () => {
    editRules((rules) => {
      fillAll(rules);
      overtime(rules).twoPointTryRequiredFromPeriod = { value: null, source: null };
      overtime(rules).startYardLine = { value: 1, source: null };
      overtime(rules).twoPointShootoutFromPeriod = { value: null, source: { ...testSource } };
    });
    const expected = [
      'rules-2027/rules.json: /overtime/startYardLine/source is null but /value is set: every rules value needs its source',
      'rules-2027/rules.json: /overtime/twoPointTryRequiredFromPeriod' + releaseNull,
      'rules-2027/rules.json: /overtime/twoPointShootoutFromPeriod/value is null but /source is set: a source needs its value',
    ];
    expect(problems()).toEqual([expected[0], expected[2]]);
    expect(problems(true)).toEqual(expected);
  });

  test('a source cannot be retrieved after the pack was built (manifest builtOn)', () => {
    const builtOn = (readJson(join(root, 'rules-2027', 'manifest.json')) as { builtOn: string }).builtOn;
    editRules((rules) => {
      overtime(rules).startYardLine = { value: 1, source: { ...testSource, retrieved: builtOn } };
      overtime(rules).twoPointShootoutFromPeriod = { value: 1, source: { ...testSource, retrieved: '2099-01-01' } };
    });
    expect(problems()).toEqual([
      'rules-2027/rules.json: /overtime/twoPointShootoutFromPeriod/source/retrieved "2099-01-01" is later than the manifest builtOn '
        + JSON.stringify(builtOn),
    ]);

    const manifestPath = join(root, 'rules-2027', 'manifest.json');
    const manifest = readJson(manifestPath) as Record<string, unknown>;
    manifest.builtOn = '2099-01-01';
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    expect(problems()).toEqual([]);

    manifest.builtOn = '2026-11-28';
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    expect(problems()).toEqual([
      'rules-2027/rules.json: /overtime/startYardLine/source/retrieved ' + JSON.stringify(builtOn)
        + ' is later than the manifest builtOn "2026-11-28"',
      'rules-2027/rules.json: /overtime/twoPointShootoutFromPeriod/source/retrieved "2099-01-01" is later than the manifest builtOn "2026-11-28"',
    ]);
  });

  test('a source must have a real retrieval date and a web address', () => {
    editRules((rules) => {
      overtime(rules).startYardLine = { value: 1, source: { ...testSource, retrieved: '2026-02-30' } };
      overtime(rules).twoPointShootoutFromPeriod = { value: 1, source: { ...testSource, url: 'from memory' } };
    });
    expect(problems()).toEqual([
      'rules-2027/rules.json: /overtime/twoPointShootoutFromPeriod/source/url must match pattern "^https?://\\S+$"',
    ]);
    editRules((rules) => {
      overtime(rules).twoPointShootoutFromPeriod = { value: null, source: null };
    });
    expect(problems()).toEqual([
      'rules-2027/rules.json: /overtime/startYardLine/source/retrieved "2026-02-30" is not a real date',
    ]);
  });

  test('values are whole numbers of zero or more, and the shape is fixed', () => {
    editRules((rules) => {
      overtime(rules).startYardLine = { value: 2.5, source: { ...testSource } };
      overtime(rules).twoPointShootoutFromPeriod = { value: -1, source: { ...testSource } };
      overtime(rules).twoPointTryRequiredFromPeriod = { value: null, source: null, note: 'x' };
      (rules.levels!.FBS as Record<string, unknown>).tier = { value: null, source: null };
      delete (rules.levels!.FCS as Record<string, unknown>).bowlGames;
      rules.levels!.D2 = {};
    });
    expect(problems()).toEqual([
      'rules-2027/rules.json: /levels unknown field "D2"',
      'rules-2027/rules.json: /levels/FBS unknown field "tier"',
      'rules-2027/rules.json: /levels/FCS missing field "bowlGames"',
      'rules-2027/rules.json: /overtime/startYardLine/value must be integer',
      'rules-2027/rules.json: /overtime/twoPointTryRequiredFromPeriod unknown field "note"',
      'rules-2027/rules.json: /overtime/twoPointShootoutFromPeriod/value must be >= 0',
    ]);
  });

  test('a whole section set to null is a schema error, not an unsourced value', () => {
    editRules((rules) => { (rules as Record<string, unknown>).overtime = null; });
    expect(problems()).toEqual(['rules-2027/rules.json: /overtime must be object']);
  });

  test('--release ignores the nulls a names pack is allowed to hold (register D20)', () => {
    editRules(fillAll);
    cpSync(join(fixtures, 'valid'), root, { recursive: true });
    expect(problems(true)).toEqual([]);
  });

  test('the I-002 invariant throws with every validator problem', () => {
    editRules((rules) => { overtime(rules).startYardLine = { value: 1, source: null }; });
    writeFileSync(join(root, 'stray.json'), '{}');
    expect(() => checkDataPacks(root)).toThrow(
      'pnpm data:validate fails:\n'
      + 'stray.json: unexpected file in the packs directory (each data pack is a directory)\n'
      + 'rules-2027/rules.json: /overtime/startYardLine/source is null but /value is set: every rules value needs its source',
    );
  });
});
