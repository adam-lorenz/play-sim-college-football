import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { checkNameResolution } from '../verify/guards/name-resolution.ts';

test('G6 detects typed pack escapes while allowing unrelated display types and ID reads', () => {
  const root = mkdtempSync(join(tmpdir(), 'gridiron-name-guard-'));
  try {
    const domain = join(root, 'src/domain');
    mkdirSync(join(domain, 'packs'), { recursive: true });
    copyFileSync(new URL('../src/domain/packs/types.ts', import.meta.url), join(domain, 'packs/types.ts'));
    copyFileSync(new URL('../src/domain/names.ts', import.meta.url), join(domain, 'names.ts'));
    const prelude = [
      "import { resolveName as nameFor } from './names.ts';",
      "import type { NamePack, Frozen, Packs } from './packs/types.ts';",
      'declare const p: NamePack, frozen: Frozen<NamePack>, world: { names: NamePack, id: string };',
      'declare function consume(x: Record<string, Record<string, { display: string }>>): void;',
      'declare const widget: { display: string, short: string };',
    ].join('\n') + '\n';
    const probe = join(domain, 'probe.ts');
    const allowed = [
      'JSON.stringify(widget); JSON.stringify(world.id);',
      'nameFor(frozen, world.id).display;',
      'const e = nameFor(world.names, world.id); e.display;',
      'export const { display, short } = nameFor(frozen, world.id);',
      'let mutable = nameFor(frozen, world.id); mutable.display;',
    ];
    writeFileSync(probe, prelude + allowed.join('\n'));
    expect(checkNameResolution(root)).toBe('1 guard');
    const bad = [
      'export function f<T extends { names: NamePack }>(w: T): string { return JSON.stringify(w); }',
      'export function g<T extends NamePack>(value: T): object { return value; }',
      'declare const raw: ReturnType<typeof nameFor>; let replaced = nameFor(frozen, world.id); replaced = raw; replaced.display;',
      'declare const w: {settings: { names: Frozen<NamePack> }}; JSON.stringify(w);',
      'declare const all: Packs; JSON.stringify(all);',
      'declare const many: { names: NamePack }[]; JSON.stringify(many);',
      'declare const byId: Record<string, { names: NamePack }>; JSON.stringify(byId);',
      'interface Cycle { next: Cycle; data: {pack: NamePack} } declare const cycle: Cycle; JSON.stringify(cycle);',
      'function erased(): object { return p; }',
      'const arrow = (): unknown => p;',
      'function defaults(x: object = p) { void x; }',
      'const double = p as unknown as object;',
      'JSON.stringify(world);',
      'JSON.stringify(p);',
      'Object.values(p)[0][world.id]!.display;',
      'consume(p);',
      'const alias = world; JSON.stringify(alias);',
      'const { schools } = p;',
      'JSON.stringify(frozen);',
      'const clone = { ...world };',
      'const cast = p as unknown;',
      'const masked: object = p;',
      'let assigned: object; assigned = world;',
      'declare const map: NamePack["schools"]; Object.entries(map);',
    ];
    writeFileSync(probe, prelude + bad.join('\n'));
    let diagnostic = '';
    try { checkNameResolution(root); } catch (error) { diagnostic = String(error); }
    for (const [index, statement] of bad.entries()) {
      expect(diagnostic, statement).toContain('probe.ts:' + (index + prelude.split('\n').length) + ':');
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
