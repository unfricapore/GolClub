import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ENERGY_BALANCE,
  getEnergyBandInfo,
  type EnergyBandId,
} from '../config/careerBalance';

export interface EnergyBarProps {
  /** Player stamina value (0..100). Automatically clamped to [0, 100]. */
  stamina: number;
  /**
   * - `table`: styled tactical-HUD horizontal bar for desktop tables & mobile cards (no inline `%`).
   * - `pitch`: ultra-compact `h-1.5` mini-HUD stamina bar snugly anchored at the base of tactical pitch cards.
   */
  variant?: 'table' | 'pitch';
  /** Forces night-stadium dark styling (e.g. inside always-dark MatchPreviewView). */
  forceDark?: boolean;
  /**
   * When true (default for `table`), renders an interactive trigger with a hover (PC)
   * and click/tap (mobile) portal popover showing exact `%` and real engine impact.
   * Automatically non-button when `variant="pitch"` or `interactive={false}` to avoid nested buttons.
   */
  interactive?: boolean;
  /** Optional width/layout utility classes on the outer element. */
  className?: string;
  /** Optional test id. */
  testId?: string;
}

const BAND_STYLES: Record<
  EnergyBandId,
  {
    fillDual: string;
    fillDark: string;
    glowDark: string;
    boltDual: string;
    boltDark: string;
    dotDual: string;
    dotDark: string;
    textDual: string;
    textDark: string;
    pitchCapsuleBorder: string;
  }
> = {
  fresh: {
    fillDual:
      'bg-gradient-to-r from-[#166534] via-[#15803D] to-[#22C55E] dark:from-[#2E9E58] dark:via-[#56D382] dark:to-[#86EFAC]',
    fillDark: 'bg-gradient-to-r from-[#2E9E58] via-[#56D382] to-[#86EFAC]',
    glowDark: 'shadow-[0_0_6px_rgba(86,211,130,0.45)]',
    boltDual: 'text-[#15803D] dark:text-[#56D382]',
    boltDark: 'text-[#56D382]',
    dotDual: 'bg-[#15803D] dark:bg-[#56D382]',
    dotDark: 'bg-[#56D382]',
    textDual: 'text-[#15803D] dark:text-[#56D382]',
    textDark: 'text-[#56D382]',
    pitchCapsuleBorder: 'border-white/15',
  },
  mild: {
    fillDual:
      'bg-gradient-to-r from-[#A16207] via-[#CA8A04] to-[#EAB308] dark:from-[#CA8A04] dark:via-[#FACC15] dark:to-[#FEF08A]',
    fillDark: 'bg-gradient-to-r from-[#CA8A04] via-[#FACC15] to-[#FEF08A]',
    glowDark: 'shadow-[0_0_6px_rgba(250,204,21,0.48)]',
    boltDual: 'text-[#CA8A04] dark:text-[#FACC15]',
    boltDark: 'text-[#FACC15]',
    dotDual: 'bg-[#CA8A04] dark:bg-[#FACC15]',
    dotDark: 'bg-[#FACC15]',
    textDual: 'text-[#CA8A04] dark:text-[#FACC15]',
    textDark: 'text-[#FACC15]',
    pitchCapsuleBorder: 'border-[#FACC15]/45',
  },
  moderate: {
    fillDual:
      'bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#F97316] dark:from-[#EA580C] dark:via-[#FB923C] dark:to-[#FDBA74]',
    fillDark: 'bg-gradient-to-r from-[#EA580C] via-[#FB923C] to-[#FDBA74]',
    glowDark: 'shadow-[0_0_7px_rgba(251,146,60,0.55)]',
    boltDual: 'text-[#EA580C] dark:text-[#FB923C]',
    boltDark: 'text-[#FB923C]',
    dotDual: 'bg-[#EA580C] dark:bg-[#FB923C]',
    dotDark: 'bg-[#FB923C]',
    textDual: 'text-[#EA580C] dark:text-[#FB923C]',
    textDark: 'text-[#FB923C]',
    pitchCapsuleBorder: 'border-[#FB923C]/60',
  },
  severe: {
    fillDual:
      'bg-gradient-to-r from-[#991B1B] via-[#DC2626] to-[#EF4444] dark:from-[#DC2626] dark:via-[#F87171] dark:to-[#FCA5A5]',
    fillDark: 'bg-gradient-to-r from-[#DC2626] via-[#F87171] to-[#FCA5A5]',
    glowDark: 'shadow-[0_0_8px_rgba(248,113,113,0.72)]',
    boltDual: 'text-[#DC2626] dark:text-[#F87171]',
    boltDark: 'text-[#F87171]',
    dotDual: 'bg-[#DC2626] dark:bg-[#F87171]',
    dotDark: 'bg-[#F87171]',
    textDual: 'text-[#DC2626] dark:text-[#F87171]',
    textDark: 'text-[#F87171]',
    pitchCapsuleBorder: 'border-[#F87171]/85 shadow-[0_0_7px_rgba(248,113,113,0.45)]',
  },
};

