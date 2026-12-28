import { LBRerollCandidate, LBRerollPlanStep, LBRerollProject, LBRerollProjects, LBRerolls, LBRerollWant, LBSubstatLadder } from '@/lib/lb';

/** Most transducers a reroll may average and still be recommended */
export const TRANSDUCER_LIMIT = 100;
/** One substat of an echo, with a null ladder for a slot that holds no stat yet */
export interface RerollLine {
  line: number; // 0-based substat position on the echo
  ladder: LBSubstatLadder | null;
  value: number;
  useful: boolean;
  worth: number; // Score lost when the line is removed, 0 on an echo the build does not wear
}

/** One reroll to make on an echo: the lines locked, and what to land on the rest */
export interface RerollPick {
  key: string;
  keep: number[];
  /** Wanted stats keyed by the line each is shown against, since lb names stats and not lines */
  wants: Record<number, LBRerollWant>;
  transducers: number;
  /** Mean share of Score the reroll adds */
  gain: number;
  /** Projected rank, 0 where it does not climb */
  rank: number;
  /** The build's Energy Regen % once done */
  energyRegen: number;
  /** Gives up useful lines of an echo the build wears over several accepted rolls, so the build can be weaker until all land */
  risky: boolean;
}

/** One row of the Substat upgrades list */
export interface RerollRow {
  key: string;
  /** `equip` needs no reroll, `tune` has an empty line to fill first, `none` has no reroll worth making */
  kind: 'equip' | 'tune' | 'reroll' | 'none';
  slot: number; // 0-based echo slot in the build
  echoKey: string; // empty for the build's own echo
  echoId: string;
  phantom: boolean;
  lines: RerollLine[];
  /** Best row for its slot, or a free change, so it shows before the list is opened up */
  lead: boolean;
  /** Mean share of Score the row adds, a tune's counting whatever lands */
  gain: number;
  rank: number;
  /** Score a result has to beat to be worth accepting */
  beat: number;
  /** The build's Energy Regen % with the echo in its slot as it is */
  energyRegen: number;
  pick: RerollPick | null;
  /** The ways to roll the echo worth choosing between, `pick` among them, cheapest first */
  ways: RerollPick[];
}

export interface RerollModel {
  score: number;
  currentRank: number;
  energyRegen: number;
  rows: RerollRow[];
}

/** An echo of the build, for the rows of echoes lb prices no reroll on */
export interface RerollOwnEcho {
  echoId: string;
  phantom: boolean;
}

/** Puts each wanted stat against the open line already holding it, then the rest down the open lines in order */
function assignWants(open: RerollLine[], wants: LBRerollWant[]): Record<number, LBRerollWant> {
  const assigned: Record<number, LBRerollWant> = {};
  const loose = wants.filter((want) => {
    const same = open.find((line) => line.ladder?.stat === want.stat);
    if (same) assigned[same.line] = want;
    return !same;
  });
  open.filter((line) => !assigned[line.line]).forEach((line, index) => {
    if (loose[index]) assigned[line.line] = loose[index];
  });
  return assigned;
}

const perTransducer = (pick: RerollPick): number => pick.gain / Math.max(1, pick.transducers);

/** `pick` with the best value under its cost, the best value over it, and the most gain at any cost */
function waysAround(pick: RerollPick, byValue: RerollPick[]): RerollPick[] {
  const cheaper = byValue.find((entry) => entry.transducers < pick.transducers);
  const dearer = byValue.find((entry) => entry.transducers > pick.transducers);
  const most = byValue.reduce((best, entry) => (entry.gain > best.gain ? entry : best), pick);
  return [...new Set([cheaper, pick, dearer, most])]
    .filter((entry): entry is RerollPick => entry !== undefined)
    .sort((a, b) => a.transducers - b.transducers);
}

function buildPick(project: LBRerollProject, candidate: LBRerollCandidate, lines: RerollLine[], data: LBRerollProjects): RerollPick {
  const open = lines.filter((line) => !project.keep.includes(line.line));
  return {
    key: `${project.keep.join('.')}:${project.wants.map((want) => `${want.stat}@${want.min}`).join('.')}`,
    keep: project.keep,
    wants: assignWants(open, project.wants),
    transducers: project.transducers,
    gain: (project.scoreMean - candidate.beat) / data.score,
    rank: project.rank > 0 && (data.currentRank <= 0 || project.rank < data.currentRank) ? project.rank : 0,
    energyRegen: project.energyRegen,
    risky: candidate.echoKey === '' && project.wants.length > 1 && open.some((line) => line.useful),
  };
}

