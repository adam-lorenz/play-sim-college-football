import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { repositoryRoot } from '../guards/source-scan.ts';

function runVerifier() {
  const result = spawnSync(process.execPath, ['verify/run.ts'], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  });
  if (result.error) {
    throw result.error;
  }
  return { status: result.status, output: result.stdout + result.stderr };
}

export default function proveSfc32Golden(): void {
  const source = new URL('../../src/domain/random.ts', import.meta.url);
  const original = readFileSync(source, 'utf8');
  const mutant = original.replace('counter = (counter + 1) | 0;', 'counter = (counter + 2) | 0;');
  if (mutant === original) {
    throw new Error('sfc32 sabotage could not locate the counter increment');
  }

  try {
    writeFileSync(source, mutant);
    const { status, output } = runVerifier();
    const failure = output.split(/\r?\n/).find((line) =>
      /^FAIL V4 determinism: golden "(fork-tree|random-sequence)" expected .+, got .+ reproduce: pnpm verify$/.test(line));
    if (status !== 1 || !failure) {
      throw new Error('sfc32 sabotage expected a V4 golden mismatch:\n' + output);
    }
    console.log('EXPECTED ' + failure);
  } finally {
    writeFileSync(source, original);
  }

  const { status, output } = runVerifier();
  if (status !== 0 || !/^PASS V4 determinism\s+\(4 goldens,/m.test(output)) {
    throw new Error('V4 failed after restoring sfc32:\n' + output);
  }
  console.log('PASS sfc32 golden sabotage (source restored, worktree clean)');
}
