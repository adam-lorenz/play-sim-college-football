import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePacks } from './data/validate.ts';

/**
 * `pnpm data:validate [--release] [packs-dir]`: validate every data pack in
 * `packs-dir` (default `data/packs`) against its schema. Exit 0 only if every
 * pack passes. `--release` also fails any `null` in a rules pack, so nothing
 * ships before every rules value is sourced and dated (PRD-03 §3.2), and any
 * conference title game not yet announced (`hasTitleGame: null`, register D31).
 */
const args = process.argv.slice(2);
const release = args.includes('--release');
const paths = args.filter((arg) => arg !== '--release');
if (paths.length > 1 || paths.some((arg) => arg.startsWith('-')) || args.filter((arg) => arg === '--release').length > 1) {
  console.error('Usage: pnpm data:validate [--release] [packs-dir]');
  process.exitCode = 1;
} else {
  const directory = paths[0] ?? (relative(process.cwd(), fileURLToPath(new URL('../data/packs', import.meta.url))) || '.');
  const result = validatePacks(directory, { release });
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
  const mode = release ? 'DATA VALIDATE --release ' : 'DATA VALIDATE ';
  console.log(result.ok
    ? mode + 'PASS (' + count + ')'
    : mode + 'FAIL (' + failures + (failures === 1 ? ' problem, ' : ' problems, ') + count + ')');
  process.exitCode = result.ok ? 0 : 1;
}
