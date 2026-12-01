import type { SabotageFixture } from '../guards/prove-guard.ts';

export default [{
  directory: 'src/domain',
  name: 'imports-server.ts',
  contents: "import '../../server/forbidden.ts';\n",
  diagnostic: '1:8 cannot import ../../server/forbidden.ts',
}, {
  directory: 'src/domain',
  name: 'imports-names.ts',
  contents: "import names from '../../../data/packs/names-real/names.json' with { type: 'json' };\n"
    + "export const label = names.schools['sch_0001'].display;\n",
  diagnostic: '1:19 cannot import ../../../data/packs/names-real/names.json',
}] satisfies SabotageFixture[];
