'use client';

import React from 'react';
import Link from 'next/link';
import { LB_SEQ_BADGE_COLORS, stripLBSeqPrefix } from '@/components/leaderboards/constants';
import { getRankTier, RankTier } from '@/lib/calculations/rankTier';
import { LBStatCode } from '@/lib/lb';
import { useGameData } from '@/contexts/GameDataContext';
import { WeaponHoverCard } from '@/components/weapon/WeaponHoverCard';

export interface RankBoard {
  /** Standing key `weaponId:trackKey`, which AdjustRankingButton matches to find the active board */
  key: string;
  rank: number;
  total: number;
  topPercent: number;
  tier: RankTier;
  weaponId: string;
  weaponName: string;
  weaponIcon?: string;
  weaponElement?: string;
  sequence: number;
  trackKey: string;
  trackLabel: string;
  erBracket?: number;
  damage?: number;
  stats?: Record<LBStatCode, number>;
}

export interface RankLoadoutIcon {
  key: string;
  src: string;
  label: string;
  wrap?: (trigger: React.ReactNode) => React.ReactNode;
}

export interface RankTeamMember {
  id: string;
  name: string;
  head?: string;
  sequence: number;
  isLead?: boolean;
  loadoutIcons: RankLoadoutIcon[];
}

interface RankModuleProps {
  board: RankBoard | null;
  team?: RankTeamMember[];
  loading?: boolean;
  /** Leaderboard deep link for the shown board, which makes the grade and the board identity one link */
  boardHref?: string | null;
}

const formatNumber = (value: number): string => Math.round(value).toLocaleString();
/** Abbreviates at five digits, so the line survives boards growing 100x */
const formatTotal = (value: number): string => {
  if (value < 10_000) return formatNumber(value);
  const thousands = value / 1000;
  const text = thousands >= 100 ? Math.round(thousands).toString() : thousands.toFixed(1).replace(/\.0$/, '');
  return `${text}k`;
};
/** Precision scaled to real granularity, since the largest board at ~2k builds moves in ~0.05% steps */
const formatPct = (value: number): string => {
  if (value < 0.01) return '<0.01';
  if (value < 10) return value.toFixed(2);
  return value.toFixed(1);
};

const cleanBoardTrackLabel = (board: RankBoard): string => (
  stripLBSeqPrefix(board.trackLabel || board.trackKey).replace(/\s+S\d+$/u, '')
);

/** Badge and gear icons sit on the portrait itself, so the support unit stays compact and clear of the module border */
const SupportAvatar: React.FC<{ member: RankTeamMember }> = ({ member }) => (
  <div
    role="img"
    aria-label={member.name}
    title={member.name}
    className="relative h-11 w-11 rounded-lg border border-white/16 bg-black/45 bg-cover bg-center bg-no-repeat shadow-[0_4px_12px_rgba(0,0,0,0.4)]"
    style={member.head ? { backgroundImage: `url("${member.head}")` } : undefined}
  >
    {member.sequence > 0 && (
      <span
        className="absolute -top-1 -right-1 rounded-full bg-[#0d1017]/95 shadow-[0_2px_6px_rgba(0,0,0,0.55)]"
        aria-label={`Sequence ${member.sequence}`}
      >
        <span className={`block rounded-full border px-1 py-0.5 text-[9px] leading-none font-bold tracking-wide ${LB_SEQ_BADGE_COLORS[member.sequence]}`}>
          S{member.sequence}
        </span>
      </span>
    )}
    {member.loadoutIcons.length > 0 && (
      <div className="absolute -bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-0.5">
        {member.loadoutIcons.slice(0, 3).map((icon) => {
          const trigger = (
            <div
              role="img"
              aria-label={icon.label}
              title={icon.label}
              className="h-4 w-4 rounded border border-white/14 bg-black/80 bg-cover bg-center bg-no-repeat shadow-[0_2px_5px_rgba(0,0,0,0.5)]"
              style={{ backgroundImage: `url("${icon.src}")` }}
            />
          );
          return (
            <React.Fragment key={icon.key}>
              {icon.wrap ? icon.wrap(trigger) : trigger}
            </React.Fragment>
          );
        })}
      </div>
    )}
  </div>
);

