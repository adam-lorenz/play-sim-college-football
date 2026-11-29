import type { JSONSchemaType } from 'ajv/dist/2020.js';
import { conferenceIdPattern, levels, packKinds, schoolIdPattern } from '../../src/domain/packs/types.ts';
import type {
  Conference,
  ConferenceName,
  NameEntry,
  NamePack,
  PackKind,
  PackManifest,
  PackSource,
  School,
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

export const manifestSchema: JSONSchemaType<PackManifest> = {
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
};

const schoolSchema: JSONSchemaType<School> = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'level', 'conferenceId', 'regionId'],
  properties: {
    id: { type: 'string', pattern: schoolIdPattern },
    level: { type: 'string', enum: [...levels] },
    conferenceId: { type: 'string', pattern: conferenceIdPattern },
    regionId: text,
  },
};

const conferenceSchema: JSONSchemaType<Conference> = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'level', 'hasTitleGame'],
  properties: {
    id: { type: 'string', pattern: conferenceIdPattern },
    level: { type: 'string', enum: [...levels] },
    hasTitleGame: { type: 'boolean' },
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
  required: ['schools', 'conferences'],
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
 * own slice adds one (rules: S3.7; engine: PRD-04/05; calibration; people-names:
 * PRD-04). Until then the validator rejects packs of that kind.
 */
export const contentFiles: Partial<Record<PackKind, readonly ContentFile[]>> = {
  universe: [
    { name: 'conferences.json', schema: conferencesSchema, uniqueIds: true },
    { name: 'schools.json', schema: schoolsSchema, uniqueIds: true },
  ],
  names: [
    { name: 'names.json', schema: namesSchema, uniqueIds: false },
  ],
};
