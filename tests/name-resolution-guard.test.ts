import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { checkImportBoundary } from '../verify/guards/import-boundary.ts';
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
      'type World = { seed: string; names: Frozen<NamePack> };',
      'declare const worlds: readonly World[], ps: NamePack[], es: Frozen<import("./packs/types.ts").NameEntry>[];',
      'declare const m: Map<string, NamePack>, pp: Promise<NamePack>;',
      'declare function canonicalize(value: unknown): string; declare function hashState(value: object): string;',
      'declare function register(callback: typeof nameFor): void;',
      'declare const widget: { display: string, short: string };',
    ].join('\n') + '\n';
    const probe = join(domain, 'probe.ts');
    const allowed = [
      'JSON.stringify(widget); JSON.stringify(world.id);',
      'nameFor(frozen, world.id).display;',
      'const e = nameFor(world.names, world.id); e.display;',
      'export const { display, short } = nameFor(frozen, world.id);',
      'worlds.map(w => w.seed); worlds.map((w: World) => w.seed);',
      'register(nameFor); [1, 2].map(String); Promise.resolve("seed").then(JSON.stringify);',
      'declare const clean: Map<string, Set<number>>; hashState(clean);',
      'function cleanKey<T extends { id: string }, K extends keyof T>(v: T, k: K) { return JSON.stringify(v[k]); }',
      'let mutable = nameFor(frozen, world.id); mutable.display;',
    ];
    writeFileSync(probe, prelude + allowed.join('\n'));
    expect(checkNameResolution(root)).toBe('1 guard');
    const bad = [
      "export function s<T extends NamePack>(e: T['schools'][string]): string { return e.display; }",
      "export function i<T extends { names: NamePack }>(w: T['names']): string { return JSON.stringify(w); }",
      'export function h<T extends { names: NamePack }, K extends keyof T>(w: T, k: K) { return JSON.stringify(w[k]); }',
      'export function conditional<T>(w: T extends string ? NamePack : NamePack) { return JSON.stringify(w); }',
      'export function keyed<W extends World, K extends keyof W>(w: W, k: K) { return canonicalize(w[k]); }',
      'worlds.map(canonicalize);',
      'worlds.map(w => canonicalize(w));',
      'ps.map(JSON.stringify);',
      'es.map(JSON.stringify);',
      'ps.forEach(hashState);',
      'Array.from(m.values(), hashState);',
      'pp.then(JSON.stringify);',
      'ps.forEach((x: object) => hashState(x));',
      'declare const indexed: { m: Map<string, NamePack> }; hashState(indexed);',
      'declare const set: Set<NamePack>; hashState(set);',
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
    writeFileSync(join(domain, 'names.ts'), '');
    expect(() => checkNameResolution(root)).toThrow('missing resolver declaration');
    writeFileSync(join(domain, 'packs/types.ts'), 'export type NamePack = object;');
    expect(() => checkNameResolution(root)).toThrow('missing pack interface');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);

test('G1 rejects JSON imports and imports resolving into data from domain code', () => {
  const root = mkdtempSync(join(tmpdir(), 'gridiron-pack-imports-'));
  try {
    const domain = join(root, 'src/domain');
    mkdirSync(domain, { recursive: true });
    mkdirSync(join(root, 'data'));
    writeFileSync(join(root, 'data/source.ts'), 'export default {};');
    writeFileSync(join(root, 'tsconfig.json'), JSON.stringify({ compilerOptions: { paths: { '@content': ['./data/source.ts'] } } }));
    const probe = join(domain, 'probe.ts');
    writeFileSync(probe, "export { value } from './local.ts';");
    expect(checkImportBoundary(root)).toBe('1 guard');
    const specifier = '../../data/packs/names-real/names.json';
    writeFileSync(probe, [
      `import names from '${specifier}' with { type: 'json' };`,
      `await import('${specifier}', { with: { type: 'json' } });`,
      `export { default as names } from '${specifier}';`,
      "require('./local.json');",
      "import '@content';",
    ].join('\n'));
    expect(() => checkImportBoundary(root)).toThrow(/probe\.ts:1:.*probe\.ts:2:.*probe\.ts:3:.*probe\.ts:4:.*probe\.ts:5:/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
