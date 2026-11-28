import { bannedApisLabel, checkBannedApis } from '../guards/banned-apis.ts';
import { proveGuard } from '../guards/prove-guard.ts';

export function sabotageBannedApis(): void {
  proveGuard(bannedApisLabel, checkBannedApis, 'src/domain', 'uses-random.ts',
    'Math.random();\n', '1:1 cannot use Math.random');
  proveGuard(bannedApisLabel, checkBannedApis, 'src/domain', 'aliases-math.ts',
    'const M = Math; export const r = M.random();\n', '1:11 cannot use Math as a value');
}
