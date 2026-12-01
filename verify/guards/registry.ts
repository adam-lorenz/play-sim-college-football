import { checkImportBoundary, importBoundaryLabel } from './import-boundary.ts';
import { bannedApisLabel, checkBannedApis } from './banned-apis.ts';
import { bannedMathLabel, checkBannedMath } from './banned-math.ts';
import { envReadsLabel, checkEnvReads } from './env-reads.ts';
import { nameResolutionLabel, checkNameResolution } from './name-resolution.ts';

export const guards = [
  { script: 'import-boundary.ts', label: importBoundaryLabel, check: checkImportBoundary },
  { script: 'banned-apis.ts', label: bannedApisLabel, check: checkBannedApis },
  { script: 'banned-math.ts', label: bannedMathLabel, check: checkBannedMath },
  { script: 'env-reads.ts', label: envReadsLabel, check: checkEnvReads },
  { script: 'name-resolution.ts', label: nameResolutionLabel, check: checkNameResolution },
];

export function checkGuards(): string {
  const failures: string[] = [];
  for (const { check } of guards) {
    try {
      check();
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (failures.length > 0) {
    throw new Error(failures.join('; '));
  }
  return guards.length + ' guards';
}
