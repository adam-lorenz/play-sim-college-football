import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repositoryRoot } from '../guards/source-scan.ts';

const mutations = [
  {
    name: 'sfc32',
    sourceFile: 'random.ts',
    expected: 'counter = (counter + 1) | 0;',
    replacement: 'counter = (counter + 2) | 0;',
    failedGoldens: ['fork-tree', 'random-sequence'],
  },
  {
    name: 'powf sign',
    sourceFile: 'det-math.ts',
    expected: 'const sign = negative && odd ? -1 : 1;',
    replacement: 'const sign = 1;',
    failedGoldens: ['det-math-table'],
  },
];

function runVerifier(hook?: string) {
  const args = hook ? ['--import', pathToFileURL(hook).href, 'verify/run.ts'] : ['verify/run.ts'];
  const result = spawnSync(process.execPath, args, { cwd: repositoryRoot, encoding: 'utf8' });
  if (result.error) {
    throw result.error;
  }
  return { status: result.status, output: result.stdout + result.stderr };
}

export default function proveGoldenMutations(): void {
  const domain = new URL('../../src/domain/', import.meta.url);
  for (const { name, sourceFile, expected, replacement, failedGoldens } of mutations) {
    const source = new URL(sourceFile, domain);
    const original = readFileSync(source, 'utf8');
    const mutant = original.replace(expected, replacement);
    if (mutant === original) {
      throw new Error(name + ' sabotage could not locate the mutation target');
    }

    const directory = mkdtempSync(join(tmpdir(), 'gridiron-v4-'));
    try {
      const mutantPath = join(directory, sourceFile);
      const hook = join(directory, 'redirect.mjs');
      writeFileSync(mutantPath, mutant);
      writeFileSync(join(directory, 'package.json'), '{"type":"module"}\n');
      if (sourceFile === 'random.ts') {
        writeFileSync(join(directory, 'det-math.ts'), readFileSync(new URL('det-math.ts', domain)));
      }
      // Redirect only the child verifier. An interrupted proof leaves tracked files untouched.
      writeFileSync(hook, `
        import { registerHooks } from 'node:module';
        registerHooks({
          resolve(specifier, context, nextResolve) {
            const resolved = nextResolve(specifier, context);
            return resolved.url === ${JSON.stringify(source.href)}
              ? nextResolve(${JSON.stringify(pathToFileURL(mutantPath).href)}, context)
              : resolved;
          },
        });
      `);
      const { status, output } = runVerifier(hook);
      const failure = output.split(/\r?\n/).find((line) =>
        failedGoldens.some((golden) => line.startsWith('FAIL V4 determinism: golden "' + golden + '" expected '))
        && line.endsWith('reproduce: pnpm verify'));
      if (status !== 1 || !failure) {
        throw new Error(name + ' sabotage expected a V4 golden mismatch:\n' + output);
      }
      console.log('EXPECTED ' + failure);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }

  const { status, output } = runVerifier();
  if (status !== 0 || !/^PASS V4 determinism\s+\(4 goldens,/m.test(output)) {
    throw new Error('V4 failed on the original source:\n' + output);
  }
  console.log('PASS golden mutations sabotage (temporary copies removed, original source passes)');
}
