'use client';

import React, { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { getSubstatTierInfo } from '@/lib/calculations/substatTiers';
import { getBuildRerollTarget, LBRerollTarget, LBRerollWant, LBSubstatLadder } from '@/lib/lb';
import {
  RerollLine, RerollPick, RerollRow, TRANSDUCER_LIMIT,
  formatChance, formatGain, formatGainSpan, formatShare, formatTransducers, rerollPath, RerollStep,
} from '@/lib/rerolls';
import { EchoFlow, EchoFlowCard, EchoFlowLine } from '@/components/echo/EchoFlow';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { statusRampColor } from './constants';
import { transportError, useKeyedResource } from './useKeyedResource';
import { useRerollStatDisplay } from './useRerollStatDisplay';

interface RerollWorkbenchProps {
  buildId: string;
  weaponId: string;
  trackKey: string;
  row: RerollRow;
  ladders: LBSubstatLadder[];
  /** The build's board Score, which gains are shares of */
  score: number;
  /** The build's Energy Regen % */
  energyRegen: number;
  /** Gain that takes the full green, the strongest reroll listed, so the tint matches the list's */
  gainScale: number;
}

/** A priced reroll with the lines it was priced for */
interface ShownReroll {
  key: string;
  target: LBRerollTarget;
  keep: number[];
  wants: Record<number, LBRerollWant>;
}

const FIGURE = 'font-gowun tabular-nums';
const LABEL = 'text-xs text-text-primary/55';
const WAY_GRID = 'grid grid-cols-[1rem_minmax(0,1fr)_4rem_6.5rem] items-center gap-x-3 px-2.5';
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60';
const ROLL = 'inline-flex h-10 cursor-pointer items-center rounded px-2 leading-none tabular-nums transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/60 md:h-8';
/** Transducer counts the chance of being done is read at */
const BUDGETS = [10, 25, 50, 100];

/** Lines locked and stats wanted when a row lb prices no reroll on opens */
function weakestLines(lines: RerollLine[]): number[] {
  const weak = lines.filter((line) => !line.useful);
  if (weak.length > 0 && weak.length < lines.length) return weak.map((line) => line.line);
  // A reroll locks and redraws at least one line each, so a full echo opens its least valuable line and a dead one keeps its best
  const byWorth = [...lines].sort((a, b) => a.worth - b.worth);
  return (weak.length === 0 ? byWorth.slice(0, 1) : byWorth.slice(0, -1)).map((line) => line.line);
}

const sameWay = (keep: number[], wants: Record<number, LBRerollWant>, pick: RerollPick): boolean => {
  const listed = (entries: Record<number, LBRerollWant>): string => (
    Object.values(entries).map((want) => `${want.stat}@${want.min}`).sort().join()
  );
  return keep.join() === pick.keep.join() && listed(wants) === listed(pick.wants);
};

/** One echo's reroll planned in place under its row: which lines to lock, what to land on the rest, and what that takes */
export const RerollWorkbench: React.FC<RerollWorkbenchProps> = ({
  buildId, weaponId, trackKey, row, ladders, score, energyRegen, gainScale,
}) => {
  const { statFullLabel, statLabel, statIcon, rollLabel, keepFrom } = useRerollStatDisplay();
  const { lines } = row;
  const [keep, setKeep] = useState<number[]>(() => {
    if (row.pick) return row.pick.keep;
    const open = weakestLines(lines);
    return lines.map((line) => line.line).filter((line) => !open.includes(line));
  });
  const [wants, setWants] = useState<Record<number, LBRerollWant>>(row.pick?.wants ?? {});
  // Setting lines by hand is the way in only where lb lists no way to roll the echo
  const [custom, setCustom] = useState(row.ways.length === 0);

  const ladderByStat = useMemo(() => new Map(ladders.map((ladder) => [ladder.stat, ladder])), [ladders]);
  const open = lines.filter((line) => !keep.includes(line.line));
  const wantList = open.flatMap((line) => (wants[line.line] ? [wants[line.line]] : []));
  // A reroll locks at least one line and redraws at least one, so only such a set is priced
  const priced = open.length > 0 && keep.length > 0;
  const key = [
    buildId, weaponId, trackKey, row.key, row.slot, keep.join('.'), wantList.map((want) => `${want.stat}@${want.min}`).join('.'),
  ].join(':');
  const resource = useKeyedResource<LBRerollTarget | null>({
    key,
    enabled: priced,
    fetch: (signal) => getBuildRerollTarget(
      buildId, weaponId, trackKey, { echo: row.slot, echoKey: row.echoKey, keep, wants: wantList }, signal,
    ),
    errorMessage: transportError('Failed to price this reroll'),
  });
  // The last priced reroll stays on screen, dimmed, while the next one loads, so the readout never collapses mid-edit
  // It keeps the lines it was priced for, or its plan would be drawn on the next reroll's
  const [shown, setShown] = useState<ShownReroll | null>(null);
  if (resource.data && shown?.key !== key) setShown({ key, target: resource.data, keep, wants });
  const target = priced ? shown?.target ?? null : null;
  const stale = shown?.key !== key;
  const fade = `transition-opacity duration-150 ${stale && priced ? 'opacity-60' : ''}`;

  /** Share of the build's Score a result adds over what it has to beat */
  const gainOf = (result: number): number => (result - row.beat) / score;
  const gainsByStat = new Map((target?.shape.stats ?? []).map((stat) => [stat.stat, stat.scores.map(gainOf)]));
  const keptStats = new Set(lines.filter((line) => keep.includes(line.line)).map((line) => line.ladder?.stat));

  const wantsBeside = (line: RerollLine): Record<number, LBRerollWant> => (
    Object.fromEntries(Object.entries(wants).filter(([position]) => Number(position) !== line.line))
  );
  /** Locks an open line, or opens a locked one with nothing wanted on it yet */
  const toggle = (line: RerollLine) => {
    if (keep.includes(line.line)) {
      setKeep(keep.filter((kept) => kept !== line.line));
      return;
    }
    setKeep([...keep, line.line].sort((a, b) => a - b));
    // A locked line's stat can no longer land on another
    setWants(Object.fromEntries(Object.entries(wantsBeside(line)).filter(([, want]) => want.stat !== line.ladder?.stat)));
  };
  /** Sets the stat an open line should land, where an empty stat takes anything */
  const choose = (line: RerollLine, stat: string) => {
    const ladder = ladderByStat.get(stat);
    if (!ladder) {
      setWants(wantsBeside(line));
      return;
    }
    // Opens at the lowest roll that gains
    const from = gainsByStat.get(stat)?.findIndex((gain) => gain > 0) ?? -1;
    setWants({ ...wantsBeside(line), [line.line]: { stat, min: ladder.values[Math.max(0, from)] } });
  };

  const shownWants = Object.values(shown?.wants ?? {});
  /** "ATK% 9.4%+" */
  const wantText = (want: LBRerollWant): string => {
    const ladder = ladderByStat.get(want.stat);
    return ladder ? `${statFullLabel(ladder)} ${keepFrom(ladder, want.min)}` : want.stat;
  };
  const statText = (stat: string): string => {
    const want = shownWants.find((entry) => entry.stat === stat);
    return want ? wantText(want) : stat;
  };
  const joined = (parts: string[], word: string): string => (
    parts.length < 3 ? parts.join(` ${word} `) : `${parts.slice(0, -1).join(', ')} ${word} ${parts[parts.length - 1]}`
  );
  const acceptText = (accept: string[][]): string => joined(accept.map((stats) => joined(stats.map(statText), 'with')), 'or');
  /** What the gold lines of a step cannot say, null where each of them is enough alone */
  const acceptNote = (accept: string[][]): string | null => {
    if (accept.every((stats) => stats.length === 1)) return null;
    return accept.length === 1 ? 'All in one roll' : `Accept ${acceptText(accept)}`;
  };

  const wanted = target?.wanted ?? null;
  const steps = wanted ? rerollPath(wanted.plan, (stat) => {
    const want = shownWants.find((entry) => entry.stat === stat);
    const ladder = ladderByStat.get(stat);
    return want && ladder ? ladder.odds.slice(ladder.values.indexOf(want.min)).reduce((sum, odds) => sum + odds, 0) : 0;
  }) : [];
  const gainMin = wanted ? gainOf(wanted.scoreMin) : 0;
  const gainMax = wanted ? gainOf(wanted.scoreMax) : 0;

  // Where the build stands with only some of the wanted stats landed, for a player who runs out part way
  const stopKey = (held: string[]): string => [...held].sort().join('+');
  const partWay = steps.flatMap((step) => step.accept.map((stats) => [...step.holding, ...stats]))
    .filter((held, index, all) => (
      held.length > 1 && held.length < shownWants.length && all.findIndex((other) => stopKey(other) === stopKey(held)) === index
    ));
  const stops = useKeyedResource<Map<string, [number, number] | null>>({
    key: shown && partWay.length > 0 ? shown.key : '',
    enabled: !stale,
    fetch: async (signal) => new Map(await Promise.all(partWay.map(async (held): Promise<[string, [number, number] | null]> => {
      const part = await getBuildRerollTarget(buildId, weaponId, trackKey, {
        echo: row.slot, echoKey: row.echoKey, keep: shown?.keep ?? [], wants: shownWants.filter((want) => held.includes(want.stat)),
      }, signal);
      return [stopKey(held), part?.wanted ? [part.wanted.scoreMin, part.wanted.scoreMax] : null];
    }))),
    errorMessage: transportError('Failed to price the steps'),
  });
  /** Lowest and highest gain with only `held` landed, null when it cannot be priced and undefined while it loads */
  const stopGain = (held: string[]): [number, number] | null | undefined => {
    if (held.length === shownWants.length) return [gainMin, gainMax];
    if (held.length > 1) {
      const scores = stops.data?.get(stopKey(held));
      if (scores) return [gainOf(scores[0]), gainOf(scores[1])];
      return stops.data || stops.error ? null : undefined;
    }
    // The target already prices each stat landing alone
    const gains = gainsByStat.get(held[0]);
    const from = ladderByStat.get(held[0])?.values.indexOf(shownWants.find((want) => want.stat === held[0])?.min ?? NaN) ?? -1;
    return gains && from >= 0 ? [gains[from], gains[gains.length - 1]] : null;
  };
  const rank = wanted && wanted.rankMax > 0
    ? [...new Set([wanted.rankMin || target?.currentRank || wanted.rankMax, wanted.rankMax])].map((entry) => `#${entry.toLocaleString()}`).join('–')
    : null;
  const energyAfter = lines.filter((line) => shown && !shown.keep.includes(line.line)).reduce(
    (total, line) => total - (line.ladder?.stat === 'energy_regen' ? line.value : 0),
    row.energyRegen + (shownWants.find((want) => want.stat === 'energy_regen')?.min ?? 0),
  );
  // A listed way already says so on its own row
  const weakensBuild = custom && row.echoKey === '' && wantList.length > 1 && open.some((line) => line.useful);

  // What an open line can land that gains, strongest first, each with the chance one roll lands it at a gaining roll
  const freeLine = open.find((line) => !wants[line.line]);
  const landings = [...gainsByStat].flatMap(([stat, gains]) => {
    const ladder = ladderByStat.get(stat);
    const from = gains.findIndex((gain) => gain > 0);
    if (!target || !ladder || from < 0) return [];
    const landing = ladder.odds.slice(from).reduce((sum, odds) => sum + odds, 0);
    return [{
      want: { stat, min: ladder.values[from] },
      ladder,
      low: gains[from],
      high: gains[gains.length - 1],
      // Each redrawn slot draws a different stat, so a stat lands on one of them `lines` in `pool`
      chance: target.shape.pool > 0 ? (target.shape.lines.length * landing) / target.shape.pool : 0,
    }];
  }).sort((a, b) => b.high - a.high).slice(0, 5);

  const figure = (label: string, value: React.ReactNode, style?: React.CSSProperties): React.ReactNode => (
    <div>
      <dt className={LABEL}>{label}</dt>
      <dd className={`${FIGURE} text-lg text-text-primary`} style={style}>{value}</dd>
    </div>
  );

  /** What an open line rerolls into: the stat to land, then the lowest roll of it to accept */
  const picker = (line: RerollLine, name: string): React.ReactNode => {
    const want = wants[line.line];
    const wantLadder = want ? ladderByStat.get(want.stat) : undefined;
    const taken = new Set(Object.values(wantsBeside(line)).map((entry) => entry.stat));
    const options = ladders
      .filter((ladder) => !taken.has(ladder.stat) && !keptStats.has(ladder.stat))
      .map((ladder) => ({ ladder, gains: gainsByStat.get(ladder.stat) }))
      .sort((a, b) => (b.gains?.[b.gains.length - 1] ?? -1) - (a.gains?.[a.gains.length - 1] ?? -1));
    return (
      <div className="flex flex-wrap items-center gap-2 px-2.5 pb-2.5">
        <span className="relative block min-w-44 flex-1">
          {/* The native select sits unseen over its own face, so the face shows an icon and the list keeps the gains */}
          <select
            value={want?.stat ?? ''}
            onChange={(event) => choose(line, event.target.value)}
            aria-label={`Stat to land in place of ${name}`}
            className="peer absolute inset-0 z-10 h-full w-full cursor-pointer bg-background text-text-primary opacity-0"
          >
            <option value="">Any stat</option>
            {options.map(({ ladder, gains }) => (
              <option key={ladder.stat} value={ladder.stat}>
                {statFullLabel(ladder)}
                {gains ? ` (${formatGainSpan(gains[0], gains[gains.length - 1])})` : ''}
              </option>
            ))}
          </select>
          <span
            aria-hidden
            className="flex h-10 items-center gap-2 rounded border border-border bg-background pr-8 pl-2.5 text-text-primary transition-colors duration-150 peer-hover:border-text-primary/35 peer-focus-visible:border-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/60 md:h-8"
          >
            {wantLadder && statIcon(wantLadder)}
            <span className="truncate">{wantLadder ? statFullLabel(wantLadder) : 'Any stat'}</span>
          </span>
          <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-text-primary/55" />
        </span>
        {want && wantLadder && (
          <fieldset className="flex flex-wrap">
            <legend className="sr-only">Lowest roll of {statFullLabel(wantLadder)} to accept</legend>
            {wantLadder.values.map((value) => {
              const picked = value === want.min;
              return (
                <label
                  key={value}
                  className={`${ROLL} ${picked ? 'bg-white/10' : 'text-text-primary/60 hover:text-text-primary'}`}
                  style={picked ? { color: getSubstatTierInfo(value, wantLadder.values)?.color } : undefined}
                >
                  <input
                    type="radio"
                    name={`accept-from-${row.key}-${line.line}`}
                    className="sr-only"
                    checked={picked}
                    onChange={() => setWants({ ...wants, [line.line]: { stat: want.stat, min: value } })}
                  />
                  {keepFrom(wantLadder, value)}
                </label>
              );
            })}
          </fieldset>
        )}
      </div>
    );
  };

  /** One line of a step: locked, worth accepting, or still open */
  const stepLine = (line: RerollLine, step: RerollStep | null): React.ReactNode => {
    const want = shown?.wants[line.line];
    const wantLadder = want ? ladderByStat.get(want.stat) : undefined;
    const kept = shown?.keep.includes(line.line) === true;
    if (!step || kept) {
      return line.ladder && (
        <EchoFlowLine
          key={line.line}
          tone={kept && !step ? 'plain' : 'quiet'}
          icon={statIcon(line.ladder)}
          label={statFullLabel(line.ladder)}
          shortLabel={statLabel(line.ladder)}
          value={rollLabel(line.ladder, line.value)}
          locked={kept}
        />
      );
    }
    if (!want || !wantLadder) return <EchoFlowLine key={line.line} tone="quiet" label="Any stat" locked={false} />;
    const landed = step.holding.includes(want.stat);
    const accepted = !landed && step.accept.some((stats) => stats.includes(want.stat));
    // "or" on every gold line but the last, where any one of them is enough
    const orNext = accepted && step.accept.every((stats) => stats.length === 1)
      && lines.some((other) => other.line > line.line && step.accept.flat().includes(shown?.wants[other.line]?.stat ?? ''));
    return (
      <EchoFlowLine
        key={line.line}
        tone={accepted ? 'gold' : 'quiet'}
        icon={statIcon(wantLadder)}
        label={statFullLabel(wantLadder)}
        shortLabel={statLabel(wantLadder)}
        value={landed || accepted ? keepFrom(wantLadder, want.min) : 'Later'}
        valueColor={accepted ? getSubstatTierInfo(want.min, wantLadder.values)?.color : undefined}
        locked={landed}
        joiner={orNext ? 'or' : undefined}
        srNote={accepted ? 'accept' : undefined}
      />
    );
  };

  /** Where the whole build stands on accepting each result a step can land, at the lowest roll it accepts */
  const stepFooter = (step: RerollStep): React.ReactNode => {
    const note = acceptNote(step.accept);
    const position = (stats: string[]): number => lines.findIndex((line) => stats.includes(shown?.wants[line.line]?.stat ?? ''));
    return (
      <>
        {note && <div className="pb-1">{note}</div>}
        {[...step.accept].sort((a, b) => position(a) - position(b)).map((stats) => {
          const held = [...step.holding, ...stats];
          const gain = stopGain(held);
          if (gain === null) return null;
          const done = held.length === shownWants.length;
          // A bag echo costs the build nothing until it is worn
          const action = row.echoKey === '' ? 'Stopping' : 'Wearing it';
          const names = joined(stats.flatMap((stat) => ladderByStat.get(stat) ?? []).map(statLabel), 'and');
          return (
            <div key={stats.join('+')} className="flex min-h-5 items-center justify-between gap-x-3">
              {/* Named rather than drawn, since a stat's icon beside a loss reads as losing that stat */}
              {done || step.accept.length === 1 ? (
                <span>{done ? 'Goal' : `${action} ${row.echoKey === '' ? 'here' : 'now'}`}</span>
              ) : (
                <span className="min-w-0 truncate" title={names}>
                  <span className="hidden @min-[20rem]/card:inline">{action} with {names}</span>
                  <span className="@min-[20rem]/card:hidden">With {names}</span>
                </span>
              )}
              {gain ? (
                <span className="shrink-0">
                  <span
                    className={`${FIGURE} text-sm leading-none text-text-primary/85`}
                    style={gain[0] > 0 ? { color: statusRampColor(gainScale > 0 ? gain[1] / gainScale : 1) } : undefined}
                  >
                    {done ? formatGainSpan(...gain) : formatGain(gain[0])}
                  </span>
                  <span className="hidden @min-[20rem]/card:inline"> overall</span>
                </span>
              ) : (
                <span className="h-2.5 w-12 shrink-0 animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
              )}
            </div>
          );
        })}
      </>
    );
  };

  /** The stats a way lands: named where there is one, and as the echo tiles print them, icon and roll, where there are more */
  const wayStats = (way: RerollPick): React.ReactNode => {
    const listed = Object.values(way.wants);
    return (
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {listed.map((want) => {
          const ladder = ladderByStat.get(want.stat);
          if (!ladder) return null;
          return (
            <span key={want.stat} className="flex items-center gap-1.5" title={wantText(want)}>
              {statIcon(ladder)}
              <span className={listed.length > 1 ? 'sr-only' : ''}>{statFullLabel(ladder)}</span>
              <span className={FIGURE}>{keepFrom(ladder, want.min)}</span>
            </span>
          );
        })}
      </span>
    );
  };
  const wayOption = (key: string, active: boolean, onPick: () => void, cells: React.ReactNode): React.ReactNode => (
    <label
      key={key}
      className={`${WAY_GRID} min-h-11 cursor-pointer rounded py-2 transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/60 ${active ? 'bg-white/10 text-text-primary' : 'bg-white/4 text-text-primary/78 hover:bg-white/7 hover:text-text-primary'}`}
    >
      <input type="radio" name={`way-${row.key}`} className="sr-only" checked={active} onChange={onPick} />
      <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded-full border ${active ? 'border-accent' : 'border-text-primary/45'}`}>
        {active && <span className="h-2 w-2 rounded-full bg-accent" />}
      </span>
      {cells}
    </label>
  );

  return (
    <div className="grid gap-x-10 gap-y-6 border-t border-border/55 bg-black/20 px-3 pt-4 pb-6 @min-[56rem]:grid-cols-2">
      <div className="min-w-0 space-y-5">
        {row.ways.length > 0 && (
          <fieldset className="min-w-0">
            <legend className="sr-only">Ways to roll it</legend>
            <div aria-hidden className={`${WAY_GRID} ${LABEL} pb-2`}>
              <span className="col-span-2">Pick a way to roll it</span>
              <span className="text-right">Avg. gain</span>
              <span className="text-right">Avg. transducers</span>
            </div>
            <div className="space-y-1">
              {row.ways.map((way) => wayOption(
                way.key,
                !custom && sameWay(keep, wants, way),
                () => { setCustom(false); setKeep(way.keep); setWants(way.wants); },
                <>
                  <span className="min-w-0">
                    {wayStats(way)}
                    {way.risky && <span className="mt-0.5 block text-xs text-text-primary/55">Can be weaker until it is done</span>}
                  </span>
                  <span className={`${FIGURE} text-right`} style={{ color: statusRampColor(gainScale > 0 ? way.gain / gainScale : 1) }}>{formatGain(way.gain)}</span>
                  <span className={`${FIGURE} text-right`}>{formatTransducers(way.transducers)}</span>
                </>,
              ))}
              {wayOption('custom', custom, () => setCustom(true), <span className="col-span-3">Set your own</span>)}
            </div>
          </fieldset>
        )}

        {custom && (
          <div>
          <div className={`mb-2 ${LABEL}`}>Pick which lines to reroll</div>
          <ul className="space-y-1">
            {lines.map((line) => {
              const kept = keep.includes(line.line);
              // A reroll locks at least one line
              const lastKept = kept && keep.length === 1;
              const name = line.ladder ? statFullLabel(line.ladder) : `Line ${line.line + 1}`;
              return (
                // Gold ground marks a useful line that stays, and an open line drops to the dark ground its picker sits on
                <li key={line.line} className={`rounded ${kept && line.useful ? 'bg-accent/14' : 'bg-black/40'}`}>
                  <button
                    type="button"
                    disabled={lastKept}
                    title={lastKept ? 'A reroll locks at least one line' : undefined}
                    onClick={() => toggle(line)}
                    className={`flex h-10 w-full cursor-pointer items-center gap-2 rounded px-2.5 text-left transition-colors duration-150 enabled:hover:bg-white/5 disabled:cursor-not-allowed ${FOCUS} ${kept ? 'text-text-primary/85' : 'text-text-primary/55'}`}
                  >
                    {line.ladder && statIcon(line.ladder)}
                    <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
                    {line.useful && <span className="sr-only">, useful</span>}
                    <span
                      className={`${FIGURE} shrink-0 text-base ${kept ? '' : 'opacity-60'}`}
                      style={line.ladder ? { color: getSubstatTierInfo(line.value, line.ladder.values)?.color } : undefined}
                    >
                      {line.ladder ? rollLabel(line.ladder, line.value) : ''}
                    </span>
                    <span className={`w-14 shrink-0 text-right text-xs ${kept ? 'text-text-primary/55' : 'text-accent-hover'}`}>
                      {kept ? 'Locked' : 'Reroll'}
                    </span>
                  </button>
                  {!kept && picker(line, name)}
                </li>
              );
            })}
          </ul>
          </div>
        )}
      </div>

      <div aria-busy={resource.isLoading} className={`min-w-0 space-y-5 ${fade}`}>
        {!priced && (
          <p className="text-text-primary/78">{open.length === 0 ? 'Pick a line to reroll.' : 'A reroll locks at least one line.'}</p>
        )}
        {priced && resource.error && <ErrorBanner onRetry={resource.retry}>{resource.error}</ErrorBanner>}
        {priced && !resource.error && !target && (
          <div className="animate-pulse space-y-4 motion-reduce:animate-none">
            <div className="h-10 w-72 max-w-full rounded bg-white/10" />
            <div className="h-28 w-full rounded bg-white/8" />
          </div>
        )}

        {priced && !resource.error && target && wanted && (
          <>
            <dl className="flex flex-wrap gap-x-10 gap-y-3">
              {figure('Gain', formatGainSpan(gainMin, gainMax), gainMax > 0 ? { color: statusRampColor(gainScale > 0 ? gainMax / gainScale : 1) } : undefined)}
              {rank && figure('Rank', rank)}
              {figure('Avg. transducers', formatTransducers(wanted.transducers))}
              {Math.abs(energyAfter - energyRegen) > 0.05 && figure('Energy Regen', `${energyRegen.toFixed(1)}% → ${energyAfter.toFixed(1)}%`)}
            </dl>

            <div>
              <div className={`mb-2 ${LABEL}`}>Chance you have it after</div>
              <ul className="grid grid-cols-[max-content_minmax(0,1fr)_max-content] gap-x-3 gap-y-1.5">
                {BUDGETS.filter((budget) => budget < wanted.within.length).map((budget) => (
                  <li key={budget} className="col-span-3 grid grid-cols-subgrid items-center tabular-nums">
                    <span className="text-text-primary/78">{budget} transducers</span>
                    <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-white/8">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${wanted.within[budget] * 100}%` }} />
                    </span>
                    <span className={`${FIGURE} text-right text-text-primary`}>{formatShare(wanted.within[budget])}</span>
                  </li>
                ))}
              </ul>
            </div>

            {(weakensBuild || wanted.transducers > TRANSDUCER_LIMIT) && (
              <p className="text-text-primary/78">
                {weakensBuild && 'This gives up useful lines, so the echo can be weaker until it is done. '}
                {wanted.transducers > TRANSDUCER_LIMIT && `It averages over ${TRANSDUCER_LIMIT} transducers, not recommended.`}
              </p>
            )}
          </>
        )}

        {priced && !resource.error && target && !wanted && (
          landings.length > 0 && freeLine ? (
            <div>
              <div className={`flex justify-between px-2.5 pb-1.5 ${LABEL}`}>
                <span>Worth landing</span>
                <span>Chance a roll</span>
              </div>
              {landings.map((landing) => (
                <button
                  key={landing.ladder.stat}
                  type="button"
                  onClick={() => choose(freeLine, landing.ladder.stat)}
                  className={`grid min-h-10 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_3.5rem] items-center gap-3 rounded px-2.5 text-left text-text-primary transition-colors duration-150 hover:bg-white/3 ${FOCUS}`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {statIcon(landing.ladder)}
                    <span className="truncate">{wantText(landing.want)}</span>
                  </span>
                  <span className={FIGURE} style={{ color: statusRampColor(gainScale > 0 ? landing.high / gainScale : 1) }}>
                    {formatGainSpan(landing.low, landing.high)}
                  </span>
                  <span className={`${FIGURE} text-right text-text-primary/78`}>{formatChance(landing.chance)}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-text-primary/78">Nothing a roll can land here beats this build.</p>
          )
        )}
      </div>

      {wanted && !resource.error && (
        <div className={`min-w-0 @min-[56rem]:col-span-2 ${fade}`}>
          <div className={`mb-2 ${LABEL}`}>How to roll it</div>
          <EchoFlow>
            <EchoFlowCard
              left="Your echo now"
              right={<span className="text-text-primary">Lock {shown?.keep.length} line{shown?.keep.length === 1 ? '' : 's'}</span>}
            >
              {lines.map((line) => stepLine(line, null))}
            </EchoFlowCard>
            {steps.map((step, index) => (
              <EchoFlowCard
                key={step.holding.join('+')}
                left={steps.length > 1 ? `Step ${index + 1}` : 'Accept'}
                right={(
                  <span className="text-text-primary">
                    {step.cost} transducer{step.cost === 1 ? '' : 's'}, {formatChance(step.chance)} chance
                  </span>
                )}
                note={steps.length > 1 && (
                  <>
                    {stepFooter(step)}
                    {step.others.map((other) => (
                      <div key={other.holding.join('+')} className="pt-1.5">
                        If you landed {joined(other.holding.map(statText), 'and')} instead, accept {acceptText(other.accept)}
                      </div>
                    ))}
                  </>
                )}
              >
                {lines.map((line) => stepLine(line, step))}
              </EchoFlowCard>
            ))}
          </EchoFlow>
        </div>
      )}
    </div>
  );
};
