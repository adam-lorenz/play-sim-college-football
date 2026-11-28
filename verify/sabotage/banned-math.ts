import { bannedMathLabel, checkBannedMath } from '../guards/banned-math.ts';
import { proveGuard } from '../guards/prove-guard.ts';

export function sabotageBannedMath(): void {
  proveGuard(bannedMathLabel, checkBannedMath, 'src/domain', 'uses-exp.ts',
    'Math.exp(2);\n', '1:1 cannot use Math.exp');
}
