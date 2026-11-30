import type { JSONSchemaType } from 'ajv/dist/2020.js';
import { conferenceGroups, conferenceIdPattern, divisionIdPattern, levels, packKinds, regionIdPattern, schoolIdPattern } from '../../src/domain/packs/types.ts';
import type {
  Conference,
  ConferenceName,
  Division,
  LevelRules,
  NameEntry,
  NamePack,
  OvertimeRules,
  PackKind,
  PackManifest,
  PackManifestFields,
  PackSource,
  PlayoffRules,
  RulesPack,
  School,
  SourcedValue,
} from '../../src/domain/packs/types.ts';

/**
 * JSON Schemas (draft 2020-12) for every data pack file. Each schema is typed
 * against its TypeScript type with `JSONSchemaType`, so the types and schemas
 * cannot drift without `pnpm typecheck` failing.
 */

const dialect = 'https://json-schema.org/draft/2020-12/schema';
const base = 'https://playsim.invalid/college-gridiron-sim/schemas/';

export const packIdPattern = '^[a-z0-9]+(?:-[a-z0-9]+)*$';
export const datePattern = '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';
export const checksumPattern = '^sha256:[0-9a-f]{64}$';

const text = { type: 'string', minLength: 1 } as const;
const optionalText: JSONSchemaType<string | null> = { type: 'string', minLength: 1, nullable: true };
const divisionIdOrNull: JSONSchemaType<string | null> = { type: 'string', pattern: divisionIdPattern, nullable: true };
const booleanOrNull: JSONSchemaType<boolean | null> = { type: 'boolean', nullable: true };

const sourceSchema: JSONSchemaType<PackSource> = {
  type: 'object',
  additionalProperties: false,
  required: ['label', 'url', 'retrieved'],
  properties: {
    label: text,
    url: { type: 'string', pattern: '^https?://\\S+$' },
    retrieved: { type: 'string', pattern: datePattern },
  },
};

export const manifestSchema = {
  $schema: dialect,
  $id: base + 'manifest.json',
  type: 'object',
  additionalProperties: false,
  required: ['id', 'kind', 'version', 'builtOn', 'sources', 'checksum'],
  properties: {
    id: { type: 'string', pattern: packIdPattern },
    kind: { type: 'string', enum: [...packKinds] as PackKind[] },
    version: { type: 'integer', minimum: 1 },
    builtOn: { type: 'string', pattern: datePattern },
    sources: { type: 'array', items: sourceSchema },
    checksum: { type: 'string', pattern: checksumPattern },
  },
} as const satisfies JSONSchemaType<PackManifestFields>;

export const universeManifestSchema: JSONSchemaType<Extract<PackManifest, { kind: 'universe' }>> = {
  ...manifestSchema,
  $id: base + 'universe/manifest.json',
  required: [...manifestSchema.required, 'expectedSchoolCount'],
  properties: {
    ...manifestSchema.properties,
    kind: { type: 'string', const: 'universe' },
    expectedSchoolCount: { type: 'integer', minimum: 0 },
  },
};

// An omitted flag uses the original manifest; explicit false is equally restrictive.
export const unclearedNamesManifestSchema = {
  ...manifestSchema,
  $id: base + 'names/uncleared-manifest.json',
  required: [...manifestSchema.required, 'cleared'],
  properties: {
    ...manifestSchema.properties,
    kind: { type: 'string', const: 'names' },
    cleared: { type: 'boolean', const: false },
  },
} as const;

export const clearedNamesManifestSchema: JSONSchemaType<Extract<PackManifest, { cleared: true }>> = {
  ...manifestSchema,
  $id: base + 'names/cleared-manifest.json',
  required: [...manifestSchema.required, 'cleared', 'note', 'date'],
  properties: {
    ...manifestSchema.properties,
    kind: { type: 'string', const: 'names' },
    cleared: { type: 'boolean', const: true },
    note: { type: 'string', pattern: '\\S' },
    date: { type: 'string', pattern: datePattern },
  },
};

const schoolSchema: JSONSchemaType<School> = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'level', 'conferenceId', 'divisionId', 'regionId'],
  properties: {
    id: { type: 'string', pattern: schoolIdPattern },
    level: { type: 'string', enum: [...levels] },
    conferenceId: { type: 'string', pattern: conferenceIdPattern },
    divisionId: divisionIdOrNull,
    regionId: { type: 'string', pattern: regionIdPattern },
  },
};

const divisionSchema: JSONSchemaType<Division> = {
  type: 'object',
  additionalProperties: false,
  required: ['id'],
  properties: {
    id: { type: 'string', pattern: divisionIdPattern },
  },
};

// Group/level agreement, independents' rules, universe-wide division id
// uniqueness and school divisions are cross-checks in validate.ts.
const conferenceSchema: JSONSchemaType<Conference> = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'level', 'group', 'hasTitleGame', 'divisions'],
  properties: {
    id: { type: 'string', pattern: conferenceIdPattern },
    level: { type: 'string', enum: [...levels] },
    group: { type: 'string', enum: [...conferenceGroups] },
    hasTitleGame: booleanOrNull,
    divisions: { type: 'array', items: divisionSchema },
  },
};

