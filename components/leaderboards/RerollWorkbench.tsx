'use client';

import React, { useMemo, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { getSubstatTierInfo } from '@/lib/calculations/substatTiers';
import { getBuildRerollTarget, LBRerollLineValue, LBRerollPlanStep, LBRerollTarget, LBRerollWant, LBSubstatLadder } from '@/lib/lb';
import { TRANSDUCER_LIMIT, formatChance, formatGain, formatGainSpan, formatTransducers } from '@/lib/rerolls';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { statusRampColor } from './constants';
import { RerollWithinChart } from './RerollWithinChart';
import { transportError, useKeyedResource } from './useKeyedResource';
import { useRerollStatDisplay } from './useRerollStatDisplay';

/** Lines kept and stats wanted when the workbench opens, wants keyed by the rerolled line they sit on */
export interface RerollWorkbenchPreset {
  keep: number[];
  wants: Record<number, LBRerollWant>;
}

interface RerollWorkbenchProps {
  buildId: string;
  weaponId: string;
  trackKey: string;
  echo: number; // 0-based echo slot in the build state
  name: string;
  icon: string | null;
  lines: LBRerollLineValue[];
  ladders: LBSubstatLadder[];
  preset: RerollWorkbenchPreset;
  /** Gain that takes the full green, the strongest target on the build, so the tint matches the table's */
  gainScale: number;
  onClose: () => void;
}

const FIGURE = 'font-gowun tabular-nums';
const HEAD = 'px-2.5 py-2 text-xs font-normal whitespace-nowrap text-text-primary/55';
const DIVIDER = 'border-t border-border/55';
/** The editor's stat select, so a stat is picked the same way on both surfaces */
const SELECT = 'w-full min-w-0 appearance-none rounded border border-border bg-background py-1.5 pr-8 pl-3 text-sm focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';
/** A roll drawn as the echo tiles draw one: its tier colour on a dark chip */
const ROLL_CHIP = 'inline-flex h-10 cursor-pointer items-center rounded bg-black/40 px-2 text-sm leading-none font-semibold tabular-nums shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)] transition-opacity duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/60 md:h-8';
const KEEP = 'keep';

/**
 * One echo's reroll planned by hand: which lines to reroll, what to land on them, and what that costs
 *
 * A line is kept until it is given something to reroll into, so no line carries a lock
 */
export const RerollWorkbench: React.FC<RerollWorkbenchProps> = ({
  buildId, weaponId, trackKey, echo, name, icon, lines, ladders, preset, gainScale, onClose,
}) => {
  const { statFullLabel, statIcon, rollLabel, keepFrom } = useRerollStatDisplay();
  const [keep, setKeep] = useState<number[]>(preset.keep);
  const [wants, setWants] = useState<Record<number, LBRerollWant>>(preset.wants);

  const ladderByStat = useMemo(() => new Map(ladders.map((ladder) => [ladder.stat, ladder])), [ladders]);
  const open = lines.filter((line) => !keep.includes(line.line));
  const wantList = open.flatMap((line) => (wants[line.line] ? [wants[line.line]] : []));
  // A reroll keeps at least one line and redraws at least one, so only such a set is priced
  const priced = open.length > 0 && keep.length > 0;
  const key = [
    buildId, weaponId, trackKey, echo, keep.join('.'), wantList.map((want) => `${want.stat}@${want.min}`).join('.'),
  ].join(':');
  const resource = useKeyedResource<LBRerollTarget | null>({
    key,
    enabled: priced,
    fetch: (signal) => getBuildRerollTarget(buildId, weaponId, trackKey, { echo, keep, wants: wantList }, signal),
    errorMessage: transportError('Failed to price this reroll'),
  });
  // The last priced reroll stays on screen, dimmed, while the next one loads, so the readout never collapses mid-edit
  const [shown, setShown] = useState<{ key: string; target: LBRerollTarget } | null>(null);
  if (resource.data && shown?.key !== key) setShown({ key, target: resource.data });
  const target = priced ? shown?.target ?? null : null;
  const stale = shown?.key !== key;

  const score = target?.score ?? 0;
  const gainsByStat = useMemo(() => new Map(
    (target?.shape.stats ?? []).map((stat) => [stat.stat, stat.scores.map((value) => value / target!.score - 1)]),
  ), [target]);
  const keptStats = new Set(lines.filter((line) => keep.includes(line.line)).map((line) => line.stat));

  /** Sets what a line rerolls into: KEEP locks it, an empty stat rerolls it into anything */
  const choose = (line: LBRerollLineValue, stat: string) => {
    const others = Object.fromEntries(Object.entries(wants).filter(([position]) => Number(position) !== line.line));
    if (stat === KEEP) {
      setKeep([...keep.filter((kept) => kept !== line.line), line.line].sort((a, b) => a - b));
      // A kept line's stat can no longer land on another
      setWants(Object.fromEntries(Object.entries(others).filter(([, want]) => want.stat !== line.stat)));
      return;
    }
    setKeep(keep.filter((kept) => kept !== line.line));
    const ladder = ladderByStat.get(stat);
    if (!ladder) {
      setWants(others);
      return;
    }
    // Opens at the lowest roll that gains, the roll the table would list
    const from = gainsByStat.get(stat)?.findIndex((gain) => gain > 0) ?? -1;
    setWants({ ...others, [line.line]: { stat, min: ladder.values[Math.max(0, from)] } });
  };

  const wantText = (stat: string): string => {
    const ladder = ladderByStat.get(stat);
    const wanted = wantList.find((entry) => entry.stat === stat);
    return ladder && wanted ? `${statFullLabel(ladder)} ${keepFrom(ladder, wanted.min)}` : stat;
  };
  const lineText = (line: LBRerollLineValue): string => {
    const ladder = ladderByStat.get(line.stat);
    return ladder ? `${statFullLabel(ladder)} ${rollLabel(ladder, line.value)}` : `Line ${line.line + 1}`;
  };
  const transducers = (count: number): string => `${count} transducer${count === 1 ? '' : 's'}`;
  const stepText = (step: LBRerollPlanStep): string => {
    const lock = `lock ${5 - step.reroll}, reroll ${step.reroll} at ${transducers(step.cost)} a roll`;
    const results = step.confirm.map((stats, index) => {
      // A stat landed beside the one that matters is rerolled along afterwards when holding it would force the dearer lock
      const held = step.hold[index] ?? [...step.holding, ...stats];
      const released = [...step.holding, ...stats].filter((stat) => !held.includes(stat));
      const landed = stats.map(wantText).join(' with ');
      return released.length > 0 ? `${landed} (then reroll ${released.map(wantText).join(' and ')} again)` : landed;
    }).join(', or ');
    const opening = step.holding.length === 0
      ? lock.charAt(0).toUpperCase() + lock.slice(1)
      : `With ${step.holding.map(wantText).join(' and ')} landed, ${lock}`;
    return `${opening}. Confirm on ${results}.`;
  };

  const usefulCount = lines.filter((line) => line.useful).length;
  const wanted = target?.wanted ?? null;
  const gainMin = wanted ? wanted.scoreMin / score - 1 : 0;
  const gainMax = wanted ? wanted.scoreMax / score - 1 : 0;
  const rankText = (): string => {
    if (!target || !wanted) return '';
    const low = wanted.rankMin || target.currentRank;
    const high = wanted.rankMax || target.currentRank;
    if (high <= 0) return '';
    return low === high ? `#${high.toLocaleString()}` : `#${low.toLocaleString()}–#${high.toLocaleString()}`;
  };

  // What a rerolled line can land that gains, strongest first, each with the chance one roll lands it at a gaining roll
  const picks = (target?.shape.stats ?? []).flatMap((stat) => {
    const ladder = ladderByStat.get(stat.stat);
    const gains = gainsByStat.get(stat.stat) ?? [];
    const from = gains.findIndex((gain) => gain > 0);
    if (!target || !ladder || from < 0 || wantList.some((entry) => entry.stat === stat.stat)) return [];
    const landing = ladder.odds.slice(from).reduce((sum, odds) => sum + odds, 0);
    return [{
      ladder,
      from,
      low: gains[from],
      high: gains[gains.length - 1],
      // Each redrawn slot draws a different stat, so a stat lands on one of them `lines` in `pool`
      chance: target.shape.pool > 0 ? (target.shape.lines.length * landing) / target.shape.pool : 0,
    }];
  }).sort((a, b) => b.high - a.high).slice(0, 5);
  const pickScale = picks.reduce((max, pick) => Math.max(max, pick.high), 0);
  const freeLine = open.find((line) => !wants[line.line]);

  return (
    <div className="overflow-hidden rounded-xl border border-border/55 bg-black/25" data-reroll-echo={echo}>
      <div className="flex items-center gap-3 bg-black/30 px-2.5 py-2">
        {icon && <img src={icon} alt="" className="h-8 w-8 shrink-0 object-contain" />}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-text-primary">{name}</div>
          <div className="text-xs text-text-primary/55 tabular-nums">{usefulCount}/{lines.length} useful lines</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="inline-flex h-10 w-10 items-center justify-center rounded-md text-text-primary/60 transition-colors duration-150 hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none md:h-8 md:w-8"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>

      <div className={`grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] ${DIVIDER}`}>
        <div className="min-w-0">
          <div className="grid grid-cols-[minmax(0,1fr)_11rem] bg-black/30">
            <span className={HEAD}>Substat</span>
            <span className={HEAD}>Reroll into</span>
          </div>
          {lines.map((line) => {
            const ladder = ladderByStat.get(line.stat);
            const kept = keep.includes(line.line);
            const wantedHere = wants[line.line];
            const wantedLadder = wantedHere ? ladderByStat.get(wantedHere.stat) : undefined;
            const taken = new Set(Object.entries(wants).filter(([position]) => Number(position) !== line.line).map(([, entry]) => entry.stat));
            const options = ladders
              .filter((candidate) => !taken.has(candidate.stat) && (candidate.stat === line.stat || !keptStats.has(candidate.stat)))
              .map((candidate) => ({ ladder: candidate, gains: gainsByStat.get(candidate.stat) }))
              .sort((a, b) => (b.gains?.[b.gains.length - 1] ?? -1) - (a.gains?.[a.gains.length - 1] ?? -1));
            // The last kept line cannot be rerolled, since a reroll locks at least one
            const lastKept = kept && keep.length === 1;
            return (
              <div key={line.line} className={DIVIDER}>
                <div className="grid min-h-12 grid-cols-[minmax(0,1fr)_11rem] items-center">
                  <div className={`flex min-w-0 items-center gap-2.5 px-2.5 text-sm transition-colors duration-150 ${kept ? 'text-text-primary' : 'text-text-primary/55'}`}>
                    {ladder && statIcon(ladder)}
                    <span className="min-w-0 flex-1 truncate">{ladder ? statFullLabel(ladder) : `Line ${line.line + 1}`}</span>
                    <span className={`${FIGURE} text-base`}>{ladder ? rollLabel(ladder, line.value) : ''}</span>
                  </div>
                  <div className="relative px-2.5">
                    <select
                      value={kept ? KEEP : wantedHere?.stat ?? ''}
                      onChange={(event) => choose(line, event.target.value)}
                      aria-label={`Reroll ${lineText(line)} into`}
                      title={lastKept ? 'A reroll keeps at least one line' : undefined}
                      disabled={lastKept}
                      className={`${SELECT} ${kept ? 'text-text-primary/60' : 'text-text-primary'}`}
                    >
                      <option value={KEEP}>Keep</option>
                      <option value="">Any stat</option>
                      {options.map(({ ladder: candidate, gains }) => (
                        <option key={candidate.stat} value={candidate.stat}>
                          {statFullLabel(candidate)}
                          {gains ? ` (${formatGainSpan(gains[0], gains[gains.length - 1])})` : ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-4.5 h-4 w-4 -translate-y-1/2 text-text-primary/55" />
                  </div>
                </div>
                {wantedHere && wantedLadder && (
                  <fieldset className="flex flex-wrap items-center justify-end gap-1 px-2.5 pb-2">
                    <legend className="sr-only">Lowest roll of {statFullLabel(wantedLadder)} to confirm</legend>
                    <span aria-hidden className="pr-1 text-xs text-text-primary/55">Confirm from</span>
                    {wantedLadder.values.map((value) => {
                      const lowest = value === wantedHere.min;
                      return (
                        <label
                          key={value}
                          className={`${ROLL_CHIP} ${value >= wantedHere.min ? '' : 'opacity-45'} ${lowest ? 'bg-accent/20 ring-1 ring-accent/50' : ''}`}
                          style={{ color: getSubstatTierInfo(value, wantedLadder.values)?.color }}
                        >
                          <input
                            type="radio"
                            name={`reroll-from-${echo}-${line.line}`}
                            className="sr-only"
                            checked={lowest}
                            onChange={() => setWants({ ...wants, [line.line]: { stat: wantedHere.stat, min: value } })}
                          />
                          {rollLabel(wantedLadder, value)}
                        </label>
                      );
                    })}
                  </fieldset>
                )}
              </div>
            );
          })}
        </div>

        <div
          aria-busy={resource.isLoading}
          className={`min-w-0 space-y-3 border-border/55 p-3 transition-opacity duration-150 max-md:border-t md:border-l ${stale && priced ? 'opacity-60' : ''}`}
        >
          {!priced && (
            <p className="text-sm text-text-primary/78">
              {open.length === 0 ? 'Pick a line to reroll.' : 'A reroll keeps at least one line.'}
            </p>
          )}
          {priced && resource.error && <ErrorBanner onRetry={resource.retry}>{resource.error}</ErrorBanner>}
          {priced && !resource.error && !target && (
            <div className="animate-pulse space-y-2 pt-1">
              <div className="h-4 w-48 rounded bg-white/10" />
              <div className="h-24 w-full rounded bg-white/8" />
            </div>
          )}
          {priced && !resource.error && target && (
            <>
              <p className="text-sm text-text-primary/78">
                Lock {5 - target.shape.lines.length}, reroll {target.shape.lines.length} at{' '}
                <span className="text-text-primary">{transducers(target.shape.cost)}</span> a roll
              </p>

              {wanted ? (
                <>
                  <dl className="grid grid-cols-3 gap-2">
                    <div>
                      <dt className="text-xs text-text-primary/55">% gain</dt>
                      <dd
                        className={`${FIGURE} text-lg`}
                        style={gainMax > 0 ? { color: statusRampColor(gainScale > 0 ? gainMax / gainScale : 1) } : undefined}
                      >
                        {formatGainSpan(gainMin, gainMax)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-text-primary/55">Rank</dt>
                      <dd
                        className={`${FIGURE} text-lg ${wanted.rankMax > 0 ? '' : 'text-text-primary/55'}`}
                        style={wanted.rankMax > 0 ? { color: statusRampColor(1) } : undefined}
                      >
                        {rankText()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-text-primary/55">Avg. transducers</dt>
                      <dd className={`${FIGURE} text-lg ${wanted.transducers > TRANSDUCER_LIMIT ? 'text-text-primary/55' : 'text-text-primary'}`}>
                        {formatTransducers(wanted.transducers)}
                      </dd>
                    </div>
                  </dl>

                  <RerollWithinChart within={wanted.within} average={wanted.transducers} />

                  <ol className="list-decimal space-y-1.5 pl-5 text-sm text-text-primary/78 marker:text-text-primary/55">
                    {wanted.plan.map((step) => (
                      <li key={step.holding.join('+')}>
                        {stepText(step)}
                        {wanted.plan.length > 1 && (
                          <span className="text-text-primary/55"> Avg. {formatTransducers(step.transducers)} from here.</span>
                        )}
                      </li>
                    ))}
                  </ol>
                  <p className="text-sm text-text-primary/55">
                    A roll lands it <span className={`${FIGURE} text-text-primary/78`}>{formatChance(wanted.chance)}</span> of the time
                    {wanted.atLeast > wanted.chance * 1.005 && (
                      <>, and scores as much some other way <span className={`${FIGURE} text-text-primary/78`}>{formatChance(wanted.atLeast - wanted.chance)}</span></>
                    )}
                    .
                    {wanted.transducers > TRANSDUCER_LIMIT && ` Past ${TRANSDUCER_LIMIT} transducers on average, not recommended.`}
                  </p>
                </>
              ) : (
                <div className="space-y-2">
                  {picks.length > 0 && freeLine ? (
                    <>
                      <div className="flex items-baseline justify-between gap-3 text-xs text-text-primary/55">
                        <span>What a rerolled line can land</span>
                        <span>A roll lands it</span>
                      </div>
                      <ul>
                        {picks.map((pick) => (
                          <li key={pick.ladder.stat}>
                            <button
                              type="button"
                              onClick={() => choose(freeLine, pick.ladder.stat)}
                              className="grid min-h-10 w-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)_3.5rem] items-center gap-3 rounded-md px-1.5 text-left text-sm transition-colors duration-150 hover:bg-white/3 focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none"
                            >
                              <span className="flex min-w-0 items-center gap-2 text-text-primary">
                                {statIcon(pick.ladder)}
                                <span className="truncate">{statFullLabel(pick.ladder)}</span>
                                <span className="text-text-primary/60">{keepFrom(pick.ladder, pick.ladder.values[pick.from])}</span>
                              </span>
                              <span className="flex items-center gap-2">
                                {/* The span of gains from the lowest gaining roll to the top roll, on one scale down the list */}
                                <span className="relative h-1.5 min-w-0 flex-1 rounded-full bg-white/8">
                                  <span
                                    className="absolute inset-y-0 rounded-full"
                                    style={{
                                      left: `${pickScale > 0 ? (pick.low / pickScale) * 100 : 0}%`,
                                      right: `${pickScale > 0 ? 100 - (pick.high / pickScale) * 100 : 0}%`,
                                      minWidth: 6,
                                      backgroundColor: statusRampColor(gainScale > 0 ? pick.high / gainScale : 1),
                                    }}
                                  />
                                </span>
                                <span className={`${FIGURE} shrink-0 text-text-primary/78`}>{formatGainSpan(pick.low, pick.high)}</span>
                              </span>
                              <span className={`${FIGURE} text-right text-text-primary/78`}>{formatChance(pick.chance)}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="text-sm text-text-primary/78">Nothing a roll can land here beats this build.</p>
                  )}
                  {target.shape.expectedGain > 0 && (
                    <p className="text-sm text-text-primary/55">
                      As it stands, {formatChance(target.shape.improveChance)} of rolls beat this build, avg.{' '}
                      {formatGain(target.shape.expectedGain / score / target.shape.cost)} per transducer.
                    </p>
                  )}
                </div>
              )}

              {target.keeps.map((kept) => {
                const line = lines.find((entry) => entry.line === kept.line);
                const ladder = ladderByStat.get(kept.stat);
                const gains = kept.scores.map((value) => value / score - 1);
                const from = gains.findIndex((gain) => gain > 0);
                if (!line || !ladder || from < 0) return null;
                return (
                  <p key={kept.line} className="text-sm text-text-primary/55">
                    Keeping {lineText(line)} passes on {statFullLabel(ladder)} {keepFrom(ladder, ladder.values[from])},{' '}
                    <span className={FIGURE}>{formatGainSpan(gains[from], gains[gains.length - 1])}</span>.
                  </p>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