export const RankModule: React.FC<RankModuleProps> = ({ board, team = [], loading = false, boardHref = null }) => {
  const { getWeapon } = useGameData();
  const tierStyle = board ? getRankTier(board.topPercent) : null;
  const rankColor = tierStyle?.textColor ?? 'rgba(224,224,224,0.4)';
  const rankGlow = tierStyle?.glow;
  // The card itself already names the lead, so this strip stays on board and supports
  const supports = team.filter((member) => !member.isLead);
  const empty = !loading && !board;
  const boardSeqClass = board && board.sequence > 0
    ? LB_SEQ_BADGE_COLORS[board.sequence]
    : 'border-white/14 bg-black/35 text-text-primary/55';
  const boardWeapon = getWeapon(board?.weaponId ?? null);
  const boardWeaponTrigger = board?.weaponIcon ? (
    /* A div, not a span, so the export keeps the 44px frame
       snapdom strips `width` from inline tags that carry content and never restores it on a flex child, collapsing this to 32px */
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-black/40 shadow-[0_5px_14px_rgba(0,0,0,0.35)]">
      <span
        role="img"
        aria-label={board.weaponName}
        className="h-8 w-8 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url("${board.weaponIcon}")` }}
      />
    </div>
  ) : null;

  return (
    <div
      className="panel-glass relative flex h-22.5 w-fit max-w-105 items-stretch gap-2.5 overflow-visible py-2.5 pr-3.5 pl-4"
    >
      {/* Tier-tinted glow bloom behind the hero number, reinforcing the tier-colored percentile */}
      {rankGlow && !loading && board && (
        <span
          className="pointer-events-none absolute top-1/2 left-4 h-14 w-14 -translate-y-1/2 rounded-full opacity-36 blur-2xl"
          style={{ background: rankGlow }}
        />
      )}

      {/* Grade and board identity are one target, the board this rank was measured on
          As a link it lights the track label and rank on hover and puts the board URL in the status bar
          Supports stay outside it because they carry their own hover cards */}
      {(() => {
        const zones = (
          <>
      {/* Zone 1, the grade: tier-colored percentile above the absolute rank */}
      {/* min-w, not w, so four-digit ranks widen the column instead of wrapping the total under the rank */}
      <div className="relative flex min-w-20 shrink-0 flex-col justify-center">
        {empty ? (
          <span className="font-gowun text-[18px] font-bold whitespace-nowrap text-text-primary/30">Not ranked</span>
        ) : (
          <>
            <div className="mb-1 font-ropa text-[9px] leading-none tracking-[0.2em] text-text-primary/40 uppercase">
              top
            </div>
            <div className="flex items-baseline gap-1">
              <span
                className="font-gowun text-[25px] leading-none font-bold tabular-nums"
                style={{ color: rankColor, textShadow: rankGlow ? `0 0 16px ${rankGlow}` : undefined }}
              >
                {loading || !board ? '-' : formatPct(board.topPercent)}
              </span>
              {!loading && board && (
                <span className="font-gowun text-sm leading-none font-bold" style={{ color: rankColor }}>
                  %
                </span>
              )}
            </div>
            {!loading && board && (
              <div className="mt-1.5 flex items-baseline gap-1 font-gowun whitespace-nowrap tabular-nums">
                <span className="text-sm leading-none font-bold text-text-primary/70 transition-colors group-hover/board:text-accent">
                  #{formatNumber(board.rank)}
                </span>
                <span className="text-3xs text-text-primary/40">/ {formatTotal(board.total)}</span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Board identity: weapon and promoted track, with sequence and ER bracket underneath */}
      {!empty && (
        <div className="flex min-w-0 items-center gap-2.5">
          {boardWeapon && boardWeaponTrigger ? (
            <WeaponHoverCard
              placement="top"
              triggerClassName="flex"
              weapon={boardWeapon}
              weaponRank={1}
            >
              {boardWeaponTrigger}
            </WeaponHoverCard>
          ) : boardWeaponTrigger}
          {board && !loading && (
            /* The module is w-fit, so this column sits at max-content and takes the label's width */
            <div className="flex min-w-fit flex-col justify-center gap-1.5">
              <div className="-mx-2 -my-1.5 max-w-44 truncate px-2 py-1.5 font-ropa text-[13px] leading-none tracking-[0.08em] text-text-primary/90 uppercase decoration-accent/70 underline-offset-4 transition-colors group-hover/board:text-accent group-hover/board:underline">
                {cleanBoardTrackLabel(board)}
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] leading-none font-bold tracking-wide ${boardSeqClass}`}>
                  S{board.sequence}
                </span>
                {(board.erBracket ?? 0) > 0 && (
                  <span className="font-ropa text-3xs leading-none tracking-[0.12em] text-text-primary/45 uppercase">
                    {board.erBracket}% ER
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
          </>
        );
        const zoneClass = 'flex min-w-0 items-stretch gap-2.5';
        return boardHref && board && !loading ? (
          <Link
            href={boardHref}
            title={`View on the ${cleanBoardTrackLabel(board)} S${board.sequence} leaderboard`}
            className={`group/board ${zoneClass} rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/75`}
          >
            {zones}
          </Link>
        ) : (
          <div className={zoneClass}>{zones}</div>
        );
      })()}

      {/* Supports for the active board, lead omitted */}
      {supports.length > 0 && (
        <div className="ml-1 flex shrink-0 items-center gap-3">
          {supports.map((member) => (
            <SupportAvatar key={member.id} member={member} />
          ))}
        </div>
      )}
    </div>
  );
};
