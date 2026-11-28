import type { SabotageFixture } from '../guards/prove-guard.ts';

export default [
  {
    directory: 'src/domain',
    name: 'uses-random.ts',
    contents: 'Math.random();\n',
    diagnostic: '1:1 cannot use Math.random',
  },
  {
    directory: 'src/domain',
    name: 'aliases-math.ts',
    contents: 'const M = Math; export const r = M.random();\n',
    diagnostic: '1:11 cannot use Math as a value',
  },
] satisfies SabotageFixture[];
