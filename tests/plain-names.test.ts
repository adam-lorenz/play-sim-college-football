import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { NamePack, PackManifest } from '../src/domain/packs/types.ts';
import { packChecksum } from '../scripts/data/json.ts';
import { plainNameProblems } from '../scripts/data/plain-names.ts';
import { validatePacks } from '../scripts/data/validate.ts';

const fixture = fileURLToPath(new URL('./fixtures/packs/valid/', import.meta.url));
const generator = fileURLToPath(new URL('../scripts/generate-plain-names.ts', import.meta.url));
const validator = fileURLToPath(new URL('../scripts/data-validate.ts', import.meta.url));
let scratch: string;
beforeEach(() => { scratch = mkdtempSync(join(tmpdir(), 'plain-names-')); });
afterEach(() => { rmSync(scratch, { recursive: true, force: true }); });

test('the same seed reproduces both committed files byte for byte, preserving the full ID set', () => {
  const destination = join(scratch, 'output');
  const generated = spawnSync(process.execPath, [generator, 's3.5', destination], { encoding: 'utf8' });
  expect(generated.status, generated.stderr).toBe(0);
  const repeated = join(scratch, 'repeat');
  const again = spawnSync(process.execPath, [generator, 's3.5', repeated], { encoding: 'utf8' });
  expect(again.status, again.stderr).toBe(0);
  for (const file of ['names.json', 'manifest.json']) {
    expect(readFileSync(join(repeated, 'names-plain', file))).toEqual(readFileSync(join(destination, 'names-plain', file)));
    expect(readFileSync(join(destination, 'names-plain', file), 'utf8').replaceAll('\r\n', '\n'))
      .toBe(readFileSync(join(fixture, 'names-plain', file), 'utf8').replaceAll('\r\n', '\n'));
  }
  const readNames = (id: string): NamePack => JSON.parse(readFileSync(join(fixture, id, 'names.json'), 'utf8'));
  const plain = readNames('names-plain');
  const reference = readNames('names-fixture');
  for (const group of ['schools', 'conferences', 'divisions'] as const) {
    expect(Object.keys(plain[group]).sort()).toEqual(Object.keys(reference[group]).sort());
  }
  for (const entry of Object.values(plain.schools)) {
    expect([entry.mascot, entry.stadium, entry.nickname]).toEqual([null, null, null]);
  }
});

function plant(pack: string, display: string) {
  const namePath = join(scratch, pack, 'names.json');
  const manifestPath = join(scratch, pack, 'manifest.json');
  const names: NamePack = JSON.parse(readFileSync(namePath, 'utf8'));
  names.schools.sch_0001!.display = display;
  writeFileSync(namePath, JSON.stringify(names));
  const manifest: PackManifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.checksum = packChecksum({ 'names.json': names });
  writeFileSync(manifestPath, JSON.stringify(manifest));
}

test.each([
  ['fIxTuRe--sChOoL.ONE', 'collides with sch_0001'],
  ['One School Fixture Institute', 'collides with sch_0001'],
  ['Fixturé School One', 'collides with sch_0001'],
  ['Hawaii', 'collides with sch_0001', "Hawai'i"],
  ['Hawaii', 'collides with sch_0001', 'Hawai\u200bi'],
  ['Hawaii', 'collides with sch_0001', 'Hawai\u2018i'],
  ['Hawaii', 'collides with sch_0001', 'Hawai\u00b4i'],
  ['Hawaii', 'collides with sch_0001', 'Hawai\u2032i'],
  ['f.s.2', 'collides with sch_0002'],
])('a planted collision %s fails the validator with a matching checksum', (label, reason, reference?: string) => {
  cpSync(fixture, scratch, { recursive: true });
  plant('names-plain', label);
  if (reference !== undefined) plant('names-fixture', reference);
  const result = spawnSync(process.execPath, [validator, scratch], { encoding: 'utf8' });
  expect(result.status).toBe(1);
  expect(result.stdout + result.stderr).toContain(reason);
  expect(validatePacks(scratch).packs.flatMap((pack) => pack.problems)).toHaveLength(1);
});

test.each([
  ['Hawaii', 'Hawaiʻi', true],
  ['St Marys', "St. Mary's", true],
  ['Hawaii', 'Hawai\u00adi', true],
  ['San Jose State', 'San José State', true],
  ['Hawaii', 'Hawai\u201bi', true],
  ['Hawaii', 'Hawai\u02b9i', true],
  ['Hawaii', 'Hawai\u02bdi', true],
  ['Texas AM', 'Texas A&M', true],
  ['Wilkesbarre', 'Wilkes-Barre', true],
  ['F. S. 2', 'FS2', true],
  ['F S 2', 'FS2', true],
  ['Valley State', 'Mississippi Valley State', true],
  ['Coastal Carolina', 'Coastal Carolina University', true],
  ['Miami', 'Miami (OH)', false],
  ['Clemson State', 'Clemson', true],
  ['Clemson Ridge State', 'Clemson', true],
  ['Western Clemson Ridge State', 'Clemson Ridge', true],
  ['Clemsonian Ridge', 'Clemson', false],
  ['Sable Ridge', 'Sabler Idge', false],
  ['Alder State University', 'State University', false],
  ['Alder State University', 'University', false],
])('plain label %s against reference %s: collision %s', (plain, reference, collision) => {
  const pack = (label: string): NamePack => ({
    schools: {}, divisions: {}, conferences: { conf_01: { display: label, short: label } },
  });
  expect(plainNameProblems(pack(plain), pack(reference))).toHaveLength(collision ? 1 : 0);
});

