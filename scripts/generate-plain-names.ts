import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRandom } from '../src/domain/random.ts';
import type { ConferenceName, NamePack, PackManifest } from '../src/domain/packs/types.ts';
import { packChecksum } from './data/json.ts';
import { plainNameProblems } from './data/plain-names.ts';
import { validatePack } from './data/validate.ts';

// S3.5 authors names only for the committed synthetic fixture.
const fixtures = fileURLToPath(new URL('../tests/fixtures/packs/valid/', import.meta.url));
const places = ['Alder', 'Copper', 'Granite', 'Juniper', 'Laurel', 'Linden', 'Sable', 'Willow'];
const terrains = ['Bend', 'Grove', 'Harbor', 'Ridge'];
const schoolTypes = ['College', 'State', 'University'];

function generate(seed: string, output: string): void {
  const result = validatePack(fixtures, 'names-fixture');
  if (!result.data) throw new Error(result.problems.join('\n'));
  const reference = result.data.content['names.json'] as NamePack;
  const namePack: NamePack = { schools: {}, conferences: {}, divisions: {} };
  for (const group of ['schools', 'conferences', 'divisions'] as const) {
    const rng = createRandom(seed).fork(group);
    const roots = group === 'schools' ? places : group === 'divisions' ? ['Timber', 'Valley'] : ['Meridian', 'Overland'];
    const candidates = roots.flatMap((place) => terrains.map((terrain) => place + ' ' + terrain));
    for (const id of Object.keys(reference[group]).sort()) {
      if (candidates.length === 0) throw new Error('Fixture word list exhausted for ' + group);
      const place = candidates.splice(rng.int(0, candidates.length - 1), 1)[0]!;
      const type = group === 'schools' ? rng.pick(schoolTypes) : group === 'divisions' ? 'Division' : 'Conference';
      const name: ConferenceName = { display: place + ' ' + type, short: place };
      if (group === 'schools') namePack.schools[id] = { ...name, nickname: null, mascot: null, stadium: null };
      else namePack[group][id] = name;
    }
  }
  const problems = plainNameProblems(namePack, reference);
  if (problems.length) throw new Error(problems.join('\n'));
  const manifest: PackManifest = {
    id: 'names-plain', kind: 'names', version: 1, builtOn: result.data.manifest.builtOn,
    sources: [], checksum: packChecksum({ 'names.json': namePack }),
  };
  const destination = join(output, manifest.id);
  if (existsSync(destination)) throw new Error(destination + ' already exists; select an empty output directory');
  mkdirSync(dirname(destination), { recursive: true });
  const staging = mkdtempSync(join(output, '.plain-names-'));
  try {
    writeFileSync(join(staging, 'names.json'), JSON.stringify(namePack, null, 2) + '\n');
    writeFileSync(join(staging, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    renameSync(staging, destination);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  console.log('Wrote ' + destination + ' (' + manifest.checksum + ')');
}

try {
  const [seed, directory] = process.argv.slice(2);
  if (process.argv.length !== 4 || !seed || !directory) throw new Error('Usage: pnpm data:plain-names <seed> <output-directory>');
  generate(seed, resolve(directory));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
