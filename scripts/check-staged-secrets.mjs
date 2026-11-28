import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';

const secretPatterns = [
  ['private key', /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/],
  ['AWS access key ID', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{70,})\b/],
  ['Stripe live secret key', /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}\b/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ['OpenAI project or service key', /\bsk-(?:proj|svcacct)-[A-Za-z0-9_-]{20,}/],
  ['Anthropic API key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['database URL with inline credentials', /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s:/@?#]+:[^\s/@?#]+@/i],
];

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

try {
  const staged = git(['diff', '--cached', '--raw', '--no-abbrev', '--no-renames', '--diff-filter=ACMRT', '-z'])
    .split('\0');
  staged.pop();

  for (let index = 0; index < staged.length; index += 2) {
    const path = staged[index + 1];
    if (/^\.env/i.test(basename(path))) {
      console.error('Blocked ' + JSON.stringify(path) + ': .env files cannot be committed.');
      process.exitCode = 1;
      continue;
    }

    const [, mode, , object] = staged[index].split(' ');
    if (mode === '160000') {
      continue; // Submodule entries point to commits, not staged file content.
    }

    const content = git(['cat-file', 'blob', object]);
    for (const [label, pattern] of secretPatterns) {
      if (pattern.test(content)) {
        console.error('Blocked ' + JSON.stringify(path) + ': possible ' + label + ' in staged content.');
        process.exitCode = 1;
      }
    }
  }
} catch {
  console.error('Could not scan staged content. Resolve the Git error before committing.');
  process.exitCode = 1;
}
