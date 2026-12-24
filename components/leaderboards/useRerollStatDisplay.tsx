'use client';

import React, { useCallback, useMemo } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { isPercentStat } from '@/lib/constants/statMappings';
import { getEchoSubstatShortLabel } from '@/lib/echoStatLabels';
import { LBSubstatLadder } from '@/lib/lb';
import { formatStatRoll } from '@/components/echo/StatTierBars';

/** How the Substat upgrades panel names and draws a substat and its rolls */
export function useRerollStatDisplay() {
  const { statIcons, statTranslations } = useGameData();
  const { t } = useLanguage();

  const statFullLabel = useCallback((ladder: LBSubstatLadder): string => (
    statTranslations?.[ladder.name] ? t(statTranslations[ladder.name]) : ladder.name
  ), [statTranslations, t]);
  const statLabel = useCallback((ladder: LBSubstatLadder): string => (
    getEchoSubstatShortLabel(statFullLabel(ladder))
  ), [statFullLabel]);
  const statIcon = useCallback((ladder: LBSubstatLadder): React.ReactNode => {
    const icon = statIcons?.[ladder.name] ?? statIcons?.[ladder.name.replace('%', '')];
    return icon
      ? <img src={icon} alt="" className="h-4 w-4 shrink-0 object-contain" />
      : <span className="h-4 w-4 shrink-0 rounded bg-white/12" />;
  }, [statIcons]);
  const rollLabel = useCallback((ladder: LBSubstatLadder, value: number): string => (
    formatStatRoll(value, isPercentStat(ladder.name))
  ), []);
  /** "8.6%+" for the lowest roll worth keeping, the top roll alone printing bare */
  const keepFrom = useCallback((ladder: LBSubstatLadder, value: number): string => (
    value === ladder.values[ladder.values.length - 1] ? rollLabel(ladder, value) : `${rollLabel(ladder, value)}+`
  ), [rollLabel]);

  return useMemo(
    () => ({ statFullLabel, statLabel, statIcon, rollLabel, keepFrom }),
    [statFullLabel, statLabel, statIcon, rollLabel, keepFrom],
  );
}
