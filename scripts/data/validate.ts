import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { ErrorObject, ValidateFunction } from 'ajv/dist/2020.js';
import { conferenceGroupLevels, independentGroups } from '../../src/domain/packs/types.ts';
import type { Conference, ConferenceGroup, NamePack, PackKind, PackManifest, School, SourcedValue } from '../../src/domain/packs/types.ts';
import { geographicDivisionProblems, plainNameProblems } from './plain-names.ts';
import { findDuplicateKeys, packChecksum } from './json.ts';
import { clearedNamesManifestSchema, contentFiles, manifestSchema, unclearedNamesManifestSchema, universeManifestSchema } from './schemas.ts';
import type { ContentFile } from './schemas.ts';

export const manifestFile = 'manifest.json';

export interface PackResult {
  /** The pack's directory name. */
  pack: string;
  kind?: PackKind;
  /** Each problem is `<pack>/<file>: <what is wrong>`. Empty means the pack is valid. */
  problems: string[];
  /**
   * The parsed manifest and content files (keyed by file name), present only when
   * `problems` is empty, so a caller such as `loadPacks` reads each file once.
   */
  data?: { manifest: PackManifest; content: Record<string, unknown> };
}

export interface ValidateOptions {
  /**
   * Release mode (`pnpm data:validate --release`): also fail any `null` in a rules
   * pack, so no rules value ships unsourced (PRD-03 §3.2, register R1), and any
   * conference title game not yet announced (`hasTitleGame: null`, register D31).
   */
  release?: boolean;
}

export interface ValidationResult {
  packs: PackResult[];
  /** Problems with the packs directory itself. */
  problems: string[];
  ok: boolean;
}

const ajv = new Ajv2020({ allErrors: true, strict: true });
const validators = new Map<object, ValidateFunction>();

function validator(schema: object): ValidateFunction {
  let validate = validators.get(schema);
  if (!validate) {
    validate = ajv.compile(schema);
    validators.set(schema, validate);
  }
  return validate;
}

function describe(error: ErrorObject): string {
  const at = error.instancePath === '' ? '' : error.instancePath + ' ';
  if (error.keyword === 'additionalProperties') {
    return at + 'unknown field ' + JSON.stringify(error.params.additionalProperty);
  }
  if (error.keyword === 'required') {
    return at + 'missing field ' + JSON.stringify(error.params.missingProperty);
  }
  if (error.keyword === 'propertyNames') {
    return at + 'key ' + JSON.stringify(error.params.propertyName) + ' is not a valid id';
  }
  if (error.keyword === 'enum') {
    return at + 'must be one of ' + (error.params.allowedValues as unknown[]).map((value) => JSON.stringify(value)).join(', ');
  }
  return at + (error.message ?? error.keyword);
}

function schemaProblems(schema: object, data: unknown): string[] {
  const validate = validator(schema);
  if (validate(data)) {
    return [];
  }
  return (validate.errors ?? [])
    // A bad key also reports its `pattern` failure; the propertyNames line says it.
    .filter((error) => !(error.keyword === 'pattern' && error.propertyName !== undefined))
    .map(describe);
}

function isCalendarDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function readJson(path: string, label: string, problems: string[]): { ok: true; value: unknown } | { ok: false } {
  // Strip a UTF-8 byte order mark: some Windows editors add one, and JSON.parse rejects it.
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    problems.push(label + ': not valid JSON (' + (error instanceof Error ? error.message : String(error)) + ')');
    return { ok: false };
  }
  const duplicates = findDuplicateKeys(text);
  problems.push(...duplicates.map((duplicate) => label + ': ' + duplicate));
  return duplicates.length === 0 ? { ok: true, value } : { ok: false };
}

function duplicateIds(file: ContentFile, data: unknown): string[] {
  if (!file.uniqueIds || !Array.isArray(data)) {
    return [];
  }
  const seen = new Map<string, number>();
  const problems: string[] = [];
  data.forEach((record: unknown, index) => {
    const id = record !== null && typeof record === 'object' ? (record as { id?: unknown }).id : undefined;
    if (typeof id !== 'string') {
      return;
    }
    const first = seen.get(id);
    if (first === undefined) {
      seen.set(id, index);
    } else {
      problems.push('/' + index + ' duplicate id ' + JSON.stringify(id) + ' (first at /' + first + ')');
    }
  });
  return problems;
}

