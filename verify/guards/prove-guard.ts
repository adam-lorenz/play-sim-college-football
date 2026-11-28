import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repositoryRoot } from './source-scan.ts';

export function proveGuard(
  label: string,
  check: () => void,
  directory: string,
  fixtureName: string,
  contents: string,
  diagnostic: string,
): void {
  const target = join(repositoryRoot, directory);
  const firstCreatedDirectory = mkdirSync(target, { recursive: true });
  try {
    const temporary = mkdtempSync(join(target, '__sabotage__-'));
    try {
      const fixture = join(temporary, fixtureName);
      writeFileSync(fixture, contents, { flag: 'wx' });
      try {
        try {
          check();
          throw new Error(label + ' accepted the forbidden fixture');
        } catch (error) {
          if (!(error instanceof Error) || !error.message.startsWith(label + ':')
            || !error.message.includes(fixtureName + ':' + diagnostic)) {
            throw error;
          }
          console.log('EXPECTED FAIL ' + error.message);
        }
      } finally {
        unlinkSync(fixture);
      }
    } finally {
      rmdirSync(temporary);
    }
  } finally {
    if (firstCreatedDirectory) {
      rmdirSync(target);
      if (firstCreatedDirectory !== target) {
        rmdirSync(firstCreatedDirectory);
      }
    }
  }

  check();
  const status = execFileSync('git', ['status', '--porcelain'], { cwd: repositoryRoot, encoding: 'utf8' });
  if (status !== '') {
    throw new Error('Git worktree is dirty after ' + label + ' sabotage:\n' + status);
  }
  console.log('PASS ' + label + ' sabotage (guard restored, worktree clean)');
}
