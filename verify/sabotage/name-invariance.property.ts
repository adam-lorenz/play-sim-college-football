import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { repositoryRoot } from '../guards/source-scan.ts';

export default function proveNameInvariance(): void {
  // Vitest merges the Vite overrides (third argument) with the normally discovered
  // project config. Run in a child so the expected failed assertion stays isolated.
  const child = `import { startVitest } from 'vitest/node';
    const vitest = await startVitest(['tests/name-invariance.test.ts'], {
      run: true, watch: false, testNamePattern: 'switching active name packs', reporters: ['dot'],
    }, { plugins: [{ name: 'display-name-mutation', enforce: 'pre',
      transform(source, id) {
        if (!id.endsWith('/tests/fixtures/name-replay.ts')) return;
        const mutated = source.replace('schoolId: id,', 'schoolId: world.names.schools[id].display,');
        if (mutated === source) throw new Error('name sabotage target missing');
        return mutated;
      }
    }] });
    await vitest.close();`;
  const options = { cwd: repositoryRoot, encoding: 'utf8' as const };
  const mutated = spawnSync(process.execPath, ['--input-type=module', '--eval', child], options);
  if (mutated.error) throw mutated.error;
  const output = stripVTControlCharacters(mutated.stdout + mutated.stderr);
  if (mutated.status !== 1 || !output.includes('AssertionError: name-pack replay hash mismatch')) {
    throw new Error('name sabotage expected a replay hash mismatch:\n' + output);
  }
  console.log('EXPECTED FAIL name invariance: reading a school display name changes the replay hash');
  const restored = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run',
    'tests/name-invariance.test.ts', '--testNamePattern', 'switching active name packs', '--reporter=dot'], options);
  if (restored.error) throw restored.error;
  if (restored.status !== 0) throw new Error('Original name-invariance test failed:\n' + restored.stdout + restored.stderr);
  console.log('PASS name invariance sabotage (original fixture replay passes)');
}
