import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { findDuplicateKeys, packChecksum } from '../scripts/data/json.ts';
import { conferencesSchema, contentFiles, manifestSchema, namesSchema, rulesSchema, schoolsSchema } from '../scripts/data/schemas.ts';
import { validatePacks } from '../scripts/data/validate.ts';
import type { ValidationResult } from '../scripts/data/validate.ts';

const fixtures = fileURLToPath(new URL('./fixtures/packs/', import.meta.url));
const cli = fileURLToPath(new URL('../scripts/data-validate.ts', import.meta.url));

function allProblems(result: ValidationResult): string[] {
  return [...result.problems, ...result.packs.flatMap((pack) => pack.problems)];
}

describe('the committed fixtures (S3.1 done-when)', () => {
  test('the tiny fixture data packs pass', () => {
    const result = validatePacks(join(fixtures, 'valid'));
    expect(allProblems(result)).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.packs.map(({ pack, kind }) => [pack, kind])).toEqual([
      ['names-fixture', 'names'],
      ['universe-fixture', 'universe'],
    ]);
  });

  test.each([
    ['uncleared-nickname', 'names-example/names.json: /schools/sch_0001/nickname must be null without documented clearance'],
    ['bad-id', 'universe-fixture/schools.json: /2/id must match pattern "^sch_[0-9]{4}$"'],
    ['duplicate-id', 'universe-fixture/schools.json: /3 duplicate id "sch_0003" (first at /2)'],
    ['missing-manifest', 'universe-fixture: missing manifest.json'],
    ['wrong-kind', 'universe-fixture/manifest.json: /kind must be one of "universe", "names", "rules", "engine", "calibration", "people-names"'],
    ['unknown-field', 'universe-fixture/schools.json: /1 unknown field "tier"'],
  ])('the hand-broken %s fixture fails with exactly its own problem', (fixture, problem) => {
    const result = validatePacks(join(fixtures, fixture));
    expect(result.ok).toBe(false);
    expect(allProblems(result)).toEqual([problem]);
  });

  test('the CLI exits 0 on the valid fixture and 1 on a broken one', () => {
    const pass = spawnSync(process.execPath, [cli, join(fixtures, 'valid')], { encoding: 'utf8' });
    expect(pass.status).toBe(0);
    expect(pass.stdout).toContain('DATA VALIDATE PASS (2 packs)');

    const fail = spawnSync(process.execPath, [cli, join(fixtures, 'unknown-field')], { encoding: 'utf8' });
    expect(fail.status).toBe(1);
    expect(fail.stdout).toContain('FAIL universe-fixture/schools.json: /1 unknown field "tier"');
    expect(fail.stdout).toContain('DATA VALIDATE FAIL (1 problem, 1 pack)');
  });

  test.each([['--fast'], ['--release', '--release'], ['a', 'b'], ['--release', 'a', 'b']])(
    'the CLI rejects the arguments %j',
    (...args) => {
      const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('Usage: pnpm data:validate [--release] [packs-dir]');
    },
  );
});