function isSourcedValue(value: object): value is { value: unknown; source: unknown } {
  const keys = Object.keys(value).sort();
  return keys.length === 2 && keys[0] === 'source' && keys[1] === 'value';
}

/**
 * Checks on a schema-valid `rules.json` that JSON Schema cannot express: a value
 * and its source are both set or both `null`; a source's retrieval date is a real
 * date no later than the manifest's `builtOn` (when the manifest is valid); and,
 * in release mode, nothing at all is `null`.
 */
function rulesProblems(rules: unknown, release: boolean, builtOn: string | undefined, at = ''): string[] {
  if (rules === null) {
    return release ? [at + ' is null (--release needs every rules value sourced)'] : [];
  }
  if (typeof rules !== 'object') {
    return [];
  }
  if (!isSourcedValue(rules)) {
    return Object.entries(rules).flatMap(([key, child]) => rulesProblems(child, release, builtOn, at + '/' + key));
  }
  const { value, source } = rules as SourcedValue;
  if (value === null && source === null) {
    return release ? [at + ' is null (--release needs every rules value sourced)'] : [];
  }
  if (source === null) {
    return [at + '/source is null but /value is set: every rules value needs its source'];
  }
  if (value === null) {
    return [at + '/value is null but /source is set: a source needs its value'];
  }
  if (!isCalendarDate(source.retrieved)) {
    return [at + '/source/retrieved ' + JSON.stringify(source.retrieved) + ' is not a real date'];
  }
  // Both are YYYY-MM-DD, so string order is date order.
  if (builtOn !== undefined && source.retrieved > builtOn) {
    return [at + '/source/retrieved ' + JSON.stringify(source.retrieved)
      + ' is later than the manifest builtOn ' + JSON.stringify(builtOn)];
  }
  return [];
}

/**
 * Checks on a schema-valid `conferences.json` that JSON Schema cannot express:
 * each group belongs to the conference's level (register D30); independents sit
 * in one pseudo-conference per level with no title game (register D27), and
 * with no divisions, which follows from D27; division ids are unique across every conference in the
 * universe; and, in release mode, no title game is still unknown (register D31).
 *
 * The release-only problems are returned apart (`release`) so the caller can
 * report them without skipping the universe's cross-pack checks.
 */
function conferenceProblems(conferences: Conference[], release: boolean): { problems: string[]; release: string[] } {
  const problems: string[] = [];
  const releaseProblems: string[] = [];
  const divisions = new Map<string, string>();
  const independents = new Map<ConferenceGroup, string>();
  conferences.forEach((conference, index) => {
    const groupLevel = conferenceGroupLevels[conference.group];
    if (conference.level !== groupLevel) {
      problems.push(conference.id + ' group ' + conference.group + ' is ' + groupLevel + ', but its level is ' + conference.level);
    }
    const independent = (independentGroups as readonly ConferenceGroup[]).includes(conference.group);
    if (independent) {
      const first = independents.get(conference.group);
      if (first === undefined) {
        independents.set(conference.group, conference.id);
      } else {
        problems.push(conference.id + ' group ' + conference.group + ' repeats ' + first
          + ': independents sit in one pseudo-conference per level');
      }
    }
    if (independent && conference.divisions.length > 0) {
      problems.push(conference.id + ' group ' + conference.group + ' is independent and must have no divisions');
    }
    if (independent && conference.hasTitleGame !== false) {
      problems.push(conference.id + ' group ' + conference.group + ' is independent and must have hasTitleGame false');
    } else if (release && conference.hasTitleGame === null) {
      releaseProblems.push(conference.id + ' hasTitleGame is null (--release needs every title game announced and sourced)');
    }
    conference.divisions.forEach((division, position) => {
      const at = '/' + index + '/divisions/' + position;
      const first = divisions.get(division.id);
      if (first === undefined) {
        divisions.set(division.id, at);
      } else {
        problems.push(at + ' duplicate division id ' + JSON.stringify(division.id) + ' (first at ' + first + ')');
      }
    });
  });
  return { problems, release: releaseProblems };
}

