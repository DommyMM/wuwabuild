'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Crown } from 'lucide-react';
import { useGameData } from '@/contexts/GameDataContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { formatCharacterDisplayName } from '@/lib/character';
import { getCachedLeaderboardOverview, primeLeaderboardOverviewCache, readCachedLeaderboardOverview } from '@/lib/leaderboardOverviewCache';
import { buildLeaderboardHref } from '../character/leaderboardCharacterQuery';
import { LBCharacterOverview, LBBoardDisplay } from '@/lib/lb';
import { LB_SEQ_BADGE_COLORS, parseLBSeqLevel, stripLBSeqPrefix } from '../constants';
import { formatReignHoldLabel, formatReignSinceDate } from '../formatters';
import { getWeaponPaths } from '@/lib/paths';
import { LeaderboardOverviewHeader } from './LeaderboardOverviewHeader';
import { EMPTY_OVERVIEW_FILTER, matchesNameQuery, OverviewFilter, OverviewFilterBar } from './OverviewFilterBar';
import { ErrorBanner } from '@/components/ui/ErrorBanner';

/** Overview table grid: # | Character | Team | Entries | Weapon Rankings */
const OVERVIEW_GRID = 'grid-cols-[44px_256px_144px_76px_1fr]';

function overviewSignature(entries: LBCharacterOverview[]): string {
  // `display` is an SSR-only locale fallback, everything else is rendered so it must count or a change reads as stale
  return JSON.stringify(entries, (key, value) => (key === 'display' ? undefined : value));
}

function formatOverviewMetric(value: number): string {
  if (value <= 0) return 'No data';
  return Math.round(value).toLocaleString();
}

interface LeaderboardOverviewClientProps {
  initialData?: LBCharacterOverview[] | null;
  boardDisplay?: LBBoardDisplay | null;
}

