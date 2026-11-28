import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkImportBoundary } from '../guards/import-boundary.ts';

export function sabotageImportBoundary(): void {
  const root = new URL('../../', import.meta.url);
  const src = new URL('src/', root);
  const domain = new URL('domain/', src);
  const srcExisted = existsSync(src);
  const domainExisted = existsSync(domain);
  mkdirSync(domain, { recursive: true });
  const temporary = mkdtempSync(fileURLToPath(new URL('__sabotage__-', domain)));
  const fixture = temporary + '/imports-server.ts';

  try {
    writeFileSync(fixture, "import '../../server/forbidden.ts';\n", { flag: 'wx' });
    try {
      checkImportBoundary();
      throw new Error('G1 accepted a forbidden server import');
    } catch (error) {
      if (!(error instanceof Error) || !error.message.startsWith('G1 import boundary:')
        || !error.message.includes('imports-server.ts:1:8 cannot import ../../server/forbidden.ts')) {
        throw error;
      }
      console.log('EXPECTED FAIL ' + error.message);
    }
  } finally {
    if (existsSync(fixture)) {
      unlinkSync(fixture);
    }
    rmdirSync(temporary);
    if (!domainExisted) {
      rmdirSync(domain);
    }
    if (!srcExisted) {
      rmdirSync(src);
    }
  }

  checkImportBoundary();
  const status = execFileSync('git', ['status', '--porcelain'], {
    cwd: fileURLToPath(root),
    encoding: 'utf8',
  });
  if (status !== '') {
    throw new Error('Git worktree is dirty after G1 sabotage:\n' + status);
  }
  console.log('PASS G1 import boundary sabotage (guard restored, worktree clean)');
}
