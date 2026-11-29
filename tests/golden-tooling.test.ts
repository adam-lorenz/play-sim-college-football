import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { checkCoreGoldenHashes, checkGoldenHashes, computeGoldenHashes, goldens, readGoldenSnapshot, updateGoldenHashes } from '../verify/goldens.ts';
import type { Golden } from '../verify/goldens.ts';
import { assertGoldenLog, formatGoldenLogEntry } from '../verify/golden-log.ts';

const initialLog = '# Golden hash change log\n\n';
const fixture: Golden = {
  name: 'test',
  seed: 'example',
  lines: () => 'abc',
};

test('V4 reports the golden name, expected hash, and actual hash on mismatch', () => {
  const incorrect = 'a'.repeat(64);
  const actual = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  expect(() => checkGoldenHashes(false, { test: { seed: 'example', sha256: incorrect } }, [fixture]))
    .toThrow('golden "test" expected ' + incorrect + ' (seed "example"), got ' + actual);
});

test('full V4 requires every registered and stored name', () => {
  expect(() => checkGoldenHashes(false, {}, [fixture])).toThrow('golden "test" expected (missing)');
  const current = computeGoldenHashes([fixture]);
  const stale = { ...current, obsolete: { seed: 'old', sha256: 'b'.repeat(64) } };
  expect(() => checkGoldenHashes(false, stale, [fixture]))
    .toThrow(/golden "obsolete" expected .* got \(missing\)/);
});

test('full V4 pins all four core golden names independently of the snapshot', () => {
  for (const golden of goldens) {
    const incomplete = goldens.filter(({ name }) => name !== golden.name);
    expect(() => checkCoreGoldenHashes(false, incomplete)).toThrow('Required golden not registered: ' + golden.name);
  }
});

test('V4 recomputes the same fixture three times and rejects drift', () => {
  let runs = 0;
  const changing = { ...fixture, lines: () => String(++runs) };
  expect(() => checkGoldenHashes(false, {}, [changing])).toThrow('golden "test" changed in run 2');
  runs = 0;
  const stable = { ...fixture, lines: () => { runs++; return 'abc'; } };
  checkGoldenHashes(false, computeGoldenHashes([fixture]), [stable]);
  expect(runs).toBe(3);
});

test('quick V4 checks toolchain without computing other cases', () => {
  const toolchain = { ...fixture, name: 'toolchain' };
  const snapshot = computeGoldenHashes([toolchain, fixture]);
  const extended = { ...fixture, lines: () => { throw new Error('full golden was computed'); } };
  expect(checkGoldenHashes(true, snapshot, [toolchain, extended])).toEqual({ toolchain: snapshot.toolchain });
});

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
    for (const reason of [undefined, '  too short  ', '😁'.repeat(10), 'a '.repeat(19)]) {
      expect(() => updateGoldenHashes(reason, [fixture], files)).toThrow('at least 20 non-whitespace characters');
      expect(readFileSync(files.snapshot, 'utf8')).toBe('{}\n');
      expect(readFileSync(files.log, 'utf8')).toBe(initialLog);
    }
  });
});