export const LeaderboardOverviewClient: React.FC<LeaderboardOverviewClientProps> = ({ initialData, boardDisplay }) => {
  const { getCharacter, getWeapon } = useGameData();
  const { t } = useLanguage();
  const [initialOverview] = useState<LBCharacterOverview[]>(() => initialData ?? readCachedLeaderboardOverview() ?? []);
  const [overview, setOverview] = useState<LBCharacterOverview[]>(initialOverview);
  const [fetchState, setFetchState] = useState<{ isLoading: boolean; isRefreshing: boolean; error: string | null }>(() => ({
    isLoading: initialOverview.length === 0,
    isRefreshing: initialOverview.length > 0,
    error: null,
  }));
  const [filter, setFilter] = useState<OverviewFilter>(EMPTY_OVERVIEW_FILTER);
  // Holds the current signature so the effect can diff without taking overview as a dep
  const overviewSigRef = useRef(overviewSignature(initialOverview));
  // First row per character is the board /leaderboards/{id} opens on, so links to it stay parameter-free
  const defaultTrackByCharacter = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of overview) if (!map.has(entry.id)) map.set(entry.id, entry.trackKey);
    return map;
  }, [overview]);

  useEffect(() => {
    if (initialData) {
      primeLeaderboardOverviewCache(initialData);
      overviewSigRef.current = overviewSignature(initialData);
    }
  }, [initialData]);

  useEffect(() => {
    let cancelled = false;

    // The ISR/local cache is a first-paint seed, not a reason to skip the gateway
    // One deduplicated background request puts freshness on Cloudflare's 10-minute cache, not the hourly HTML window
    void getCachedLeaderboardOverview(true)
      .then((data) => {
        if (cancelled) return;
        // Skip setState when the data is unchanged
        const newSig = overviewSignature(data);
        if (newSig !== overviewSigRef.current) {
          overviewSigRef.current = newSig;
          setOverview(data);
        }
        setFetchState({ isLoading: false, isRefreshing: false, error: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setFetchState({
          isLoading: false,
          isRefreshing: false,
          error: err instanceof Error ? err.message : String(err),
        });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const showSkeleton = fetchState.isLoading;

  const rows = useMemo(() => overview.map((entry, index) => {
    const character = getCharacter(entry.id);
    // boardDisplay survives a background refresh, so a ranking change never shows the raw id
    const charDisplay = boardDisplay?.characters[entry.id] ?? entry.display;
    // Client name once the catalog loads, the server English name before it
    const characterName = character
      ? formatCharacterDisplayName(character, {
          baseName: t(character.nameI18n ?? { en: character.name }),
          roverElement: undefined,
        })
      : charDisplay?.name ?? `Character ${entry.id}`;

    return {
      entry,
      // Place in the full list, so a filtered row keeps its number
      position: index + 1,
      characterName,
      englishName: character?.name ?? charDisplay?.name ?? '',
      element: character?.element?.toLowerCase() || charDisplay?.element || '',
      headSrc: character?.head ?? charDisplay?.head ?? null,
    };
  }), [overview, boardDisplay, getCharacter, t]);

  const visibleRows = rows.filter((row) => (
    (!filter.element || row.element === filter.element.toLowerCase()) &&
    matchesNameQuery(filter.query, [row.characterName, row.englishName])
  ));

  return (
    <div className="bg-background">
      <div className="mx-auto w-full max-w-360 space-y-4 p-3 px-0 md:p-5">
        <section aria-busy={fetchState.isLoading || fetchState.isRefreshing} className="relative overflow-visible rounded-xl border border-border bg-background-secondary px-4 py-2">
          <div className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(circle_at_top,rgba(166,150,98,0.12),transparent_58%)]" />
          <div className="relative">
            <LeaderboardOverviewHeader />
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              {fetchState.isLoading ? 'Loading leaderboard…' : fetchState.isRefreshing ? 'Updating leaderboard…' : ''}
            </span>

            <div className="mt-4 space-y-3 border-t border-border/65 pt-4">
              {fetchState.error && (
                <ErrorBanner>Failed to load leaderboard data: {fetchState.error}</ErrorBanner>
              )}

              <OverviewFilterBar filter={filter} onChange={setFilter} />

              <div className="overflow-x-auto overflow-y-hidden pb-1">
                <div className="w-max min-w-full">
                  <div className="overflow-hidden rounded-lg border border-border bg-background/70">
                    {/* Header matches LeaderboardResultsPanel style */}
                    <div className={`grid ${OVERVIEW_GRID} items-center gap-4 rounded-t-lg border-b border-border bg-background-secondary/95 px-3 text-base text-text-primary`}>
                      <div className="py-2 text-center text-text-primary/55">#</div>
                      <div className="py-2 text-text-primary/70">Leaderboard</div>
                      <div className="py-2 text-center text-text-primary/70">Team</div>
                      <div className="py-2 text-center text-text-primary/70">Entries</div>
                      <div className="py-2 px-1 text-center text-text-primary/70">Weapon Rankings</div>
                    </div>

                    {/* Rows */}
                    <div className="divide-y divide-border/50">
                      {showSkeleton
                        ? Array.from({ length: 8 }).map((_, index) => (
                            <div
                              key={index}
                              className={`grid ${OVERVIEW_GRID} items-center gap-4 px-3 py-3 odd:bg-background/30 even:bg-background-secondary/20`}
                            >
                              <div className="mx-auto h-3 w-5 animate-pulse rounded bg-background-secondary/80" />
                              <div className="flex items-center gap-3">
                                <div className="h-14 w-14 animate-pulse rounded-2xl bg-background-secondary/80" />
                                <div className="space-y-2">
                                  <div className="h-4 w-28 animate-pulse rounded bg-background-secondary/80" />
                                  <div className="h-3 w-20 animate-pulse rounded bg-background-secondary/80" />
                                </div>
                              </div>
                              <div className="flex justify-center gap-1">
                                <div className="h-9 w-9 animate-pulse rounded-xl bg-background-secondary/80" />
                                <div className="h-9 w-9 animate-pulse rounded-xl bg-background-secondary/80" />
                                <div className="h-9 w-9 animate-pulse rounded-xl bg-background-secondary/80" />
                              </div>
                              <div className="mx-auto space-y-2">
                                <div className="h-4 w-12 animate-pulse rounded bg-background-secondary/80" />
                                <div className="h-3 w-10 animate-pulse rounded bg-background-secondary/80" />
                              </div>
                              <div className="flex gap-2">
                                {Array.from({ length: 4 }).map((__, wi) => (
                                  <div key={wi} className="h-14 w-36 animate-pulse rounded-xl bg-background-secondary/80" />
                                ))}
                              </div>
                            </div>
                          ))
                        : visibleRows.map(({ entry, position, characterName, element, headSrc }) => {
                            const totalEntries = entry.totalEntries;

                            const weaponTopByWeaponId = new Map(
                              entry.weapons.map((w) => [w.weaponId, w]),
                            );

                            const defaultWeaponId = entry.weaponIds[0] ?? '';
                            const defaultTrack = defaultTrackByCharacter.get(entry.id) ?? entry.trackKey;
                            const seqLevel = parseLBSeqLevel(entry.trackKey);
                            const cleanTrackLabel = stripLBSeqPrefix(entry.trackLabel);

                            return (
                              <div
                                key={`${entry.id}:${entry.trackKey}`}
                                className={`grid ${OVERVIEW_GRID} items-center gap-4 px-3 py-3 transition-colors odd:bg-background/30 even:bg-background-secondary/20 hover:bg-accent/8`}
                              >
                                {/* # */}
                                <div className="py-2 text-center text-text-primary/55">{position}</div>

                                {/* Character column */}
                                <Link href={buildLeaderboardHref(entry.id, { track: entry.trackKey }, { defaultWeaponId, defaultTrack })} className="flex min-w-0 items-center gap-3">
                                  <div className="relative shrink-0">
                                    {headSrc ? (
                                      <img
                                        src={headSrc}
                                        alt={characterName}
                                        width={56}
                                        height={56}
                                        className="h-14 w-14 object-cover object-top"
                                        loading="lazy"
                                      />
                                    ) : (
                                      <div className="h-14 w-14 shrink-0 rounded-2xl bg-border/30" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className={`truncate text-xl leading-6 font-semibold transition-colors hover:text-accent ${element ? `char-sig ${element}` : 'text-text-primary'}`}>
                                        {characterName}
                                      </span>
                                      {seqLevel > 0 && (
                                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs font-semibold leading-none tracking-wide ${LB_SEQ_BADGE_COLORS[seqLevel]}`}>
                                          S{seqLevel}
                                        </span>
                                      )}
                                    </div>
                                    <div className="truncate text-base leading-tight text-text-primary/70">{cleanTrackLabel}</div>
                                  </div>
                                </Link>

                                {/* Team column */}
                                <div className="flex justify-center gap-1">
                                  {headSrc ? (
                                    <img
                                      src={headSrc}
                                      alt={characterName}
                                      title={characterName}
                                      width={44}
                                      height={44}
                                      className="h-11 w-11 object-cover object-top"
                                      loading="lazy"
                                    />
                                  ) : (
                                    <div className="h-11 w-11 bg-border/30" />
                                  )}
                                  {(entry.teamMembers.length > 0 ? entry.teamMembers : entry.teamCharacterIds.map((charId) => ({ charId }))).map((member, index) => {
                                    const teamChar = getCharacter(member.charId);
                                    const teamFallback = boardDisplay?.characters[member.charId];
                                    const teamHead = teamChar?.head ?? teamFallback?.head ?? null;
                                    const teamName = teamChar?.name ?? teamFallback?.name ?? member.charId;
                                    return teamHead ? (
                                      <img
                                        key={`${member.charId}-${index}`}
                                        src={teamHead}
                                        alt={teamName}
                                        title={teamName}
                                        width={44}
                                        height={44}
                                        className="h-11 w-11 object-cover object-top"
                                        loading="lazy"
                                      />
                                    ) : (
                                      <div key={`${member.charId}-${index}`} className="h-11 w-11 bg-border/25" />
                                    );
                                  })}
                                </div>

                                {/* Total entries */}
                                <div className="text-center">
                                  {totalEntries > 0 ? (
                                    <>
                                      <div className="text-base font-semibold text-text-primary">{totalEntries.toLocaleString()}</div>
                                      <div className="text-3xs uppercase tracking-[0.16em] text-text-primary/35">builds</div>
                                    </>
                                  ) : (
                                    <span className="text-xs text-text-primary/30">-</span>
                                  )}
                                </div>

                                {/* Weapon rankings */}
                                <div className="flex flex-wrap gap-2">
                                  {entry.weaponIds.map((weaponId) => {
                                    const weapon = getWeapon(weaponId);
                                    const weaponFallback = boardDisplay?.weapons[weaponId];
                                    const top = weaponTopByWeaponId.get(weaponId);
                                    const weaponName = weapon ? t(weapon.nameI18n ?? { en: weapon.name }) : weaponFallback?.name ?? weaponId;
                                    const weaponIcon = weapon ? getWeaponPaths(weapon) : weaponFallback?.iconUrl ?? null;
                                    const ownerLabel = top?.owner.username || 'Anonymous';
                                    const hasTopDamage = Boolean(top && top.damage > 0);
                                    const reignHoldLabel = hasTopDamage && top?.reignSince
                                      ? formatReignHoldLabel(top.reignSince)
                                      : null;
                                    const chipTitle = reignHoldLabel && top?.reignSince
                                      ? `${weaponName} · Rank 1 since ${formatReignSinceDate(top.reignSince)}`
                                      : weaponName;

                                    return (
                                      <Link
                                        key={weaponId}
                                        href={buildLeaderboardHref(entry.id, { weaponId, track: entry.trackKey }, {
                                          defaultWeaponId,
                                          defaultTrack,
                                        })}
                                        title={chipTitle}
                                        className="group relative flex min-w-32 flex-1 basis-35 items-center gap-2.5 overflow-hidden rounded-lg border border-accent/15 bg-black/20 px-3 py-2 shadow-[0_2px_8px_rgba(0,0,0,0.25)] transition-[transform,border-color,background-color,box-shadow] hover:-translate-y-0.5 hover:border-accent/35 hover:bg-accent/10 hover:shadow-[0_4px_12px_rgba(0,0,0,0.35)]"
                                      >
                                        {/* Glassmorphic inner highlight */}
                                        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.06)_0%,transparent_50%)] opacity-70 transition-opacity group-hover:opacity-100" />
                                        {weaponIcon ? (
                                          <img
                                            src={weaponIcon}
                                            alt={weaponName}
                                            width={40}
                                            height={40}
                                            className="relative h-10 w-10 shrink-0 object-contain"
                                            loading="lazy"
                                          />
                                        ) : (
                                          <div className="h-10 w-10 shrink-0 rounded bg-border/30" />
                                        )}
                                        <div className="relative flex min-w-0 flex-1 items-center gap-2">
                                          <div className="min-w-0 flex-1">
                                            {hasTopDamage ? (
                                              <div className="text-sm font-semibold leading-tight text-text-primary tabular-nums">
                                                {formatOverviewMetric(top?.damage ?? 0)}
                                              </div>
                                            ) : (
                                              <div className="text-sm font-medium text-text-primary/35">Open board</div>
                                            )}
                                            {/* w-0 min-w-full truncates a long name, since the w-max table would otherwise widen to fit it */}
                                            <div className="mt-0.5 w-0 min-w-full truncate text-xs text-text-primary/50">
                                              {hasTopDamage ? ownerLabel : 'No top run yet'}
                                            </div>
                                          </div>
                                          {reignHoldLabel && (
                                            <span className="flex shrink-0 flex-col items-center gap-1 text-[13px] leading-none text-amber-200/75">
                                              <Crown className="h-3.5 w-3.5 text-amber-300/90" aria-hidden="true" strokeWidth={3} />
                                              <span suppressHydrationWarning>{reignHoldLabel}</span>
                                            </span>
                                          )}
                                        </div>
                                      </Link>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                      {!showSkeleton && overview.length > 0 && visibleRows.length === 0 && (
                        <div className="p-6 text-center text-sm text-text-primary/65">
                          No characters match the current filters.
                        </div>
                      )}
                      {!showSkeleton && overview.length === 0 && (
                        <div className={`grid ${OVERVIEW_GRID} items-center gap-4 px-3 py-8 text-sm text-text-primary/45`}>
                          <div />
                          <div>No leaderboard entries found</div>
                          <div className="text-center text-text-primary/30">-</div>
                          <div className="text-center text-text-primary/30">0</div>
                          <div className="text-text-primary/30">No weapon rankings available yet</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