function validateManifest(pack: string, manifest: unknown, problems: string[]): manifest is PackManifest {
  const label = pack + '/' + manifestFile;
  const fields = manifest as { kind?: unknown; cleared?: unknown } | null;
  let schema: object = manifestSchema;
  if (fields?.kind === 'universe') {
    schema = universeManifestSchema;
  } else if (fields?.kind === 'names' && Object.hasOwn(fields, 'cleared')) {
    schema = fields.cleared === true ? clearedNamesManifestSchema : unclearedNamesManifestSchema;
  }
  const schemaErrors = schemaProblems(schema, manifest);
  problems.push(...schemaErrors.map((problem) => label + ': ' + problem));
  if (schemaErrors.length > 0) {
    return false;
  }
  const valid = manifest as PackManifest;
  const before = problems.length;
  if (valid.id !== pack) {
    problems.push(label + ': id ' + JSON.stringify(valid.id) + ' must equal the pack directory name ' + JSON.stringify(pack));
  }
  if (!isCalendarDate(valid.builtOn)) {
    problems.push(label + ': /builtOn ' + JSON.stringify(valid.builtOn) + ' is not a real date');
  }
  if (valid.kind === 'names' && valid.cleared && !isCalendarDate(valid.date)) {
    problems.push(label + ': /date ' + JSON.stringify(valid.date) + ' is not a real date');
  }
  valid.sources.forEach((source, index) => {
    if (!isCalendarDate(source.retrieved)) {
      problems.push(label + ': /sources/' + index + '/retrieved ' + JSON.stringify(source.retrieved) + ' is not a real date');
    }
  });
  return problems.length === before;
}

/** Validate one pack directory against its manifest and its kind's schemas. */
export function validatePack(directory: string, pack: string, options: ValidateOptions = {}): PackResult {
  const release: string[] = [];
  return withReleaseProblems(checkPack(directory, pack, options, release), release);
}

/** Add release-only problems to a pack's result; a pack with any problem hands over no data. */
function withReleaseProblems(result: PackResult, release: readonly string[]): PackResult {
  result.problems.push(...release);
  if (result.problems.length > 0) delete result.data;
  return result;
}

/**
 * `validatePack` without its release-only problems, which go to `releaseProblems`
 * (already labelled) instead, so that in `validatePacks` a universe whose only
 * problems are release-only still reaches the cross-pack checks.
 */
