import { DEFAULT_FORTE, ForteState, SavedState } from '@/lib/build';
import { EchoPanelState } from '@/lib/echo';
import { toMainStatApiValue } from '@/lib/mainStatFilters';
import { isPercentStat } from '@/lib/constants/statMappings';
import { canonicalScanIdOrNull, canonicalSourceImageKeyOrNull } from '@/lib/ingestIdentity';

import { LB_API_BASE } from '@/lib/apiEndpoints';

const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 100;

export type LBStatCode =
  | 'H'
  | 'H%'
  | 'A'
  | 'A%'
  | 'D'
  | 'D%'
  | 'CR'
  | 'CD'
  | 'AD'
  | 'GD'
  | 'FD'
  | 'ED'
  | 'HD'
  | 'SD'
  | 'BA'
  | 'HA'
  | 'RS'
  | 'RL'
  | 'ER'
  | 'HB';

export type LBStatSortKey =
  | 'hp' | 'hp_pct'
  | 'atk' | 'atk_pct'
  | 'def' | 'def_pct'
  | 'crit_rate' | 'crit_dmg'
  | 'aero_dmg' | 'glacio_dmg' | 'fusion_dmg' | 'electro_dmg' | 'havoc_dmg' | 'spectro_dmg'
  | 'basic_attack_dmg' | 'heavy_attack_dmg' | 'resonance_skill_dmg' | 'resonance_liberation_dmg'
  | 'energy_regen' | 'healing_bonus';

export type LBSortKey = 'finalCV' | 'timestamp' | 'characterId' | 'sequence' | LBStatSortKey;
export type LBLeaderboardSortKey = Exclude<LBSortKey, 'characterId'> | 'damage';

export type LBSortDirection = 'asc' | 'desc';

export interface LBStatEntry {
  code: LBStatCode;
  sortKey: LBStatSortKey;
  label: string;
  echoSubstat?: boolean;
}

/** No percent flag here because isLBPercentStatSortKey derives it, only flat ATK, HP and DEF being non-percent */
export const LB_STAT_ENTRIES: readonly LBStatEntry[] = [
  { code: 'A', sortKey: 'atk', label: 'ATK', echoSubstat: true },
  { code: 'H', sortKey: 'hp', label: 'HP', echoSubstat: true },
  { code: 'D', sortKey: 'def', label: 'DEF', echoSubstat: true },
  { code: 'A%', sortKey: 'atk_pct', label: 'ATK%', echoSubstat: true },
  { code: 'H%', sortKey: 'hp_pct', label: 'HP%', echoSubstat: true },
  { code: 'D%', sortKey: 'def_pct', label: 'DEF%', echoSubstat: true },
  { code: 'ER', sortKey: 'energy_regen', label: 'Energy Regen', echoSubstat: true },
  { code: 'CR', sortKey: 'crit_rate', label: 'Crit Rate', echoSubstat: true },
  { code: 'CD', sortKey: 'crit_dmg', label: 'Crit DMG', echoSubstat: true },
  { code: 'AD', sortKey: 'aero_dmg', label: 'Aero DMG' },
  { code: 'GD', sortKey: 'glacio_dmg', label: 'Glacio DMG' },
  { code: 'FD', sortKey: 'fusion_dmg', label: 'Fusion DMG' },
  { code: 'ED', sortKey: 'electro_dmg', label: 'Electro DMG' },
  { code: 'HD', sortKey: 'havoc_dmg', label: 'Havoc DMG' },
  { code: 'SD', sortKey: 'spectro_dmg', label: 'Spectro DMG' },
  { code: 'BA', sortKey: 'basic_attack_dmg', label: 'Basic Attack DMG Bonus', echoSubstat: true },
  { code: 'HA', sortKey: 'heavy_attack_dmg', label: 'Heavy Attack DMG Bonus', echoSubstat: true },
  { code: 'RS', sortKey: 'resonance_skill_dmg', label: 'Resonance Skill DMG Bonus', echoSubstat: true },
  { code: 'RL', sortKey: 'resonance_liberation_dmg', label: 'Resonance Liberation DMG Bonus', echoSubstat: true },
  { code: 'HB', sortKey: 'healing_bonus', label: 'Healing Bonus' },
];

const LB_STAT_SORT_KEY_SET: ReadonlySet<LBStatSortKey> = new Set(
  LB_STAT_ENTRIES.map((entry) => entry.sortKey),
);
export const LB_ECHO_SUBSTAT_SORT_KEYS = LB_STAT_ENTRIES
  .filter((entry) => entry.echoSubstat)
  .map((entry) => entry.sortKey);

const LB_SORT_KEY_SET: ReadonlySet<LBSortKey> = new Set([
  'finalCV', 'timestamp', 'characterId', 'sequence',
  ...LB_STAT_ENTRIES.map((entry) => entry.sortKey),
]);

const LB_STAT_CODE_BY_SORT_KEY: Record<LBStatSortKey, LBStatCode> = Object.fromEntries(
  LB_STAT_ENTRIES.map((entry) => [entry.sortKey, entry.code]),
) as Record<LBStatSortKey, LBStatCode>;

const LB_LEADERBOARD_SORT_KEY_SET: ReadonlySet<LBLeaderboardSortKey> = new Set([
  'finalCV',
  'timestamp',
  ...LB_STAT_ENTRIES.map((entry) => entry.sortKey),
  'damage',
]);

export function getLBStatCode(sortKey: LBStatSortKey): LBStatCode {
  return LB_STAT_CODE_BY_SORT_KEY[sortKey];
}

function isLBStatSortKey(value: unknown): value is LBStatSortKey {
  return typeof value === 'string' && LB_STAT_SORT_KEY_SET.has(value as LBStatSortKey);
}

export function isLBEchoSubstatSortKey(value: unknown): value is LBStatSortKey {
  return typeof value === 'string' && LB_ECHO_SUBSTAT_SORT_KEYS.includes(value as LBStatSortKey);
}

export function getLBStatLabel(sortKey: LBStatSortKey): string {
  return LB_STAT_ENTRIES.find((entry) => entry.sortKey === sortKey)?.label ?? sortKey;
}

export function getLBStatSortKeyForLabel(label: string | null | undefined): LBStatSortKey | null {
  if (!label) return null;
  return LB_STAT_ENTRIES.find((entry) => entry.label === label)?.sortKey ?? null;
}

/** Stat keys resolve through LB_STAT_ENTRIES, the non-stat keys are named here */
export function getLBSortLabel(sortKey: LBSortKey): string {
  if (isLBStatSortKey(sortKey)) return getLBStatLabel(sortKey);
  switch (sortKey) {
    case 'finalCV': return 'Crit Value';
    case 'sequence': return 'Sequence';
    case 'timestamp': return 'Date';
    default: return sortKey;
  }
}

/** Only flat ATK, HP and DEF are non-percent, so isPercentStat decides off the label alone */
export function isLBPercentStatSortKey(sortKey: LBSortKey | LBLeaderboardSortKey | LBStatSortKey): boolean {
  if (!isLBStatSortKey(sortKey)) return false;
  return isPercentStat(getLBStatLabel(sortKey));
}

function parseLeaderboardDisplayStats(raw: unknown): LBStatSortKey[] {
  if (!Array.isArray(raw)) return [];
  const result: LBStatSortKey[] = [];
  for (const value of raw) {
    if (!isLBStatSortKey(value) || result.includes(value)) continue;
    result.push(value);
  }
  return result;
}

export function toLBApiSortKey(sort: string | undefined): string {
  if (!sort) return 'finalCV';
  return sort;
}

export function normalizeLBSortKey(
  value: string | null | undefined,
  fallback: LBSortKey = 'finalCV',
): LBSortKey {
  if (!value) return fallback;
  if (LB_SORT_KEY_SET.has(value as LBSortKey)) {
    return value as LBSortKey;
  }
  return fallback;
}

export function normalizeLBLeaderboardSortKey(
  value: string | null | undefined,
  fallback: LBLeaderboardSortKey = 'damage',
): LBLeaderboardSortKey {
  if (!value) return fallback;
  if (LB_LEADERBOARD_SORT_KEY_SET.has(value as LBLeaderboardSortKey)) {
    return value as LBLeaderboardSortKey;
  }
  return fallback;
}

function clampPageSize(value: number | undefined): number {
  if (!Number.isFinite(value)) return DEFAULT_PAGE_SIZE;
  const parsed = Math.trunc(Number(value));
  return Math.min(MAX_PAGE_SIZE, Math.max(1, parsed));
}

function appendStringParams(params: URLSearchParams, key: string, values: string[] | undefined): void {
  if (!values?.length) return;

  for (const value of values.map((entry) => entry.trim()).filter(Boolean)) {
    params.append(key, value);
  }
}

function serializeEchoSetFilters(filters: LBEchoSetFilter[] | undefined): string | null {
  if (!filters?.length) return null;
  return filters.map((entry) => `${entry.count}-${entry.setId}`).join('.');
}

function serializeEchoMainFilters(filters: LBEchoMainFilter[] | undefined): string | null {
  if (!filters?.length) return null;
  return filters.map((entry) => `${entry.cost}-${toMainStatApiValue(entry.statType)}`).join('.');
}

/**
 * Build filters shared by /build and /leaderboard
 *
 * - `seq=0,4,6` matches any build whose sequence is in the set
 * - `stats=<sortKey>:<op>:<value>.<sortKey>:<op>:<value>` carries the thresholds
 */
function appendBuildFilterParams(
  params: URLSearchParams,
  query: { sequences?: number[]; statFilters?: LBStatThreshold[] },
): void {
  const sequences = (query.sequences ?? []).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  if (sequences.length) params.set('seq', sequences.join(','));
  const statFilters = (query.statFilters ?? [])
    .filter((filter) => isLBStatSortKey(filter.stat) && Number.isFinite(filter.value) && (filter.op === 'gte' || filter.op === 'lte'))
    .map((filter) => `${filter.stat}:${filter.op}:${filter.value}`);
  if (statFilters.length) params.set('stats', statFilters.join('.'));
}

export interface LBEchoSetFilter {
  count: number;
  setId: number;
}

export interface LBEchoMainFilter {
  cost: number;
  statType: string;
}

export type LBStatFilterOp = 'gte' | 'lte';

/** One "stat at or above/below value" threshold, serialized into the compact `stats=` parameter */
export interface LBStatThreshold {
  stat: LBStatSortKey;
  op: LBStatFilterOp;
  value: number;
}

interface LBListBuildsQuery {
  page?: number;
  pageSize?: number;
  sort?: LBSortKey;
  direction?: LBSortDirection;
  characterIds?: string[];
  weaponIds?: string[];
  uid?: string;
  username?: string;
  regionPrefixes?: string[];
  echoSets?: LBEchoSetFilter[];
  echoMains?: LBEchoMainFilter[];
  sequences?: number[];
  statFilters?: LBStatThreshold[];
}

