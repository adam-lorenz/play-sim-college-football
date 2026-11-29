import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePacks } from './data/validate.ts';

/**
 * `pnpm data:validate [packs-dir]`: validate every data pack in `packs-dir`
 * (default `data/packs`) against its schema. Exit 0 only if every pack passes.
 */
const args = process.argv.slice(2);
if (args.length > 1 || args.some((arg) => arg.startsWith('-'))) {
  console.error('Usage: pnpm data:validate [packs-dir]');
  process.exitCode = 1;
} else {
  const directory = args[0] ?? (relative(process.cwd(), fileURLToPath(new URL('../data/packs', import.meta.url))) || '.');
  const result = validatePacks(directory);
  for (const problem of result.problems) {
    console.log('FAIL ' + problem);
  }
  for (const pack of result.packs) {
    if (pack.problems.length === 0) {
      console.log('PASS ' + pack.pack + ' (' + pack.kind + ')');
    }
    for (const problem of pack.problems) {
      console.log('FAIL ' + problem);
    }
  }
  const count = result.packs.length + (result.packs.length === 1 ? ' pack' : ' packs');
  const failures = result.problems.length + result.packs.reduce((total, pack) => total + pack.problems.length, 0);
  console.log(result.ok
    ? 'DATA VALIDATE PASS (' + count + ')'
    : 'DATA VALIDATE FAIL (' + failures + (failures === 1 ? ' problem, ' : ' problems, ') + count + ')');
  process.exitCode = result.ok ? 0 : 1;
}
