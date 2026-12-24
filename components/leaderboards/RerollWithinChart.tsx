'use client';

import React, { useState } from 'react';
import { formatTransducers } from '@/lib/rerolls';

interface RerollWithinChartProps {
  /** Chance every wanted stat is held within n transducers, indexed by n from 0 */
  within: number[];
  /** Mean transducers the plan takes */
  average: number;
}

const WIDTH = 360;
const HEIGHT = 136;
const PAD = { left: 34, right: 12, top: 16, bottom: 22 };
/** Budgets a reader plans by, called out on the curve */
const BUDGETS = [25, 50, 100];
const SERIES_STROKE = 'var(--color-accent-hover)';
const SERIES_FILL = 'color-mix(in srgb, var(--color-accent) 14%, transparent)';
const CHROME_STROKE = 'color-mix(in srgb, var(--color-text-primary) 14%, transparent)';
const MARK_STROKE = 'color-mix(in srgb, var(--color-text-primary) 34%, transparent)';

/** "63%" for a chance, the ends printed as bounds because a rounded 0% or 100% claims a certainty the plan never has */
function formatShare(share: number): string {
  if (share > 0 && share < 0.005) return '<1%';
  if (share < 1 && share >= 0.995) return '>99%';
  return `${Math.round(share * 100)}%`;
}

/**
 * Chance a planned reroll has landed by a given spend, a step for every roll bought
 *
 * The three budgets are labelled on the curve, so the figures read without a pointer
 */
export const RerollWithinChart: React.FC<RerollWithinChartProps> = ({ within, average }) => {
  const [focus, setFocus] = useState<number | null>(null);
  const span = within.length - 1;
  if (span < 1) return null;

  const x = (n: number): number => PAD.left + (n / span) * (WIDTH - PAD.left - PAD.right);
  const y = (share: number): number => PAD.top + (1 - share) * (HEIGHT - PAD.top - PAD.bottom);
  const floor = y(0);
  // The chance only moves when a roll is bought, so the line holds flat between rolls rather than sloping through them
  const steps = within.map((share, n) => `${n === 0 ? 'M' : 'H'}${x(n).toFixed(1)}${n === 0 ? `,${y(share).toFixed(1)}` : ''}V${y(share).toFixed(1)}`).join('');
  const budgets = BUDGETS.filter((n) => n <= span);
  const summary = budgets.map((n) => `${formatShare(within[n])} within ${n}`).join(', ');

  const track = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * WIDTH;
    setFocus(Math.round(Math.min(1, Math.max(0, (at - PAD.left) / (WIDTH - PAD.left - PAD.right))) * span));
  };
  const step = (event: React.KeyboardEvent<SVGSVGElement>) => {
    const move = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (move === 0) return;
    event.preventDefault();
    setFocus(Math.min(span, Math.max(0, (focus ?? Math.round(average)) + move * (event.shiftKey ? 10 : 1))));
  };
  // The average is marked only where its label clears the budget labels on the axis
  const marksAverage = average <= span && budgets.every((n) => Math.abs(n - average) >= 9);

  return (
    <figure className="space-y-1">
      <figcaption className="flex items-baseline justify-between gap-3 text-xs text-text-primary/55">
        <span>Chance it has landed within a spend</span>
        <span className="font-gowun tabular-nums text-text-primary/78" aria-live="polite">
          {focus === null ? '' : `${focus} transducers, ${formatShare(within[focus])}`}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Chance the reroll has landed: ${summary} transducers. Averages ${formatTransducers(average)}.`}
        tabIndex={0}
        onPointerMove={track}
        onPointerLeave={() => setFocus(null)}
        onKeyDown={step}
        onBlur={() => setFocus(null)}
        className="block w-full touch-pan-y rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        {[0, 0.5, 1].map((share) => (
          <g key={share}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(share)} y2={y(share)} stroke={CHROME_STROKE} strokeWidth={1} />
            <text x={PAD.left - 6} y={y(share) + 3.5} textAnchor="end" className="fill-text-primary/55 text-[10px] tabular-nums">
              {share * 100}%
            </text>
          </g>
        ))}
        {budgets.map((n) => (
          <text key={n} x={x(n)} y={HEIGHT - 6} textAnchor="middle" className="fill-text-primary/55 text-[10px] tabular-nums">
            {n}
          </text>
        ))}

        <path d={`${steps}V${floor.toFixed(1)}H${x(0).toFixed(1)}Z`} fill={SERIES_FILL} />
        <path d={steps} fill="none" stroke={SERIES_STROKE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {marksAverage && (
          <g>
            <line x1={x(average)} x2={x(average)} y1={PAD.top} y2={floor} stroke={MARK_STROKE} strokeWidth={1} />
            <text x={x(average)} y={HEIGHT - 6} textAnchor="middle" className="fill-text-primary/78 text-[10px]">avg</text>
          </g>
        )}

        {budgets.map((n) => (
          <g key={n}>
            <circle cx={x(n)} cy={y(within[n])} r={4} fill={SERIES_STROKE} stroke="var(--color-background-secondary)" strokeWidth={2} />
            {/* Above the dot, or under it where the curve has reached the top edge */}
            <text
              x={x(n)}
              y={y(within[n]) < PAD.top + 14 ? y(within[n]) + 17 : y(within[n]) - 9}
              textAnchor={n === budgets[budgets.length - 1] ? 'end' : 'middle'}
              dx={n === budgets[budgets.length - 1] ? 6 : 0}
              className="fill-text-primary font-gowun text-[11px] tabular-nums"
            >
              {formatShare(within[n])}
            </text>
          </g>
        ))}

        {focus !== null && (
          <g pointerEvents="none">
            <line x1={x(focus)} x2={x(focus)} y1={PAD.top} y2={floor} stroke={MARK_STROKE} strokeWidth={1} />
            <circle cx={x(focus)} cy={y(within[focus])} r={4} fill="var(--color-text-primary)" stroke="var(--color-background-secondary)" strokeWidth={2} />
          </g>
        )}
      </svg>
    </figure>
  );
};
