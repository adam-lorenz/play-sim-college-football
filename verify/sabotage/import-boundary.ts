import type { SabotageFixture } from '../guards/prove-guard.ts';

export default [{
  directory: 'src/domain',
  name: 'imports-server.ts',
  contents: "import '../../server/forbidden.ts';\n",
  diagnostic: '1:8 cannot import ../../server/forbidden.ts',
}] satisfies SabotageFixture[];
