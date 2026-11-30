import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { loadPacks } from '../scripts/data/load.ts';
import { validatePacks } from '../scripts/data/validate.ts';
import type { Conference, NamePack, PackManifest, School } from '../src/domain/packs/types.ts';

const packs = fileURLToPath(new URL('../data/packs/', import.meta.url));

function readJson<T>(...path: string[]): T {
  return JSON.parse(readFileSync(join(packs, ...path), 'utf8')) as T;
}

const schools = readJson<School[]>('universe-2027', 'schools.json');
const conferences = readJson<Conference[]>('universe-2027', 'conferences.json');
const manifest = readJson<Extract<PackManifest, { kind: 'universe' }>>('universe-2027', 'manifest.json');
const names = readJson<NamePack>('names-real', 'names.json');

function conferenceIdNamed(display: string): string {
  const entry = Object.entries(names.conferences).find(([, name]) => name.display === display);
  if (!entry) throw new Error('no conference named ' + display);
  return entry[0];
}

describe('the committed 2027 universe (S3.8, register D24–D31)', () => {
  test('universe-2027 and names-real pass pnpm data:validate', () => {
    const result = validatePacks(packs);
    for (const pack of ['universe-2027', 'names-real']) {
      expect(result.packs.find((entry) => entry.pack === pack)?.problems).toEqual([]);
    }
  });

  test('266 schools: 138 FBS and 128 FCS, matching the declared count', () => {
    expect(schools).toHaveLength(266);
    expect(manifest.expectedSchoolCount).toBe(266);
    expect(schools.filter((school) => school.level === 'FBS')).toHaveLength(138);
    expect(schools.filter((school) => school.level === 'FCS')).toHaveLength(128);
  });

  test('every conference has the researched 2027 member count', () => {
    const counts = Object.fromEntries(conferences.map((conference) => [
      names.conferences[conference.id]!.short,
      schools.filter((school) => school.conferenceId === conference.id).length,
    ]));
    expect(counts).toEqual({
      ACC: 17, AAC: 15, B12: 16, B1G: 18, CUSA: 10, 'FBS IND': 2, MAC: 13, MW: 10, PAC12: 8, SEC: 16, SBC: 13,
      'Big Sky': 13, 'CAA Football': 13, 'FCS IND': 1, Ivy: 8, MEAC: 6, MVFC: 9, NEC: 9, OVC: 8, PL: 10, PFL: 11,
      SoCon: 10, Southland: 10, SWAC: 12, UAC: 8,
    });
  });

  test('groups follow D24 and D30: Power 4, Group of 6, independents, FCS', () => {
    const byGroup = (group: Conference['group']) => conferences
      .filter((conference) => conference.group === group)
      .map((conference) => names.conferences[conference.id]!.short)
      .sort();
    expect(byGroup('power4')).toEqual(['ACC', 'B12', 'B1G', 'SEC']);
    expect(byGroup('group6')).toEqual(['AAC', 'CUSA', 'MAC', 'MW', 'PAC12', 'SBC']);
    expect(byGroup('fbsIndependent')).toEqual(['FBS IND']);
    expect(byGroup('fcsIndependent')).toEqual(['FCS IND']);
    expect(byGroup('fcs')).toHaveLength(13);
  });

  test('only the Sun Belt and the SWAC have divisions, East and West', () => {
    const withDivisions = conferences.filter((conference) => conference.divisions.length > 0);
    expect(withDivisions.map((conference) => names.conferences[conference.id]!.short).sort()).toEqual(['SBC', 'SWAC']);
    for (const conference of withDivisions) {
      expect(conference.divisions.map((division) => names.divisions[division.id]!.display)).toEqual(['East', 'West']);
    }
    const swac = conferenceIdNamed('Southwestern Athletic Conference');
    const sizes = conferences.find((conference) => conference.id === swac)!.divisions
      .map((division) => schools.filter((school) => school.divisionId === division.id).length);
    expect(sizes).toEqual([6, 6]);
  });

  test('title games: Power 4 none (final 2026), Big Sky none and SWAC yes (2027 sources), the rest not yet announced (D31, D35)', () => {
    const titleGame = (conference: Conference) => [names.conferences[conference.id]!.short, conference.hasTitleGame];
    const table = Object.fromEntries(conferences.map(titleGame));
    for (const short of ['ACC', 'B12', 'B1G', 'SEC', 'FBS IND', 'FCS IND', 'Big Sky']) expect(table[short]).toBe(false);
    expect(table['SWAC']).toBe(true);
    const unknown = ['AAC', 'CUSA', 'MAC', 'MW', 'PAC12', 'SBC',
      'CAA Football', 'Ivy', 'MEAC', 'MVFC', 'NEC', 'OVC', 'PL', 'PFL', 'SoCon', 'Southland', 'UAC'];
    for (const short of unknown) expect(table[short]).toBeNull();
    expect(Object.values(table).filter((value) => value === null)).toHaveLength(unknown.length);
  });

  test('--release fails on exactly the unannounced title games in this universe', () => {
    const result = validatePacks(packs, { release: true });
    const expected = conferences
      .filter((conference) => conference.hasTitleGame === null)
      .map((conference) => 'universe-2027/conferences.json: ' + conference.id
        + ' hasTitleGame is null (--release needs every title game announced and sourced)');
    expect(expected).toHaveLength(17);
    expect(result.packs.find((pack) => pack.pack === 'universe-2027')?.problems).toEqual(expected);
    // Across every committed pack, --release fails only on these and on rules-2027 nulls (S3.9).
    const others = [...result.problems, ...result.packs.flatMap((pack) => pack.problems)]
      .filter((problem) => !expected.includes(problem) && !problem.startsWith('rules-2027/rules.json: '));
    expect(others).toEqual([]);
    expect(result.packs.find((pack) => pack.pack === 'names-real')?.problems).toEqual([]);
  });

  test('each regionId is one of the 50 US states or DC (D26)', () => {
    const states = new Set(['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS',
      'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH',
      'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'DC'].map((code) => 'US-' + code));
    expect(states.size).toBe(51);
    for (const school of schools) expect(states.has(school.regionId)).toBe(true);
  });

  test('school display names and short codes are unique, and optional fields stay null (D20)', () => {
    const entries = Object.values(names.schools);
    expect(new Set(entries.map((entry) => entry.display)).size).toBe(entries.length);
    expect(new Set(entries.map((entry) => entry.short)).size).toBe(entries.length);
    for (const entry of entries) {
      expect([entry.nickname, entry.mascot, entry.stadium]).toEqual([null, null, null]);
    }
  });

  test.each(['universe-2027', 'names-real'])('every %s manifest source is dated no later than the pack was built, and none is Wikipedia', (pack) => {
    const own = readJson<PackManifest>(pack, 'manifest.json');
    expect(own.sources.length).toBeGreaterThan(0);
    for (const source of own.sources) {
      expect(source.retrieved <= own.builtOn).toBe(true);
      expect(source.url).not.toMatch(/wikipedia\.org/);
    }
  });

  test.each(['universe-2027', 'names-real'])('every URL in the research note is a %s manifest source', (pack) => {
    const note = readFileSync(fileURLToPath(new URL('../docs/research/universe-2027-2026-11-29.md', import.meta.url)), 'utf8');
    const cited = new Set(note.match(/https?:\/\/[^\s)\]|>"'`]+/g) ?? []);
    const listed = new Set(readJson<PackManifest>(pack, 'manifest.json').sources.map((source) => source.url));
    expect(cited.size).toBeGreaterThan(80);
    expect([...cited].filter((url) => !listed.has(url))).toEqual([]);
  });

  test('no manifest label calls a pre-2027 item a 2027 title-game source for a league left unknown (D35)', () => {
    const unknown = new Set(conferences.filter((conference) => conference.hasTitleGame === null)
      .map((conference) => names.conferences[conference.id]!.short));
    const fcsUnknown = [...unknown].filter((short) => !['AAC', 'CUSA', 'MAC', 'MW', 'PAC12', 'SBC'].includes(short));
    for (const source of manifest.sources) {
      for (const short of fcsUnknown) {
        expect(source.label.startsWith(short + ' 2027 title game')).toBe(false);
      }
    }
  });

  test('loadPacks returns both packs', () => {
    const loaded = loadPacks(packs);
    expect(loaded.universes['universe-2027']?.schools).toHaveLength(266);
    expect(Object.keys(loaded.names['names-real']?.schools ?? {})).toHaveLength(266);
  });
});
