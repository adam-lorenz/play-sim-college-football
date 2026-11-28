import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { checkImportBoundary } from '../verify/guards/import-boundary.ts';

let root: string;

function writeFixture(file: string, source: string): void {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, source);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'gridiron-g1-'));
  writeFixture('tsconfig.json', JSON.stringify({
    compilerOptions: { paths: { '@ui/*': ['./src/ui/*'] } },
  }));
});

afterEach(() => {
  rmSync(root, { force: true, recursive: true });
});

test('locates forbidden module references across import forms and reports their lines', () => {
  writeFixture('src/ui/screen.ts', 'export {};');
  writeFixture('src/domain/nested/illegal.ts', [
    "import '../../server/missing.ts';",
    "export * from '@ui/screen';",
    "void import('node:fs');",
    "void require('drizzle-orm/node-postgres');",
    "type Client = import('pg').Client;",
  ].join('\n'));
  expect(() => checkImportBoundary(root)).toThrow(
    /illegal\.ts:1:8 cannot import \.\.\/\.\.\/server\/missing\.ts.*illegal\.ts:2:15 cannot import @ui\/screen.*illegal\.ts:3:13 cannot import node:fs.*illegal\.ts:4:14 cannot import drizzle-orm\/node-postgres.*illegal\.ts:5:22 cannot import pg/,
  );
});

test('ignores comments and strings and accepts node:assert in tests and imports within the domain', () => {
  writeFixture('src/domain/server/model.ts', 'export {};');
  writeFixture('src/domain/nested/legal.test.ts', [
    "// import '../../server/missing.ts';",
    'const example = "import \'node:fs\'";',
    "import 'node:assert/strict';",
    "import '../server/model.ts';",
  ].join('\n'));
  expect(checkImportBoundary(root)).toBe('1 guard');
});

test('rejects node:assert in domain production files', () => {
  writeFixture('src/domain/model.ts', "import 'node:assert';");
  expect(() => checkImportBoundary(root)).toThrow('model.ts:1:8 cannot import node:assert');
});

test.each([
  'import(path)',
  'require(path)',
  'import(`./${path}`)',
  'import(`./model.ts`)',
  'require()',
])('rejects an unverifiable module specifier in %s', (call) => {
  writeFixture('src/domain/load.ts', 'const path = "../server/a";\nvoid ' + call + ';');
  expect(() => checkImportBoundary(root)).toThrow(
    'load.ts:2:6 ' + (call.startsWith('import') ? 'import()' : 'require()') + ' requires a string literal module specifier',
  );
});
