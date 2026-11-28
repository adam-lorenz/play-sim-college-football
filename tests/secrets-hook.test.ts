import { execFileSync, spawnSync } from 'node:child_process';
import type { SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const installer = fileURLToPath(new URL('../scripts/install-hooks.mjs', import.meta.url));
const gitTestTimeoutMs = 20_000;

function withInstalledHook(check: (fixture: {
  repository: string;
  git: (...args: string[]) => string;
  commit: () => SpawnSyncReturns<string>;
}) => void): void {
  const repository = mkdtempSync(join(tmpdir(), 'gridiron-hook-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repository, encoding: 'utf8' });
  const commit = () => spawnSync('git', [
    '-c', 'user.name=Hook Test', '-c', 'user.email=hook@example.invalid',
    'commit', '-m', 'test the pre-commit hook',
  ], { cwd: repository, encoding: 'utf8' });

  try {
    git('init', '--quiet', '--template=');
    git('config', '--local', 'core.hooksPath', '.git/hooks');
    git('config', '--local', 'core.autocrlf', 'false');
    const hook = join(repository, '.git', 'hooks', 'pre-commit');
    expect(existsSync(hook)).toBe(false);
    execFileSync('node', [installer], { cwd: repository });
    expect(existsSync(hook)).toBe(true);
    check({ repository, git, commit });
  } finally {
    rmSync(repository, { recursive: true, force: true });
  }
}

test('installing the hook refuses staged .env files and credential patterns', () => {
  withInstalledHook(({ repository, git, commit }) => {
    writeFileSync(join(repository, '.env.local'), 'PLACEHOLDER=fixture\n');
    git('add', '--', '.env.local');
    const envResult = commit();
    expect(envResult.status).toBe(1);
    expect(envResult.stdout + envResult.stderr).toContain('Blocked ".env.local": .env files cannot be committed.');
    git('rm', '--cached', '--quiet', '--', '.env.local');

    const fixture = join(repository, 'example.txt');
    writeFileSync(fixture, 'aws_access_key_id=' + 'AKIA' + '0'.repeat(16) + '\n');
    git('add', '--', 'example.txt');
    writeFileSync(fixture, 'safe working tree text\n');
    const keyResult = commit();
    expect(keyResult.status).toBe(1);
    expect(keyResult.stdout + keyResult.stderr).toContain('Blocked "example.txt": possible AWS access key ID in staged content.');

    git('add', '--', 'example.txt');
    expect(commit().status).toBe(0);
    expect(git('rev-list', '--count', 'HEAD').trim()).toBe('1');
  });
}, gitTestTimeoutMs);

test.each([
  ['Anthropic API key', ['sk', 'ant', 'api03', '0'.repeat(24)].join('-')],
  ['database URL with inline credentials', 'DATABASE_URL=postgres://fixture:' + 'synthetic@db.example.invalid/x'],
])('the hook refuses a staged %s', (label, content) => {
  withInstalledHook(({ repository, git, commit }) => {
    writeFileSync(join(repository, 'example.txt'), content + '\n');
    git('add', '--', 'example.txt');
    const result = commit();
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain('Blocked "example.txt": possible ' + label + ' in staged content.');
  });
}, gitTestTimeoutMs);

test.each(['postgres://localhost/x', 'postgres://localhost:5432/x@y'])(
  'the hook accepts the staged passwordless URL %s',
  (url) => {
    withInstalledHook(({ repository, git, commit }) => {
      writeFileSync(join(repository, 'example.txt'), 'DATABASE_URL=' + url + '\n');
      git('add', '--', 'example.txt');
      expect(commit().status).toBe(0);
    });
  },
  gitTestTimeoutMs,
);
