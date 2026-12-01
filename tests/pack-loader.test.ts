import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { deepFreeze, loadPacks, PackLoadError } from '../scripts/data/load.ts';
import { validatePacks } from '../scripts/data/validate.ts';
import { resolveName } from '../src/domain/names.ts';
import type { NamePack } from '../src/domain/packs/types.ts';

const fixtures = fileURLToPath(new URL('./fixtures/packs/', import.meta.url));

/** Every object and array reachable from `value`, with its path. */
function objectsIn(value: unknown, at = '$'): Array<[string, object]> {
  if (value === null || typeof value !== 'object') {
    return [];
  }
  return [[at, value], ...Object.entries(value).flatMap(([key, child]) => objectsIn(child, at + '.' + key))];
}

describe('loadPacks on the valid fixture', () => {
  const packs = loadPacks(join(fixtures, 'valid'));

  test('returns every pack, typed and keyed by pack id', () => {
    expect(Object.keys(packs.manifests).sort()).toEqual(['names-fixture', 'names-plain', 'universe-fixture']);
    expect(packs.manifests['universe-fixture']?.kind).toBe('universe');
    expect(packs.manifests['names-fixture']?.checksum).toMatch(/^sha256:[0-9a-f]{64}$/);

    expect(Object.keys(packs.universes)).toEqual(['universe-fixture']);
    const universe = packs.universes['universe-fixture'];
    expect(universe?.schools.map((school) => school.id)).toEqual([
      'sch_0001', 'sch_0002', 'sch_0003', 'sch_0004', 'sch_0005', 'sch_0006', 'sch_0007', 'sch_0008',
    ]);
    expect(universe?.schools[0]).toEqual({
      id: 'sch_0001', level: 'FBS', conferenceId: 'con_001', divisionId: 'div_001', regionId: 'US-OH',
    });
    expect(universe?.schools[4]).toEqual({
      id: 'sch_0005', level: 'FCS', conferenceId: 'con_002', divisionId: null, regionId: 'US-OH',
    });
    expect(universe?.conferences).toEqual([
      { id: 'con_001', level: 'FBS', group: 'power4', hasTitleGame: true, divisions: [{ id: 'div_001' }, { id: 'div_002' }] },
      { id: 'con_002', level: 'FCS', group: 'fcs', hasTitleGame: false, divisions: [] },
    ]);

    expect(Object.keys(packs.names)).toEqual(['names-fixture', 'names-plain']);
    expect(Object.keys(packs.names['names-fixture']?.schools ?? {})).toHaveLength(8);
    expect(packs.names['names-fixture']?.conferences.con_002).toEqual({ display: 'Fixture Lower Conference', short: 'FLC' });
    expect(packs.names['names-fixture']?.divisions).toEqual({
      div_001: { display: 'Fixture Upper East Division', short: 'FUE' },
      div_002: { display: 'Fixture Upper West Division', short: 'FUW' },
    });
  });

  test('every object and array it returns is frozen', () => {
    const all = objectsIn(packs);
    expect(all.length).toBeGreaterThan(30);
    expect(all.filter(([, value]) => !Object.isFrozen(value)).map(([at]) => at)).toEqual([]);
  });

  test.each<[string, () => void]>([
    ['change a school field', () => { (packs.universes['universe-fixture']!.schools[0] as { level: string }).level = 'FCS'; }],
    ['add a school field', () => { (packs.universes['universe-fixture']!.schools[0] as Record<string, unknown>).tier = 1; }],
    ['push to the schools list', () => { (packs.universes['universe-fixture']!.schools as unknown[]).push({}); }],
    ['replace a school in the list', () => { (packs.universes['universe-fixture']!.schools as unknown[])[0] = {}; }],
    ['sort the conferences list in place', () => { (packs.universes['universe-fixture']!.conferences as unknown[]).reverse(); }],
    ['push to a conference\'s divisions', () => { (packs.universes['universe-fixture']!.conferences[0]!.divisions as unknown[]).push({ id: 'div_009' }); }],
    ['change a school\'s division', () => { (packs.universes['universe-fixture']!.schools[0] as { divisionId: string | null }).divisionId = null; }],
    ['change a division name', () => { (packs.names['names-fixture']!.divisions.div_001 as { display: string }).display = 'X'; }],
    ['change a display name', () => { (packs.names['names-fixture']!.schools.sch_0001 as { display: string }).display = 'X'; }],
    ['set a cleared-only field', () => { (packs.names['names-fixture']!.schools.sch_0001 as { nickname: string | null }).nickname = 'X'; }],
    ['delete a name entry', () => { delete (packs.names['names-fixture']!.schools as Record<string, unknown>).sch_0001; }],
    ['add a pack', () => { (packs.names as Record<string, unknown>)['names-other'] = {}; }],
    ['replace the names record', () => { (packs as { names: unknown }).names = {}; }],
    ['change a manifest checksum', () => { (packs.manifests['names-fixture'] as { checksum: string }).checksum = 'sha256:0'; }],
    ['push a manifest source', () => { (packs.manifests['names-fixture']!.sources as unknown[]).push({}); }],
  ])('throws a TypeError on any write: %s', (_what, write) => {
    expect(write).toThrow(TypeError);
  });

  test('the frozen data is unchanged after the attempted writes', () => {
    expect(packs.universes['universe-fixture']?.schools).toHaveLength(8);
    expect(packs.universes['universe-fixture']?.schools[0]?.level).toBe('FBS');
    expect(packs.universes['universe-fixture']?.conferences[0]?.id).toBe('con_001');
    expect(packs.names['names-fixture']?.schools.sch_0001).toEqual({
      display: 'Fixture School One', short: 'FS1', nickname: null, mascot: null, stadium: null,
    });
    expect(Object.keys(packs.names)).toEqual(['names-fixture', 'names-plain']);
  });

  test('a missing pack id reads as undefined, never as an inherited Object member', () => {
    for (const record of [packs.manifests, packs.universes, packs.names]) {
      expect(Object.getPrototypeOf(record)).toBeNull();
      expect(record.constructor).toBeUndefined();
      expect(record.toString).toBeUndefined();
    }
  });

  test('two loads return equal data but separate objects', () => {
    const again = loadPacks(join(fixtures, 'valid'));
    expect(again).toEqual(packs);
    expect(again.names['names-fixture']).not.toBe(packs.names['names-fixture']);
  });
});