export const schoolsSchema: JSONSchemaType<School[]> = {
  $schema: dialect,
  $id: base + 'universe/schools.json',
  type: 'array',
  items: schoolSchema,
};

export const conferencesSchema: JSONSchemaType<Conference[]> = {
  $schema: dialect,
  $id: base + 'universe/conferences.json',
  type: 'array',
  items: conferenceSchema,
};

const nameEntrySchema: JSONSchemaType<NameEntry> = {
  type: 'object',
  additionalProperties: false,
  required: ['display', 'short', 'nickname', 'mascot', 'stadium'],
  properties: {
    display: text,
    short: text,
    nickname: optionalText,
    mascot: optionalText,
    stadium: optionalText,
  },
};

const conferenceNameSchema: JSONSchemaType<ConferenceName> = {
  type: 'object',
  additionalProperties: false,
  required: ['display', 'short'],
  properties: {
    display: text,
    short: text,
  },
};

export const namesSchema: JSONSchemaType<NamePack> = {
  $schema: dialect,
  $id: base + 'names/names.json',
  type: 'object',
  additionalProperties: false,
  required: ['schools', 'conferences', 'divisions'],
  properties: {
    schools: {
      type: 'object',
      propertyNames: { pattern: schoolIdPattern },
      required: [],
      additionalProperties: nameEntrySchema,
    },
    conferences: {
      type: 'object',
      propertyNames: { pattern: conferenceIdPattern },
      required: [],
      additionalProperties: conferenceNameSchema,
    },
    divisions: {
      type: 'object',
      propertyNames: { pattern: divisionIdPattern },
      required: [],
      additionalProperties: conferenceNameSchema,
    },
  },
};

const wholeNumberOrNull: JSONSchemaType<number | null> = { type: 'integer', minimum: 0, nullable: true };
const sourceOrNull: JSONSchemaType<PackSource | null> = { ...sourceSchema, nullable: true };

const sourcedValueSchema: JSONSchemaType<SourcedValue> = {
  type: 'object',
  additionalProperties: false,
  required: ['value', 'source'],
  properties: {
    value: wholeNumberOrNull,
    source: sourceOrNull,
  },
};

const playoffRulesSchema: JSONSchemaType<PlayoffRules> = {
  type: 'object',
  additionalProperties: false,
  required: ['field', 'autoBids', 'firstRoundByes'],
  properties: {
    field: sourcedValueSchema,
    autoBids: sourcedValueSchema,
    firstRoundByes: sourcedValueSchema,
  },
};

const levelRulesSchema: JSONSchemaType<LevelRules> = {
  type: 'object',
  additionalProperties: false,
  required: ['seasonWeeks', 'regularSeasonGames', 'byesPerTeam', 'rosterLimit', 'scholarshipLimit', 'bowlGames', 'playoff'],
  properties: {
    seasonWeeks: sourcedValueSchema,
    regularSeasonGames: sourcedValueSchema,
    byesPerTeam: sourcedValueSchema,
    rosterLimit: sourcedValueSchema,
    scholarshipLimit: sourcedValueSchema,
    bowlGames: sourcedValueSchema,
    playoff: playoffRulesSchema,
  },
};

const overtimeRulesSchema: JSONSchemaType<OvertimeRules> = {
  type: 'object',
  additionalProperties: false,
  required: ['startYardLine', 'twoPointTryRequiredFromPeriod', 'twoPointShootoutFromPeriod'],
  properties: {
    startYardLine: sourcedValueSchema,
    twoPointTryRequiredFromPeriod: sourcedValueSchema,
    twoPointShootoutFromPeriod: sourcedValueSchema,
  },
};

export const rulesSchema: JSONSchemaType<RulesPack> = {
  $schema: dialect,
  $id: base + 'rules/rules.json',
  type: 'object',
  additionalProperties: false,
  required: ['levels', 'overtime'],
  properties: {
    levels: {
      type: 'object',
      additionalProperties: false,
      required: ['FBS', 'FCS'],
      properties: {
        FBS: levelRulesSchema,
        FCS: levelRulesSchema,
      },
    },
    overtime: overtimeRulesSchema,
  },
};

/** Which content files each kind holds, the schema for each, and which carry `id` lists. */
export interface ContentFile {
  name: string;
  schema: object;
  /** True when the file is an array of records whose `id` must be unique. */
  uniqueIds: boolean;
}

/**
 * Content files per kind. A kind with no entry has no content schema yet; its
 * own slice adds one (engine: PRD-04/05; calibration; people-names: PRD-04).
 * Until then the validator rejects packs of that kind.
 */
export const contentFiles: Partial<Record<PackKind, readonly ContentFile[]>> = {
  universe: [
    { name: 'conferences.json', schema: conferencesSchema, uniqueIds: true },
    { name: 'schools.json', schema: schoolsSchema, uniqueIds: true },
  ],
  names: [
    { name: 'names.json', schema: namesSchema, uniqueIds: false },
  ],
  rules: [
    { name: 'rules.json', schema: rulesSchema, uniqueIds: false },
  ],
};
