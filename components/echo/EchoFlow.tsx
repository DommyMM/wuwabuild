import React from 'react';
import { ChevronRight, Lock } from 'lucide-react';

/** One echo's states side by side with a chevron between, stacked where they do not fit */
export const EchoFlow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="@container">
    <ol className="flex flex-col gap-7 @min-[40rem]:flex-row @min-[40rem]:overflow-x-auto @min-[40rem]:pb-1">
      {React.Children.toArray(children).map((child, index) => (
        <li key={index} className="relative min-w-0 @min-[40rem]:max-w-lg @min-[40rem]:min-w-60 @min-[40rem]:flex-1">
          {index > 0 && (
            <ChevronRight
              aria-hidden
              className="absolute -top-6 left-1/2 h-5 w-5 -translate-x-1/2 rotate-90 text-text-primary/60 @min-[40rem]:top-1/2 @min-[40rem]:-left-6 @min-[40rem]:translate-x-0 @min-[40rem]:-translate-y-1/2 @min-[40rem]:rotate-0"
            />
          )}
          {child}
        </li>
      ))}
    </ol>
  </div>
);

interface EchoFlowCardProps {
  left: React.ReactNode;
  right?: React.ReactNode;
  note?: React.ReactNode;
  children: React.ReactNode;
}

/** One state of the echo: a heading either side, its `EchoFlowLine`s, and an optional note under them */
export const EchoFlowCard: React.FC<EchoFlowCardProps> = ({ left, right, note, children }) => (
  <div className="@container/card h-full w-full min-w-0 rounded-md bg-black/40 p-1 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
    <div className="flex items-baseline justify-between gap-3 px-1.5 pt-1.5 pb-2 text-xs leading-none tabular-nums">
      <span className="text-text-primary/65">{left}</span>
      {right}
    </div>
    <ul className="space-y-0.5">{children}</ul>
    {note && <div className="mx-1.5 mt-1.5 border-t border-white/8 pt-1.5 pb-1 text-xs text-text-primary/65">{note}</div>}
  </div>
);

const LINE_TONES = {
  gold: 'bg-accent/18 text-text-primary',
  plain: 'text-text-primary/85',
  quiet: 'text-text-primary/45',
};

interface EchoFlowLineProps {
  /** `gold` is what lands here, `quiet` is what the state leaves alone */
  tone: keyof typeof LINE_TONES;
  icon?: React.ReactNode;
  label: string;
  shortLabel?: string; // shown where the card is too narrow for `label`
  value?: React.ReactNode;
  valueColor?: string;
  locked?: boolean;
  joiner?: string; // a word such as "or" in the lock's place, linking the line to the next one like it
  /** Read out after the name, for what only the ground shows */
  srNote?: string;
}

export const EchoFlowLine: React.FC<EchoFlowLineProps> = ({ tone, icon, label, shortLabel, value, valueColor, locked, joiner, srNote }) => (
  <li className={`flex h-7 items-center gap-1.5 rounded px-1.5 ${LINE_TONES[tone]}`}>
    <span className={`h-4 w-4 shrink-0 ${tone === 'quiet' ? 'opacity-50' : ''}`}>{icon}</span>
    <span className="min-w-0 flex-1 truncate text-sm" title={label}>
      {shortLabel ? (
        <>
          <span className="hidden @min-[20rem]/card:inline">{label}</span>
          <span className="@min-[20rem]/card:hidden">{shortLabel}</span>
        </>
      ) : label}
    </span>
    {srNote && <span className="sr-only">{srNote}</span>}
    <span className="shrink-0 font-gowun text-sm tabular-nums" style={valueColor ? { color: valueColor } : undefined}>{value}</span>
    {locked !== undefined && (
      <span className="flex h-3 w-3 shrink-0 items-center">
        {locked ? <Lock aria-label="Locked" className="h-3 w-3" /> : joiner && <span className="text-3xs leading-none text-text-primary/65">{joiner}</span>}
      </span>
    )}
  </li>
);
