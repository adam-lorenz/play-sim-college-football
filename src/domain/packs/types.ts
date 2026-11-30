/**
 * Data pack types (PRD-03 §3.1–3.2). These are the shapes the simulation reads.
 * The JSON Schemas in `scripts/data/schemas.ts` are typed against these types, so
 * `pnpm typecheck` fails if the two drift apart. The validator is the authority.
 */

/** Every data pack kind. A pack's `manifest.kind` must be one of these. */
export const packKinds = ['universe', 'names', 'rules', 'engine', 'calibration', 'people-names'] as const;
export type PackKind = typeof packKinds[number];

/** Stable school id, `^sch_[0-9]{4}$`. Never reused or renumbered. */
export type SchoolId = string;
/** Stable conference id, `^con_[0-9]{3}$`. Never reused or renumbered. */
export type ConferenceId = string;

export const schoolIdPattern = '^sch_[0-9]{4}$';
export const conferenceIdPattern = '^con_[0-9]{3}$';

export const levels = ['FBS', 'FCS'] as const;
export type Level = typeof levels[number];

/** Where a pack's data came from, and when it was retrieved (`YYYY-MM-DD`). */
export interface PackSource {
  label: string;
  url: string;
  retrieved: string;
}

/** `data/packs/<pack-id>/manifest.json`. */
export interface PackManifestFields {
  /** Equal to the pack's directory name. */
  id: string;
  kind: PackKind;
  /** Positive integer, raised whenever the pack's data changes. */
  version: number;
  /** `YYYY-MM-DD`. */
  builtOn: string;
  sources: PackSource[];
  /** `sha256:<hex>` of the pack's content files; see `packChecksum`. */
  checksum: string;
}

/** Universe manifests declare the school count independently of their content checksum. */
export type PackManifest = PackManifestFields & (
  | { kind: 'universe'; expectedSchoolCount: number }
  | { kind: 'names'; cleared?: false }
  | { kind: 'names'; cleared: true; note: string; date: string }
  | { kind: Exclude<PackKind, 'universe' | 'names'> }
);

/**
 * One school: identity and membership only (register D23). There is no tier or
 * other starting-strength field.
 */
export interface School {
  id: SchoolId;
  level: Level;
  conferenceId: ConferenceId;
  regionId: string;
}

export interface Conference {
  id: ConferenceId;
  level: Level;
  /** Whether the real conference plays a title game in 2027-28; sourced and dated (register D24). */
  hasTitleGame: boolean;
}

/** `universe` pack content: `schools.json` and `conferences.json`. */
export interface UniversePack {
  schools: School[];
  conferences: Conference[];
}

/**
 * What a school is called on screen. `nickname`, `mascot` and `stadium` stay
 * `null` until counsel clears them (register D20).
 */
export interface NameEntry {
  display: string;
  short: string;
  nickname: string | null;
  mascot: string | null;
  stadium: string | null;
}

export interface ConferenceName {
  display: string;
  short: string;
}

/** `names` pack content: `names.json`. */
export interface NamePack {
  schools: Record<SchoolId, NameEntry>;
  conferences: Record<ConferenceId, ConferenceName>;
}

/**
 * One rules value and where it came from (register R1: sourced and dated, never
 * typed from memory). Both fields are `null` until the value is sourced (PRD-03
 * S3.9); a value and its source are either both set or both `null`, and
 * `pnpm data:validate --release` fails on any `null`, so nothing ships on a guess.
 */
export interface SourcedValue {
  /** A whole number (a count, a week, a yard line). */
  value: number | null;
  source: PackSource | null;
}

/** A level's postseason playoff (register D24). */
export interface PlayoffRules {
  /** Teams in the playoff. */
  field: SourcedValue;
  /** Automatic bids. */
  autoBids: SourcedValue;
  /** Seeds that skip the first round. */
  firstRoundByes: SourcedValue;
}

/** Season, roster and postseason rules for one level (FBS or FCS). */
export interface LevelRules {
  seasonWeeks: SourcedValue;
  regularSeasonGames: SourcedValue;
  byesPerTeam: SourcedValue;
  rosterLimit: SourcedValue;
  scholarshipLimit: SourcedValue;
  bowlGames: SourcedValue;
  playoff: PlayoffRules;
}

/** Overtime format, shared by both levels. */
export interface OvertimeRules {
  /** Yard line each overtime possession starts from. */
  startYardLine: SourcedValue;
  /** First overtime period in which a touchdown must be followed by a two-point try. */
  twoPointTryRequiredFromPeriod: SourcedValue;
  /** First overtime period that is only alternating two-point plays. */
  twoPointShootoutFromPeriod: SourcedValue;
}

/**
 * `rules` pack content: `rules.json`, the real 2027-28 season's rules (register
 * D24, R1). Conference title games are not here: each conference records its own
 * in the universe pack (`Conference.hasTitleGame`).
 */
export interface RulesPack {
  levels: Record<Level, LevelRules>;
  overtime: OvertimeRules;
}

/**
 * A deeply read-only view of `T`. `loadPacks` freezes every object and array it
 * returns, so this is the honest type for loaded pack data: writing to it is a
 * type error, and at run time it throws a `TypeError`.
 */
export type Frozen<T> = T extends readonly (infer U)[]
  ? readonly Frozen<U>[]
  : T extends object
    ? { readonly [K in keyof T]: Frozen<T[K]> }
    : T;

/**
 * Every pack in a packs directory, as `loadPacks` returns it. Each record is keyed
 * by pack id (the pack's directory name) and has no prototype, so a missing pack
 * id reads as `undefined`, never as an inherited `Object` member.
 */
export interface Packs {
  /** Every pack's manifest, whatever its kind. */
  manifests: Record<string, PackManifest>;
  /** `universe` packs. */
  universes: Record<string, UniversePack>;
  /** `names` packs. */
  names: Record<string, NamePack>;
  /** `rules` packs. */
  rules: Record<string, RulesPack>;
}