function checkPack(directory: string, pack: string, options: ValidateOptions, releaseProblems: string[]): PackResult {
  const problems: string[] = [];
  const root = join(directory, pack);
  const entries = readdirSync(root, { withFileTypes: true });
  if (!entries.some((entry) => entry.isFile() && entry.name === manifestFile)) {
    return { pack, problems: [pack + ': missing ' + manifestFile] };
  }

  const manifest = readJson(join(root, manifestFile), pack + '/' + manifestFile, problems);
  if (!manifest.ok) {
    return { pack, problems };
  }
  const manifestValid = validateManifest(pack, manifest.value, problems);
  if (!manifestValid && !(manifest.value as PackManifest | undefined)?.kind) {
    return { pack, problems };
  }
  const { kind, checksum } = manifest.value as PackManifest;
  // Own keys only: a hand-written kind such as "toString" must not reach the prototype.
  const files = typeof kind === 'string' && Object.hasOwn(contentFiles, kind) ? contentFiles[kind] : undefined;
  if (!files) {
    if (manifestValid) {
      problems.push(pack + '/' + manifestFile + ': kind ' + JSON.stringify(kind) + ' has no content schema yet');
    }
    return { pack, kind, problems };
  }

  const expected = new Set([manifestFile, ...files.map((file) => file.name)]);
  for (const entry of [...entries].sort((left, right) => left.name < right.name ? -1 : 1)) {
    if (!expected.has(entry.name) || !entry.isFile()) {
      problems.push(pack + '/' + entry.name + ': unexpected ' + (entry.isFile() ? 'file' : 'entry') + ' for kind ' + kind);
    }
  }

  const content: Record<string, unknown> = {};
  let contentRead = true;
  for (const file of files) {
    const label = pack + '/' + file.name;
    const path = join(root, file.name);
    if (!existsSync(path) || !statSync(path).isFile()) {
      problems.push(label + ': missing (required for kind ' + kind + ')');
      contentRead = false;
      continue;
    }
    const data = readJson(path, label, problems);
    if (!data.ok) {
      contentRead = false;
      continue;
    }
    content[file.name] = data.value;
    const before = problems.length;
    problems.push(...schemaProblems(file.schema, data.value).map((problem) => label + ': ' + problem));
    problems.push(...duplicateIds(file, data.value).map((problem) => label + ': ' + problem));
    if (kind === 'names' && manifestValid && problems.length === before) {
      const namesManifest = manifest.value as Extract<PackManifest, { kind: 'names' }>;
      if (!namesManifest.cleared) {
        for (const [id, school] of Object.entries((data.value as NamePack).schools)) {
          for (const field of ['nickname', 'mascot', 'stadium'] as const) {
            if (school[field] !== null) {
              problems.push(label + ': /schools/' + id + '/' + field + ' must be null without documented clearance');
            }
          }
        }
      }
    }
    if (kind === 'universe' && file.name === 'conferences.json' && problems.length === before) {
      const found = conferenceProblems(data.value as Conference[], options.release === true);
      problems.push(...found.problems.map((problem) => label + ': ' + problem));
      releaseProblems.push(...found.release.map((problem) => label + ': ' + problem));
    }
    if (kind === 'rules' && problems.length === before) {
      problems.push(...rulesProblems(data.value, options.release === true,
        manifestValid ? (manifest.value as PackManifest).builtOn : undefined).map((problem) => label + ': ' + problem));
    }
  }

  if (manifestValid && contentRead) {
    const actual = packChecksum(content);
    if (actual !== checksum) {
      problems.push(pack + '/' + manifestFile + ': checksum ' + checksum + ' does not match the content, which hashes to ' + actual);
    }
  }
  if (problems.length > 0) {
    return { pack, kind, problems };
  }
  return { pack, kind, problems, data: { manifest: manifest.value as PackManifest, content } };
}

/**
 * Cross-check already parsed, individually valid packs. Each universe owns its
 * conference and division ids; every names pack must name every school and
 * division of every universe.
 */
function validateRelationships(packs: PackResult[]): void {
  const schoolIds = new Set<string>();
  const divisionIds = new Set<string>();
  const universes = packs.filter((pack) => pack.kind === 'universe');
  const haveCompleteUniverse = universes.length > 0 && universes.every((pack) => pack.data !== undefined);
  for (const pack of packs) {
    const data = pack.data;
    if (!data || data.manifest.kind !== 'universe') continue;
    const schools = data.content['schools.json'] as School[];
    const conferences = data.content['conferences.json'] as Conference[];
    const conferencesById = new Map(conferences.map((conference) => [conference.id, conference]));
    for (const conference of conferences) {
      for (const division of conference.divisions) divisionIds.add(division.id);
    }
    if (schools.length !== data.manifest.expectedSchoolCount) {
      pack.problems.push(pack.pack + '/manifest.json: expectedSchoolCount ' + data.manifest.expectedSchoolCount
        + ' differs from schools.json count ' + schools.length);
    }
    for (const school of schools) {
      schoolIds.add(school.id);
      const conference = conferencesById.get(school.conferenceId);
      const label = pack.pack + '/schools.json: ' + school.id;
      if (conference === undefined) {
        pack.problems.push(label + ' references unknown conference ' + school.conferenceId);
        continue;
      }
      if (school.level !== conference.level) {
        pack.problems.push(label + ' level ' + school.level + ' differs from ' + school.conferenceId + ' level ' + conference.level);
      }
      const divisions = conference.divisions.map((division) => division.id);
      if (divisions.length === 0 && school.divisionId !== null) {
        pack.problems.push(label + ' division ' + school.divisionId + ' must be null: ' + school.conferenceId + ' has no divisions');
      } else if (divisions.length > 0 && school.divisionId === null) {
        pack.problems.push(label + ' has no division, but ' + school.conferenceId + ' has divisions ' + divisions.join(', '));
      } else if (school.divisionId !== null && !divisions.includes(school.divisionId)) {
        pack.problems.push(label + ' division ' + school.divisionId + ' is not a division of ' + school.conferenceId
          + ' (its divisions are ' + divisions.join(', ') + ')');
      }
    }
  }

  for (const pack of packs) {
    if (pack.data?.manifest.kind !== 'names') continue;
    const names = pack.data.content['names.json'] as NamePack;
    for (const id of schoolIds) {
      if (!Object.hasOwn(names.schools, id)) pack.problems.push(pack.pack + '/names.json: missing school ' + id);
    }
    for (const id of divisionIds) {
      if (!Object.hasOwn(names.divisions, id)) pack.problems.push(pack.pack + '/names.json: missing division ' + id);
    }
    if (haveCompleteUniverse) {
      for (const id of Object.keys(names.schools).sort()) {
        if (!schoolIds.has(id)) pack.problems.push(pack.pack + '/names.json: unknown school ' + id);
      }
      for (const id of Object.keys(names.divisions).sort()) {
        if (!divisionIds.has(id)) pack.problems.push(pack.pack + '/names.json: unknown division ' + id);
      }
    }
  }
  for (const pack of packs) {
    if (pack.problems.length > 0) delete pack.data;
  }
}