/**
 * Ranks what to do with a player's echoes for one build, best first
 *
 * - An echo gets one row, in the slot where a transducer adds most
 * - The best row of each slot leads, since a slot holds one echo, unless all it offers is a gamble
 * - A row leads with its best reroll by gain per transducer that never risks a weaker build, when it has one
 * - Free changes come first: echoes to equip as they are, then lines to tune
 */
export function buildRerollModel(data: LBRerollProjects, report: LBRerolls, own: (RerollOwnEcho | null)[]): RerollModel {
  const byName = new Map(report.ladders.map((ladder) => [ladder.name, ladder]));
  const byStat = new Map(report.ladders.map((ladder) => [ladder.stat, ladder]));
  // lb marks lines useful on the build's own echoes and names only useful stats in projects, which covers a bag echo's lines
  const useful = new Set([
    ...report.echoes.flatMap((echo) => echo.lines.filter((line) => line.useful).map((line) => line.stat)),
    ...data.candidates.flatMap((candidate) => candidate.projects.flatMap((project) => project.wants.map((want) => want.stat))),
  ]);
  const namedLines = (lines: { name: string; value: number }[]): RerollLine[] => lines.map((line, index) => {
    const ladder = byName.get(line.name) ?? null;
    return { line: index, ladder, value: line.value, useful: ladder !== null && useful.has(ladder.stat), worth: 0 };
  });
  const ownLines = (slot: number): RerollLine[] => (
    (report.echoes.find((echo) => echo.echo === slot)?.lines ?? []).map((line) => ({
      line: line.line, ladder: byStat.get(line.stat) ?? null, value: line.value, useful: line.useful, worth: line.worth,
    }))
  );

  const equips = data.swaps.map((swap): RerollRow => ({
    ...swap,
    key: `equip-${swap.slot}`,
    kind: 'equip',
    lines: namedLines(swap.lines),
    lead: true,
    gain: swap.score / data.score - 1,
    beat: swap.score,
    energyRegen: data.energyRegen,
    pick: null,
    ways: [],
  })).sort((a, b) => b.gain - a.gain);

  const ownRow = (slot: number, kind: 'tune' | 'none', gain: number): RerollRow[] => {
    const echo = own[slot];
    if (!echo) return [];
    return [{
      key: `own-${slot}`,
      kind,
      slot,
      echoKey: '',
      ...echo,
      lines: ownLines(slot),
      lead: kind === 'tune',
      gain,
      rank: 0,
      beat: data.swaps.find((swap) => swap.slot === slot)?.score ?? data.score,
      energyRegen: data.energyRegen,
      pick: null,
      ways: [],
    }];
  };
  const tunes = report.shapes
    .filter((shape) => shape.expectedGain > 0 && shape.lines.some((line) => line.stat === ''))
    .flatMap((shape) => ownRow(shape.echo, 'tune', shape.expectedGain / data.score))
    .sort((a, b) => b.gain - a.gain);

  const byEcho = new Map<string, RerollRow>();
  data.candidates.forEach((candidate) => {
    const lines = candidate.echoKey === '' ? ownLines(candidate.slot) : namedLines(candidate.lines);
    const picks = candidate.projects
      .map((project) => buildPick(project, candidate, lines, data))
      .sort((a, b) => perTransducer(b) - perTransducer(a));
    const pick = picks.find((entry) => !entry.risky) ?? picks[0];
    if (!pick) return;
    const key = candidate.echoKey || `own-${candidate.slot}`;
    const other = byEcho.get(key)?.pick;
    if (other && perTransducer(other) >= perTransducer(pick)) return;
    byEcho.set(key, {
      ...candidate,
      key,
      kind: 'reroll',
      lines,
      lead: false,
      gain: pick.gain,
      rank: pick.rank,
      pick,
      ways: waysAround(pick, picks),
    });
  });
  const slots = new Set<number>();
  const rerolls = [...byEcho.values()]
    .sort((a, b) => perTransducer(b.pick!) - perTransducer(a.pick!))
    .map((row) => {
      const lead = !slots.has(row.slot) && !row.pick!.risky;
      if (lead) slots.add(row.slot);
      return { ...row, lead };
    });

  const listed = new Set([...tunes, ...rerolls].map((row) => row.key));
  const rest = report.echoes
    .filter((echo) => echo.lines.length === 5 && !listed.has(`own-${echo.echo}`))
    .flatMap((echo) => ownRow(echo.echo, 'none', 0));

  return {
    score: data.score,
    currentRank: data.currentRank,
    energyRegen: data.energyRegen,
    rows: [...equips, ...tunes, ...rerolls, ...rest].sort((a, b) => Number(b.lead) - Number(a.lead)),
  };
}

