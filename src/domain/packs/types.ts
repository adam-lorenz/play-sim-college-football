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
/**
 * Stable division id, `^div_[0-9]{3}$`, unique across the whole universe (not
 * only within its conference). Never reused or renumbered.
 */
export type DivisionId = string;

export const schoolIdPattern = '^sch_[0-9]{4}$';
export const conferenceIdPattern = '^con_[0-9]{3}$';
export const divisionIdPattern = '^div_[0-9]{3}$';
/** A school's `regionId`: its campus's US state as an ISO 3166-2 code, such as `US-OH` (register D26). */
export const regionIdPattern = '^US-[A-Z]{2}$';

export const levels = ['FBS', 'FCS'] as const;
export type Level = typeof levels[number];

/**
 * A conference's group (register D30): Power 4, Group of 6 (the D24 bid groups),
 * FBS independent, FCS, or FCS independent. Independents sit in one
 * pseudo-conference per level (register D27).
 */
export const conferenceGroups = ['power4', 'group6', 'fbsIndependent', 'fcs', 'fcsIndependent'] as const;
export type ConferenceGroup = typeof conferenceGroups[number];

/** The level each group belongs to (register D30). A conference's `level` must match its group's. */
export const conferenceGroupLevels: Readonly<Record<ConferenceGroup, Level>> = Object.freeze({
  power4: 'FBS',
  group6: 'FBS',
  fbsIndependent: 'FBS',
  fcs: 'FCS',
  fcsIndependent: 'FCS',
});

/**
 * The independents' pseudo-conferences (register D27). D27 says they have no
 * title game; having no divisions follows from D27 (an independent has no
 * conference to split) rather than being stated in it.
 */
export const independentGroups = ['fbsIndependent', 'fcsIndependent'] as const satisfies readonly ConferenceGroup[];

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
  /** The school's subdivision, FBS or FCS (register D30). Equal to its conference's level. */
  level: Level;
  conferenceId: ConferenceId;
  /**
   * The school's division within its conference (register D30): one of that
   * conference's `divisions` when it has any, otherwise `null`.
   */
  divisionId: DivisionId | null;
  /** The campus's US state as an ISO 3166-2 code, such as `US-OH` (register D26). */
  regionId: string;
}

/** One of a conference's sourced 2027 football divisions (register D30). Its name lives in each names pack. */
export interface Division {
  id: DivisionId;
}

export interface Conference {
  id: ConferenceId;
  level: Level;
  /** Register D30; must belong to `level` (see `conferenceGroupLevels`). */
  group: ConferenceGroup;
  /**
   * Whether the real conference plays a title game in 2027-28; sourced and dated
   * (register D24). `null` means not yet announced (register D31), never a guess;
   * `pnpm data:validate --release` fails on it. Independents are always `false`.
   */
  hasTitleGame: boolean | null;
  /** The conference's sourced 2027 football divisions, if any (register D30). Independents have none. */
  divisions: Division[];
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

/** `names` pack content: `names.json`. Every names pack names every school and division in the universe. */
export interface NamePack {
  schools: Record<SchoolId, NameEntry>;
  conferences: Record<ConferenceId, ConferenceName>;
  /** Division names, in the same `{ display, short }` shape as conference names. */
  divisions: Record<DivisionId, ConferenceName>;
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