describe('validator rules on a scratch copy of the valid fixture', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'gridiron-packs-'));
    cpSync(join(fixtures, 'valid'), root, { recursive: true });
  });

  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  function path(...parts: string[]): string {
    return join(root, ...parts);
  }

  function readJson(...parts: string[]): unknown {
    return JSON.parse(readFileSync(path(...parts), 'utf8'));
  }

  function writeJson(value: unknown, ...parts: string[]): void {
    writeFileSync(path(...parts), JSON.stringify(value, null, 2) + '\n');
  }

  /** Edit a content file and re-seal the manifest checksum, so only the edit is wrong. */
  function editContent(pack: string, file: string, edit: (value: unknown) => unknown): void {
    writeJson(edit(readJson(pack, file)), pack, file);
    const manifest = readJson(pack, 'manifest.json') as Record<string, unknown>;
    const files = file === 'names.json' ? ['names.json'] : ['conferences.json', 'schools.json'];
    manifest.checksum = packChecksum(Object.fromEntries(files.map((name) => [name, readJson(pack, name)])));
    writeJson(manifest, pack, 'manifest.json');
  }

  function editManifest(pack: string, edit: (manifest: Record<string, unknown>) => void): void {
    const manifest = readJson(pack, 'manifest.json') as Record<string, unknown>;
    edit(manifest);
    writeJson(manifest, pack, 'manifest.json');
  }

  function problems(): string[] {
    return allProblems(validatePacks(root));
  }

  test.each(['nickname', 'mascot', 'stadium'] as const)('%s needs clearance in its own manifest', (field) => {
    editContent('names-fixture', 'names.json', (value) => {
      const names = value as { schools: Record<string, Record<string, unknown>> };
      names.schools.sch_0001![field] = 'Fictional test value';
      return names;
    });
    const expected = ['names-fixture/names.json: /schools/sch_0001/' + field + ' must be null without documented clearance'];
    expect(problems()).toEqual(expected);
    editManifest('names-fixture', (manifest) => { manifest.cleared = false; });
    expect(problems()).toEqual(expected);
    editManifest('names-fixture', (manifest) => {
      Object.assign(manifest, { cleared: true, note: 'Synthetic test only', date: '2024-02-29' });
    });
    expect(problems()).toEqual([]);
  });

  test.each([
    { cleared: true },
    { cleared: true, note: '   ', date: '2024-02-29' },
    { cleared: true, note: 'Synthetic test only', date: '2023-02-29' },
    { cleared: true, note: 'Synthetic test only', date: 'yesterday' },
    { cleared: 'true', note: 'Synthetic test only', date: '2024-02-29' },
  ])('rejects malformed clearance %j', (metadata) => {
    editManifest('names-fixture', (manifest) => { Object.assign(manifest, metadata); });
    expect(problems().some((problem) => problem.startsWith('names-fixture/manifest.json:'))).toBe(true);
  });

  test('re-sealing an unchanged pack keeps it valid', () => {
    editContent('universe-fixture', 'schools.json', (value) => value);
    expect(problems()).toEqual([]);
  });

  test('a single school in a conference passes with a matching declared count', () => {
    editContent('universe-fixture', 'schools.json', (value) => (value as unknown[]).slice(0, 1));
    editManifest('universe-fixture', (manifest) => { manifest.expectedSchoolCount = 1; });
    editContent('names-fixture', 'names.json', (value) => {
      const names = value as { schools: Record<string, unknown> };
      names.schools = { sch_0001: names.schools.sch_0001 };
      return names;
    });
    expect(problems()).toEqual([]);
  });

  test('a name referencing a school outside the loaded universes fails', () => {
    editContent('names-fixture', 'names.json', (value) => {
      const names = value as { schools: Record<string, unknown> };
      names.schools.sch_9999 = names.schools.sch_0001;
      return names;
    });
    expect(problems()).toEqual(['names-fixture/names.json: unknown school sch_9999']);
  });

  test.each([
    ['con_999', 'sch_0001 references unknown conference con_999'],
    ['con_002', 'sch_0001 level FBS differs from con_002 level FCS'],
  ])('checks conference reference and level for %s', (conferenceId, message) => {
    editContent('universe-fixture', 'schools.json', (value) => {
      const schools = value as Array<Record<string, unknown>>;
      schools[0]!.conferenceId = conferenceId;
      return schools;
    });
    expect(problems()).toEqual(['universe-fixture/schools.json: ' + message]);
  });

  test('checks every names pack even when the first covers every school', () => {
    cpSync(path('names-fixture'), path('second-names'), { recursive: true });
    editManifest('second-names', (manifest) => { manifest.id = 'second-names'; });
    editContent('second-names', 'names.json', (value) => {
      const names = value as { schools: Record<string, unknown> };
      delete names.schools.sch_0002;
      return names;
    });
    expect(problems()).toEqual(['second-names/names.json: missing school sch_0002']);
  });

  test('requires the declared universe count to exist and agree', () => {
    editManifest('universe-fixture', (manifest) => { delete manifest.expectedSchoolCount; });
    expect(problems()).toEqual(['universe-fixture/manifest.json: missing field "expectedSchoolCount"']);
    editManifest('universe-fixture', (manifest) => { manifest.expectedSchoolCount = 7; });
    const result = validatePacks(root);
    expect(allProblems(result)).toEqual(['universe-fixture/manifest.json: expectedSchoolCount 7 differs from schools.json count 8']);
    expect(result.packs.find((pack) => pack.pack === 'universe-fixture')?.data).toBeUndefined();
  });

  test.each([-1, 8.5, '8', null, true])('rejects an invalid expectedSchoolCount of %j', (value) => {
    editManifest('universe-fixture', (manifest) => { manifest.expectedSchoolCount = value; });
    expect(problems()).toEqual([expect.stringContaining('/expectedSchoolCount')]);
  });

  test('rejects expectedSchoolCount on a names manifest', () => {
    editManifest('names-fixture', (manifest) => { manifest.expectedSchoolCount = 8; });
    expect(problems()).toEqual(['names-fixture/manifest.json: unknown field "expectedSchoolCount"']);
  });

  test('a content edit without a new checksum fails', () => {
    const schools = readJson('universe-fixture', 'schools.json') as Array<Record<string, unknown>>;
    schools[0]!.regionId = 'region-z';
    writeJson(schools, 'universe-fixture', 'schools.json');
    expect(problems()).toEqual([
      expect.stringMatching(/^universe-fixture\/manifest\.json: checksum sha256:[0-9a-f]{64} does not match the content, which hashes to sha256:[0-9a-f]{64}$/),
    ]);
  });

  test('reformatting whitespace and line endings does not change the checksum', () => {
    const text = readFileSync(path('universe-fixture', 'schools.json'), 'utf8');
    writeFileSync(path('universe-fixture', 'schools.json'), JSON.stringify(JSON.parse(text)).replace(/,/g, ',\r\n  '));
    expect(problems()).toEqual([]);
  });

  test('a leading UTF-8 byte order mark is ignored', () => {
    for (const file of ['manifest.json', 'schools.json']) {
      const text = readFileSync(path('universe-fixture', file), 'utf8');
      writeFileSync(path('universe-fixture', file), '\uFEFF' + text);
    }
    expect(readFileSync(path('universe-fixture', 'schools.json'))[0]).toBe(0xef);
    expect(problems()).toEqual([]);
  });

  test('a manifest id must equal its directory name', () => {
    editManifest('names-fixture', (manifest) => { manifest.id = 'names-other'; });
    expect(problems()).toEqual([
      'names-fixture/manifest.json: id "names-other" must equal the pack directory name "names-fixture"',
    ]);
  });

  test('manifest fields are checked: version, dates, sources, checksum format, unknown and missing fields', () => {
    editManifest('names-fixture', (manifest) => {
      manifest.version = 0;
      manifest.builtOn = '29 Nov 2026';
      manifest.sources = [{ label: 'x', url: 'ftp://example.com', retrieved: '2026-11-29', note: 'x' }];
      manifest.checksum = 'md5:abc';
      manifest.cleared = true;
      delete manifest.kind;
    });
    expect(problems()).toEqual([
      'names-fixture/manifest.json: missing field "kind"',
      'names-fixture/manifest.json: unknown field "cleared"',
      'names-fixture/manifest.json: /version must be >= 1',
      'names-fixture/manifest.json: /builtOn must match pattern "^[0-9]{4}-[0-9]{2}-[0-9]{2}$"',
      'names-fixture/manifest.json: /sources/0 unknown field "note"',
      'names-fixture/manifest.json: /sources/0/url must match pattern "^https?://\\S+$"',
      'names-fixture/manifest.json: /checksum must match pattern "^sha256:[0-9a-f]{64}$"',
    ]);
  });

  test('dates must be real calendar dates', () => {
    editManifest('names-fixture', (manifest) => {
      manifest.builtOn = '2026-02-30';
      manifest.sources = [{ label: 'Source', url: 'https://example.com/a', retrieved: '2026-13-01' }];
    });
    expect(problems()).toEqual([
      'names-fixture/manifest.json: /builtOn "2026-02-30" is not a real date',
      'names-fixture/manifest.json: /sources/0/retrieved "2026-13-01" is not a real date',
    ]);
  });

  test('a known kind without a content schema yet is rejected, never passed', () => {
    editManifest('names-fixture', (manifest) => { manifest.kind = 'engine'; });
    expect(problems()).toEqual(['names-fixture/manifest.json: kind "engine" has no content schema yet']);
  });

  test('a kind that names an Object prototype key is rejected without crashing', () => {
    editManifest('names-fixture', (manifest) => { manifest.kind = 'toString'; });
    expect(problems()).toEqual([
      'names-fixture/manifest.json: /kind must be one of "universe", "names", "rules", "engine", "calibration", "people-names"',
    ]);
  });

  test('a kind that does not match the files present reports missing and unexpected files', () => {
    editManifest('universe-fixture', (manifest) => { manifest.kind = 'names'; delete manifest.expectedSchoolCount; });
    expect(problems()).toEqual([
      'universe-fixture/conferences.json: unexpected file for kind names',
      'universe-fixture/schools.json: unexpected file for kind names',
      'universe-fixture/names.json: missing (required for kind names)',
    ]);
  });

  test('stray files and folders are reported', () => {
    writeFileSync(path('README.md'), 'x');
    mkdirSync(path('universe-fixture', 'extra'));
    expect(problems()).toEqual([
      'README.md: unexpected file in the packs directory (each data pack is a directory)',
      'universe-fixture/extra: unexpected entry for kind universe',
    ]);
  });

  test('invalid JSON is reported per file', () => {
    writeFileSync(path('universe-fixture', 'conferences.json'), '[{"id": "con_001",]');
    expect(problems()).toEqual([
      expect.stringMatching(/^universe-fixture\/conferences\.json: not valid JSON \(/),
    ]);
  });

  test('a repeated key in a names pack is caught although JSON.parse would hide it', () => {
    const text = readFileSync(path('names-fixture', 'names.json'), 'utf8');
    const repeated = text.replace(
      '"sch_0002": {',
      '"sch_0001": { "display": "Shadow", "short": "SH", "nickname": null, "mascot": null, "stadium": null },\n    "sch_0002": {',
    );
    writeFileSync(path('names-fixture', 'names.json'), repeated);
    expect(problems()).toEqual(['names-fixture/names.json: line 4: duplicate key "sch_0001"']);
  });

  test('school and conference records: level, ids and types', () => {
    editContent('universe-fixture', 'schools.json', (value) => {
      const schools = value as Array<Record<string, unknown>>;
      schools[0]!.level = 'D2';
      schools[1]!.conferenceId = 'con_1';
      schools[2]!.regionId = '';
      delete schools[3]!.regionId;
      return schools;
    });
    editContent('universe-fixture', 'conferences.json', (value) => {
      const conferences = value as Array<Record<string, unknown>>;
      conferences[0]!.hasTitleGame = 'yes';
      conferences[1]!.id = 'con_001';
      return conferences;
    });
    expect(problems()).toEqual([
      'universe-fixture/conferences.json: /0/hasTitleGame must be boolean',
      'universe-fixture/conferences.json: /1 duplicate id "con_001" (first at /0)',
      'universe-fixture/schools.json: /0/level must be one of "FBS", "FCS"',
      'universe-fixture/schools.json: /1/conferenceId must match pattern "^con_[0-9]{3}$"',
      'universe-fixture/schools.json: /2/regionId must NOT have fewer than 1 characters',
      'universe-fixture/schools.json: /3 missing field "regionId"',
    ]);
  });

  test('name entries: bad keys, unknown and missing fields, non-null optional fields of the wrong type', () => {
    editContent('names-fixture', 'names.json', (value) => {
      const names = value as { schools: Record<string, Record<string, unknown>>; conferences: Record<string, unknown> };
      names.schools.sch_9 = { ...names.schools.sch_0001 };
      names.schools.sch_0001!.logo = null;
      delete names.schools.sch_0002!.stadium;
      names.schools.sch_0003!.mascot = 7;
      names.conferences.con_003 = { display: 'X' };
      return names;
    });
    expect(problems()).toEqual([
      'names-fixture/names.json: /schools key "sch_9" is not a valid id',
      'names-fixture/names.json: /schools/sch_0001 unknown field "logo"',
      'names-fixture/names.json: /schools/sch_0002 missing field "stadium"',
      'names-fixture/names.json: /schools/sch_0003/mascot must be string',
      'names-fixture/names.json: /conferences/con_003 missing field "short"',
    ]);
  });

  test('a missing or empty packs directory fails', () => {
    expect(allProblems(validatePacks(path('nowhere')))).toEqual([path('nowhere') + ': packs directory not found']);
    const empty = path('empty');
    mkdirSync(empty);
    expect(allProblems(validatePacks(empty))).toEqual([empty + ': no data packs found']);
  });
});

