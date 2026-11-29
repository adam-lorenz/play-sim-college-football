import { fileURLToPath } from 'node:url';
import { validatePacks } from '../../scripts/data/validate.ts';

export const packsDirectory = fileURLToPath(new URL('../../data/packs', import.meta.url));

/**
 * Throw with every validator problem if the packs in `directory` do not pass
 * `pnpm data:validate` (without `--release`: unsourced rules values are allowed
 * until PRD-03 S3.9 fills them).
 */
export function checkDataPacks(directory: string = packsDirectory): void {
  const result = validatePacks(directory);
  if (!result.ok) {
    const problems = [...result.problems, ...result.packs.flatMap((pack) => pack.problems)];
    throw new Error('pnpm data:validate fails:\n' + problems.join('\n'));
  }
}

export default {
  id: 'I-002',
  description: 'The committed data packs pass pnpm data:validate',
  check: () => checkDataPacks(),
};
