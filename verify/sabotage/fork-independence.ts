import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { repositoryRoot } from '../guards/source-scan.ts';

const testName = 'fork sequence is independent of parent and sibling draws';

function runIndependenceTest() {
  const result = spawnSync(process.execPath, [
    'node_modules/vitest/vitest.mjs',
    'run',
    'tests/random-fork.test.ts',
    '--testNamePattern',
    testName,
    '--reporter=dot',
  ], { cwd: repositoryRoot, encoding: 'utf8' });

  if (result.error) {
    throw result.error;
  }
  return { status: result.status, output: result.stdout + result.stderr };
}

export function proveForkIndependence(): void {
  const source = new URL('../../src/domain/random.ts', import.meta.url);
  const original = readFileSync(source, 'utf8');
  const expected = "return createStream(seed, path + '/' + label);";
  const replacement = "return createStream(seed + '|' + counter, path + '/' + label);";
  const mutant = original.replace(expected, replacement);
  if (mutant === original) {
    throw new Error('fork sabotage could not locate the child seed expression');
  }

  try {
    writeFileSync(source, mutant);
    const { status, output } = runIndependenceTest();
    if (status !== 1 || !output.includes(testName) || !output.includes('AssertionError')) {
      throw new Error('fork sabotage expected the independence assertion to fail:\n' + output);
    }
    console.log('EXPECTED FAIL fork independence: a parent-state seed changes the child sequence');
  } finally {
    writeFileSync(source, original);
  }

  const { status, output } = runIndependenceTest();
  if (status !== 0) {
    throw new Error('fork independence failed after the source was restored:\n' + output);
  }
}
