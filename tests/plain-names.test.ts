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
  for (const group of ['schools', 'conferences'] as const) {
    expect(Object.keys(plain[group]).sort()).toEqual(Object.keys(reference[group]).sort());
  }
  for (const entry of Object.values(plain.schools)) {
    expect([entry.mascot, entry.stadium, entry.nickname]).toEqual([null, null, null]);
  }
});

test.each([
  ['fIxTuRe--sChOoL.ONE', 'collides with sch_0001'],
  ['One School Fixture Institute', 'collides with sch_0001'],
  ['Fixturé School One', 'collides with sch_0001'],
  ['Hawaii', 'collides with sch_0001', "Hawai'i"],
  ['Hawaii', 'collides with sch_0001', 'Hawai\u200bi'],
  ['f.s.2', 'collides with sch_0002'],
])('a planted collision %s fails the validator with a matching checksum', (label, reason, reference?: string) => {
  cpSync(fixture, scratch, { recursive: true });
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
  ['Clemson State', 'Clemson', true],
  ['Clemson Ridge State', 'Clemson', true],
  ['Western Clemson Ridge State', 'Clemson Ridge', true],
  ['Clemsonian Ridge', 'Clemson', false],
  ['Sable Ridge', 'Sabler Idge', false],
  ['Alder State University', 'State University', false],
  ['Alder State University', 'University', false],
])('plain label %s against reference %s: collision %s', (plain, reference, collision) => {
  const pack = (label: string): NamePack => ({
    schools: {}, conferences: { conf_01: { display: label, short: label } },
  });
  expect(plainNameProblems(pack(plain), pack(reference))).toHaveLength(collision ? 1 : 0);
});