interface LBBuildOwner {
  username: string;
  uid: string;
}

interface LBBuildCharacter {
  id: string;
}

interface LBBuildWeapon {
  id: string;
  level: number;
  rank: number;
}

export interface LBBuildEchoSummary {
  sets: Record<string, number>;
  mainStats: Array<{ cost: number; statType: string }>;
}

export interface LBBuildRowEntry {
  id: string;
  owner: LBBuildOwner;
  character: LBBuildCharacter;
  weapon: LBBuildWeapon;
  sequence: number;
  stats: Record<LBStatCode, number>;
  echoSummary: LBBuildEchoSummary;
  cv: number;
  timestamp: string;
}

export interface LBBuildDetailEntry extends LBBuildRowEntry {
  buildState: SavedState;
}

/** No damage share on the wire because processMoves recomputes every percentage against the rotation total */
interface LBMoveHitEntry {
  key: string;
  name: string;
  damage: number;
  moveTypes: string[];
  /** Per-event base MV before sequence and forte multipliers, 0 when merged events differ */
  baseMV: number;
  /** Flat healing per represented event, zero on damage hits */
  flatHeal: number;
  /** Number of identical events folded into this row */
  count: number;
  /** Kit tab the hit comes from, carrying the real tab under a `mixed` row */
  skillTab: string;
}

/** One rotation entry folded into a row, in scored-rotation order by `index` */
export interface LBMoveCastEntry {
  index: number;
  key: string;
  shortName: string;
  skillTab: string;
  damage: number;
}

/** Structured terms of a score modifier row, so the name is never parsed */
export interface LBMoveModifierInfo {
  /** `energy-regen`, `set`, `echo` or `bonus` */
  kind: string;
  /** ER over target on an energy-regen modifier, 0 otherwise */
  factor: number;
  er: number;
  erTarget: number;
}

export interface LBMoveEntry {
  key: string;
  name: string;
  /** Rotation strip caption ("Iai", "Basic 1-3"), empty on modifiers */
  shortName: string;
  /**
   * Where the ability lives in the kit
   *
   * - A button: `normal-attack`, `skill`, `liberation`, `circuit`, `intro`, `outro`, `inherent`
   * - Buttonless: `tune-break`, `echo`, `status`, `set`, `weapon`
   * - `mixed` for a composite heal window
   */
  skillTab: string;
  damage: number;
  elemType: string;
  moveTypes: string[];
  modifier: boolean;
  /** Per-cast base MV before sequence and forte multipliers */
  baseMV: number;
  /** Total flat healing on the row, zero for damage moves */
  flatHeal: number;
  /** "ATK", "HP" or "DEF" for attacks, empty on modifiers */
  scaleStat: string;
  noCrit: boolean;
  bypassDmgBonus: boolean;
  hits: LBMoveHitEntry[];
  casts: LBMoveCastEntry[];
  modifierInfo?: LBMoveModifierInfo;
}

function parseStringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function parseStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

/** Every field is required by contract, so an older or partial row renders empty rather than throwing */
export function parseMovesPayload(payload: unknown): LBMoveEntry[] {
  const rawMoves = isRecord(payload) && Array.isArray(payload.moves) ? payload.moves : [];
  const moves: LBMoveEntry[] = [];
  for (const raw of rawMoves) {
    if (!isRecord(raw)) continue;
    const hits: LBMoveHitEntry[] = (Array.isArray(raw.hits) ? raw.hits : [])
      .filter(isRecord)
      .map((hit) => ({
        key: parseStringValue(hit.key),
        name: parseStringValue(hit.name),
        damage: toFiniteNumber(hit.damage),
        moveTypes: parseStringList(hit.moveTypes),
        baseMV: toFiniteNumber(hit.baseMV),
        flatHeal: toFiniteNumber(hit.flatHeal),
        count: toFiniteNumber(hit.count, 1),
        skillTab: parseStringValue(hit.skillTab),
      }));
    const casts: LBMoveCastEntry[] = (Array.isArray(raw.casts) ? raw.casts : [])
      .filter(isRecord)
      .map((cast) => ({
        index: toFiniteNumber(cast.index),
        key: parseStringValue(cast.key),
        shortName: parseStringValue(cast.shortName),
        skillTab: parseStringValue(cast.skillTab),
        damage: toFiniteNumber(cast.damage),
      }));
    const info = isRecord(raw.modifierInfo) ? raw.modifierInfo : null;
    moves.push({
      key: parseStringValue(raw.key),
      name: parseStringValue(raw.name),
      shortName: parseStringValue(raw.shortName),
      skillTab: parseStringValue(raw.skillTab),
      damage: toFiniteNumber(raw.damage),
      elemType: parseStringValue(raw.elemType),
      moveTypes: parseStringList(raw.moveTypes),
      modifier: raw.modifier === true,
      baseMV: toFiniteNumber(raw.baseMV),
      flatHeal: toFiniteNumber(raw.flatHeal),
      scaleStat: parseStringValue(raw.scaleStat),
      noCrit: raw.noCrit === true,
      bypassDmgBonus: raw.bypassDmgBonus === true,
      hits,
      casts,
      modifierInfo: info
        ? {
          kind: parseStringValue(info.kind),
          factor: toFiniteNumber(info.factor),
          er: toFiniteNumber(info.er),
          erTarget: toFiniteNumber(info.erTarget),
        }
        : undefined,
    });
  }
  return moves;
}

/** One substat's possible rolls, ascending, with the odds of each summing to 1 */
export interface LBSubstatLadder {
  /** Canonical stat key, `atk_pct` */
  stat: string;
  /** Stat name as `Stats.json` and echo panels spell it, `ATK%` */
  name: string;
  values: number[];
  odds: number[];
}

/** One stat a redrawn line can land on with at least one roll that beats the build's Score */
interface LBRerollStat {
  stat: string;
  /** Board Score at each roll of the stat's ladder */
  scores: number[];
  /** Projected rank at each roll, 0 where the roll does not gain */
  ranks: number[];
}

/** One line a shape redraws, as it reads now */
interface LBRerollLine {
  line: number; // 0-based substat position in the build state
  stat: string; // canonical stat key, empty for an unfilled slot
  value: number;
}

/**
 * One roll of an echo: some of its lines redrawn together, the rest locked
 *
 * - `stats` score the stat landing on the first redrawn line with the others landing nothing
 * - `improveChance` and `expectedGain` count what every redrawn line lands, every worse result declined
 */
export interface LBRerollShape {
  echo: number; // 0-based echo slot in the build state
  lines: LBRerollLine[];
  cost: number; // transducers one roll spends
  pool: number; // stats a redrawn slot can land on, each slot drawing a different one
  improveChance: number;
  expectedGain: number;
  stats: LBRerollStat[];
}

/** One substat line and what it is worth to the build as it stands */
export interface LBRerollLineValue {
  line: number; // 0-based substat position in the build state
  stat: string; // canonical stat key, empty for a stat no score reads
  value: number;
  worth: number; // Score lost when the line is removed
  useful: boolean;
}

export interface LBRerolls {
  score: number;
  currentRank: number;
  ladders: LBSubstatLadder[];
  shapes: LBRerollShape[]; // most gain per transducer first, an echo's best few
  echoes: { echo: number; lines: LBRerollLineValue[] }[];
}

/** A stat wanted on an echo at a roll or higher */
export interface LBRerollWant {
  stat: string;
  min: number;
}

/** One named result to reroll an echo to: lines locked throughout, and stats to land on the others */
export interface LBRerollProject {
  keep: number[]; // locked line positions
  wants: LBRerollWant[];
  transducers: number; // mean transducers until every wanted stat is held
  scoreMean: number; // mean board Score once they are
  energyRegen: number; // the build's Energy Regen % once done, counted at the lowest rolls
  rank: number; // projected rank of scoreMean
}

/** An echo one player owns, as a reroll of it starts */
interface LBRerollEcho {
  echoKey: string; // empty for the build's own echo
  echoId: string;
  phantom: boolean;
  lines: { name: string; value: number }[]; // substats by the name echo panels spell them with
  slot: number; // 0-based echo slot it takes in the build
}

/** One echo in one slot with the rerolls worth making on it, cheapest first */
export interface LBRerollCandidate extends LBRerollEcho {
  energyRegen: number; // the build's Energy Regen % with the echo in the slot as it is
  beat: number; // Score its projects must beat: the build's, or the slot's swap
  projects: LBRerollProject[];
}

/** The owned echo that beats the build most in one slot as it is, with no reroll */
export interface LBRerollSwap extends LBRerollEcho {
  score: number;
  rank: number;
}

/** What is worth rerolling for a build across the echoes in it and every other echo its player has stored */
export interface LBRerollProjects {
  score: number;
  currentRank: number;
  energyRegen: number; // the build's panel Energy Regen %
  swaps: LBRerollSwap[];
  candidates: LBRerollCandidate[]; // most added per transducer first
}

/** The roll to make while some wanted stats are already on the echo */
export interface LBRerollPlanStep {
  holding: string[];
  reroll: number; // lines redrawn
  cost: number; // transducers one roll spends
  chance: number; // chance one roll lands a result worth confirming
  confirm: string[][]; // results worth confirming, each the wanted stats it adds
  hold: string[][]; // per result in confirm, the wanted stats locked after it, fewer when one is let go
  transducers: number; // mean transducers from here until every wanted stat is held
}

/**
 * One lock set of an echo priced, with the stats wanted on its open lines when any are named
 *
 * - `score` is the build with the echo in its slot as it is, below the build's own for a weaker bag echo
 * - `shape.stats` lists every stat the open lines can land that moves the Score, gaining or not
 * - `keeps` are kept lines whose stat is not useful, each with the best stat that could take its place
 * - `wanted` is null when no stat is wanted
 */
export interface LBRerollTarget {
  score: number;
  currentRank: number;
  lines: LBRerollLineValue[];
  shape: LBRerollShape;
  keeps: (LBRerollStat & { line: number })[];
  wanted: {
    scoreMin: number; // wanted stats at their lowest rolls, the other open lines landing nothing
    scoreMax: number;
    rankMin: number; // 0 where the Score does not beat the build's
    rankMax: number;
    chance: number; // one roll lands every wanted stat at its roll or higher
    atLeast: number; // one roll scores scoreMin or more, whatever lands
    transducers: number;
    plan: LBRerollPlanStep[];
    within: number[]; // chance of holding every wanted stat within n transducers, indexed by n
  } | null;
}

export interface LBListBuildsResponseRaw {
  builds?: unknown[];
  total?: number;
  bestTotal?: number;
  allTotal?: number;
  page?: number;
  pageSize?: number;
}

