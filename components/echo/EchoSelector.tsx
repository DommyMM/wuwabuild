'use client';

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { Modal } from '@/components/ui/Modal';
import { Echo, COST_SECTIONS } from '@/lib/echo';
import { getEchoPaths } from '@/lib/paths';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface EchoSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (echo: Echo) => void;
  selectedEchoId?: string | null;
}

/** Cost-based card border, mirroring the weapon and character rarity pattern */
const COST_BORDER: Record<number, string> = {
  4: 'border-yellow-500/50',
  3: 'border-purple-500/50',
  1: 'border-blue-400/40'
};

const COST_HOVER: Record<number, string> = {
  4: 'hover:border-yellow-500 hover:shadow-[0_0_10px_rgba(234,179,8,0.4)]',
  3: 'hover:border-purple-500 hover:shadow-[0_0_10px_rgba(168,85,247,0.4)]',
  1: 'hover:border-blue-400 hover:shadow-[0_0_8px_rgba(96,165,250,0.3)]'
};

const COST_SELECTED: Record<number, string> = {
  4: 'border-yellow-500 shadow-[0_0_12px_rgba(234,179,8,0.5)]',
  3: 'border-purple-500 shadow-[0_0_12px_rgba(168,85,247,0.5)]',
  1: 'border-blue-400 shadow-[0_0_10px_rgba(96,165,250,0.4)]'
};

const COST_BG: Record<number, string> = {
  4: 'bg-yellow-500/10',
  3: 'bg-purple-500/10',
  1: 'bg-blue-400/8'
};

const COST_DIVIDER: Record<number, string> = {
  4: 'bg-yellow-500/40',
  3: 'bg-purple-500/40',
  1: 'bg-blue-400/30'
};

const COST_TEXT: Record<number, string> = {
  4: 'text-yellow-500',
  3: 'text-purple-400',
  1: 'text-blue-400'
};

const COST_HEADER_BORDER: Record<number, string> = {
  4: 'border-yellow-500',
  3: 'border-purple-500',
  1: 'border-blue-400'
};

const COST_LABELS: Record<number, string> = {
  4: '4-Cost',
  3: '3-Cost',
  1: '1-Cost'
};