describe('schemas and types stay in step', () => {
  // `JSONSchemaType` makes `pnpm typecheck` fail when a type field has no schema, or a
  // required name is not a type field. This closes the other direction: a schema-only
  // property would be optional, so every object schema must require all its properties.
  function objectSchemas(schema: unknown, at: string): Array<[string, Record<string, unknown>]> {
    if (schema === null || typeof schema !== 'object') {
      return [];
    }
    const record = schema as Record<string, unknown>;
    const own: Array<[string, Record<string, unknown>]> = record.properties ? [[at, record]] : [];
    return [...own, ...Object.entries(record).flatMap(([key, child]) => objectSchemas(child, at + '.' + key))];
  }

  const schemas = { manifestSchema, schoolsSchema, conferencesSchema, namesSchema, rulesSchema };
  const found = Object.entries(schemas).flatMap(([name, schema]) => objectSchemas(schema, name));

  test.each(found)('%s requires every property and allows no others', (_at, schema) => {
    expect([...(schema.required as string[])].sort()).toEqual(Object.keys(schema.properties as object).sort());
    expect(schema.additionalProperties).toBe(false);
  });

  test('every content schema is registered for its kind', () => {
    expect(Object.keys(contentFiles).sort()).toEqual(['names', 'rules', 'universe']);
    // Shared sub-schemas count once per place they are used: 7 before the rules pack, 49 in it.
    expect(found.length).toBe(56);
  });
});

describe('JSON helpers', () => {
  test('findDuplicateKeys looks at keys only, per object, and decodes escapes', () => {
    expect(findDuplicateKeys('{"a": "a", "b": ["a", "a"], "c": {"a": 1}, "d": [{"a": 1}, {"a": 2}]}')).toEqual([]);
    expect(findDuplicateKeys('{"a": 1,\n "b": {"x": "\\"", "x": 2},\n "\\u0061": 3}')).toEqual([
      'line 2: duplicate key "x"',
      'line 3: duplicate key "a"',
    ]);
  });

  test('packChecksum ignores key order and is fixed for known input', () => {
    expect(packChecksum({ 'a.json': { b: 1, a: [true, null, 'x'] } }))
      .toBe(packChecksum({ 'a.json': { a: [true, null, 'x'], b: 1 } }));
    expect(packChecksum({})).toBe('sha256:44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a');
  });
});
