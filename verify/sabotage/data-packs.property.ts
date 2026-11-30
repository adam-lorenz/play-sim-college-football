import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packChecksum } from '../../scripts/data/json.ts';
import invariant, { checkDataPacks, packsDirectory } from '../invariants/data-packs.ts';

type Sabotage = { name: string; plant: () => void; remove: () => void; expected: string };

const strayFile = join(packsDirectory, '__sabotage__.json');
const brokenPack = join(packsDirectory, 'rules-sabotage');

const sabotages: Sabotage[] = [
  {
    name: 'stray file in data/packs',
    plant: () => writeFileSync(strayFile, '{}\n', { flag: 'wx' }),
    remove: () => rmSync(strayFile, { force: true }),
    expected: '__sabotage__.json: unexpected file in the packs directory (each data pack is a directory)',
  },
  {
    name: 'rules value without a source',
    plant() {
      cpSync(join(packsDirectory, 'rules-2027'), brokenPack, { recursive: true, errorOnExist: true, force: false });
      const rules = JSON.parse(readFileSync(join(brokenPack, 'rules.json'), 'utf8'));
      rules.overtime.startYardLine = { value: 1, source: null };
      writeFileSync(join(brokenPack, 'rules.json'), JSON.stringify(rules, null, 2) + '\n');
      const manifest = JSON.parse(readFileSync(join(brokenPack, 'manifest.json'), 'utf8'));
      manifest.id = 'rules-sabotage';
      manifest.checksum = packChecksum({ 'rules.json': rules });
      writeFileSync(join(brokenPack, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    },
    remove: () => rmSync(brokenPack, { recursive: true, force: true }),
    expected: 'rules-sabotage/rules.json: /overtime/startYardLine/source is null but /value is set: every rules value needs its source',
  },
];

/** Exercise cross-pack coverage in isolation from any production universe. */
function proveSchoolCoverage(): void {
  const directory = mkdtempSync(join(tmpdir(), 'gridiron-sabotage-coverage-'));
  try {
    cpSync(new URL('../../tests/fixtures/packs/valid/', import.meta.url), directory, { recursive: true });
    checkDataPacks(directory);
    const manifestPath = join(directory, 'universe-fixture', 'manifest.json');
    const original = readFileSync(manifestPath, 'utf8');
    const manifest = JSON.parse(original);
    manifest.expectedSchoolCount += 1;
    writeFileSync(manifestPath, JSON.stringify(manifest));
    const expected = 'universe-fixture/manifest.json: expectedSchoolCount ' + manifest.expectedSchoolCount
      + ' differs from schools.json count ' + (manifest.expectedSchoolCount - 1);
    try {
      checkDataPacks(directory);
      throw new Error('I-002 accepted the wrong declared school count');
    } catch (error) {
      if (!(error instanceof Error) || !error.message.split('\n').includes(expected)) throw error;
      console.log('EXPECTED FAIL I-002 wrong school count: ' + expected);
    }
    writeFileSync(manifestPath, original);
    checkDataPacks(directory);
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
}

/** V5's I-002 must go red for each planted problem, then green once restored. */
export default function proveDataPacks(): void {
  proveSchoolCoverage();
  invariant.check();
  for (const { name, plant, remove, expected } of sabotages) {
    try {
      plant();
      try {
        invariant.check();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!message.split('\n').includes(expected)) {
          throw new Error(name + ' sabotage failed I-002 for the wrong reason:\n' + message, { cause: error });
        }
        console.log('EXPECTED FAIL ' + invariant.id + ' ' + name + ': ' + expected);
        continue;
      }
      throw new Error(invariant.id + ' accepted the ' + name + ' sabotage');
    } finally {
      remove();
    }
  }
  invariant.check();
  console.log('PASS ' + invariant.id + ' data-packs sabotage (packs restored, invariant green)');
}
