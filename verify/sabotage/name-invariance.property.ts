import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repositoryRoot } from '../guards/source-scan.ts';

export default function proveNameInvariance(): void {
  const directory = mkdtempSync(join(tmpdir(), 'gridiron-name-invariance-'));
  const args = ['node_modules/vitest/vitest.mjs', 'run', 'tests/name-invariance.test.ts',
    '--testNamePattern', 'switching active name packs', '--reporter=dot'];
  try {
    // Apply the mutation while loading the stub, in the child test process only.
    const config = join(directory, 'vitest.config.mjs');
    const plugin = `export default { plugins: [{ name: 'display-name-mutation', enforce: 'pre',
      transform(source, id) {
        if (!id.endsWith('/tests/fixtures/name-replay.ts')) return;
        const mutated = source.replace('schoolId: id,', 'schoolId: world.names.schools[id].display,');
        if (mutated === source) throw new Error('name sabotage target missing');
        return mutated;
      }
    }] };`;
    writeFileSync(config, plugin);
    const mutated = spawnSync(process.execPath, [...args, '--config', config], { cwd: repositoryRoot, encoding: 'utf8' });
    if (mutated.error) throw mutated.error;
    const output = mutated.stdout + mutated.stderr;
    if (mutated.status !== 1 || !output.includes('AssertionError: name-pack replay hash mismatch')) {
      throw new Error('name sabotage expected a replay hash mismatch:\n' + output);
    }
    console.log('EXPECTED FAIL name invariance: reading a school display name changes the replay hash');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  const restored = spawnSync(process.execPath, args, { cwd: repositoryRoot, encoding: 'utf8' });
  if (restored.error) throw restored.error;
  if (restored.status !== 0) throw new Error('Original name-invariance test failed:\n' + restored.stdout + restored.stderr);
  console.log('PASS name invariance sabotage (original fixture replay passes)');
}
