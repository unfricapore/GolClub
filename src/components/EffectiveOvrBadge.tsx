import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { EffectiveOvrBreakdown, EffectiveOvrBreakdownLine } from '../engine/calculations';

interface EffectiveOvrBreakdownCardProps {
  breakdown: EffectiveOvrBreakdown;
  playerName?: string;
  forceDark?: boolean;
  className?: string;
}

function getLineValueColorClass(
  tone: EffectiveOvrBreakdownLine['tone'],
  forceDark: boolean
): string {
  switch (tone) {
    case 'positive':
      return forceDark ? 'text-[#56D382]' : 'text-[#15803D] dark:text-[#56D382]';
    case 'warning':
      return forceDark ? 'text-[#FACC15]' : 'text-[#B45309] dark:text-[#FACC15]';
    case 'danger':
      return forceDark ? 'text-[#F87171]' : 'text-[#DC2626] dark:text-[#F87171]';
    default:
      return forceDark ? 'text-[#EDF5F0]' : 'text-[var(--text-primary)]';
  }
}

/**
 * Pure structured card showing every `getEffectiveOvrBreakdown` line independently:
 * OVR base, Posición (if applicable), Fatiga (if <70%), Estado Tocado (if applicable),
 * Consumibles activos (if applicable), and OVR efectivo final.
 */
export const EffectiveOvrBreakdownCard: React.FC<EffectiveOvrBreakdownCardProps> = ({
  breakdown,
  playerName,
  forceDark = false,
  className = '',
}) => {
  return (
    <div
      className={`rounded-xl border shadow-2xl px-3 py-2.5 text-left ${
        forceDark
          ? 'bg-[#0B140F]/98 border-[#2B4437] text-[#EDF5F0]'
          : 'bg-[var(--bg-card)] border-[var(--border-strong)] text-[var(--text-primary)]'
      } ${className}`}
    >
      {playerName && (
        <div
          className={`text-[11px] font-bold truncate pb-1.5 mb-1.5 border-b ${
            forceDark
              ? 'text-[#EDF5F0] border-[#21362B]'
              : 'text-[var(--text-primary)] border-[var(--border-inner)]'
          }`}
        >
          {playerName}
        </div>
      )}
      <div className="space-y-1">
        {breakdown.lines.map((line) => {
          const isFinal = line.kind === 'final';
          const isFatigue = line.kind === 'fatigue';
          const showFreshEnergyBeforeFinal =
            isFinal &&
            breakdown.staminaPct !== null &&
            breakdown.fatiguePenaltyPct === 0;
          const displayValue =
            isFatigue && breakdown.staminaPct !== null
              ? `${breakdown.staminaPct}%`
              : line.value;
          return (
            <React.Fragment key={line.kind}>
              {showFreshEnergyBeforeFinal && (
                <div className="flex items-baseline justify-between gap-3 text-[11px] leading-snug">
                  <span
                    className={
                      forceDark ? 'text-[#9AB3A3]' : 'text-[var(--text-secondary)]'
                    }
                  >
                    Energía
                  </span>
                  <span
                    className={`font-mono font-bold tabular-nums text-right ${getLineValueColorClass(
                      'positive',
                      forceDark
                    )}`}
                  >
                    {breakdown.staminaPct}%
                  </span>
                </div>
              )}
              <div
                className={`flex items-baseline justify-between gap-3 text-[11px] leading-snug ${
                  isFinal
                    ? `pt-1.5 mt-1 border-t font-bold ${
                        forceDark ? 'border-[#21362B]' : 'border-[var(--border-inner)]'
                      }`
                    : ''
                }`}
              >
                <span
                  className={
                    isFinal
                      ? forceDark
                        ? 'text-[#EDF5F0]'
                        : 'text-[var(--text-primary)]'
                      : forceDark
                        ? 'text-[#9AB3A3]'
                        : 'text-[var(--text-secondary)]'
                  }
                >
                  {line.label}
                </span>
                <span
                  className={`font-mono font-bold tabular-nums text-right ${getLineValueColorClass(
                    line.tone,
                    forceDark
                  )}`}
                >
                  {displayValue}
                </span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

interface EffectiveOvrBadgeProps {
  breakdown: EffectiveOvrBreakdown;
  playerName?: string;
  badgeClassName: string;
  forceDark?: boolean;
  /** Disable button semantics when already rendered inside another `<button>`. */
  interactive?: boolean;
  testId?: string;
  children?: React.ReactNode;
}

/**
 * Displays a player's effective OVR badge and reveals the line-by-line
 * `getEffectiveOvrBreakdown` popover on hover (desktop) and click/tap (mobile).
 */
export const EffectiveOvrBadge: React.FC<EffectiveOvrBadgeProps> = ({
  breakdown,
  playerName,
  badgeClassName,
  forceDark = false,
  interactive = true,
  testId,
  children,
}) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'top' | 'bottom' }>({
    top: 0,
    left: 0,
    placement: 'top',
  });

  const summaryText = breakdown.lines.map((l) => `${l.label}: ${l.value}`).join(' · ');

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const margin = 8;
    const popWidth = Math.min(260, window.innerWidth - margin * 2);
    const estHeight = 152;

    const spaceAbove = rect.top;
    const placement: 'top' | 'bottom' =
      spaceAbove >= estHeight + margin || spaceAbove >= window.innerHeight - rect.bottom
        ? 'top'
        : 'bottom';
    const top =
      placement === 'top'
        ? Math.max(estHeight + margin, rect.top - 7)
        : Math.min(window.innerHeight - estHeight - margin, rect.bottom + 7);
    const idealLeft = rect.left + rect.width / 2 - popWidth / 2;
    const left = Math.max(margin, Math.min(window.innerWidth - popWidth - margin, idealLeft));
    setCoords({ top, left, placement });
  }, []);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      setPinned(false);
    }, 120);
  }, [clearCloseTimer]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  useEffect(() => {
    if (!open) return;
    computeCoords();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setPinned(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
        setPinned(false);
      }
    };
    const onViewportChange = () => computeCoords();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [computeCoords, open]);

  if (!interactive) {
    return (
      <span
        data-testid={testId}
        title={summaryText}
        aria-label={summaryText}
        className={badgeClassName}
      >
        {children ?? breakdown.effectiveOvr}
      </span>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        aria-label={summaryText}
        aria-expanded={open}
        onMouseEnter={() => {
          clearCloseTimer();
          computeCoords();
          setOpen(true);
        }}
        onMouseLeave={() => {
          if (!pinned) scheduleClose();
        }}
        onFocus={() => {
          clearCloseTimer();
          computeCoords();
          setOpen(true);
        }}
        onBlur={() => {
          if (!pinned) scheduleClose();
        }}
        onClick={(e) => {
          e.stopPropagation();
          clearCloseTimer();
          if (open && pinned) {
            setOpen(false);
            setPinned(false);
          } else {
            computeCoords();
            setOpen(true);
            setPinned(true);
          }
        }}
        className={`cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-bright)] ${badgeClassName}`}
      >
        {children ?? breakdown.effectiveOvr}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="tooltip"
            onMouseEnter={clearCloseTimer}
            onMouseLeave={() => {
              if (!pinned) scheduleClose();
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              top: coords.top,
              left: coords.left,
              transform: coords.placement === 'top' ? 'translateY(-100%)' : undefined,
            }}
            className="fixed z-[90] w-[260px] max-w-[calc(100vw-16px)] pointer-events-auto"
          >
            <EffectiveOvrBreakdownCard
              breakdown={breakdown}
              playerName={playerName}
              forceDark={forceDark}
            />
          </div>,
          document.body
        )}
    </>
  );
};
