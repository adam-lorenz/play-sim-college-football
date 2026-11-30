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
    const prelude = [
      "import type { NamePack, Frozen } from './packs/types.ts';",
      'declare const p: NamePack, frozen: Frozen<NamePack>, world: { names: NamePack, id: string };',
      'declare function consume(x: Record<string, Record<string, { display: string }>>): void;',
      'declare const widget: { display: string, short: string };',
    ].join('\n') + '\n';
    const probe = join(domain, 'probe.ts');
    writeFileSync(probe, prelude + 'JSON.stringify(widget); JSON.stringify(world.id);');
    expect(checkNameResolution(root)).toBe('1 guard');
    const bad = [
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
      expect(diagnostic, statement).toContain('probe.ts:' + (index + 5) + ':');
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
