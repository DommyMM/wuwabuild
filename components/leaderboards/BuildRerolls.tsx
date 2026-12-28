'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { useGameData } from '@/contexts/GameDataContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { getSubstatTierInfo } from '@/lib/calculations/substatTiers';
import { LBBuildDetailEntry, LBRerollProjects, LBRerolls, LBRerollWant } from '@/lib/lb';
import { getEchoPaths } from '@/lib/paths';
import { RerollLine, RerollRow, TRANSDUCER_LIMIT, buildRerollModel, formatGain, formatTransducers } from '@/lib/rerolls';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { statusRampColor } from './constants';
import { RerollWorkbench } from './RerollWorkbench';
import { useRerollStatDisplay } from './useRerollStatDisplay';

/** The build's own lines and stat ladders, beside every reroll its player's echoes offer it */
export interface RerollData {
  report: LBRerolls;
  projects: LBRerollProjects;
}

interface BuildRerollsProps {
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  data: RerollData | null;
  buildDetail: LBBuildDetailEntry;
  buildId: string;
  weaponId: string;
  trackKey: string;
}

const FIGURE = 'font-gowun tabular-nums';
const FRAME = 'overflow-hidden rounded-xl border border-border/55 bg-black/25';
const DIVIDER = 'border-t border-border/55';
/** Columns once the panel is wide enough for the lines to sit either side of their arrow, stacked under the echo below that */
const GRID = 'grid items-center gap-x-4 gap-y-2 px-3';
const COLUMNS = '@min-[56rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_1rem_minmax(0,1fr)_5rem_7rem_1.25rem]';
const COLUMNS_RANKED = '@min-[56rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_1rem_minmax(0,1fr)_5rem_4.5rem_7rem_1.25rem]';
const FOCUS = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent/70';
/** A figure's name, printed beside it only where the column heads are gone */
const INLINE_LABEL = 'text-xs text-text-primary/55 @min-[56rem]:hidden';
const FIGURE_CELL = 'flex items-baseline justify-between @min-[56rem]:block @min-[56rem]:text-right';

