import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { readGoldenSnapshot, updateGoldenHashes } from '../verify/goldens.ts';
import type { Golden } from '../verify/goldens.ts';

const logPath = 'verify/GOLDEN-LOG.md';
const initialLog = '# Golden hash change log\n\n';
const fixture: Golden = {
  name: 'test',
  seed: 'example',
  lines: () => 'abc',
};

function withGoldenFiles(check: (files: { snapshot: URL; log: URL }) => void): void {
  const directory = mkdtempSync(join(tmpdir(), 'gridiron-golden-test-'));
  const files = {
    snapshot: pathToFileURL(join(directory, 'golden.json')),
    log: pathToFileURL(join(directory, 'GOLDEN-LOG.md')),
  };
  try {
    writeFileSync(files.snapshot, '{}\n');
    writeFileSync(files.log, initialLog);
    check(files);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test('rejects a missing or short update reason without changing either file', () => {
  withGoldenFiles((files) => {
    for (const reason of [undefined, '  too short  ']) {
      expect(() => updateGoldenHashes(reason, [fixture], files)).toThrow('at least 20 characters');
      expect(readFileSync(files.snapshot, 'utf8')).toBe('{}\n');
      expect(readFileSync(files.log, 'utf8')).toBe(initialLog);
    }
  });
});

test('writes the registered hash, appends the old and new hashes, then leaves unchanged entries alone', () => {
  withGoldenFiles((files) => {
    const oldHash = 'a'.repeat(64);
    const newHash = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    const reason = 'Test a changed golden against its prior hash';
    writeFileSync(files.snapshot, JSON.stringify({ test: { seed: 'example', sha256: oldHash } }));
    expect(updateGoldenHashes(reason, [fixture], files)).toEqual(['test']);
    expect(readGoldenSnapshot(files.snapshot)).toEqual({ test: { seed: 'example', sha256: newHash } });
    const log = readFileSync(files.log, 'utf8');
    expect(log).toMatch(/^# Golden hash change log\n\n- \d{4}-\d{2}-\d{2} /);
    expect(log).toContain(` | test | ${oldHash} → ${newHash} | "${reason}"\n`);
    expect(updateGoldenHashes(reason, [fixture], files)).toEqual([]);
    expect(readFileSync(files.log, 'utf8')).toBe(log);
  });
});

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8' });
}

function normalizeLines(text: string): string {
  return text.replaceAll('\r\n', '\n');
}

test('the golden history is append-only', () => {
  // Walk the commits that touched the log, then check the working copy.
  // First-parent history includes squash merges and the result of merge commits.
  const revisions = git('log', '--first-parent', '--full-history', '--reverse', '--format=%H', '--', logPath)
    .trim().split(/\s+/).filter(Boolean);
  let previous = '';
  for (const revision of revisions) {
    const exists = git('ls-tree', revision, '--', logPath);
    const current = exists ? normalizeLines(git('show', revision + ':' + logPath)) : '';
    expect(current.startsWith(previous), logPath + ' rewrites an earlier entry at ' + revision).toBe(true);
    expect(current.endsWith('\n'), logPath + ' must end with a newline at ' + revision).toBe(true);
    previous = current;
  }

  const workingLog = normalizeLines(readFileSync(logPath, 'utf8'));
  expect(workingLog.startsWith(previous), logPath + ' rewrites an earlier entry in the working copy').toBe(true);
  expect(workingLog.endsWith('\n'), logPath + ' must end with a newline').toBe(true);
});
