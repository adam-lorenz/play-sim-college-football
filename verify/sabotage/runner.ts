import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { guards } from '../guards/registry.ts';
import { repositoryRoot } from '../guards/source-scan.ts';
import { proveGuard } from '../guards/prove-guard.ts';
import type { SabotageFixture } from '../guards/prove-guard.ts';

const propertyScripts = [
  'data-packs.property.ts', 'fork-independence.property.ts', 'golden-mutations.property.ts',
  'name-clearance.property.ts', 'name-invariance.property.ts',
];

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
  const registered = [...guards, ...propertyScripts.map((script) => ({ label: 'property sabotage', script }))];
  const missing = registered.filter(({ script }) => !files.has(script))
    .map(({ label, script }) => label + ' missing sabotage script verify/sabotage/' + script);
  const unregistered = [...files].filter((file) => file.endsWith('.property.ts') && !propertyScripts.includes(file))
    .map((file) => 'unregistered property sabotage script verify/sabotage/' + file);
  const registrationErrors = [...missing, ...unregistered];
  if (registrationErrors.length > 0) {
    throw new Error(registrationErrors.join('\n'));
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
    for (const script of propertyScripts) {
      const { default: prove } = await import(new URL(encodeURIComponent(script), directory).href);
      if (typeof prove !== 'function') {
        throw new Error(script + ' must export a property sabotage function');
      }
      await prove();
      requireCleanWorktree('after ' + script);
    }
  } finally {
    requireCleanWorktree('after sabotage');
  }
}