/** One list of what to do with a player's echoes for this build, where opening a row plans its reroll in place */
export const BuildRerolls: React.FC<BuildRerollsProps> = ({
  isLoading, error, onRetry, data, buildDetail, buildId, weaponId, trackKey,
}) => {
  const { getEcho } = useGameData();
  const { t } = useLanguage();
  const { statFullLabel, statLabel, statIcon, rollLabel } = useRerollStatDisplay();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [showsAll, setShowsAll] = useState(false);

  const panels = buildDetail.buildState.echoPanels;
  const model = useMemo(() => (data ? buildRerollModel(
    data.projects,
    data.report,
    panels.map((panel) => (panel.id ? { echoId: panel.id, phantom: panel.phantom === true } : null)),
  ) : null), [data, panels]);

  const echoName = (echoId: string | null | undefined): string => {
    const echo = echoId ? getEcho(echoId) : null;
    return echo ? t(echo.nameI18n ?? { en: echo.name }) : 'Echo';
  };

  const rows = model?.rows ?? [];
  const leads = rows.filter((row) => row.lead);
  const shown = showsAll ? rows : leads;
  // Gain tint scales to the strongest reroll, since a free swap on an old build would grey out every other row
  const maxGain = rows.reduce((max, row) => (row.kind === 'reroll' ? Math.max(max, row.gain) : max), 0);
  const ranked = rows.some((row) => row.rank > 0);
  const grid = `${GRID} ${ranked ? COLUMNS_RANKED : COLUMNS}`;

  const echoCell = (row: RerollRow): React.ReactNode => {
    const echo = getEcho(row.echoId);
    const name = echoName(row.echoId);
    const useful = `${row.lines.filter((line) => line.useful).length}/5 useful lines`;
    const dropsEnergy = model !== null && row.pick !== null && row.pick.energyRegen < model.energyRegen - 0.05;
    return (
      <span className="flex min-w-0 items-center gap-3 pr-8 @min-[56rem]:pr-0">
        {echo && <img src={getEchoPaths(echo, row.phantom)} alt="" className="h-10 w-10 shrink-0 object-contain" />}
        <span className="min-w-0 space-y-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold text-text-primary" title={name}>{name}</span>
            {row.echoKey !== '' && (
              <span className="shrink-0 rounded bg-white/6 px-1.5 py-1 text-3xs leading-none text-text-primary/65 ring-1 ring-white/8">
                In bag
              </span>
            )}
          </span>
          <span className="block text-xs text-text-primary/55 tabular-nums">
            {row.echoKey === '' ? useful : `${useful}, replaces ${echoName(panels[row.slot]?.id)}`}
          </span>
          {dropsEnergy && (
            <span className="block text-xs text-text-primary/78 tabular-nums">
              Energy Regen drops to {row.pick!.energyRegen.toFixed(1)}%
            </span>
          )}
        </span>
      </span>
    );
  };

  /** A stat's name in full where the column has room, else the short form the tiles use */
  const lineName = (line: RerollLine['ladder']): React.ReactNode => line && (
    <span className="min-w-0 flex-1 truncate" title={statFullLabel(line)}>
      <span className="hidden @min-[84rem]:inline">{statFullLabel(line)}</span>
      <span className="@min-[84rem]:hidden">{statLabel(line)}</span>
    </span>
  );
  const wantRoll = (line: RerollLine, want: LBRerollWant): React.ReactNode => {
    const ladder = data?.report.ladders.find((entry) => entry.stat === want.stat);
    if (!ladder) return null;
    const anyRoll = want.min <= ladder.values[0];
    return (
      <span key={line.line} className="flex h-6 min-w-0 items-center gap-2 text-text-primary">
        {statIcon(ladder)}
        {lineName(ladder)}
        <span
          className={`shrink-0 ${anyRoll ? 'text-text-primary/60' : FIGURE}`}
          style={anyRoll ? undefined : { color: getSubstatTierInfo(want.min, ladder.values)?.color }}
        >
          {anyRoll ? 'any roll' : `${rollLabel(ladder, want.min)}${want.min < ladder.values[ladder.values.length - 1] ? '+' : ''}`}
        </span>
      </span>
    );
  };

  const changeCells = (row: RerollRow): React.ReactNode => {
    const { pick } = row;
    if (!pick) {
      return (
        <span className="text-text-primary/78 @min-[56rem]:col-span-3">
          {row.kind === 'equip' && 'Equip it as it is, no reroll needed'}
          {row.kind === 'tune' && 'Tune its empty line first'}
          {row.kind === 'none' && `Nothing worth rerolling under ${TRANSDUCER_LIMIT} transducers`}
        </span>
      );
    }
    const open = row.lines.filter((line) => !pick.keep.includes(line.line));
    return (
      <>
        <span className="block min-w-0">
          {open.map((line) => (
            <span key={line.line} className="flex h-6 min-w-0 items-center gap-2 text-text-primary/60">
              {line.ladder && statIcon(line.ladder)}
              {lineName(line.ladder)}
              <span className={`shrink-0 ${FIGURE}`}>{line.ladder ? rollLabel(line.ladder, line.value) : ''}</span>
            </span>
          ))}
        </span>
        <span>
          <ArrowRight aria-hidden className="h-4 w-4 rotate-90 text-text-primary/60 @min-[56rem]:rotate-0" />
          <span className="sr-only">into</span>
        </span>
        <span className="block min-w-0">
          {open.map((line) => (
            pick.wants[line.line]
              ? wantRoll(line, pick.wants[line.line])
              : <span key={line.line} className="flex h-6 items-center text-text-primary/55">Any stat</span>
          ))}
        </span>
      </>
    );
  };

  const figureCells = (row: RerollRow): React.ReactNode => {
    if (row.kind === 'none') return <span aria-hidden className={`hidden @min-[56rem]:block ${ranked ? 'col-span-3' : 'col-span-2'}`} />;
    const tint = row.kind === 'reroll' ? (maxGain > 0 ? row.gain / maxGain : 0) : 1;
    return (
      <>
        <span className={FIGURE_CELL}>
          <span className={INLINE_LABEL}>Avg. gain</span>
          <span className={`${FIGURE} text-base`} style={{ color: statusRampColor(tint) }}>{formatGain(row.gain)}</span>
        </span>
        {ranked && (
          <span className={FIGURE_CELL}>
            <span className={INLINE_LABEL}>Rank</span>
            <span className={`${FIGURE} text-base ${row.rank > 0 ? 'text-text-primary' : 'text-text-primary/55'}`}>
              {row.kind === 'tune' ? '' : `#${(row.rank || model?.currentRank || 0).toLocaleString()}`}
            </span>
          </span>
        )}
        <span className={FIGURE_CELL}>
          <span className={INLINE_LABEL}>Avg. transducers</span>
          <span className={`${FIGURE} text-base text-text-primary`}>
            {row.pick ? formatTransducers(row.pick.transducers) : 'Free'}
          </span>
        </span>
      </>
    );
  };

  return (
    <section className="@container pt-2 text-sm" aria-label="Substat upgrades">
      {isLoading && (
        <div className={`${FRAME} animate-pulse divide-y divide-border/45 motion-reduce:animate-none`}>
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex h-16 items-center gap-4 px-3">
              <div className="h-10 w-10 shrink-0 rounded bg-white/10" />
              <div className="h-4 w-48 rounded bg-white/10" />
              <div className="h-4 flex-1 rounded bg-white/8" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && error && <ErrorBanner onRetry={onRetry}>{error}</ErrorBanner>}

      {!isLoading && !error && rows.length === 0 && (
        <div className="py-1 text-text-primary/60">No substat upgrade data available for this board.</div>
      )}

      {!isLoading && !error && model && data && rows.length > 0 && (
        <div className={FRAME}>
          <div aria-hidden className={`${grid} hidden bg-black/30 py-2 text-xs text-text-primary/55 @min-[56rem]:grid`}>
            <span>Echo</span>
            <span>Reroll</span>
            <span />
            <span>Accept</span>
            <span className="text-right">Avg. gain</span>
            {ranked && <span className="text-right">Rank</span>}
            <span className="text-right">Avg. transducers</span>
          </div>

          {leads.length === 0 && !showsAll && (
            <div className={`${DIVIDER} px-3 py-4 text-text-primary/60`}>
              {rows.some((row) => row.pick)
                ? `Every reroll under ${TRANSDUCER_LIMIT} transducers can leave the build weaker until it is done`
                : `Nothing worth rerolling under ${TRANSDUCER_LIMIT} transducers`}
            </div>
          )}

          {shown.map((row) => {
            const isOpen = openKey === row.key;
            const cells = <>{echoCell(row)}{changeCells(row)}{figureCells(row)}</>;
            // A free change has nothing to plan, so only a rerollable echo opens
            const opens = row.kind === 'reroll' || row.kind === 'none';
            return (
              <div key={row.key} className={DIVIDER} data-reroll-echo={row.slot}>
                {opens ? (
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenKey(isOpen ? null : row.key)}
                    className={`${grid} relative min-h-16 w-full cursor-pointer py-3 text-left transition-colors duration-150 hover:bg-white/3 ${FOCUS} ${isOpen ? 'bg-white/4' : ''}`}
                  >
                    {cells}
                    <ChevronDown
                      aria-hidden
                      className={`absolute top-6 right-3 h-4 w-4 text-text-primary/60 transition-transform duration-200 motion-reduce:transition-none @min-[56rem]:static @min-[56rem]:justify-self-end ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                ) : (
                  <div className={`${grid} min-h-16 py-3`}>{cells}</div>
                )}
                {isOpen && (
                  <RerollWorkbench
                    key={`${buildId}:${weaponId}:${trackKey}:${row.key}`}
                    buildId={buildId}
                    weaponId={weaponId}
                    trackKey={trackKey}
                    row={row}
                    ladders={data.report.ladders}
                    score={model.score}
                    energyRegen={model.energyRegen}
                    gainScale={maxGain}
                  />
                )}
              </div>
            );
          })}

          {rows.length > leads.length && (
            <button
              type="button"
              aria-expanded={showsAll}
              onClick={() => setShowsAll(!showsAll)}
              className={`${DIVIDER} h-11 w-full cursor-pointer text-text-primary/65 transition-colors duration-150 hover:bg-white/3 hover:text-text-primary ${FOCUS}`}
            >
              {showsAll ? 'Show the best per slot' : `Show ${rows.length - leads.length} more echoes`}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
