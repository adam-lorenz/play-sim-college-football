import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { guards } from '../guards/registry.ts';
import { proveForkIndependence } from './fork-independence.ts';
import { repositoryRoot } from '../guards/source-scan.ts';
import { proveGuard } from '../guards/prove-guard.ts';
import type { SabotageFixture } from '../guards/prove-guard.ts';

function requireCleanWorktree(when: string): void {
  const status = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  });
  if (status !== '') {
    throw new Error('Git worktree is dirty ' + when + ':\n' + status);
  }
}

export async function runSabotage(): Promise<void> {
  const directory = new URL('./', import.meta.url);
  const files = new Set(readdirSync(directory, { withFileTypes: true })
    .filter((file) => file.isFile()).map((file) => file.name));
  const missing = guards.filter(({ script }) => !files.has(script));
  if (missing.length > 0) {
    throw new Error(missing.map(({ label, script }) =>
      label + ' missing sabotage script verify/sabotage/' + script).join('\n'));
  }

  requireCleanWorktree('before sabotage');
  try {
    for (const { label, script, check } of guards) {
      const { default: fixtures }: { default?: SabotageFixture[] } = await import(
        new URL(encodeURIComponent(script), directory).href
      );
      if (!Array.isArray(fixtures) || fixtures.length === 0) {
        throw new Error(label + ' sabotage script must provide at least one fixture');
      }
      check();
      for (const fixture of fixtures) {
        proveGuard(label, check, fixture);
        requireCleanWorktree('after ' + label + ' sabotage');
      }
      console.log('PASS ' + label + ' sabotage (guard restored, worktree clean)');
    }
    proveForkIndependence();
    requireCleanWorktree('after fork sabotage');
    console.log('PASS fork independence sabotage (source restored, worktree clean)');
  } finally {
    requireCleanWorktree('after sabotage');
  }
}
