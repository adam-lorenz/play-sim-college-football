import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repositoryRoot } from '../guards/source-scan.ts';

const testName = 'fork sequence is independent of parent and sibling draws';

function runIndependenceTest(config?: string) {
  const result = spawnSync(process.execPath, [
    'node_modules/vitest/vitest.mjs',
    'run',
    'tests/random-fork.test.ts',
    '--testNamePattern',
    testName,
    '--reporter=dot',
    ...(config ? ['--config', config] : []),
  ], { cwd: repositoryRoot, encoding: 'utf8' });

  if (result.error) {
    throw result.error;
  }
  return { status: result.status, output: result.stdout + result.stderr };
}

export default function proveForkIndependence(): void {
  const source = new URL('../../src/domain/random.ts', import.meta.url);
  const original = readFileSync(source, 'utf8');
  const expected = 'return createStream(seed, childPath);';
  const replacement = "return createStream(seed + '|' + counter, childPath);";
  const mutant = original.replace(expected, replacement);
  if (mutant === original) {
    throw new Error('fork sabotage could not locate the child seed expression');
  }

  // Redirect the real independence test to a temporary copy. Interruptions
  // during the child test cannot leave a mutant in the tracked source.
  const directory = mkdtempSync(join(tmpdir(), 'gridiron-fork-'));
  try {
    const mutantPath = join(directory, 'random.ts');
    const configPath = join(directory, 'vitest.config.mjs');
    writeFileSync(mutantPath, mutant);
    copyFileSync(new URL('./det-math.ts', source), join(directory, 'det-math.ts'));
    writeFileSync(configPath, 'export default ' + JSON.stringify({
      resolve: { alias: [{ find: '../src/domain/random.ts', replacement: mutantPath }] },
    }));
    const { status, output } = runIndependenceTest(configPath);
    if (status !== 1 || !output.includes(testName) || !output.includes('AssertionError')) {
      throw new Error('fork sabotage expected the independence assertion to fail:\n' + output);
    }
    console.log('EXPECTED FAIL fork independence: a parent-state seed changes the child sequence');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }

  const { status, output } = runIndependenceTest();
  if (status !== 0) {
    throw new Error('fork independence failed on the original source:\n' + output);
  }
  console.log('PASS fork independence sabotage (temporary copy removed, original source passes)');
}