test('writes the registered hash, appends the old and new hashes, then leaves unchanged entries alone', () => {
  withGoldenFiles((files) => {
    const oldHash = 'a'.repeat(64);
    const newHash = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    const reason = 'Test a changed golden against its prior hash\u2028and the new hash\u2029with escaped line breaks';
    writeFileSync(files.snapshot, JSON.stringify({ test: { seed: 'example', sha256: oldHash } }));
    expect(updateGoldenHashes(reason, [fixture], files)).toEqual(['test']);
    expect(readGoldenSnapshot(files.snapshot)).toEqual({ test: { seed: 'example', sha256: newHash } });
    const log = readFileSync(files.log, 'utf8');
    expect(log).toMatch(/^# Golden hash change log\n\n- \d{4}-\d{2}-\d{2} /);
    expect(log).toContain(` | test | ${oldHash} → ${newHash} | "Test a changed golden against its prior hash\\u2028and the new hash\\u2029with escaped line breaks"\n`);
    expect(updateGoldenHashes(reason, [fixture], files)).toEqual([]);
    expect(readFileSync(files.log, 'utf8')).toBe(log);
  });
});

const logPath = 'verify/GOLDEN-LOG.md';
const historyHeader = '# Golden hash change log\n\n## Entries\n';
const priorEntry = formatGoldenLogEntry('2026-11-28', 'prior', undefined, 'a'.repeat(64), 'Initialize the earlier golden hash');
const mainEntry = formatGoldenLogEntry('2026-11-28', 'main', undefined, 'b'.repeat(64), 'Add the independent main golden hash');
const branchEntry = formatGoldenLogEntry('2026-11-28', 'branch', undefined, 'c'.repeat(64), 'Add the independent branch golden hash');

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

function commitLog(repository: string, contents: string, message: string): void {
  writeFileSync(join(repository, logPath), contents);
  git(repository, 'add', '--', logPath);
  git(repository, 'commit', '--no-verify', '-m', message);
}

function withRepository(check: (repository: string, scratch: string) => void): void {
  const scratch = mkdtempSync(join(tmpdir(), 'gridiron-golden-history-'));
  const repository = join(scratch, 'repo');
  try {
    git(scratch, 'init', '--initial-branch=main', '--template=', repository);
    git(repository, 'config', 'core.autocrlf', 'false');
    git(repository, 'config', 'user.name', 'Golden Test');
    git(repository, 'config', 'user.email', 'golden@example.invalid');
    git(repository, 'config', 'commit.gpgsign', 'false');
    mkdirSync(join(repository, 'verify'));
    commitLog(repository, historyHeader, 'Add golden log');
    commitLog(repository, historyHeader + priorEntry, 'Add prior entry');
    check(repository, scratch);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

test('the golden history is append-only relative to the comparison base', () => {
  expect(() => assertGoldenLog(process.cwd())).not.toThrow();
  withRepository((repository) => {
    // When no origin/main ref exists, HEAD~1 is the comparison base.
    expect(() => assertGoldenLog(repository)).not.toThrow();
    commitLog(repository, historyHeader + priorEntry + mainEntry, 'Add main entry');
    writeFileSync(join(repository, logPath), historyHeader + mainEntry);
    expect(() => assertGoldenLog(repository)).toThrow('rewrites an entry or heading from the comparison base');

    git(repository, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    writeFileSync(join(repository, logPath), historyHeader + priorEntry + mainEntry + '- 1999-01-01 | forged | nope\n');
    expect(() => assertGoldenLog(repository)).toThrow('is not a valid golden entry');
  });
}, 20_000);

test('independent appends stay green when resolved with the main entry first', () => {
  withRepository((repository) => {
    const original = historyHeader + priorEntry;
    git(repository, 'switch', '--quiet', '-c', 'feature');
    commitLog(repository, original + branchEntry, 'Append on feature');
    git(repository, 'switch', '--quiet', 'main');
    commitLog(repository, original + mainEntry, 'Append on main');
    git(repository, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    git(repository, 'switch', '--quiet', 'feature');

    expect(() => git(repository, 'merge', '--no-commit', '--no-ff', 'main')).toThrow();
    expect(git(repository, 'rev-parse', 'MERGE_HEAD').trim()).toBe(git(repository, 'rev-parse', 'main').trim());
    const resolvedLog = original + mainEntry + branchEntry;
    commitLog(repository, resolvedLog, 'Resolve concurrent golden appends');
    expect(() => assertGoldenLog(repository)).not.toThrow();

    git(repository, 'switch', '--quiet', 'main');
    git(repository, 'merge', '--squash', 'feature');
    git(repository, 'commit', '--no-verify', '-m', 'Squash the golden append');
    expect(readFileSync(join(repository, logPath), 'utf8')).toBe(resolvedLog);
    expect(() => assertGoldenLog(repository)).not.toThrow();
  });
}, 20_000);

test('a real shallow clone fails with instructions to fetch history', () => {
  withRepository((repository, scratch) => {
    const shallow = join(scratch, 'shallow');
    commitLog(repository, historyHeader + mainEntry, 'Replace a prior golden entry');
    git(scratch, 'clone', '--quiet', '--depth=1', '--branch', 'main', pathToFileURL(repository).href, shallow);
    expect(git(shallow, 'rev-parse', '--is-shallow-repository').trim()).toBe('true');
    expect(() => assertGoldenLog(shallow)).toThrow('git fetch --unshallow');
  });
}, 20_000);

test('an archive without Git metadata gives a checkout diagnostic', () => {
  withRepository((_repository, scratch) => {
    expect(() => assertGoldenLog(scratch)).toThrow('Run it from the repository root');
  });
}, 20_000);