/** Validate every pack in a packs directory (`data/packs` by default in the CLI). */
export function validatePacks(directory: string, options: ValidateOptions = {}): ValidationResult {
  if (!existsSync(directory) || !statSync(directory).isDirectory()) {
    return { packs: [], problems: [directory + ': packs directory not found'], ok: false };
  }
  const problems: string[] = [];
  const packs: PackResult[] = [];
  const release = new Map<PackResult, string[]>();
  const entries = readdirSync(directory, { withFileTypes: true })
    .sort((left, right) => left.name < right.name ? -1 : 1);
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const packRelease: string[] = [];
      const result = checkPack(directory, entry.name, options, packRelease);
      packs.push(result);
      release.set(result, packRelease);
    } else {
      problems.push(entry.name + ': unexpected file in the packs directory (each data pack is a directory)');
    }
  }
  if (packs.length === 0 && problems.length === 0) {
    problems.push(directory + ': no data packs found');
  }
  // Release-only problems (unknown title games) are added after the cross-pack
  // checks, so --release never hides a problem a normal run would report.
  validateRelationships(packs);
  const plain = packs.find((pack) => pack.pack === 'names-plain' && pack.kind === 'names');
  if (plain?.data) {
    // Prefer the real names pack, falling back to the synthetic reference in fixture tests.
    const real = packs.find((pack) => pack.pack === 'names-real')
      ?? packs.find((pack) => pack.pack === 'names-fixture');
    if (!real || (real.data && real.kind !== 'names')) {
      plain.problems.push('names-plain: missing reference names pack');
    } else if (real.data) {
      const candidate = plain.data.content['names.json'] as NamePack;
      const reference = real.data.content['names.json'] as NamePack;
      const problems = plainNameProblems(candidate, reference, real.pack === 'names-real');
      if (real.pack === 'names-real') {
        const ids = new Set<string>();
        for (const universe of packs) {
          if (universe.kind !== 'universe' || !universe.data) continue;
          const conferences = universe.data.content['conferences.json'] as Conference[];
          for (const conference of conferences) ids.add(conference.id);
          problems.push(...geographicDivisionProblems(candidate, reference, conferences));
        }
        for (const id of ids) {
          if (!Object.hasOwn(candidate.conferences, id)) problems.push('missing conference ' + id);
        }
        for (const id of Object.keys(candidate.conferences)) {
          if (!ids.has(id)) problems.push('unknown conference ' + id);
        }
      }
      plain.problems.push(...problems.map((problem) => 'names-plain/names.json: ' + problem));
    }
    if (plain.problems.length > 0) delete plain.data;
  }
  for (const pack of packs) withReleaseProblems(pack, release.get(pack) ?? []);
  const ok = problems.length === 0 && packs.every((pack) => pack.problems.length === 0);
  return { packs, problems, ok };
}
