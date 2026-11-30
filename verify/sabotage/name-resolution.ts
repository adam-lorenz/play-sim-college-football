import type { SabotageFixture } from '../guards/prove-guard.ts';

export default [{
  directory: 'src/domain',
  name: 'parallel-name-lookup.ts',
  contents: "import type { NamePack } from '../packs/types.ts';\n"
    + 'export function label(pack: NamePack, id: string) {\n'
    + '  return pack.schools[id]!.display;\n}\n',
  diagnostic: '3:10 name-pack lookup outside resolveName',
}, {
  directory: 'src/domain',
  name: 'serialize-world.ts',
  contents: "import type { NamePack } from '../packs/types.ts';\n"
    + 'export function serialize(world: { names: NamePack }) {\n'
    + '  return JSON.stringify(world);\n}\n',
  diagnostic: '3:10 name-pack lookup outside resolveName',
}] satisfies SabotageFixture[];