const THRESHOLD_TICKS = [
  ENERGY_BALANCE.fatigueBands.moderate.minStamina, // 30%
  ENERGY_BALANCE.fatigueBands.mild.minStamina, // 50%
  ENERGY_BALANCE.freshThreshold, // 70%
] as const;

/** Crisp micro energy-bolt icon matching Footbito's tactical HUD aesthetic. */
const EnergyBoltIcon: React.FC<{ className?: string }> = ({ className = 'w-2.5 h-2.5' }) => (
  <svg
    viewBox="0 0 12 14"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M7.2 0.8L1.6 7.8H5.7L4.8 13.2L10.4 6.2H6.3L7.2 0.8Z"
      fill="currentColor"
    />
  </svg>
);

export const EnergyBar: React.FC<EnergyBarProps> = ({
  stamina,
  variant = 'table',
  forceDark = false,
  interactive,
  className = '',
  testId,
}) => {
  const info = getEnergyBandInfo(stamina);
  const isInteractive = interactive ?? variant === 'table';
  const styles = BAND_STYLES[info.band];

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

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const margin = 8;
    const popWidth = Math.min(248, window.innerWidth - margin * 2);
    const estHeight = 84;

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

  // Ultra-compact tactical-HUD meter embedded snugly in the base of Pitch cards (zero height bloat)
  if (variant === 'pitch') {
    return (
      <span
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={info.clampedPct}
        aria-label={info.tooltipText}
        data-energy-band={info.band}
        data-testid={testId}
        className={`flex items-center gap-[3px] ${info.isCritical ? 'animate-pulse' : ''} ${className}`}
      >
        <EnergyBoltIcon className={`w-2 h-2.5 ${styles.boltDark}`} />
        <span
          className={`relative block w-10 sm:w-12 h-2 rounded-full overflow-hidden bg-[#17281F] border ${styles.pitchCapsuleBorder} shadow-[inset_0_1px_2px_rgba(0,0,0,0.65)]`}
        >
          <span
            style={{ width: `${info.clampedPct}%` }}
            className={`relative block h-full rounded-full transition-[width] duration-300 ${styles.fillDark} ${styles.glowDark}`}
          >
            {/* Subtle glossy top specular bevel */}
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[42%] bg-gradient-to-b from-white/40 to-transparent rounded-t-full"
            />
          </span>
          {/* Subtle ENERGY_BALANCE threshold micro-notches (30%, 50%, 70%) */}
          {THRESHOLD_TICKS.map((tick) => (
            <span
              key={tick}
              aria-hidden="true"
              style={{ left: `${tick}%` }}
              className="pointer-events-none absolute inset-y-0 w-[1px] bg-[#09120D]/55"
            />
          ))}
        </span>
      </span>
    );
  }

  // Table / Card variant (recessed stadium HUD meter with glossy gradient, threshold ticks & micro-bolt, zero inline `%`)
  const trackClass = forceDark
    ? info.isCritical
      ? 'bg-[#0B140F] border border-[#F87171]/85 ring-1 ring-[#F87171]/35 shadow-[inset_0_1px_2px_rgba(0,0,0,0.7)]'
      : 'bg-[#0B140F] border border-[#284033] shadow-[inset_0_1px_2px_rgba(0,0,0,0.65)]'
    : info.isCritical
      ? 'bg-[#E5ECE7] border border-[#DC2626]/80 dark:bg-[#0B140F] dark:border-[#F87171]/85 ring-1 ring-[#DC2626]/25 dark:ring-[#F87171]/35 shadow-[inset_0_1px_2px_rgba(20,32,26,0.16)] dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.7)]'
      : 'bg-[#E5ECE7] border border-[#CBD6CD] dark:bg-[#0B140F] dark:border-[#243B2E] shadow-[inset_0_1px_2px_rgba(20,32,26,0.14)] dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.65)]';

  const fillClass = forceDark ? `${styles.fillDark} ${styles.glowDark}` : styles.fillDual;
  const boltClass = forceDark ? styles.boltDark : styles.boltDual;

  const barMarkup = (
    <>
      <EnergyBoltIcon
        className={`w-3 h-3.5 ${boltClass} ${info.isCritical ? 'animate-pulse' : ''}`}
      />
      <span
        className={`relative block flex-1 h-3 rounded-full overflow-hidden p-[1px] ${trackClass} ${info.isCritical ? 'animate-pulse' : ''
          }`}
      >
        <span
          style={{ width: `${info.clampedPct}%` }}
          className={`relative block h-full rounded-full transition-[width] duration-300 ${fillClass}`}
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[45%] bg-gradient-to-b from-white/38 to-transparent rounded-t-full"
          />
        </span>
        {THRESHOLD_TICKS.map((tick) => (
          <span
            key={tick}
            aria-hidden="true"
            style={{ left: `${tick}%` }}
            className={`pointer-events-none absolute inset-y-[1px] w-[1px] ${forceDark ? 'bg-[#0B140F]/55' : 'bg-[#14201A]/20 dark:bg-[#0B140F]/55'
              }`}
          />
        ))}
      </span>
    </>
  );

  if (!isInteractive) {
    return (
      <span
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={info.clampedPct}
        aria-label={info.tooltipText}
        title={info.tooltipText}
        data-energy-band={info.band}
        data-testid={testId}
        className={`inline-flex items-center gap-1.5 w-[76px] sm:w-24 shrink-0 ${className}`}
      >
        {barMarkup}
      </span>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={info.clampedPct}
        aria-label={info.tooltipText}
        aria-expanded={open}
        data-energy-band={info.band}
        data-testid={testId}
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
        className={`group inline-flex items-center gap-1.5 w-[76px] sm:w-24 py-1 shrink-0 cursor-pointer transition-transform hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-bright)] rounded ${className}`}
      >
        {barMarkup}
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
            className={`fixed z-[90] w-[248px] max-w-[calc(100vw-16px)] rounded-xl border shadow-2xl px-3 py-2.5 text-left pointer-events-auto ${forceDark
              ? 'bg-[#0F1B15] border-[#2C4638] text-[#EDF5F0]'
              : 'bg-[var(--bg-card)] border-[var(--border-strong)] text-[var(--text-primary)]'
              }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${forceDark ? styles.dotDark : styles.dotDual
                    }`}
                />
                <span>Energía: {info.clampedPct}%</span>
              </span>
              <span
                className={`font-mono text-[10px] font-bold tabular-nums ${forceDark ? styles.textDark : styles.textDual
                  }`}
              >
                {info.penaltyPct > 0 ? `-${info.penaltyPct}% OVR` : '0% pen.'}
              </span>
            </div>
            <div
              className={`mt-1 text-[11px] leading-snug ${forceDark ? 'text-[#9AB3A3]' : 'text-[var(--text-secondary)]'
                }`}
            >
              {info.penaltyPct === 0 ? (
                <span>Rendimiento pleno (sin penalización)</span>
              ) : (
                <span>
                  {info.statusLabel}
                  {info.injuryRiskLabel ? ` · ${info.injuryRiskLabel}` : ''}
                </span>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