describe('loadPacks refuses anything the validator fails', () => {
  test.each([
    ['bad-id', 'universe-fixture/schools.json: /2/id must match pattern "^sch_[0-9]{4}$"'],
    ['duplicate-id', 'universe-fixture/schools.json: /3 duplicate id "sch_0003" (first at /2)'],
    ['missing-manifest', 'universe-fixture: missing manifest.json'],
    ['wrong-kind', 'universe-fixture/manifest.json: /kind must be one of "universe", "names", "rules", "engine", "calibration", "people-names"'],
    ['unknown-field', 'universe-fixture/schools.json: /1 unknown field "tier"'],
    ['uncleared-nickname', 'names-example/names.json: /schools/sch_0001/nickname must be null without documented clearance'],
  ])('the %s fixture throws a PackLoadError with its problem', (fixture, problem) => {
    const directory = join(fixtures, fixture);
    let error: unknown;
    try {
      loadPacks(directory);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(PackLoadError);
    expect((error as PackLoadError).problems).toEqual([problem]);
    expect((error as PackLoadError).message).toBe(
      'loadPacks: ' + directory + ' failed validation (1 problem):\n' + problem,
    );
  });

  test('the validator hands over parsed data only for a pack with no problems', () => {
    const valid = validatePacks(join(fixtures, 'valid')).packs;
    expect(valid.map((pack) => Object.keys(pack.data?.content ?? {}))).toEqual([
      ['names.json'],
      ['names.json'],
      ['conferences.json', 'schools.json'],
    ]);
    const broken = validatePacks(join(fixtures, 'unknown-field')).packs;
    expect(broken.map((pack) => [pack.problems.length, pack.data])).toEqual([[1, undefined]]);
  });

  test('a missing directory throws', () => {
    expect(() => loadPacks(join(fixtures, 'nowhere'))).toThrow(PackLoadError);
  });

  describe('on a scratch copy', () => {
    let root: string;

    beforeEach(() => {
      root = mkdtempSync(join(tmpdir(), 'gridiron-load-'));
      cpSync(join(fixtures, 'valid'), root, { recursive: true });
    });

    afterEach(() => {
      rmSync(root, { recursive: true });
    });

    test('a cross-pack count failure is refused by the loader', () => {
      const path = join(root, 'universe-fixture', 'manifest.json');
      const manifest = JSON.parse(readFileSync(path, 'utf8'));
      manifest.expectedSchoolCount = 7;
      writeFileSync(path, JSON.stringify(manifest));
      expect(() => loadPacks(root)).toThrow('expectedSchoolCount 7 differs from schools.json count 8');
    });

    test('a content edit after sealing (checksum mismatch) is refused, so no unvalidated data loads', () => {
      const path = join(root, 'names-fixture', 'names.json');
      const names = JSON.parse(readFileSync(path, 'utf8')) as NamePack;
      (names.schools.sch_0001 as { display: string }).display = 'Edited';
      writeFileSync(path, JSON.stringify(names));
      expect(() => loadPacks(root)).toThrow(/names-fixture\/manifest\.json: checksum sha256:[0-9a-f]{64} does not match/);
    });
  });
});

describe('resolveName', () => {
  const pack = loadPacks(join(fixtures, 'valid')).names['names-fixture']!;

  test('returns the name entry for a school id in the pack', () => {
    expect(resolveName(pack, 'sch_0001')).toEqual({
      display: 'Fixture School One', short: 'FS1', nickname: null, mascot: null, stadium: null,
    });
    expect(resolveName(pack, 'sch_0008').display).toBe('Fixture School Eight');
    expect(resolveName(pack, 'sch_0003')).toBe(pack.schools.sch_0003);
  });

  test('the entry it returns from a loaded pack throws when mutated', () => {
    const entry = resolveName(pack, 'sch_0002');
    expect(() => { (entry as { display: string }).display = 'X'; }).toThrow(TypeError);
    expect(resolveName(pack, 'sch_0002').display).toBe('Fixture School Two');
  });

  test.each([
    'sch_9999',
    'sch_0000',
    'con_001',
    '',
    'SCH_0001',
    'sch_0001 ',
    'toString',
    'constructor',
    'hasOwnProperty',
    '__proto__',
  ])('throws on the unknown id %j', (schoolId) => {
    expect(() => resolveName(pack, schoolId)).toThrow('resolveName: unknown school id ' + JSON.stringify(schoolId));
  });

  test('works on a plain, unfrozen name pack too', () => {
    const plain: NamePack = {
      schools: { sch_0042: { display: 'North Ridge State', short: 'NRS', nickname: null, mascot: null, stadium: null } },
      conferences: {},
      divisions: {},
    };
    expect(resolveName(plain, 'sch_0042').short).toBe('NRS');
    expect(() => resolveName(plain, 'sch_0043')).toThrow('resolveName: unknown school id "sch_0043"');
  });
});

describe('deepFreeze', () => {
  test('freezes nested objects and arrays, leaves primitives alone, and returns its input', () => {
    const value = { a: [{ b: 1 }, [2, { c: null }]], d: 'x' };
    expect(deepFreeze(value)).toBe(value);
    expect(objectsIn(value).every(([, child]) => Object.isFrozen(child))).toBe(true);
    expect(objectsIn(value)).toHaveLength(5);
    expect(deepFreeze(3)).toBe(3);
    expect(deepFreeze(null)).toBeNull();
  });

  test('freezes the children of an object that is already frozen', () => {
    const child = { b: [1] };
    const value = Object.freeze({ a: child });
    deepFreeze(value);
    expect(Object.isFrozen(child)).toBe(true);
    expect(Object.isFrozen(child.b)).toBe(true);
    expect(() => { (child as { b: unknown }).b = []; }).toThrow(TypeError);
  });

  test('ends on shared and cyclic references', () => {
    const shared = { x: 1 };
    const cyclic: Record<string, unknown> = { left: shared, right: shared };
    cyclic.self = cyclic;
    expect(deepFreeze(cyclic)).toBe(cyclic);
    expect(Object.isFrozen(cyclic) && Object.isFrozen(shared)).toBe(true);
  });
});
