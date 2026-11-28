import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { checkBannedApis } from '../verify/guards/banned-apis.ts';
import { checkBannedMath } from '../verify/guards/banned-math.ts';
import { checkEnvReads } from '../verify/guards/env-reads.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'gridiron-source-guards-'));
});

afterEach(() => {
  rmSync(root, { recursive: true });
});

function writeSource(path: string, contents: string): void {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, contents);
}

test('G2 ignores banned calls written in comments and strings', () => {
  writeSource('src/domain/examples.ts', [
    '// Math.random(); new Date();',
    '/* Date.now(); performance.now(); crypto.randomUUID(); */',
    'export const example = "setTimeout(); setInterval();";',
  ].join('\n'));

  expect(() => checkBannedApis(root)).not.toThrow();
});

test('G2 reports every banned API with a source location', () => {
  writeSource('src/domain/uses-apis.ts', [
    'Math.random();',
    'Date["now"]();',
    'new Date();',
    'performance.now();',
    'crypto.randomUUID();',
    'setTimeout(() => {}, 0);',
    'globalThis.setInterval(() => {}, 0);',
  ].join('\n'));

  expect(() => checkBannedApis(root)).toThrow(
    /uses-apis\.ts:1:1 cannot use Math\.random.*:2:1 cannot use Date\.now.*:3:1 cannot use new Date.*:4:1 cannot use performance\.now.*:5:1 cannot use crypto\.randomUUID.*:6:1 cannot use setTimeout.*:7:1 cannot use setInterval/,
  );
});

test('G3 accepts literal integer exponents and permits deterministic math implementation', () => {
  writeSource('src/domain/powers.ts', '2 ** (-3); Math.pow(2, +2);');
  writeSource('src/domain/det-math.ts', 'Math.exp(2); Math.pow(2, 0.5);');

  expect(() => checkBannedMath(root)).not.toThrow();
});

test('G3 rejects transcendental calls and exponents without a proven integer value', () => {
  writeSource('src/domain/powers.ts', [
    'Math.exp(2); Math.log2(2); Math.sin(2); Math.cos(2); Math.tan(2);',
    'Math.pow(2, 0.5);',
    '2 ** exponent;',
  ].join('\n'));

  expect(() => checkBannedMath(root)).toThrow(
    /Math\.exp.*Math\.log2.*Math\.sin.*Math\.cos.*Math\.tan.*:2:1 cannot use Math\.pow.*:3:1 cannot use exponentiation/,
  );
});

test('G4 allows environment access only in the exact config file', () => {
  writeSource('src/server/api/config.ts', 'process.env;');
  expect(() => checkEnvReads(root)).not.toThrow();

  writeSource('scripts/env.mjs', 'process["env"];');
  writeSource('src/server/config.ts', 'const { env: variables } = process;');
  expect(() => checkEnvReads(root)).toThrow(
    /scripts\/env\.mjs:1:1 cannot access process\.env.*src\/server\/config\.ts:1:7 cannot access process\.env/,
  );
});