/** One roll to repeat until something worth accepting lands */
export interface RerollStep {
  /** Wanted stats already landed and locked */
  holding: string[];
  /** Results to accept, each the stats it has to hold */
  accept: string[][];
  cost: number;
  chance: number;
  /** What to accept with other stats landed by now, listed only where that is not simply whatever is missing */
  others: { holding: string[]; accept: string[][] }[];
}

const sameStats = (a: string[], b: string[]): boolean => a.length === b.length && a.every((stat) => b.includes(stat));

/** A result that only adds to an accepted one is left out, since accepting the smaller one covers it */
const smallestResults = (step: LBRerollPlanStep): string[][] => step.confirm.filter((stats) => !step.confirm.some((other) => (
  other.length < stats.length && other.every((stat) => stats.includes(stat))
)));

/**
 * Walks lb's plan down its likeliest path, one step per roll to repeat
 *
 * - lb sends one entry per set of stats landed, which reads as a tree
 * - `landing` is the chance a stat shows at a roll worth accepting, given that it shows
 */
export function rerollPath(plan: LBRerollPlanStep[], landing: (stat: string) => number): RerollStep[] {
  const path: RerollStep[] = [];
  let entry = plan.find((step) => step.holding.length === 0);
  while (entry) {
    const { holding, cost, chance, confirm, hold } = entry;
    const accept = smallestResults(entry);
    const level = plan.filter((step) => step.holding.length === holding.length);
    const named = level.flatMap(smallestResults);
    const agrees = level.every((step) => named.every((stats) => (
      stats.some((stat) => step.holding.includes(stat)) || smallestResults(step).some((other) => sameStats(other, stats))
    )));
    path.push({
      holding,
      accept,
      cost,
      chance,
      others: agrees ? [] : level.filter((step) => step !== entry).map((step) => ({ holding: step.holding, accept: smallestResults(step) })),
    });
    const odds = (stats: string[]): number => stats.reduce((product, stat) => product * landing(stat), 1);
    const likeliest = accept.reduce((best, stats) => (odds(stats) > odds(best) ? stats : best), accept[0]);
    const held: string[] = hold[confirm.indexOf(likeliest)] ?? [];
    entry = held.length > holding.length ? plan.find((step) => sameStats(step.holding, held)) : undefined;
  }
  return path;
}

/** "+0.69–1.38%" for the span of a target's gain, one figure when both ends print alike */
export function formatGainRange(min: number, max: number): string {
  const low = formatGain(min);
  const high = formatGain(max);
  return low === high ? high : `${low.slice(0, -1)}–${high.slice(1)}`;
}

/** "+0.31–0.83%" for a span of gains, "−0.09% to +0.01%" once any of it is a loss, where a dash would read as a sign */
export function formatGainSpan(min: number, max: number): string {
  return min < 0 ? `${formatGain(min)} to ${formatGain(max)}` : formatGainRange(min, max);
}

/** "+1.25%" for a share of Score, with a third decimal under 0.1% so a small gain never prints as zero */
export function formatGain(gain: number): string {
  const percent = gain * 100;
  const magnitude = Math.abs(percent);
  const digits = magnitude > 0 && magnitude < 0.095 ? 3 : 2;
  return `${percent < 0 ? '−' : '+'}${magnitude.toFixed(digits)}%`;
}

/** "11.1%" for a chance, with a second decimal under 1% so a long shot never prints as zero */
export function formatChance(chance: number): string {
  if (!(chance > 0)) return '';
  const percent = chance * 100;
  return `${percent.toFixed(percent < 0.95 ? 2 : 1)}%`;
}

/** "63%" for a chance, the ends printed as bounds because a rounded 0% or 100% claims a certainty no plan has */
export function formatShare(share: number): string {
  if (share > 0 && share < 0.005) return '<1%';
  if (share < 1 && share >= 0.995) return '>99%';
  return `${Math.round(share * 100)}%`;
}

/** "3.9" for an average count of transducers, whole from 10 up since a decimal there is noise */
export function formatTransducers(count: number): string {
  return count < 9.95 ? count.toFixed(1) : Math.round(count).toLocaleString();
}
