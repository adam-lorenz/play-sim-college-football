import { mkdirSync, mkdtempSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, toNamespacedPath } from 'node:path';
import { repositoryRoot } from './source-scan.ts';

export type SabotageFixture = {
  directory: string;
  name: string;
  contents: string;
  diagnostic: string;
};

export function proveGuard(label: string, check: () => void, proof: SabotageFixture): void {
  const target = join(repositoryRoot, proof.directory);
  const firstCreatedDirectory = mkdirSync(target, { recursive: true });
  try {
    const temporary = mkdtempSync(join(target, '__sabotage__-'));
    try {
      const fixture = join(temporary, proof.name);
      try {
        writeFileSync(fixture, proof.contents, { flag: 'wx' });
        try {
          check();
          throw new Error(label + ' accepted the forbidden fixture');
        } catch (error) {
          if (!(error instanceof Error) || !error.message.startsWith(label + ':')
            || !error.message.includes(proof.name + ':' + proof.diagnostic)) {
            throw error;
          }
          console.log('EXPECTED FAIL ' + error.message);
        }
      } finally {
        rmSync(fixture, { force: true });
      }
    } finally {
      rmdirSync(temporary);
    }
  } finally {
    if (firstCreatedDirectory) {
      const first = toNamespacedPath(firstCreatedDirectory);
      const root = toNamespacedPath(resolve(repositoryRoot));
      let directory = target;
      while (toNamespacedPath(directory) !== root) {
        rmdirSync(directory);
        if (toNamespacedPath(directory) === first) {
          break;
        }
        directory = dirname(directory);
      }
    }
  }

  check();
}