export interface LBListBuildsResponse {
  builds: LBBuildRowEntry[];
  total: number;
  page: number;
  pageSize: number;
  bestTotal?: number; // profile only, both view sizes under the same filters
  allTotal?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCanonicalSavedState(value: unknown): value is SavedState {
  if (!isRecord(value)) return false;
  if (!('characterId' in value)) return false;
  if (!('weaponId' in value)) return false;
  if (!Array.isArray(value.echoPanels)) return false;
  if (!isRecord(value.watermark)) return false;
  return true;
}

export function toFiniteNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseMaybeJSON(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function parseStatsRecord(raw: Record<string, unknown>): Record<LBStatCode, number> {
  return {
    H: toFiniteNumber(raw.statHP),
    'H%': toFiniteNumber(raw.statHPPct),
    A: toFiniteNumber(raw.statATK),
    'A%': toFiniteNumber(raw.statATKPct),
    D: toFiniteNumber(raw.statDEF),
    'D%': toFiniteNumber(raw.statDEFPct),
    CR: toFiniteNumber(raw.statCritRate),
    CD: toFiniteNumber(raw.statCritDmg),
    AD: toFiniteNumber(raw.statAeroDmg),
    GD: toFiniteNumber(raw.statGlacioDmg),
    FD: toFiniteNumber(raw.statFusionDmg),
    ED: toFiniteNumber(raw.statElectroDmg),
    HD: toFiniteNumber(raw.statHavocDmg),
    SD: toFiniteNumber(raw.statSpectroDmg),
    BA: toFiniteNumber(raw.statBasicAttackDmg),
    HA: toFiniteNumber(raw.statHeavyAttackDmg),
    RS: toFiniteNumber(raw.statResonanceSkillDmg),
    RL: toFiniteNumber(raw.statResonanceLiberationDmg),
    ER: toFiniteNumber(raw.statEnergyRegen),
    HB: toFiniteNumber(raw.statHealingBonus),
  };
}

function parseBuildRowEntry(raw: unknown): LBBuildRowEntry {
  if (!isRecord(raw)) {
    throw new Error('LB row payload is malformed.');
  }

  const owner = isRecord(raw.owner) ? raw.owner : {};
  const character = isRecord(raw.character) ? raw.character : {};
  const weapon = isRecord(raw.weapon) ? raw.weapon : {};
  const echoSummary = isRecord(raw.echoSummary) ? raw.echoSummary : {};

  if (!('id' in raw) || !('owner' in raw) || !('character' in raw) || !('weapon' in raw) || !('echoSummary' in raw)) {
    throw new Error('LB row payload missing compact fields. Expected compact /build contract.');
  }

  return {
    id: typeof raw.id === 'string' ? raw.id : '',
    owner: {
      username: typeof owner.username === 'string' ? owner.username : '',
      uid: typeof owner.uid === 'string' ? owner.uid : '',
    },
    character: {
      id: typeof character.id === 'string' ? character.id : '',
    },
    weapon: {
      id: typeof weapon.id === 'string' ? weapon.id : '',
      level: toFiniteNumber(weapon.level, 1),
      rank: toFiniteNumber(weapon.rank, 1),
    },
    sequence: toFiniteNumber(raw.sequence, 0),
    stats: parseStatsRecord(raw),
    echoSummary: {
      sets: (isRecord(echoSummary.sets) ? echoSummary.sets : {}) as Record<string, number>,
      mainStats: Array.isArray(echoSummary.mainStats)
        ? echoSummary.mainStats
          .filter(isRecord)
          .map((entry) => ({
            cost: toFiniteNumber(entry.cost, 0),
            statType: typeof entry.statType === 'string' ? entry.statType : '',
          }))
        : [],
    },
    cv: toFiniteNumber(raw.cv),
    timestamp: typeof raw.timestamp === 'string' ? raw.timestamp : '',
  };
}

function parseBuildDetailEntry(raw: unknown): LBBuildDetailEntry {
  if (!isRecord(raw)) {
    throw new Error('LB detail payload is malformed.');
  }

  const row = parseBuildRowEntry(raw);
  const buildState = parseMaybeJSON(raw.buildState);

  if (!isCanonicalSavedState(buildState)) {
    throw new Error('LB buildState is not in canonical SavedState format.');
  }

  const forte = Array.isArray(buildState.forte)
    ? buildState.forte
    : (DEFAULT_FORTE.map((entry) => [...entry]) as SavedState['forte']);

  return {
    ...row,
    buildState: { ...buildState, forte },
  };
}

function parseNumberList(value: unknown): number[] {
  return Array.isArray(value) ? value.map((entry) => toFiniteNumber(entry)) : [];
}

function parseRerollStats(stats: unknown): LBRerollStat[] {
  return (Array.isArray(stats) ? stats : []).filter(isRecord).map((stat) => ({
    stat: parseStringValue(stat.stat),
    scores: parseNumberList(stat.scores),
    ranks: parseNumberList(stat.ranks),
  }));
}

function parseRerollShape(shape: Record<string, unknown>): LBRerollShape {
  return {
    echo: toFiniteNumber(shape.echo),
    lines: (Array.isArray(shape.lines) ? shape.lines : []).filter(isRecord).map((line): LBRerollLine => ({
      line: toFiniteNumber(line.line),
      stat: parseStringValue(line.stat),
      value: toFiniteNumber(line.value),
    })),
    cost: toFiniteNumber(shape.cost),
    pool: toFiniteNumber(shape.pool),
    improveChance: toFiniteNumber(shape.improveChance),
    expectedGain: toFiniteNumber(shape.expectedGain),
    stats: parseRerollStats(shape.stats),
  };
}

function parseRerollLineValues(lines: unknown): LBRerollLineValue[] {
  return (Array.isArray(lines) ? lines : []).filter(isRecord).map((line) => ({
    line: toFiniteNumber(line.line),
    stat: parseStringValue(line.stat),
    value: toFiniteNumber(line.value),
    worth: toFiniteNumber(line.worth),
    useful: line.useful === true,
  }));
}

/** Null for a payload without shapes, such as one cached from the single-line model, so the panel says there is nothing to show */
function parseRerollsPayload(payload: unknown): LBRerolls | null {
  if (!isRecord(payload) || !Array.isArray(payload.shapes)) return null;
  const ladders: LBSubstatLadder[] = (Array.isArray(payload.ladders) ? payload.ladders : [])
    .filter(isRecord)
    .map((ladder) => ({
      stat: parseStringValue(ladder.stat),
      name: parseStringValue(ladder.name),
      values: parseNumberList(ladder.values),
      odds: parseNumberList(ladder.odds),
    }));
  const shapes = payload.shapes.filter(isRecord).map(parseRerollShape);
  const score = toFiniteNumber(payload.score);
  if (score <= 0) return null;
  return {
    score,
    currentRank: toFiniteNumber(payload.currentRank),
    ladders,
    shapes: shapes.filter((shape) => shape.lines.length > 0),
    echoes: (Array.isArray(payload.echoes) ? payload.echoes : []).filter(isRecord).map((echo) => ({
      echo: toFiniteNumber(echo.echo),
      lines: parseRerollLineValues(echo.lines),
    })),
  };
}

function parseRerollEcho(raw: Record<string, unknown>): LBRerollEcho {
  const echo = isRecord(raw.echo) ? raw.echo : {};
  return {
    echoKey: parseStringValue(raw.echoKey),
    echoId: parseStringValue(echo.id),
    phantom: echo.phantom === true,
    lines: (Array.isArray(echo.subStats) ? echo.subStats : []).filter(isRecord).map((line) => ({
      name: parseStringValue(line.type),
      value: toFiniteNumber(line.value),
    })),
    slot: toFiniteNumber(raw.slot),
  };
}

function parseRerollProjectsPayload(payload: unknown): LBRerollProjects | null {
  if (!isRecord(payload)) return null;
  const score = toFiniteNumber(payload.score);
  if (score <= 0) return null;
  return {
    score,
    currentRank: toFiniteNumber(payload.currentRank),
    energyRegen: toFiniteNumber(payload.energyRegen),
    swaps: (Array.isArray(payload.swaps) ? payload.swaps : []).filter(isRecord).map((swap) => ({
      ...parseRerollEcho(swap),
      score: toFiniteNumber(swap.score),
      rank: toFiniteNumber(swap.rank),
    })),
    candidates: (Array.isArray(payload.candidates) ? payload.candidates : []).filter(isRecord).map((candidate) => ({
      ...parseRerollEcho(candidate),
      energyRegen: toFiniteNumber(candidate.energyRegen),
      beat: toFiniteNumber(candidate.beat, score),
      projects: (Array.isArray(candidate.projects) ? candidate.projects : []).filter(isRecord).map((project): LBRerollProject => ({
        keep: parseNumberList(project.keep),
        wants: (Array.isArray(project.wants) ? project.wants : []).filter(isRecord).map((want) => ({
          stat: parseStringValue(want.stat),
          min: toFiniteNumber(want.min),
        })),
        transducers: toFiniteNumber(project.transducers),
        scoreMean: toFiniteNumber(project.scoreMean),
        energyRegen: toFiniteNumber(project.energyRegen),
        rank: toFiniteNumber(project.rank),
      })),
    })),
  };
}

function parseRerollTargetPayload(payload: unknown): LBRerollTarget | null {
  if (!isRecord(payload) || !isRecord(payload.shape)) return null;
  const score = toFiniteNumber(payload.score);
  if (score <= 0) return null;
  const wanted = isRecord(payload.wanted) ? payload.wanted : null;
  return {
    score,
    currentRank: toFiniteNumber(payload.currentRank),
    lines: parseRerollLineValues(payload.lines),
    shape: parseRerollShape(payload.shape),
    keeps: (Array.isArray(payload.keeps) ? payload.keeps : []).filter(isRecord).map((kept) => ({
      line: toFiniteNumber(kept.line),
      ...parseRerollStats([kept])[0],
    })),
    wanted: wanted && {
      scoreMin: toFiniteNumber(wanted.scoreMin),
      scoreMax: toFiniteNumber(wanted.scoreMax),
      rankMin: toFiniteNumber(wanted.rankMin),
      rankMax: toFiniteNumber(wanted.rankMax),
      chance: toFiniteNumber(wanted.chance),
      atLeast: toFiniteNumber(wanted.atLeast),
      transducers: toFiniteNumber(wanted.transducers),
      plan: (Array.isArray(wanted.plan) ? wanted.plan : []).filter(isRecord).map((step): LBRerollPlanStep => ({
        holding: Array.isArray(step.holding) ? step.holding.map(parseStringValue) : [],
        reroll: toFiniteNumber(step.reroll),
        cost: toFiniteNumber(step.cost),
        chance: toFiniteNumber(step.chance),
        confirm: (Array.isArray(step.confirm) ? step.confirm : []).map((stats) => (Array.isArray(stats) ? stats.map(parseStringValue) : [])),
        hold: (Array.isArray(step.hold) ? step.hold : []).map((stats) => (Array.isArray(stats) ? stats.map(parseStringValue) : [])),
        transducers: toFiniteNumber(step.transducers),
      })),
      within: parseNumberList(wanted.within),
    },
  };
}

/**
 * Every LB fetch in this module goes through here, so the base URL and error messages stay uniform
 *
 * - A non-OK response throws `${label} (${status})`
 * - A status in `allow` is returned instead, for a caller that treats 404 as an empty result
 */
async function lbFetch(
  path: string,
  { label, allow, ...init }: RequestInit & { label: string; allow?: readonly number[] },
): Promise<Response> {
  const response = await fetch(`${LB_API_BASE}${path}`, init);
  if (!response.ok && !allow?.includes(response.status)) {
    throw new Error(`${label} (${response.status})`);
  }
  return response;
}

/** The common GET to JSON case, with callers narrowing the `unknown` payload through the parse helpers below */
async function lbGetJSON<T = unknown>(
  path: string,
  label: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await lbFetch(path, { method: 'GET', signal, label });
  return response.json() as Promise<T>;
}

function buildBuildListSearchParams(query: LBListBuildsQuery, includeOwnerFilters: boolean): URLSearchParams {
  const params = new URLSearchParams();
  const pageSize = clampPageSize(query.pageSize);
  params.set('page', String(query.page ?? 1));
  params.set('pageSize', String(pageSize));
  params.set('sort', toLBApiSortKey(query.sort ?? 'finalCV'));
  params.set('direction', query.direction ?? 'desc');

  appendStringParams(params, 'characterId', query.characterIds);
  appendStringParams(params, 'weaponId', query.weaponIds);
  if (includeOwnerFilters) {
    if (query.uid) {
      params.set('uid', query.uid);
    }
    if (query.username) {
      params.set('username', query.username);
    }
  }
  appendStringParams(params, 'region', query.regionPrefixes);
  const echoSets = serializeEchoSetFilters(query.echoSets);
  if (echoSets) {
    params.set('echoSets', echoSets);
  }
  const echoMains = serializeEchoMainFilters(query.echoMains);
  if (echoMains) {
    params.set('echoMains', echoMains);
  }
  appendBuildFilterParams(params, query);

  return params;
}

export function parseBuildListResponsePayload(
  payload: LBListBuildsResponseRaw,
  fallbackPage: number,
  fallbackPageSize: number,
): LBListBuildsResponse {
  const rawBuilds = Array.isArray(payload.builds) ? payload.builds : [];
  const builds: LBBuildRowEntry[] = [];

  for (const raw of rawBuilds) {
    try {
      builds.push(parseBuildRowEntry(raw));
    } catch (error) {
      console.warn('[LB] dropped malformed build row', {
        buildId: isRecord(raw) ? raw.id : undefined,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    builds,
    total: toFiniteNumber(payload.total, 0),
    page: toFiniteNumber(payload.page, fallbackPage),
    pageSize: toFiniteNumber(payload.pageSize, fallbackPageSize),
    ...(payload.bestTotal !== undefined ? { bestTotal: toFiniteNumber(payload.bestTotal, 0) } : {}),
    ...(payload.allTotal !== undefined ? { allTotal: toFiniteNumber(payload.allTotal, 0) } : {}),
  };
}

export async function listBuilds(
  query: LBListBuildsQuery = {},
  signal?: AbortSignal,
): Promise<LBListBuildsResponse> {
  const params = buildBuildListSearchParams(query, true);
  const pageSize = clampPageSize(query.pageSize);

  const payload = await lbGetJSON<LBListBuildsResponseRaw>(
    `/build?${params.toString()}`,
    'Failed to fetch builds',
    signal,
  );
  return parseBuildListResponsePayload(payload, query.page ?? 1, pageSize);
}

/**
 * Pages a profile's builds
 * - `bestOnly` lists one build per character, the one its rankings tile shows
 */
export async function listProfileBuilds(
  uid: string,
  query: Omit<LBListBuildsQuery, 'uid' | 'username'> & { bestOnly?: boolean } = {},
  signal?: AbortSignal,
): Promise<LBListBuildsResponse> {
  const trimmedUid = uid.trim();
  if (!trimmedUid) {
    throw new Error('Profile uid is required.');
  }

  const params = buildBuildListSearchParams(query, false);
  if (query.bestOnly) params.set('dedup', '1');
  const pageSize = clampPageSize(query.pageSize);
  const payload = await lbGetJSON<LBListBuildsResponseRaw>(
    `/profile/${encodeURIComponent(trimmedUid)}/builds?${params.toString()}`,
    'Failed to fetch profile builds',
    signal,
  );
  return parseBuildListResponsePayload(payload, query.page ?? 1, pageSize);
}

/**
 * Sort keys for GET /profile/{uid}/echoes, matching the backend echoSortClause whitelist one for one
 *
 * A substat key in snake_case, crit_dmg say, sorts by that sub_* column
 */
export type LBEchoSortKey = LBStatSortKey
  | 'cv'
  | 'rv'
  | 'cost'
  | 'mainStatValue'
  | 'timestamp';

export interface LBEcho {
  echoKey: string;
  echoId: string;
  cost: number;
  activeSetId: string;
  mainStatType: string;
  mainStatValue: number;
  substats: Record<string, number>;
  cv: number;
  rv: number;
  usageCount: number;
  versionCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  panel: EchoPanelState | null;
}

export interface LBEchoListResponse {
  uid: string;
  echoes: LBEcho[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LBEchoListQuery {
  page?: number;
  pageSize?: number;
  sort?: LBEchoSortKey;
  direction?: LBSortDirection;
  costs?: number[];
  setIds?: string[];
  mainStatTypes?: string[];
  rerolled?: boolean;
}

function parseEchoPanel(raw: unknown): EchoPanelState | null {
  if (!isRecord(raw)) return null;
  const stats = isRecord(raw.stats) ? raw.stats : null;
  const mainStat = stats && isRecord(stats.mainStat) ? stats.mainStat : null;
  const subStatsRaw = stats && Array.isArray(stats.subStats) ? stats.subStats : [];
  return {
    id: typeof raw.id === 'string' ? raw.id : null,
    level: toFiniteNumber(raw.level, 0),
    phantom: raw.phantom === true,
    resolvedSetId: typeof raw.resolvedSetId === 'number' ? raw.resolvedSetId : null,
    stats: {
      mainStat: {
        type: mainStat && typeof mainStat.type === 'string' ? mainStat.type : null,
        value: mainStat && Number.isFinite(Number(mainStat.value)) ? Number(mainStat.value) : null,
      },
      subStats: subStatsRaw.map((sub) => ({
        type: isRecord(sub) && typeof sub.type === 'string' ? sub.type : null,
        value: isRecord(sub) && Number.isFinite(Number(sub.value)) ? Number(sub.value) : null,
      })),
    },
  };
}

function parseEchoEntry(raw: unknown): LBEcho {
  if (!isRecord(raw)) throw new Error('echo row is not an object');
  const echoId = typeof raw.echoId === 'string' ? raw.echoId : '';
  if (!echoId) throw new Error('echo row missing echoId');

  const substats: Record<string, number> = {};
  if (isRecord(raw.substats)) {
    for (const [key, value] of Object.entries(raw.substats)) {
      const num = Number(value);
      if (Number.isFinite(num) && num !== 0) substats[key] = num;
    }
  }

  return {
    echoKey: typeof raw.echoKey === 'string' ? raw.echoKey : '',
    echoId,
    cost: toFiniteNumber(raw.cost, 0),
    activeSetId: typeof raw.activeSetId === 'string' ? raw.activeSetId : '',
    mainStatType: typeof raw.mainStatType === 'string' ? raw.mainStatType : '',
    mainStatValue: toFiniteNumber(raw.mainStatValue, 0),
    substats,
    cv: toFiniteNumber(raw.cv, 0),
    rv: toFiniteNumber(raw.rv, 0),
    usageCount: toFiniteNumber(raw.usageCount, 0),
    versionCount: toFiniteNumber(raw.versions, 1),
    firstSeenAt: typeof raw.firstSeenAt === 'string' ? raw.firstSeenAt : '',
    lastSeenAt: typeof raw.lastSeenAt === 'string' ? raw.lastSeenAt : '',
    panel: parseEchoPanel(raw.panelData),
  };
}

export async function listProfileEchoes(
  uid: string,
  query: LBEchoListQuery = {},
  signal?: AbortSignal,
): Promise<LBEchoListResponse> {
  const trimmedUid = uid.trim();
  if (!trimmedUid) {
    throw new Error('Profile uid is required.');
  }

  const pageSize = clampPageSize(query.pageSize);
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 1));
  params.set('pageSize', String(pageSize));
  params.set('sort', query.sort ?? 'cv');
  params.set('direction', query.direction ?? 'desc');
  for (const cost of query.costs ?? []) params.append('cost', String(cost));
  for (const setId of query.setIds ?? []) if (setId) params.append('setId', setId);
  for (const main of query.mainStatTypes ?? []) if (main) params.append('mainStatType', main);
  if (query.rerolled) params.set('rerolled', 'true');

  const payload = await lbGetJSON(
    `/profile/${encodeURIComponent(trimmedUid)}/echoes?${params.toString()}`,
    'Failed to fetch profile echoes',
    signal,
  );
  const rawEchoes = isRecord(payload) && Array.isArray(payload.echoes) ? payload.echoes : [];
  const echoes: LBEcho[] = [];
  for (const raw of rawEchoes) {
    try {
      echoes.push(parseEchoEntry(raw));
    } catch (error) {
      console.warn('[LB] dropped malformed echo row', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    uid: trimmedUid,
    echoes,
    total: isRecord(payload) ? toFiniteNumber(payload.total, echoes.length) : echoes.length,
    page: isRecord(payload) ? toFiniteNumber(payload.page, query.page ?? 1) : (query.page ?? 1),
    pageSize: isRecord(payload) ? toFiniteNumber(payload.pageSize, pageSize) : pageSize,
  };
}

/** Every uploaded version of one rerolled echo, oldest first */
export async function getEchoVersions(
  uid: string,
  echoKey: string,
  signal?: AbortSignal,
): Promise<LBEcho[]> {
  const payload = await lbGetJSON(
    `/profile/${encodeURIComponent(uid.trim())}/echoes/${encodeURIComponent(echoKey)}/versions`,
    'Failed to fetch echo versions',
    signal,
  );
  const rawVersions = isRecord(payload) && Array.isArray(payload.versions) ? payload.versions : [];
  // A dropped version would merge two rerolls into one, so a malformed row fails the whole chain
  return rawVersions.map(parseEchoEntry);
}

/** One build that equips a given echo, for the profile echo "used by" strip */
export interface LBEchoUsage {
  buildId: string;
  slotIndex: number;
  characterId: string;
  weaponId: string;
  cv: number;
  sequence: number;
  /** Echo main stats across the whole build, so CV grades on the right scale */
  mainStats: Array<{ cost: number; statType: string }>;
}

function parseEchoUsage(raw: unknown): LBEchoUsage | null {
  if (!isRecord(raw)) return null;
  const buildId = typeof raw.buildId === 'string' ? raw.buildId : '';
  if (!buildId) return null;
  return {
    buildId,
    slotIndex: toFiniteNumber(raw.slotIndex, 0),
    characterId: typeof raw.characterId === 'string' ? raw.characterId : '',
    weaponId: typeof raw.weaponId === 'string' ? raw.weaponId : '',
    cv: toFiniteNumber(raw.cv, 0),
    sequence: toFiniteNumber(raw.sequence, 0),
    mainStats: Array.isArray(raw.mainStats)
      ? raw.mainStats
        .filter(isRecord)
        .map((entry) => ({
          cost: toFiniteNumber(entry.cost, 0),
          statType: typeof entry.statType === 'string' ? entry.statType : '',
        }))
      : [],
  };
}

/** Which builds use one echo, by echo_key, ordered highest CV first by the API */
export async function getEchoUsages(
  uid: string,
  echoKey: string,
  signal?: AbortSignal,
): Promise<LBEchoUsage[]> {
  const trimmedUid = uid.trim();
  if (!trimmedUid || !echoKey) return [];

  const payload = await lbGetJSON(
    `/profile/${encodeURIComponent(trimmedUid)}/echoes/${encodeURIComponent(echoKey)}/usages`,
    'Failed to fetch echo usages',
    signal,
  );
  const rawUsages = isRecord(payload) && Array.isArray(payload.usages) ? payload.usages : [];
  const usages: LBEchoUsage[] = [];
  for (const raw of rawUsages) {
    const parsed = parseEchoUsage(raw);
    if (parsed) usages.push(parsed);
  }
  return usages;
}

interface LBWeaponTop {
  weaponId: string;
  /** Rank-1 build on this board, which deep-links the record and keys its move breakdown */
  buildId: string;
  damage: number;
  owner: { username: string; uid: string };
  /** RFC3339 start of the current rank-1 hold on this weapon and track board */
  reignSince: string;
}

export interface LBTeamMemberConfig {
  charId: string;
  weaponId?: string;
  refinement?: number;
  setId?: string;
  echoId?: string;
  sequence?: number;
}

export interface LBTrack {
  key: string;
  label: string;
  note?: string;
  /** Score is the tracked value × min(1, ER/target), and absent means the board has no ER requirement */
  erTarget?: number;
}

/** One support's resolved buffs on a board, kit through sequence tiers, as label to value */
interface LBTeamSupportBuff {
  charId: string;
  seq: number;
  /** Percent unless the label is flat ATK, HP or DEF */
  buffs: Record<string, number>;
}

/** What the team contributes to the on-field carry, per support and merged, both empty on a solo board */
export interface LBTeamBuffs {
  total: Record<string, number>;
  bySupport: LBTeamSupportBuff[];
}

export function isHealTrackKey(trackKey: string | null | undefined): boolean {
  return typeof trackKey === 'string' && trackKey.startsWith('heal_');
}

/** Server-resolved English fields so SSR ships real names instead of `Character {id}` while GameDataContext loads */
export interface LBCharacterDisplay {
  /** Character these fields describe, so a consumer can check before applying them */
  id: string;
  name: string;
  element: string;
  head: string | null;
}

/**
 * Name and icon maps for every id a board can reference, serialized into the page for the first paint
 *
 * - English-only fallback: every consumer prefers the localized GameDataContext object
 * - Complete, not scoped to the response, since switching track or paging swaps in ids it never mentioned
 */
export interface LBBoardDisplay {
  characters: Record<string, LBCharacterDisplay>;
  weapons: Record<string, { name: string; iconUrl: string | null }>;
  echoes: Record<string, { name: string; iconUrl: string | null }>;
  sets: Record<string, { name: string; iconUrl: string | null; pieceCount: number }>;
}

export interface LBCharacterOverview {
  id: string;
  trackKey: string;
  trackLabel: string;
  totalEntries: number;
  /** Every configured board weapon, including one that has no rank-1 row yet */
  weapons: LBWeaponTop[];
  weaponIds: string[];
  teamCharacterIds: string[];
  teamMembers: LBTeamMemberConfig[];
  display?: LBCharacterDisplay;
}

export interface LBLeaderboardEntry {
  id: string;
  cv: number;
  cvPenalty: number;
  finalCV: number;
  timestamp: string;
  damage: number;
  globalRank: number;
  /** RFC3339 start of the current rank-1 hold, set only on the board's #1 row */
  reignSince?: string;
  stats: Record<LBStatCode, number>;
  owner: { username: string; uid: string };
  character: { id: string; level: number; roverElement?: string };
  weapon: { id: string; level: number; rank: number };
  sequence: number;
  echoSummary: LBBuildEchoSummary;
}

export interface LBLeaderboardQuery {
  page?: number;
  pageSize?: number;
  sort?: string;
  direction?: LBSortDirection;
  weaponId?: string;
  uid?: string;
  username?: string;
  regionPrefixes?: string[];
  echoSets?: LBEchoSetFilter[];
  echoMains?: LBEchoMainFilter[];
  sequences?: number[];
  statFilters?: LBStatThreshold[];
  track?: string;
  buildId?: string;
  scoring?: 'adjusted' | 'raw';
}

export interface LBLeaderboardResponse {
  builds: LBLeaderboardEntry[];
  ghostBuild: LBLeaderboardEntry | null;
  total: number;
  page: number;
  pageSize: number;
  weaponIds: string[];
  tracks: LBTrack[];
  teamCharacterIds: string[];
  teamMembers: LBTeamMemberConfig[];
  teamBuffs: LBTeamBuffs;
  activeWeaponId: string;
  activeTrack: string;
  /** Score is the tracked value × min(1, ER/target) */
  erTarget: number;
  /** Stat sort keys such as ['hp','aero_dmg','basic_attack_dmg'], empty when the board has no reference */
  displayStats: LBStatSortKey[];
}

interface LBSubmitBuildResult {
  id: string;
  requestId?: string;
  action: string;
  damageComputed: boolean;
  /** UID the server will show for this build, "" when the account is hidden or the watermark was unreadable */
  ownerUid: string;
  warnings: string[];
}

function parseLeaderboardEntry(raw: unknown): LBLeaderboardEntry {
  if (!isRecord(raw)) {
    throw new Error('LB leaderboard row payload is malformed.');
  }
  const row = parseBuildRowEntry(raw);
  const character = isRecord(raw.character) ? raw.character : {};

  return {
    id: row.id,
    cv: row.cv,
    cvPenalty: toFiniteNumber(raw.cvPenalty),
    finalCV: toFiniteNumber(raw.finalCV, row.cv),
    timestamp: row.timestamp,
    damage: toFiniteNumber(raw.damage),
    globalRank: toFiniteNumber(raw.globalRank, 0),
    reignSince: typeof raw.reignSince === 'string' ? raw.reignSince : undefined,
    stats: parseStatsRecord(raw),
    owner: row.owner,
    character: {
      id: row.character.id,
      level: toFiniteNumber(character.level, 1),
      roverElement: typeof character.roverElement === 'string' ? character.roverElement : undefined,
    },
    weapon: row.weapon,
    sequence: row.sequence,
    echoSummary: row.echoSummary,
  };
}

function parseTracks(raw: unknown): LBTrack[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .filter(isRecord)
    .map((track) => ({
      key: typeof track.key === 'string' ? track.key : '',
      label: typeof track.label === 'string' ? track.label : '',
      note: typeof track.note === 'string' ? track.note : undefined,
      erTarget: toFiniteNumber(track.erTarget, 0) > 0 ? toFiniteNumber(track.erTarget, 0) : undefined,
    }))
    .filter((track) => track.key.length > 0);
}

function parseTeamCharSpec(spec: string): { charId: string; sequence?: number } {
  const [charId, seqRaw] = spec.split(':', 2);
  const seq = seqRaw === undefined ? NaN : Number(seqRaw);
  return {
    charId,
    sequence: Number.isFinite(seq) ? Math.max(0, Math.min(6, Math.trunc(seq))) : undefined,
  };
}

function parseTeamCharacterSpecs(raw: unknown): LBTeamMemberConfig[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === 'string')
    .map((spec) => parseTeamCharSpec(spec))
    .filter((member) => member.charId.length > 0);
}

function parseTeamMembers(raw: unknown): LBTeamMemberConfig[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .filter(isRecord)
    .map((member) => ({
      charId: typeof member.charId === 'string' ? member.charId : '',
      weaponId: typeof member.weaponId === 'string' ? member.weaponId : undefined,
      refinement: typeof member.refinement === 'number' && Number.isFinite(member.refinement) ? member.refinement : undefined,
      setId: typeof member.setId === 'string' ? member.setId : undefined,
      echoId: typeof member.echoId === 'string' ? member.echoId : undefined,
      sequence: typeof member.sequence === 'number' && Number.isFinite(member.sequence) ? member.sequence : undefined,
    }))
    .filter((member) => member.charId.length > 0);
}

function resolveTeamConfiguration(
  teamMembersRaw: unknown,
  teamCharacterIdsRaw: unknown,
): { teamCharacterIds: string[]; teamMembers: LBTeamMemberConfig[] } {
  const richMembers = parseTeamMembers(teamMembersRaw);
  const fallbackMembers = parseTeamCharacterSpecs(teamCharacterIdsRaw);
  const teamMembers = richMembers.length > 0 ? richMembers : fallbackMembers;
  return {
    teamCharacterIds: teamMembers.map((member) => member.charId),
    teamMembers,
  };
}

function parseBuffMap(raw: unknown): Record<string, number> {
  if (!isRecord(raw)) return {};
  const out: Record<string, number> = {};
  for (const [label, value] of Object.entries(raw)) {
    if (typeof value === 'number' && Number.isFinite(value) && value !== 0) {
      out[label] = value;
    }
  }
  return out;
}

function parseTeamBuffs(raw: unknown): LBTeamBuffs {
  if (!isRecord(raw)) return { total: {}, bySupport: [] };
  const bySupport = Array.isArray(raw.bySupport)
    ? raw.bySupport
        .filter(isRecord)
        .map((s) => ({
          charId: typeof s.charId === 'string' ? s.charId : '',
          seq: typeof s.seq === 'number' && Number.isFinite(s.seq) ? s.seq : 0,
          buffs: parseBuffMap(s.buffs),
        }))
        .filter((s) => s.charId.length > 0)
    : [];
  return { total: parseBuffMap(raw.total), bySupport };
}

export function parseLeaderboardOverviewPayload(payload: unknown): LBCharacterOverview[] {
  const rawChars = isRecord(payload) && Array.isArray(payload.characters) ? payload.characters : [];
  const result: LBCharacterOverview[] = [];

  for (const raw of rawChars) {
    if (!isRecord(raw)) continue;
    const rawWeapons = Array.isArray(raw.weapons) ? raw.weapons : [];
    const team = resolveTeamConfiguration(raw.teamMembers, raw.teamCharacterIds);
    const weapons: LBWeaponTop[] = rawWeapons
      .filter(isRecord)
      .map((w) => {
        const owner = isRecord(w.owner) ? w.owner : {};
        return {
          weaponId: typeof w.weaponId === 'string' ? w.weaponId : '',
          buildId: typeof w.buildId === 'string' ? w.buildId : '',
          damage: toFiniteNumber(w.damage),
          owner: {
            username: typeof owner.username === 'string' ? owner.username : '',
            uid: typeof owner.uid === 'string' ? owner.uid : '',
          },
          reignSince: typeof w.reignSince === 'string' ? w.reignSince : '',
        };
      })
      .filter((weapon) => weapon.weaponId.length > 0);
    const configuredWeaponIds = Array.isArray(raw.weaponIds)
      ? Array.from(new Set(raw.weaponIds
          .filter((value): value is string => typeof value === 'string')
          .map((value) => value.trim())
          .filter(Boolean)))
      : [];
    const weaponIds = configuredWeaponIds.length > 0
      ? configuredWeaponIds
      : Array.from(new Set(weapons.map((weapon) => weapon.weaponId)));
    const id = typeof raw._id === 'string' ? raw._id : (typeof raw.id === 'string' ? raw.id : '');
    if (!id) continue;
    result.push({
      id,
      trackKey: typeof raw.trackKey === 'string' ? raw.trackKey : '',
      trackLabel: typeof raw.trackLabel === 'string' ? raw.trackLabel : '',
      totalEntries: toFiniteNumber(raw.totalEntries),
      weapons,
      weaponIds,
      teamCharacterIds: team.teamCharacterIds,
      teamMembers: team.teamMembers,
    });
  }

  return result;
}

export async function listLeaderboardOverview(signal?: AbortSignal): Promise<LBCharacterOverview[]> {
  const payload = await lbGetJSON('/leaderboard', 'Failed to fetch leaderboard overview', signal);
  return parseLeaderboardOverviewPayload(payload);
}

export interface LBLeaderboardResponseRaw {
  builds?: unknown[];
  ghostBuild?: unknown;
  total?: number;
  page?: number;
  pageSize?: number;
  weaponIds?: unknown[];
  tracks?: unknown;
  teamCharacterIds?: unknown[];
  teamMembers?: unknown[];
  teamBuffs?: unknown;
  activeWeaponId?: unknown;
  activeTrack?: unknown;
  erTarget?: unknown;
  displayStats?: unknown;
}

/** Shared by `listLeaderboard` and the SSR `prefetchLeaderboard`, so only the transport wrapper differs */
export function parseLeaderboardResponsePayload(
  payload: LBLeaderboardResponseRaw,
  fallbackPage: number,
  fallbackPageSize: number,
): LBLeaderboardResponse {
  const rawBuilds = Array.isArray(payload.builds) ? payload.builds : [];
  const builds: LBLeaderboardEntry[] = [];

  for (const raw of rawBuilds) {
    try {
      builds.push(parseLeaderboardEntry(raw));
    } catch (error) {
      console.warn('[LB] dropped malformed leaderboard row', {
        buildId: isRecord(raw) ? raw._id : undefined,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  let ghostBuild: LBLeaderboardEntry | null = null;
  if (isRecord(payload.ghostBuild)) {
    try {
      ghostBuild = parseLeaderboardEntry(payload.ghostBuild);
    } catch {
      // A malformed ghost build is dropped without a warning because it is optional decoration
    }
  }

  const team = resolveTeamConfiguration(payload.teamMembers, payload.teamCharacterIds);

  return {
    builds,
    ghostBuild,
    total: toFiniteNumber(payload.total, 0),
    page: toFiniteNumber(payload.page, fallbackPage),
    pageSize: toFiniteNumber(payload.pageSize, fallbackPageSize),
    weaponIds: Array.isArray(payload.weaponIds) ? payload.weaponIds.filter((v): v is string => typeof v === 'string') : [],
    tracks: parseTracks(payload.tracks),
    teamCharacterIds: team.teamCharacterIds,
    teamMembers: team.teamMembers,
    teamBuffs: parseTeamBuffs(payload.teamBuffs),
    activeWeaponId: typeof payload.activeWeaponId === 'string' ? payload.activeWeaponId : '',
    activeTrack: typeof payload.activeTrack === 'string' ? payload.activeTrack : '',
    erTarget: toFiniteNumber(payload.erTarget, 0),
    displayStats: parseLeaderboardDisplayStats(payload.displayStats),
  };
}

export async function listLeaderboard(
  characterId: string,
  query: LBLeaderboardQuery,
  signal?: AbortSignal,
): Promise<LBLeaderboardResponse> {
  const params = buildLeaderboardSearchParams(query);
  const pageSize = clampPageSize(query.pageSize);
  const payload = await lbGetJSON<LBLeaderboardResponseRaw>(
    `/leaderboard/${encodeURIComponent(characterId)}?${params.toString()}`,
    'Failed to fetch leaderboard',
    signal,
  );
  return parseLeaderboardResponsePayload(payload, query.page ?? 1, pageSize);
}

export function buildLeaderboardSearchParams(query: LBLeaderboardQuery): URLSearchParams {
  const params = new URLSearchParams();
  const pageSize = clampPageSize(query.pageSize);
  params.set('page', String(query.page ?? 1));
  params.set('pageSize', String(pageSize));
  if (query.sort) params.set('sort', toLBApiSortKey(query.sort));
  if (query.direction) params.set('direction', query.direction);
  if (query.track) params.set('track', query.track);
  if (query.weaponId) params.set('weaponId', query.weaponId);
  if (query.uid) params.set('uid', query.uid);
  if (query.username) params.set('username', query.username);
  if (query.buildId) params.set('buildId', query.buildId);
  if (query.scoring === 'raw') params.set('scoring', 'raw');
  appendStringParams(params, 'region', query.regionPrefixes);
  const leaderboardEchoSets = serializeEchoSetFilters(query.echoSets);
  if (leaderboardEchoSets) params.set('echoSets', leaderboardEchoSets);
  const leaderboardEchoMains = serializeEchoMainFilters(query.echoMains);
  if (leaderboardEchoMains) params.set('echoMains', leaderboardEchoMains);
  appendBuildFilterParams(params, query);
  return params;
}

export async function getBuildById(buildId: string, signal?: AbortSignal): Promise<LBBuildDetailEntry> {
  const trimmedBuildId = buildId.trim();
  if (!trimmedBuildId) {
    throw new Error('Build id is required.');
  }

  const payload = await lbGetJSON(
    `/build/${encodeURIComponent(trimmedBuildId)}`,
    'Failed to fetch build detail',
    signal,
  );
  return parseBuildDetailEntry(payload);
}

export async function getBuildMoves(
  buildId: string,
  weaponId: string,
  trackKey: string,
  signal?: AbortSignal,
): Promise<LBMoveEntry[]> {
  const response = await lbFetch(
    `/build/${encodeURIComponent(buildId)}/moves/${encodeURIComponent(weaponId)}/${encodeURIComponent(trackKey)}`,
    { method: 'GET', signal, label: 'Failed to fetch build moves', allow: [404] },
  );
  if (response.status === 404) {
    return [];
  }

  return parseMovesPayload(await response.json());
}

/** Every single-line reroll of a build on one board, null when the build does not rank there */
export async function getBuildRerolls(
  buildId: string,
  weaponId: string,
  trackKey: string,
  signal?: AbortSignal,
): Promise<LBRerolls | null> {
  const response = await lbFetch(
    `/build/${encodeURIComponent(buildId)}/rerolls/${encodeURIComponent(weaponId)}/${encodeURIComponent(trackKey)}`,
    { method: 'GET', signal, label: 'Failed to fetch substat upgrades', allow: [404] },
  );
  if (response.status === 404) {
    return null;
  }
  return parseRerollsPayload(await response.json());
}

/** The rerolls worth making for a build on one board, over every echo its player has stored, null when the build does not rank there */
export async function getBuildRerollProjects(
  buildId: string,
  weaponId: string,
  trackKey: string,
  signal?: AbortSignal,
): Promise<LBRerollProjects | null> {
  const response = await lbFetch(
    `/build/${encodeURIComponent(buildId)}/rerolls/${encodeURIComponent(weaponId)}/${encodeURIComponent(trackKey)}/projects`,
    { method: 'GET', signal, label: 'Failed to fetch substat upgrades', allow: [404] },
  );
  if (response.status === 404) {
    return null;
  }
  return parseRerollProjectsPayload(await response.json());
}

/**
 * One echo rerolled with `keep` locked, and `wants` priced on its open lines, null when the build does not rank on the board
 *
 * `echoKey` prices an echo the player owns in that slot, empty for the build's own
 */
export async function getBuildRerollTarget(
  buildId: string,
  weaponId: string,
  trackKey: string,
  target: { echo: number; echoKey: string; keep: number[]; wants: LBRerollWant[] },
  signal?: AbortSignal,
): Promise<LBRerollTarget | null> {
  const query = new URLSearchParams({ echo: String(target.echo), keep: target.keep.join(',') });
  if (target.echoKey) query.set('bag', target.echoKey);
  if (target.wants.length > 0) {
    query.set('want', target.wants.map((want) => `${want.stat}:${want.min}`).join(','));
  }
  const response = await lbFetch(
    `/build/${encodeURIComponent(buildId)}/rerolls/${encodeURIComponent(weaponId)}/${encodeURIComponent(trackKey)}/target?${query}`,
    { method: 'GET', signal, label: 'Failed to price this reroll', allow: [404] },
  );
  if (response.status === 404) {
    return null;
  }
  return parseRerollTargetPayload(await response.json());
}

export interface LBStandingEntry {
  key: string;
  weaponId: string;
  trackKey: string;
  rank: number;
  total: number;
  trackLabel: string;
  teamCharacterIds: string[];
  teamMembers: LBTeamMemberConfig[];
  damage: number;
  stats?: Record<LBStatCode, number>;
}

/** Common standings fields for the per-build endpoint, while profile standings have their own lean shape */
function parseStandingBase(raw: Record<string, unknown>): LBStandingEntry {
  const team = resolveTeamConfiguration(raw.teamMembers, raw.teamCharacterIds);
  return {
    key: typeof raw.key === 'string' ? raw.key : '',
    weaponId: typeof raw.weaponId === 'string' ? raw.weaponId : '',
    trackKey: typeof raw.trackKey === 'string' ? raw.trackKey : '',
    rank: toFiniteNumber(raw.rank, 0),
    total: toFiniteNumber(raw.total, 0),
    trackLabel: typeof raw.trackLabel === 'string' ? raw.trackLabel : '',
    teamCharacterIds: team.teamCharacterIds,
    teamMembers: team.teamMembers,
    damage: toFiniteNumber(raw.damage, 0),
    stats: typeof raw.statHP === 'number' ? parseStatsRecord(raw) : undefined,
  };
}

/** The build's rank and board statline on every board of its character */
export async function getBuildStandings(
  characterId: string,
  buildId: string,
  signal?: AbortSignal,
): Promise<LBStandingEntry[]> {
  const response = await lbFetch(
    `/leaderboard/${encodeURIComponent(characterId)}/build/${encodeURIComponent(buildId)}/standings`,
    { method: 'GET', signal, label: 'Failed to fetch standings', allow: [404] },
  );
  if (response.status === 404) {
    return [];
  }

  const payload = await response.json() as { standings?: unknown };
  if (!Array.isArray(payload.standings)) return [];

  const result: LBStandingEntry[] = [];
  for (const raw of payload.standings) {
    if (!isRecord(raw)) continue;
    result.push(parseStandingBase(raw));
  }
  return result;
}

/** Where a never-submitted build would rank on one weapon and track, with the breakpoint and topPercent ready to render */
export interface LBSimulateBoard {
  key: string;
  weaponId: string;
  trackKey: string;
  sequence: number;
  trackLabel: string;
  rank: number;
  total: number;
  topPercent: number;
  damage: number;
  teamCharacterIds: string[];
  teamMembers: LBTeamMemberConfig[];
}

/**
 * Where an editor build would rank across every board of its character, read-only so nothing is ever submitted
 *
 * - The server normalizes to a fair ceiling of max level and forte
 * - Only characterId, roverElement and echoPanels move the result, not weapon or level in buildState
 */
export async function fetchSimulateRanks(
  characterId: string,
  buildState: SavedState,
  signal?: AbortSignal,
): Promise<LBSimulateBoard[]> {
  const response = await lbFetch(`/leaderboard/${encodeURIComponent(characterId)}/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ buildState }),
    signal,
    label: 'Failed to simulate ranks',
    allow: [404],
  });
  if (response.status === 404) return [];

  const payload = await response.json() as { boards?: unknown };
  if (!Array.isArray(payload.boards)) return [];

  const result: LBSimulateBoard[] = [];
  for (const raw of payload.boards) {
    if (!isRecord(raw)) continue;
    const team = resolveTeamConfiguration(raw.teamMembers, raw.teamCharacterIds);
    result.push({
      key: typeof raw.key === 'string' ? raw.key : '',
      weaponId: typeof raw.weaponId === 'string' ? raw.weaponId : '',
      trackKey: typeof raw.trackKey === 'string' ? raw.trackKey : '',
      sequence: toFiniteNumber(raw.sequence, 0),
      trackLabel: typeof raw.trackLabel === 'string' ? raw.trackLabel : '',
      rank: toFiniteNumber(raw.rank, 0),
      total: toFiniteNumber(raw.total, 0),
      topPercent: toFiniteNumber(raw.topPercent, 0),
      damage: toFiniteNumber(raw.damage, 0),
      teamCharacterIds: team.teamCharacterIds,
      teamMembers: team.teamMembers,
    });
  }
  return result;
}

/** A uid's best placement per character for the profile showcase, leaner than LBStandingEntry on purpose */
export interface LBProfileStandingEntry {
  characterId: string;
  weaponId: string;
  weaponRank: number;
  trackKey: string;
  trackLabel: string;
  sequence: number;
  rank: number;
  total: number;
  buildId: string;
}

const profileStandingsCache = new Map<string, Promise<LBProfileStandingEntry[]>>();

/**
 * Profile standings for a uid, one in-flight promise shared by every caller
 *
 * No AbortSignal since one caller's unmount would reject it for everyone, so callers gate setState on unmount
 */
export async function getProfileStandings(uid: string): Promise<LBProfileStandingEntry[]> {
  const cacheKey = uid.trim();
  if (!cacheKey) return [];

  let promise = profileStandingsCache.get(cacheKey);
  if (!promise) {
    promise = (async () => {
      try {
        const response = await lbFetch(
          `/profile/${encodeURIComponent(cacheKey)}/standings`,
          { method: 'GET', label: 'Failed to fetch profile standings', allow: [404] },
        );
        if (response.status === 404) return [];

        const payload = await response.json() as { standings?: unknown };
        if (!Array.isArray(payload.standings)) return [];

        const result: LBProfileStandingEntry[] = [];
        for (const raw of payload.standings) {
          if (!isRecord(raw)) continue;
          result.push({
            characterId: typeof raw.characterId === 'string' ? raw.characterId : '',
            weaponId: typeof raw.weaponId === 'string' ? raw.weaponId : '',
            weaponRank: toFiniteNumber(raw.weaponRank, 1),
            trackKey: typeof raw.trackKey === 'string' ? raw.trackKey : '',
            trackLabel: typeof raw.trackLabel === 'string' ? raw.trackLabel : '',
            sequence: toFiniteNumber(raw.sequence, 0),
            rank: toFiniteNumber(raw.rank, 0),
            total: toFiniteNumber(raw.total, 0),
            buildId: typeof raw.buildId === 'string' ? raw.buildId : '',
          });
        }
        return result;
      } finally {
        profileStandingsCache.delete(cacheKey);
      }
    })();
    profileStandingsCache.set(cacheKey, promise);
  }
  return promise;
}

export interface LBOptimalityReference {
  tier: string;
  damage: number;
  layout: string;
  setPattern: string[];
  mainStats: string[];
  substats: string[];
  echoIds: string[];
  topLevelStats: Record<string, number>;
  echoPanels: EchoPanelState[];
  scoreModifiers: Array<{ key: string; name: string; delta: number }>;
  /** Substat lines whose stat can raise the board's score, 0 on a reference generated before the field existed */
  usefulLines: number;
}

export interface LBBoardOptimality {
  characterId: string;
  weaponId: string;
  sequence: string;
  /** Track ER target the reference was generated at, 0 meaning no requirement */
  erTarget: number;
  configVersion: string;
  characterLevel: number;
  weaponLevel: number;
  forte: ForteState;
  ceilingDamage: number;
  standardizedDamage: number;
  lowRollDamage: number;
  currentDamage?: number;
  currentVsCeiling?: number;
  currentVsStandardized?: number;
  ceiling: LBOptimalityReference;
  standardized: LBOptimalityReference;
  lowRoll: LBOptimalityReference;
  generatedAt: string;
}

function parseOptimalityEchoPanel(raw: unknown): EchoPanelState | null {
  if (!isRecord(raw)) return null;
  const stats = isRecord(raw.stats) ? raw.stats : {};
  const mainStat = isRecord(stats.mainStat) ? stats.mainStat : {};
  const subStats = Array.isArray(stats.subStats) ? stats.subStats : [];
  return {
    id: typeof raw.id === 'string' ? raw.id : null,
    level: typeof raw.level === 'number' ? raw.level : 25,
    resolvedSetId: typeof raw.resolvedSetId === 'number' ? raw.resolvedSetId : null,
    phantom: typeof raw.phantom === 'boolean' ? raw.phantom : false,
    stats: {
      mainStat: {
        type: typeof mainStat.type === 'string' && mainStat.type !== '' ? mainStat.type : null,
        value: typeof mainStat.value === 'number' ? mainStat.value : null,
      },
      subStats: subStats.map((s: unknown) => {
        const sub = isRecord(s) ? s : {};
        return {
          type: typeof sub.type === 'string' && sub.type !== '' ? sub.type : null,
          value: typeof sub.value === 'number' ? sub.value : null,
        };
      }),
    },
  };
}

function parseOptimalityReference(raw: unknown): LBOptimalityReference {
  if (!isRecord(raw)) {
    return { tier: '', damage: 0, layout: '', setPattern: [], mainStats: [], substats: [], echoIds: [], topLevelStats: {}, echoPanels: [], scoreModifiers: [], usefulLines: 0 };
  }
  return {
    tier: typeof raw.tier === 'string' ? raw.tier : '',
    damage: toFiniteNumber(raw.damage),
    usefulLines: toFiniteNumber(raw.usefulLines),
    layout: typeof raw.layout === 'string' ? raw.layout : '',
    setPattern: Array.isArray(raw.setPattern) ? raw.setPattern.filter((v): v is string => typeof v === 'string') : [],
    mainStats: Array.isArray(raw.mainStats) ? raw.mainStats.filter((v): v is string => typeof v === 'string') : [],
    substats: Array.isArray(raw.substats) ? raw.substats.filter((v): v is string => typeof v === 'string') : [],
    echoIds: Array.isArray(raw.echoIds) ? raw.echoIds.filter((v): v is string => typeof v === 'string') : [],
    topLevelStats: isRecord(raw.topLevelStats) ? Object.fromEntries(
      Object.entries(raw.topLevelStats).map(([k, v]) => [k, toFiniteNumber(v)])
    ) : {},
    scoreModifiers: Array.isArray(raw.scoreModifiers)
      ? raw.scoreModifiers.flatMap((entry) => {
        if (!isRecord(entry) || typeof entry.name !== 'string') return [];
        return [{
          key: typeof entry.key === 'string' ? entry.key : '',
          name: entry.name,
          delta: toFiniteNumber(entry.delta),
        }];
      })
      : [],
    echoPanels: Array.isArray(raw.echoPanels)
      ? raw.echoPanels.map(parseOptimalityEchoPanel).filter((p): p is EchoPanelState => p !== null)
      : [],
  };
}

function parseOptimalityForte(raw: unknown): ForteState {
  if (!Array.isArray(raw) || raw.length !== 5) {
    return DEFAULT_FORTE.map((entry) => [...entry]) as ForteState;
  }

  const parsed = raw.map((entry, index) => {
    if (Array.isArray(entry)) {
      return [
        toFiniteNumber(entry[0], DEFAULT_FORTE[index][0]),
        Boolean(entry[1]),
        Boolean(entry[2]),
      ] as const;
    }

    if (isRecord(entry)) {
      return [
        toFiniteNumber(entry.Level ?? entry.level, DEFAULT_FORTE[index][0]),
        Boolean(entry.Top ?? entry.top),
        Boolean(entry.Middle ?? entry.middle),
      ] as const;
    }

    return [...DEFAULT_FORTE[index]] as const;
  });

  return parsed as ForteState;
}

export async function getBoardOptimality(
  characterId: string,
  weaponId: string,
  sequence: string,
  buildId?: string,
  signal?: AbortSignal,
): Promise<LBBoardOptimality | null> {
  const params = new URLSearchParams();
  if (buildId) params.set('buildId', buildId);
  const query = params.toString();
  const base = `/leaderboard/${encodeURIComponent(characterId)}/optimality/${encodeURIComponent(weaponId)}/${encodeURIComponent(sequence)}`;
  const response = await lbFetch(query ? `${base}?${query}` : base, {
    method: 'GET',
    signal,
    label: 'Failed to fetch board optimality',
    allow: [404],
  });
  if (response.status === 404) return null;

  const raw = await response.json() as Record<string, unknown>;
  return {
    characterId: typeof raw.characterId === 'string' ? raw.characterId : '',
    weaponId: typeof raw.weaponId === 'string' ? raw.weaponId : '',
    sequence: typeof raw.sequence === 'string' ? raw.sequence : '',
    erTarget: toFiniteNumber(raw.erTarget, 0),
    configVersion: typeof raw.configVersion === 'string' ? raw.configVersion : '',
    characterLevel: toFiniteNumber(raw.characterLevel, 90),
    weaponLevel: toFiniteNumber(raw.weaponLevel, 90),
    forte: parseOptimalityForte(raw.forte),
    ceilingDamage: toFiniteNumber(raw.ceilingDamage),
    standardizedDamage: toFiniteNumber(raw.standardizedDamage),
    lowRollDamage: toFiniteNumber(raw.lowRollDamage),
    currentDamage: typeof raw.currentDamage === 'number' ? raw.currentDamage : undefined,
    currentVsCeiling: typeof raw.currentVsCeiling === 'number' ? raw.currentVsCeiling : undefined,
    currentVsStandardized: typeof raw.currentVsStandardized === 'number' ? raw.currentVsStandardized : undefined,
    ceiling: parseOptimalityReference(raw.ceiling),
    standardized: parseOptimalityReference(raw.standardized),
    lowRoll: parseOptimalityReference(raw.lowRoll),
    generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : '',
  };
}

function parseSubmitBuildResult(raw: unknown): LBSubmitBuildResult {
  if (!isRecord(raw)) {
    throw new Error('LB submit response is malformed.');
  }

  // The submit response carries no owner block, the masked UID rides on the returned build state
  // Hiding is account-wide, so a build can come back hidden from a box this submission never ticked
  const state = isRecord(raw.buildState) ? raw.buildState : {};
  const watermark = isRecord(state.watermark) ? state.watermark : {};

  return {
    id: typeof raw._id === 'string' ? raw._id : '',
    requestId: typeof raw.requestId === 'string' ? raw.requestId : undefined,
    action: typeof raw.action === 'string' ? raw.action : 'updated',
    damageComputed: Boolean(raw.damageComputed),
    ownerUid: typeof watermark.uid === 'string' ? watermark.uid : '',
    warnings: Array.isArray(raw.warnings)
      ? raw.warnings.filter((warning): warning is string => typeof warning === 'string' && warning.length > 0)
      : [],
  };
}

export async function submitBuild(
  buildState: SavedState,
  options: {
    sourceImageKey?: string | null;
    scanId?: string | null;
    hideUid?: boolean;
  } = {},
  signal?: AbortSignal,
): Promise<LBSubmitBuildResult> {
  const rawSourceImageKey = options.sourceImageKey?.trim();
  const sourceImageKey = canonicalSourceImageKeyOrNull(rawSourceImageKey);
  if (rawSourceImageKey && !sourceImageKey) {
    throw new Error('Source image key is not canonical.');
  }
  const rawScanId = options.scanId?.trim();
  const scanId = canonicalScanIdOrNull(rawScanId);
  if (rawScanId && !scanId) {
    throw new Error('OCR scan ID is malformed.');
  }
  // Not routed through lbFetch because submit surfaces the API's own message, which a labeled throw would discard
  const response = await fetch(`${LB_API_BASE}/build`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      buildState,
      ...(sourceImageKey ? { sourceImageKey } : {}),
      ...(scanId ? { scanId } : {}),
      hideUid: Boolean(options.hideUid),
    }),
    signal,
  });

  if (!response.ok) {
    let message = `Failed to submit build (${response.status})`;

    try {
      const payload = await response.json() as { error?: string; message?: string };
      message = payload.error || payload.message || message;
    } catch {
      // The generic message stands when the error response is not JSON
    }

    throw new Error(message);
  }

  const payload = await response.json();
  return parseSubmitBuildResult(payload);
}

export interface LBLinkBuildImageResult {
  linked: boolean;
  buildId?: string;
  method?: string;
  reason?: string;
}

/**
 * Attaches a scan's screenshot R2 key to the build row with that exact echo content, fire-and-forget
 *
 * Fill-only and idempotent server-side, so no build is ever created
 */
export async function linkBuildImage(
  buildState: SavedState,
  sourceImageKey: string,
  scanId?: string | null,
  signal?: AbortSignal,
): Promise<LBLinkBuildImageResult> {
  const canonicalKey = canonicalSourceImageKeyOrNull(sourceImageKey);
  if (!canonicalKey) {
    throw new Error('Source image key is not canonical.');
  }
  const rawScanId = scanId?.trim();
  const canonicalScanId = canonicalScanIdOrNull(rawScanId);
  if (rawScanId && !canonicalScanId) {
    throw new Error('OCR scan ID is malformed.');
  }

  const response = await lbFetch('/build/link-image', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sourceImageKey: canonicalKey,
      buildState,
      ...(canonicalScanId ? { scanId: canonicalScanId } : {}),
    }),
    signal,
    label: 'Failed to link build image',
  });

  const raw = await response.json() as Record<string, unknown>;
  return {
    linked: Boolean(raw.linked),
    buildId: typeof raw.buildId === 'string' ? raw.buildId : undefined,
    method: typeof raw.method === 'string' ? raw.method : undefined,
    reason: typeof raw.reason === 'string' ? raw.reason : undefined,
  };
}

/** One stat's shape across a cohort */
export interface LBDistributionAxis {
  key: LBStatSortKey;
  mean: number;
  min: number;
  max: number;
  /** Positional against `LBBoardDistribution.quantileLadder`, so the backend can lengthen the ladder on its own */
  quantiles: number[];
}

export interface LBDistributionCohort {
  key: string;
  sampleSize: number;
  axes: LBDistributionAxis[];
}

export interface LBBoardDistribution {
  characterId: string;
  weaponId: string;
  track: string;
  axisKeys: LBStatSortKey[];
  quantileLadder: number[];
  cohorts: LBDistributionCohort[];
}

function parseDistributionAxis(raw: unknown): LBDistributionAxis | null {
  if (!isRecord(raw) || !isLBStatSortKey(raw.key)) return null;
  const quantiles = Array.isArray(raw.quantiles)
    ? raw.quantiles.map((value) => toFiniteNumber(value))
    : [];
  return {
    key: raw.key,
    mean: toFiniteNumber(raw.mean),
    min: toFiniteNumber(raw.min),
    max: toFiniteNumber(raw.max),
    quantiles,
  };
}

/**
 * How the board's stats are spread, for reading one build against the field
 *
 * - One cacheable object per board with no build id, so the caller interpolates its own percentile
 * - Null on 404: board has no optimality reference, so there are no axes to plot
 */
export async function getBoardDistribution(
  characterId: string,
  weaponId: string,
  sequence: string,
  signal?: AbortSignal,
): Promise<LBBoardDistribution | null> {
  const path = `/leaderboard/${encodeURIComponent(characterId)}/distribution/${encodeURIComponent(weaponId)}/${encodeURIComponent(sequence)}`;
  const response = await lbFetch(path, {
    method: 'GET',
    signal,
    label: 'Failed to fetch board distribution',
    allow: [404],
  });
  if (response.status === 404) return null;

  const raw = await response.json() as Record<string, unknown>;
  const axisKeys = Array.isArray(raw.axisKeys)
    ? raw.axisKeys.filter(isLBStatSortKey)
    : [];
  const quantileLadder = Array.isArray(raw.quantileLadder)
    ? raw.quantileLadder.map((value) => toFiniteNumber(value))
    : [];

  const cohorts = Array.isArray(raw.cohorts)
    ? raw.cohorts.flatMap((entry) => {
      if (!isRecord(entry)) return [];
      const axes = Array.isArray(entry.axes)
        ? entry.axes.map(parseDistributionAxis).filter((axis): axis is LBDistributionAxis => axis !== null)
        : [];
      // An axis out of step with the published ladder cannot be read positionally, so the cohort drops
      if (axes.length === 0 || axes.some((axis) => axis.quantiles.length !== quantileLadder.length)) return [];
      return [{
        key: typeof entry.key === 'string' ? entry.key : '',
        sampleSize: Math.max(0, Math.trunc(toFiniteNumber(entry.sampleSize))),
        axes,
      }];
    })
    : [];

  return {
    characterId: typeof raw.characterId === 'string' ? raw.characterId : '',
    weaponId: typeof raw.weaponId === 'string' ? raw.weaponId : '',
    track: typeof raw.track === 'string' ? raw.track : '',
    axisKeys,
    quantileLadder,
    cohorts,
  };
}

/**
 * Where `value` falls on a quantile ladder, as a 0-1 fraction
 *
 * - A value many builds share, like a common main stat total, reads as the middle of the builds tied on it
 * - Null when the ladder has no spread, a real case since Healing Bonus is 0 for every build on a DPS board
 */
export function interpolatePercentile(value: number, ladder: number[], quantiles: number[]): number | null {
  if (ladder.length === 0 || ladder.length !== quantiles.length) return null;
  const first = quantiles[0];
  const last = quantiles[quantiles.length - 1];
  if (!Number.isFinite(value) || last - first <= 0) return null;

  // Consecutive rungs at this value mark a tie, and one reaching the end of the ladder runs to the end of the board
  const tieStart = quantiles.indexOf(value);
  const tieEnd = quantiles.lastIndexOf(value);
  if (tieEnd > tieStart) {
    const from = tieStart === 0 ? 0 : ladder[tieStart];
    const to = tieEnd === quantiles.length - 1 ? 1 : ladder[tieEnd];
    return (from + to) / 2;
  }

  if (value <= first) return ladder[0];
  if (value >= last) return ladder[ladder.length - 1];

  for (let i = 1; i < quantiles.length; i += 1) {
    const lo = quantiles[i - 1];
    const hi = quantiles[i];
    if (value <= hi) {
      const span = hi - lo;
      const t = span > 0 ? (value - lo) / span : 0;
      return ladder[i - 1] + ((ladder[i] - ladder[i - 1]) * t);
    }
  }
  return ladder[ladder.length - 1];
}
