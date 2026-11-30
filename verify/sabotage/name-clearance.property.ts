import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packChecksum } from '../../scripts/data/json.ts';
import { checkDataPacks } from '../invariants/data-packs.ts';

export default function proveNameClearance(): void {
  const root = mkdtempSync(join(tmpdir(), 'gridiron-name-clearance-'));
  try {
    cpSync(new URL('../../tests/fixtures/packs/valid/', import.meta.url), root, { recursive: true });
    checkDataPacks(root);
    const namesFile = join(root, 'names-fixture', 'names.json');
    const manifestFile = join(root, 'names-fixture', 'manifest.json');
    const originalNames = readFileSync(namesFile, 'utf8');
    const originalManifest = readFileSync(manifestFile, 'utf8');
    const names = JSON.parse(originalNames);
    names.schools.sch_0001.nickname = 'Fixture nickname';
    const manifest = JSON.parse(originalManifest);
    manifest.checksum = packChecksum({ 'names.json': names });
    writeFileSync(namesFile, JSON.stringify(names));
    writeFileSync(manifestFile, JSON.stringify(manifest));

    const expected = 'names-fixture/names.json: /schools/sch_0001/nickname must be null without documented clearance';
    let problem: string | undefined;
    try {
      checkDataPacks(root);
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    if (problem !== 'pnpm data:validate fails:\n' + expected) {
      throw new Error('Uncleared nickname sabotage expected I-002 to reject the fixture: ' + (problem ?? 'accepted'));
    }
    console.log('EXPECTED FAIL I-002 ' + expected);
    writeFileSync(namesFile, originalNames);
    writeFileSync(manifestFile, originalManifest);
    checkDataPacks(root);
    console.log('PASS name clearance sabotage (fixture restored, invariant green)');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
