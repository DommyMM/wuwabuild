import { LBEchoMainFilter, LBEchoSetFilter, LBStatThreshold } from '@/lib/lb';
import { toMainStatUrlKey } from '@/lib/mainStatFilters';
import { normalizeSequences, STAT_OPTION_KEYS } from './constants';

/** Signature of normalized API rows over their whole rendered payload */
export function createRowsSignature<T>(rows: readonly T[], total: number): string {
  // Id-only signature misses owner, profile and stat changes, so a revalidated table keeps stale data
  return JSON.stringify({ total, rows });
}

export function parsePositiveInt(value: string | null, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function parseCSV(value: string | null): string[] {
  if (!value) return [];
  return value.split(',').map((entry) => entry.trim()).filter(Boolean);
}

function splitPair(entry: string): [string, string] | null {
  const idx = entry.search(/[-~]/);
  if (idx < 0) return null;
  return [entry.slice(0, idx), entry.slice(idx + 1)];
}

export function parseEchoSetCSV(value: string | null): LBEchoSetFilter[] {
  if (!value) return [];
  return value
    .split('.')
    .map((entry) => {
      const pair = splitPair(entry);
      if (!pair) return null;
      const count = Number.parseInt(pair[0], 10);
      const setId = Number.parseInt(pair[1], 10);
      if (!Number.isFinite(count) || !Number.isFinite(setId)) return null;
      return { count, setId };
    })
    .filter((entry): entry is LBEchoSetFilter => entry !== null);
}

export function parseEchoMainCSV(value: string | null): LBEchoMainFilter[] {
  if (!value) return [];
  return value
    .split('.')
    .map((entry) => {
      const pair = splitPair(entry);
      if (!pair) return null;
      const cost = Number.parseInt(pair[0], 10);
      const statType = pair[1];
      if (!Number.isFinite(cost) || !statType) return null;
      return { cost, statType: toMainStatUrlKey(statType) };
    })
    .filter((entry): entry is LBEchoMainFilter => entry !== null);
}

/** Normalized level set from a CSV of card-sequence levels like "0,4,6" */
export function parseSequences(value: string | null): number[] {
  if (!value) return [];
  return normalizeSequences(
    value.split(',').map((entry) => Number.parseInt(entry, 10)).filter((n) => Number.isFinite(n)),
  );
}

// Entries are matched whole, not split on the dot, because the dot is also the decimal point in 70.5
const STAT_THRESHOLD_RE = /([a-z_]+):(gte|lte):(\d+(?:\.\d+)?)/g;

/** Parses dot-joined stat thresholds, each `<sortKey>:<gte|lte>:<value>`, dropping any entry that does not parse */
export function parseStatThresholds(value: string | null): LBStatThreshold[] {
  return Array.from((value ?? '').matchAll(STAT_THRESHOLD_RE), ([, stat, op, num]) => ({ stat, op, value: Number(num) }))
    .filter((entry): entry is LBStatThreshold => STAT_OPTION_KEYS.includes(entry.stat as (typeof STAT_OPTION_KEYS)[number]));
}

/** Serializes stat thresholds into the dot-joined URL form parseStatThresholds reads */
export function serializeStatThresholds(filters: LBStatThreshold[]): string {
  return filters
    .filter((entry) => STAT_OPTION_KEYS.includes(entry.stat as (typeof STAT_OPTION_KEYS)[number]))
    .map((entry) => `${entry.stat}:${entry.op}:${entry.value}`)
    .join('.');
}

/** Top-level filter keys whose values differ between two settles, sent as `board_filter_apply.changed` */
export function changedFilterKeys(previous: Record<string, unknown>, next: Record<string, unknown>): string[] {
  return Object.keys(next).filter((key) => JSON.stringify(previous[key]) !== JSON.stringify(next[key]));
}
