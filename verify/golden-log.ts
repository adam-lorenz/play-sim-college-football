import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const logPath = 'verify/GOLDEN-LOG.md';
const entriesHeading = '## Entries';
const hashOrNone = String.raw`(?:[0-9a-f]{64}|\(none\))`;
const entryPattern = new RegExp(
  String.raw`^- \d{4}-\d{2}-\d{2} \| [a-z0-9][a-z0-9-]* \| ${hashOrNone} → ${hashOrNone} \| ("(?:[^"\\\u2028\u2029]|\\.)*")$`,
  'u',
);

export function goldenReasonLength(reason: string): number {
  return [...reason].filter((character) => !/\s/u.test(character)).length;
}

export function formatGoldenLogEntry(
  date: string,
  name: string,
  oldHash: string | undefined,
  newHash: string | undefined,
  reason: string,
): string {
  const quotedReason = JSON.stringify(reason).replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
  return `- ${date} | ${name} | ${oldHash ?? '(none)'} → ${newHash ?? '(none)'} | ${quotedReason}\n`;
}

function git(cwd: string, ...args: string[]) {
  return spawnSync('git', args, { cwd, encoding: 'utf8' });
}

function gitOutput(cwd: string, ...args: string[]): string {
  const result = git(cwd, ...args);
  if (result.status !== 0) {
    throw new Error('Unable to read golden log history with git ' + args.join(' ') + ': '
      + (result.error?.message ?? result.stderr.trim()));
  }
  return result.stdout;
}

function normalizeLines(text: string): string {
  return text.replaceAll('\r\n', '\n');
}

export function assertGoldenLog(cwd: string): void {
  const repository = git(cwd, 'rev-parse', '--show-prefix');
  if (repository.status !== 0 || repository.stdout.trim()) {
    throw new Error('Golden log verification requires Git and a Git checkout. Run it from the repository root.');
  }
  if (gitOutput(cwd, 'rev-parse', '--is-shallow-repository').trim() === 'true') {
    throw new Error('Golden log verification requires full Git history. Run git fetch --unshallow and retry.');
  }

  const main = git(cwd, 'show-ref', '--verify', '--quiet', 'refs/remotes/origin/main');
  if (main.status !== 0 && main.status !== 1) {
    throw new Error('Unable to determine whether origin/main exists for golden log verification.');
  }
  const base = main.status === 0
    ? gitOutput(cwd, 'merge-base', 'HEAD', 'origin/main').trim()
    : gitOutput(cwd, 'rev-parse', '--verify', 'HEAD~1').trim();
  const baseHasLog = gitOutput(cwd, 'ls-tree', base, '--', logPath).length > 0;
  const previous = baseHasLog ? normalizeLines(gitOutput(cwd, 'show', base + ':' + logPath)) : '';
  const current = normalizeLines(readFileSync(join(cwd, logPath), 'utf8'));
  if (!current.startsWith(previous)) {
    throw new Error(logPath + ' rewrites an entry or heading from the comparison base ' + base);
  }

  const lines = current.split('\n');
  const heading = lines.indexOf(entriesHeading);
  if (heading < 0 || lines.lastIndexOf(entriesHeading) !== heading || lines.at(-1) !== '') {
    throw new Error(logPath + ' must have one ## Entries heading and end with a newline');
  }
  for (const [offset, line] of lines.slice(heading + 1, -1).entries()) {
    const quoted = entryPattern.exec(line)?.[1];
    const lineNumber = heading + offset + 2;
    if (quoted === undefined) {
      throw new Error(logPath + ':' + lineNumber + ' is not a valid golden entry');
    }
    try {
      const reason: unknown = JSON.parse(quoted);
      if (typeof reason !== 'string' || goldenReasonLength(reason) < 20) {
        throw new Error('invalid reason');
      }
    } catch {
      throw new Error(logPath + ':' + lineNumber + ' must have a JSON-quoted reason with at least 20 non-whitespace characters');
    }
  }
}