export const EchoSelector: React.FC<EchoSelectorProps> = ({
  isOpen,
  onClose,
  onSelect,
  selectedEchoId
}) => {
  const [setFilter, setSetFilter] = useState<Set<number>>(new Set());
  const [isPhoneViewport, setIsPhoneViewport] = useState(false);
  const [mobileActiveCost, setMobileActiveCost] = useState<number>(COST_SECTIONS[0]);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const { echoesByCost, fetters } = useGameData();
  const { t } = useLanguage();

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsPhoneViewport(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const filteredEchoesByCost = useMemo(() => {
    const result: Record<number, Echo[]> = {};

    COST_SECTIONS.forEach(cost => {
      let echoes = echoesByCost[cost] || [];

      if (setFilter.size > 0) {
        echoes = echoes.filter(echo =>
          echo.fetterIds.some(id => setFilter.has(id))
        );
      }

      result[cost] = echoes;
    });

    return result;
  }, [echoesByCost, setFilter]);

  const handleEchoSelect = useCallback((echo: Echo) => {
    onSelect(echo);
    onClose();
    setSetFilter(new Set());
    setIsMobileFilterOpen(false);
  }, [onSelect, onClose]);

  const handleClose = useCallback(() => {
    onClose();
    setSetFilter(new Set());
    setIsMobileFilterOpen(false);
  }, [onClose]);

  const toggleSetFilter = useCallback((setId: number) => {
    setSetFilter(prev => {
      const next = new Set(prev);
      if (next.has(setId)) {
        next.delete(setId);
      } else {
        next.add(setId);
      }
      return next;
    });
  }, []);

  const clearFilters = useCallback(() => {
    setSetFilter(new Set());
  }, []);

  const hasFilters = setFilter.size > 0;

  const totalFiltered = (filteredEchoesByCost[4]?.length ?? 0) +
    (filteredEchoesByCost[3]?.length ?? 0) +
    (filteredEchoesByCost[1]?.length ?? 0);

  const setChips = fetters.map(({ id, name, icon }) => (
    <button
      key={id}
      onClick={() => toggleSetFilter(id)}
      aria-pressed={setFilter.has(id)}
      className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
        setFilter.has(id)
          ? 'border-accent/40 bg-accent/10 text-text-primary'
          : 'border-border text-text-primary/50 hover:border-text-primary/30'
      }`}
    >
      <img
        src={icon}
        alt=""
        className="h-4 w-4 object-contain"
      />
      {t(name)}
    </button>
  ));

  // Mirrors the weapon and character card pattern
  const renderEchoCard = (echo: Echo) => {
    const isSelected = selectedEchoId === echo.id;

    return (
      <button
        key={echo.id}
        onClick={() => handleEchoSelect(echo)}
        className={`group relative flex flex-col items-center overflow-hidden rounded-lg border-2 transition-all duration-200
          ${COST_BG[echo.cost] ?? ''}
          ${isSelected
            ? COST_SELECTED[echo.cost] ?? 'border-accent'
            : `${COST_BORDER[echo.cost] ?? 'border-border'} ${COST_HOVER[echo.cost] ?? ''}`
          }
        `}
      >
        {/* Image, no padding, fills card width */}
        <div className="relative aspect-square w-full overflow-hidden">
          <img
            src={getEchoPaths(echo)}
            alt={echo.nameI18n ? t(echo.nameI18n) : echo.name}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        </div>

        {/* Divider */}
        <div className={`h-0.5 w-full ${COST_DIVIDER[echo.cost] ?? 'bg-border'}`} />

        {/* Name */}
        <span className="max-w-full truncate px-1.5 py-1 text-center text-xs leading-tight text-text-primary/80 group-hover:text-text-primary">
          {echo.nameI18n ? t(echo.nameI18n) : echo.name}
        </span>
      </button>
    );
  };

  // Header stays pinned while the list scrolls on its own
  const renderCostColumn = (cost: number, singleView = false) => {
    const echoes = filteredEchoesByCost[cost] || [];

    return (
      <div key={cost} className={`flex min-h-0 min-w-0 ${singleView ? 'w-full' : 'flex-1'} flex-col`}>
        {/* Column header, stays visible */}
        <div className={`shrink-0 border-b-2 pb-1.5 ${COST_HEADER_BORDER[cost]}`}>
          <span className={`text-sm font-semibold ${COST_TEXT[cost]}`}>
            {COST_LABELS[cost]}
          </span>
          <span className="ml-1.5 text-xs text-text-primary/50">
            ({echoes.length})
          </span>
        </div>

        {/* Scrollable echo list */}
        <div
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {echoes.length > 0 ? (
            <div className={`grid gap-2 py-2 ${singleView ? 'grid-cols-3 sm:grid-cols-4' : 'grid-cols-3 sm:grid-cols-4'}`}>
              {echoes.map(renderEchoCard)}
            </div>
          ) : (
            <div className="flex items-center justify-center py-6 text-xs text-text-primary/40">
              No echoes
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Select Echo"
      contentClassName="w-full md:max-w-[90vw] lg:max-w-[1400px] max-h-[90dvh]"
    >
      <div className="flex h-full flex-col gap-3">
        {/* Set filter chips */}
        {isPhoneViewport ? (
          <div className="shrink-0 rounded-lg border border-border bg-background/40 p-2">
            <button
              onClick={() => setIsMobileFilterOpen(v => !v)}
              className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-text-primary/70"
            >
              <span>{`Set Filters${hasFilters ? ` (${setFilter.size})` : ''}`}</span>
              {isMobileFilterOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {isMobileFilterOpen && (
              <div className="mt-2 flex max-h-48 flex-wrap items-start gap-1.5 overflow-y-auto pr-1">
                {setChips}

                {hasFilters && (
                  <button
                    onClick={clearFilters}
                    className="rounded-md border border-border px-2 py-1 text-xs text-text-primary/60 hover:border-text-primary/30 hover:text-text-primary"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {setChips}

            {hasFilters && (
              <>
                <span className="mx-1 h-4 w-px bg-border" />
                <button
                  onClick={clearFilters}
                  className="rounded-md px-2 py-0.5 text-xs text-text-primary/40 hover:text-text-primary"
                >
                  Clear
                </button>
              </>
            )}
          </div>
        )}

        {/* Content */}
        <div className="min-h-0 flex-1 flex flex-col">
            {totalFiltered === 0 ? (
              <div className="flex items-center justify-center py-8">
                <span className="text-text-primary/60">No echoes found</span>
              </div>
            ) : (
              <>
                {isPhoneViewport ? (
                  <>
                    <div className="flex shrink-0 items-center gap-2 overflow-x-auto pb-1">
                      {COST_SECTIONS.map((cost) => {
                        const count = filteredEchoesByCost[cost]?.length ?? 0;
                        const active = mobileActiveCost === cost;
                        return (
                          <button
                            key={cost}
                            onClick={() => setMobileActiveCost(cost)}
                            className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? `${COST_HEADER_BORDER[cost]} ${COST_TEXT[cost]} bg-background`
                                : 'border-border bg-background-secondary text-text-primary/60 hover:border-text-primary/30'
                            }`}
                          >
                            {`${COST_LABELS[cost]} (${count})`}
                          </button>
                        );
                      })}
                    </div>
                    <div className="min-h-0 flex-1">
                      {renderCostColumn(mobileActiveCost, true)}
                    </div>
                  </>
                ) : (
                  <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-3">
                    {COST_SECTIONS.map((cost) => renderCostColumn(cost))}
                  </div>
                )}
              </>
            )}
          </div>
      </div>
    </Modal>
  );
};
