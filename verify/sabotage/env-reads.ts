import type { SabotageFixture } from '../guards/prove-guard.ts';

export default [{
  directory: 'verify',
  name: 'reads-env.ts',
  contents: 'process.env;\n',
  diagnostic: '1:1 cannot access process.env',
}] satisfies SabotageFixture[];
