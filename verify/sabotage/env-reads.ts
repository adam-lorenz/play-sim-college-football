import { envReadsLabel, checkEnvReads } from '../guards/env-reads.ts';
import { proveGuard } from '../guards/prove-guard.ts';

export function sabotageEnvReads(): void {
  proveGuard(envReadsLabel, checkEnvReads, 'verify', 'reads-env.ts',
    'process.env;\n', '1:1 cannot access process.env');
}
