'use client';

import React, { Suspense, useLayoutEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { ElementIcon } from '@/components/ui/ElementIcon';
import { Element } from '@/lib/character';
import { ELEMENT_CHIP_ACTIVE } from '@/lib/elementVisuals';

export interface OverviewFilter {
  query: string;
  /** Null shows every element */
  element: Element | null;
}

export const EMPTY_OVERVIEW_FILTER: OverviewFilter = { query: '', element: null };

const FILTER_ELEMENTS = Object.values(Element).filter((element) => element !== Element.Rover);

function parseOverviewFilter(params: URLSearchParams): OverviewFilter {
  const element = params.get('element')?.toLowerCase();
  return {
    query: params.get('q') ?? '',
    element: FILTER_ELEMENTS.find((entry) => entry.toLowerCase() === element) ?? null,
  };
}

function writeOverviewFilter({ query, element }: OverviewFilter): void {
  const params = new URLSearchParams(window.location.search);
  if (query) params.set('q', query);
  else params.delete('q');
  if (element) params.set('element', element.toLowerCase());
  else params.delete('element');
  const search = params.toString();
  window.history.replaceState(null, '', search ? `${window.location.pathname}?${search}` : window.location.pathname);
}

/** Lowercase without Latin accents, so "kusten" finds Küstenwächterin */
function foldName(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** True when every typed word appears in one of the names, in any order */
export function matchesNameQuery(query: string, names: string[]): boolean {
  const words = foldName(query).split(/\s+/).filter(Boolean);
  return names.some((name) => {
    const folded = foldName(name);
    return words.every((word) => folded.includes(word));
  });
}

interface OverviewFilterProps {
  filter: OverviewFilter;
  onChange: (filter: OverviewFilter) => void;
}

/** Applies the address bar's filter on load, Back and a click on the nav link */
const FilterFromUrl: React.FC<Pick<OverviewFilterProps, 'onChange'>> = ({ onChange }) => {
  const search = useSearchParams().toString();
  // Layout effect so a return from a board paints filtered, which keeps the restored scroll position right
  useLayoutEffect(() => {
    // Next publishes a history write in a transition, so an older search arriving mid-typing would undo newer letters
    if (search !== new URLSearchParams(window.location.search).toString()) return;
    onChange(parseOverviewFilter(new URLSearchParams(search)));
  }, [search, onChange]);
  return null;
};

/**
 * Name search and element toggles above the overview table
 *
 * Mirrors the filter into the URL. `onChange` must be stable, since a new identity re-reads the URL.
 */
export const OverviewFilterBar: React.FC<OverviewFilterProps> = ({ filter, onChange }) => {
  const update = (next: OverviewFilter) => {
    onChange(next);
    writeOverviewFilter(next);
  };
  const isFiltered = filter.query !== '' || filter.element !== null;

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2 rounded-lg border border-border bg-background px-2 py-1.5 transition-colors focus-within:border-accent/60">
      {/* Own boundary because useSearchParams would otherwise drop the whole table from the static HTML */}
      <Suspense fallback={null}>
        <FilterFromUrl onChange={onChange} />
      </Suspense>

      <div className="relative min-w-55 flex-1">
        <Search className="pointer-events-none absolute left-1 top-1/2 h-4 w-4 -translate-y-1/2 text-text-primary/45" />
        <input
          value={filter.query}
          onChange={(event) => update({ ...filter, query: event.target.value })}
          aria-label="Search characters"
          placeholder="Search characters"
          autoComplete="off"
          spellCheck={false}
          className="w-full bg-transparent py-1 pl-7 pr-2 text-sm text-text-primary placeholder:text-text-primary/45 focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-1">
        {isFiltered && (
          <button
            type="button"
            onClick={() => update(EMPTY_OVERVIEW_FILTER)}
            aria-label="Clear filters"
            className="flex h-10 w-10 items-center justify-center rounded-md text-text-primary/60 transition-colors hover:text-text-primary md:h-8 md:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        {FILTER_ELEMENTS.map((element) => {
          const isActive = filter.element === element;
          return (
            <button
              key={element}
              type="button"
              aria-pressed={isActive}
              aria-label={element}
              title={element}
              onClick={() => update({ ...filter, element: isActive ? null : element })}
              className={`flex h-10 w-10 items-center justify-center rounded-md border transition-[opacity,background-color,border-color] md:h-8 md:w-8 ${
                isActive
                  ? ELEMENT_CHIP_ACTIVE[element]
                  : `border-transparent hover:border-border hover:opacity-100 ${filter.element ? 'opacity-45' : 'opacity-85'}`
              }`}
            >
              <ElementIcon element={element} className="h-7 w-7" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
