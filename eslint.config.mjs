import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import { assertTestImports, domainTestFiles, infrastructurePackages } from './verify/guards/import-policy.ts';

const domainSources = 'src/domain/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}';
const domainRootSources = 'src/domain/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}';

function importRestrictions({ tests = false, atDomainRoot = false } = {}) {
  const layers = atDomainRoot ? '^(?:src/|\\.\\./)(?:server|ui)(?:/|$)' : '^src/(?:server|ui)(?:/|$)';
  const nodePrefix = tests ? '^node:(?!assert(?:/strict)?$)' : '^node:';
  return ['error', {
    paths: [
      ...infrastructurePackages,
      ...(tests ? [] : assertTestImports),
    ],
    patterns: [
      { regex: layers, caseSensitive: true, message: 'Domain cannot import from the server or UI.' },
      { regex: nodePrefix, caseSensitive: true, message: 'Domain cannot import Node built-ins.' },
      { group: infrastructurePackages.map((name) => name + '/**'), message: 'Domain cannot import infrastructure packages.' },
    ],
  }];
}

export default defineConfig(
  globalIgnores(['**/dist/', '**/coverage/']),
  js.configs.recommended,
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
  tseslint.configs.recommended,
  { files: [domainSources], rules: { 'no-restricted-imports': importRestrictions() } },
  { files: [domainRootSources], rules: { 'no-restricted-imports': importRestrictions({ atDomainRoot: true }) } },
  { files: domainTestFiles, rules: { 'no-restricted-imports': importRestrictions({ tests: true }) } },
  {
    files: [[domainRootSources, ...domainTestFiles]],
    rules: { 'no-restricted-imports': importRestrictions({ tests: true, atDomainRoot: true }) },
  },
);
