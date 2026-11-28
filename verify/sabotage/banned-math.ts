import type { SabotageFixture } from '../guards/prove-guard.ts';

export default [{
  directory: 'src/domain',
  name: 'uses-exp.ts',
  contents: 'Math.exp(2);\n',
  diagnostic: '1:1 cannot use Math.exp',
}] satisfies SabotageFixture[];
