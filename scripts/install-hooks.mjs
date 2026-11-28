import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { URL } from 'node:url';

const marker = '# College Gridiron Sim pre-commit';
const source = readFileSync(new URL('./check-staged-secrets.mjs', import.meta.url), 'utf8');
const hook = [
  '#!/bin/sh',
  marker,
  "exec node --input-type=module - <<'GRIDIRON_PRE_COMMIT'",
  source.trimEnd(),
  'GRIDIRON_PRE_COMMIT',
  '',
].join('\n');

try {
  const hookPath = execFileSync('git', ['rev-parse', '--git-path', 'hooks/pre-commit'], {
    encoding: 'utf8',
  }).trimEnd();
  if (existsSync(hookPath) && !readFileSync(hookPath, 'utf8').split(/\r?\n/).includes(marker)) {
    throw new Error('A pre-commit hook already exists at ' + hookPath + '. Integrate the Gridiron check into that hook before continuing.');
  }
  mkdirSync(dirname(hookPath), { recursive: true });
  writeFileSync(hookPath, hook, { mode: 0o755 });
  chmodSync(hookPath, 0o755);
  console.log('Installed pre-commit hook at ' + hookPath);
} catch (error) {
  console.error('Could not install pre-commit hook: ' + error.message);
  process.exitCode = 1;
}