test.each([
  ['duplicate', 'duplicates plain label of'],
  ['empty', 'has an empty normalized label'],
  ['missing reference', 'missing reference names pack'],
])('the validator reports a planted %s problem', (variant, diagnostic) => {
  cpSync(fixture, scratch, { recursive: true });
  if (variant === 'missing reference') {
    rmSync(join(scratch, 'names-fixture'), { recursive: true });
  } else {
    const names: NamePack = JSON.parse(readFileSync(join(scratch, 'names-plain', 'names.json'), 'utf8'));
    plant('names-plain', variant === 'empty' ? '!!!' : names.schools.sch_0002!.display);
  }
  const result = validatePacks(scratch);
  expect(result.ok).toBe(false);
  expect(result.packs.find((pack) => pack.pack === 'names-plain')?.problems.join('\n')).toContain(diagnostic);
});

const production = fileURLToPath(new URL('../data/packs/', import.meta.url));

test('the production plain pack covers every universe ID and D38 allows exactly two school comparisons', () => {
  const read = (id: string): NamePack => JSON.parse(readFileSync(join(production, id, 'names.json'), 'utf8'));
  const plain = read('names-plain');
  const real = read('names-real');
  for (const group of ['schools', 'conferences', 'divisions'] as const) {
    expect(Object.keys(plain[group]).sort()).toEqual(Object.keys(real[group]).sort());
  }
  expect(plain.divisions).toEqual(real.divisions);
  expect(plainNameProblems(plain, real)).toEqual([
    'sch_0023 label "Narragansett Bay" collides with sch_0018 "BAY"',
    'sch_0131 label "Sac River" collides with sch_0183 "SAC"',
  ]);
  const bay: NamePack = { schools: { sch_0023: plain.schools.sch_0023! }, conferences: {}, divisions: {} };
  const bayReference: NamePack = { schools: { sch_0018: real.schools.sch_0018! }, conferences: {}, divisions: {} };
  expect(plainNameProblems(bay, bayReference, true)).toEqual([]);
  bayReference.conferences.con_001 = { ...real.conferences.con_001!, short: 'BAY' };
  expect(plainNameProblems(bay, bayReference, true)).toContain('sch_0023 label "Narragansett Bay" collides with con_001 "BAY"');
  bay.schools.sch_0023!.display = 'Narragansett Bay College';
  expect(plainNameProblems(bay, bayReference, true)).toContain('sch_0023 label "Narragansett Bay College" collides with sch_0018 "BAY"');
});

test('production school and conference names match every approved crosswalk row', () => {
  const crosswalk = new URL('../docs/research/s3.10-college-hoops-name-crosswalk.md', import.meta.url);
  const rows = readFileSync(crosswalk, 'utf8').split(/\r?\n/)
    .filter(line => line.startsWith('| ')).map(line => line.slice(1, -1).split('|').map(cell => cell.trim()));
  const plain: NamePack = JSON.parse(readFileSync(join(production, 'names-plain', 'names.json'), 'utf8'));
  for (const [group, prefix, columns] of [['schools', 'sch_', 7], ['conferences', 'con_', 5]] as const) {
    const approved = rows.filter(row => row.length === columns && row[0]?.startsWith(prefix));
    const actual = Object.entries(plain[group]).map(([id, { display, short }]) => [id, display, short]);
    expect(approved.map(row => [row[0], ...row.slice(-2)]).sort()).toEqual(actual.sort());
  }
});

test('the validator rejects a conference short label copied from a real school and a changed division', () => {
  cpSync(production, scratch, { recursive: true });
  const file = join(scratch, 'names-plain', 'names.json');
  const manifestFile = join(scratch, 'names-plain', 'manifest.json');
  const names: NamePack = JSON.parse(readFileSync(file, 'utf8'));
  names.conferences.con_006!.short = 'BAY';
  names.divisions.div_003!.display = 'West';
  delete names.conferences.con_025;
  writeFileSync(file, JSON.stringify(names));
  const manifest: PackManifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  manifest.checksum = packChecksum({ 'names.json': names });
  writeFileSync(manifestFile, JSON.stringify(manifest));
  const messages = validatePacks(scratch).packs.flatMap(({ problems }) => problems);
  expect(messages).toHaveLength(3);
  expect(messages.join('\n')).toContain('con_006 label "BAY" collides');
  expect(messages.join('\n')).toContain('div_003 must preserve');
  expect(messages.join('\n')).toContain('missing conference con_025');
});
