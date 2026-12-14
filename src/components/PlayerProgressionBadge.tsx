import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Dumbbell, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import type { Player, PlayerProgressionEvent, PlayerStats } from '../types/game';
import { STAT_SHORT_LABELS } from '../engine/calculations';

interface PlayerProgressionBadgeProps {
  player: Player;
  /** Compact non-interactive dot/arrow mode for drag-and-drop pitch & bench cards */
  compact?: boolean;
  /** Optional custom trigger content (e.g. inline season progress readout in Vista Detallada) */
  triggerContent?: React.ReactNode;
  /** Optional custom className for the trigger button when `triggerContent` is provided */
  triggerClassName?: string;
}

const STAT_ORDER: (keyof PlayerStats)[] = ['atk', 'def', 'gk', 'pas', 'dri'];

function formatSourceLabel(ev: PlayerProgressionEvent): {
  label: string;
  icon: 'match' | 'training' | 'age';
} {
  if (ev.source === 'match') {
    const ratingStr =
      typeof ev.matchRating === 'number'
        ? ` ${ev.matchRating.toFixed(1)}${ev.matchRating >= 8.0 ? '★' : ''}`
        : '';
    return { label: `Partido${ratingStr}`, icon: 'match' };
  }
  if (ev.source === 'training') {
    return { label: 'Entreno', icon: 'training' };
  }
  if (ev.source === 'consumable') {
    return { label: 'Consumible', icon: 'match' };
  }
  return { label: 'Edad', icon: 'age' };
}

export const PlayerProgressionBadge: React.FC<PlayerProgressionBadgeProps> = ({
  player,
  compact = false,
  triggerContent,
  triggerClassName,
}) => {
  const prog = player.progression;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const gradId = useId();

  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'top' | 'bottom' }>({
    top: 0,
    left: 0,
    placement: 'bottom',
  });

  const summary = useMemo(() => {
    if (!prog) return null;
    const ovrDelta = player.ovr - prog.baseOvr;
    const netStatSum = STAT_ORDER.reduce((acc, k) => acc + prog.statDeltas[k], 0);
    const hasAnyChange =
      prog.events.length > 0 ||
      ovrDelta !== 0 ||
      STAT_ORDER.some((k) => prog.statDeltas[k] !== 0);
    if (!hasAnyChange) return null;

    const lastEvent = prog.events[prog.events.length - 1];
    // Direction prioritizes OVR delta, then cumulative stat sum, then latest event
    const direction =
      ovrDelta !== 0
        ? Math.sign(ovrDelta)
        : netStatSum !== 0
          ? Math.sign(netStatSum)
          : lastEvent
            ? Math.sign(lastEvent.delta)
            : 0;

    return { ovrDelta, netStatSum, lastEvent, direction };
  }, [player.ovr, prog]);

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const margin = 8;
    const popWidth = Math.min(300, window.innerWidth - margin * 2);
    const estHeight = Math.min(290, window.innerHeight - margin * 2);

    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: 'top' | 'bottom' =
      spaceBelow >= estHeight + margin || spaceBelow >= rect.top ? 'bottom' : 'top';
    const top =
      placement === 'bottom'
        ? Math.min(window.innerHeight - estHeight - margin, Math.max(margin, rect.bottom + 8))
        : Math.max(estHeight + margin, Math.min(window.innerHeight - margin, rect.top - 8));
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
    }, 130);
  }, [clearCloseTimer]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  // Dismiss on outside click, Escape, or viewport scroll/resize when open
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

  // Build mini sparkline data (OVR progression curve, or cumulative stat curve if OVR hasn't shifted yet)
  const sparkline = useMemo(() => {
    if (!prog || !summary) return null;
    const ovrSeries = [prog.baseOvr, ...prog.events.map((e) => e.ovrAfter)];
    const ovrMin = Math.min(...ovrSeries);
    const ovrMax = Math.max(...ovrSeries);
    const useStatSeries = ovrMin === ovrMax && prog.events.length > 0;

    let series: number[];
    if (useStatSeries) {
      let acc = 0;
      series = [0];
      for (const ev of prog.events) {
        acc += ev.delta;
        series.push(acc);
      }
    } else {
      series = ovrSeries.length >= 2 ? ovrSeries : [prog.baseOvr, player.ovr];
    }

    const w = 264;
    const h = 44;
    const padX = 6;
    const padY = 6;
    const minVal = Math.min(...series);
    const maxVal = Math.max(...series);
    const span = Math.max(1, maxVal - minVal);

    const pts = series.map((val, idx) => {
      const x =
        series.length === 1
          ? w / 2
          : padX + (idx / (series.length - 1)) * (w - padX * 2);
      const y = h - padY - ((val - minVal) / span) * (h - padY * 2);
      return { x, y, val };
    });

    const linePoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPath =
      pts.length >= 2
        ? `M ${pts[0].x.toFixed(1)} ${h - padY + 2} L ${pts
            .map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(' L ')} L ${pts[pts.length - 1].x.toFixed(1)} ${h - padY + 2} Z`
        : '';

    return {
      w,
      h,
      pts,
      linePoints,
      areaPath,
      useStatSeries,
      startVal: series[0],
      endVal: series[series.length - 1],
    };
  }, [player.ovr, prog, summary]);

  if (!prog || !summary) return null;

  const isUp = summary.direction > 0;
  const isDown = summary.direction < 0;

  // Compact non-interactive badge for Pitch / Bench cards
  if (compact) {
    const label =
      summary.ovrDelta !== 0
        ? `${summary.ovrDelta > 0 ? '+' : ''}${summary.ovrDelta}`
        : `${summary.netStatSum > 0 ? '+' : ''}${summary.netStatSum}`;
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center px-1 py-0.5 rounded font-mono text-[9px] font-bold leading-none tabular-nums ${
          isUp
            ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#15803D]/35 dark:text-[#86EFAC]'
            : isDown
              ? 'bg-[#FEE2E2] text-[#991B1B] dark:bg-[#991B1B]/45 dark:text-[#FCA5A5]'
              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
        }`}
      >
        {isUp ? '▲' : isDown ? '▼' : '•'}
        {label}
      </span>
    );
  }

  const pillText =
    summary.ovrDelta !== 0
      ? `${summary.ovrDelta > 0 ? '▲ +' : '▼ '}${summary.ovrDelta}`
      : summary.netStatSum !== 0
        ? `${summary.netStatSum > 0 ? '▲ +' : '▼ '}${summary.netStatSum} st`
        : '• 0';

  const pillClasses = isUp
    ? 'bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#166534] border-[#86EFAC] dark:bg-[#15803D]/30 dark:hover:bg-[#15803D]/45 dark:text-[#86EFAC] dark:border-[#4ADE80]/50'
    : isDown
      ? 'bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] border-[#FCA5A5] dark:bg-[#991B1B]/35 dark:hover:bg-[#991B1B]/50 dark:text-[#FCA5A5] dark:border-[#F87171]/50'
      : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] border-[var(--border-subtle)]';

  const sparkColorClass = isUp
    ? 'text-[#15803D] dark:text-[#4ADE80]'
    : isDown
      ? 'text-[#B91C1C] dark:text-[#F87171]'
      : 'text-[#64748B] dark:text-[#94A3B8]';
  const recentEvents = [...prog.events].reverse().slice(0, 6);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={`player-progression-pill-${player.id}`}
        aria-expanded={open}
        aria-label={`Ver evolución de ${player.name}`}
        onMouseEnter={() => {
          clearCloseTimer();
          computeCoords();
          setOpen(true);
        }}
        onMouseLeave={() => {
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
        className={
          triggerClassName ??
          `inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border font-mono text-[10px] font-bold leading-none tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${pillClasses}`
        }
      >
        {triggerContent ?? pillText}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Historial de evolución de ${player.name}`}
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
            className="fixed z-[90] w-[300px] max-w-[calc(100vw-16px)] max-h-[80dvh] overflow-y-auto app-scrollbar rounded-xl bg-[var(--bg-card)] border border-[var(--border-strong)] text-[var(--text-primary)] shadow-2xl p-3.5 space-y-3"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--text-primary)] truncate">{player.name}</div>
                <div className="text-[10px] font-mono text-[var(--text-secondary)]">
                  {player.position} · Evolución de carrera ({prog.events.length}{' '}
                  {prog.events.length === 1 ? 'cambio' : 'cambios'})
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-xs font-bold tabular-nums text-[var(--text-primary)]">
                  {prog.baseOvr} → {player.ovr}{' '}
                  <span className="text-[10px] text-[var(--text-muted)]">OVR</span>
                </div>
                <div
                  className={`font-mono text-[10px] font-bold tabular-nums ${
                    summary.ovrDelta > 0
                      ? 'text-[#15803D] dark:text-[#86EFAC]'
                      : summary.ovrDelta < 0
                        ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                        : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {summary.ovrDelta > 0
                    ? `+${summary.ovrDelta} OVR`
                    : summary.ovrDelta < 0
                      ? `${summary.ovrDelta} OVR`
                      : `${summary.netStatSum >= 0 ? '+' : ''}${summary.netStatSum} pts stats`}
                </div>
              </div>
            </div>

            {/* Mini SVG Sparkline */}
            {sparkline && (
              <div className="rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] px-2.5 py-2">
                <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)] mb-1">
                  <span>{sparkline.useStatSeries ? 'Tendencia de stats' : 'Curva OVR'}</span>
                  <span className="tabular-nums text-[var(--text-primary)] font-semibold">
                    {sparkline.useStatSeries
                      ? `0 → ${sparkline.endVal >= 0 ? '+' : ''}${sparkline.endVal}`
                      : `${sparkline.startVal} → ${sparkline.endVal}`}
                  </span>
                </div>
                <svg
                  viewBox={`0 0 ${sparkline.w} ${sparkline.h}`}
                  className={`w-full h-11 overflow-visible ${sparkColorClass}`}
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {sparkline.areaPath && <path d={sparkline.areaPath} fill={`url(#${gradId})`} />}
                  <polyline
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={sparkline.linePoints}
                  />
                  {sparkline.pts.length > 0 && (
                    <>
                      <circle
                        cx={sparkline.pts[0].x}
                        cy={sparkline.pts[0].y}
                        r="2.5"
                        fill="var(--text-muted)"
                      />
                      <circle
                        cx={sparkline.pts[sparkline.pts.length - 1].x}
                        cy={sparkline.pts[sparkline.pts.length - 1].y}
                        r="3.5"
                        fill="currentColor"
                        stroke="var(--bg-card)"
                        strokeWidth="1.5"
                      />
                    </>
                  )}
                </svg>
              </div>
            )}

            {/* 5-Stat Cumulative Delta Strip */}
            <div className="grid grid-cols-5 gap-1 text-center font-mono">
              {STAT_ORDER.map((key) => {
                const delta = prog.statDeltas[key];
                return (
                  <div
                    key={key}
                    className="rounded-md bg-[var(--bg-elevated)] border border-[var(--border-inner)] py-1 px-0.5"
                  >
                    <div className="text-[9px] text-[var(--text-muted)]">{STAT_SHORT_LABELS[key]}</div>
                    <div className="text-xs font-bold text-[var(--text-primary)] tabular-nums leading-tight">
                      {player.stats[key]}
                    </div>
                    <div
                      className={`text-[9px] font-bold tabular-nums leading-tight ${
                        delta > 0
                          ? 'text-[#15803D] dark:text-[#86EFAC]'
                          : delta < 0
                            ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                            : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : '—'}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Recent Progression History Log */}
            {recentEvents.length > 0 && (
              <div className="space-y-1 pt-2 border-t border-[var(--border-inner)]">
                <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">
                  Últimos cambios
                </div>
                <ul className="space-y-1 max-h-36 overflow-y-auto app-scrollbar pr-0.5">
                  {recentEvents.map((ev, idx) => {
                    const src = formatSourceLabel(ev);
                    const pos = ev.delta > 0;
                    const ovrChanged = ev.ovrAfter !== ev.ovrBefore;
                    return (
                      <li
                        key={`${ev.season}_${ev.round}_${ev.statKey}_${idx}`}
                        className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded bg-[var(--bg-elevated)]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0 tabular-nums">
                            T{ev.season}·{ev.round > 0 ? `J${ev.round}` : 'Fin'}
                          </span>
                          {src.icon === 'match' ? (
                            <Sparkles className="w-3 h-3 text-[#CA8A04] dark:text-[#FDE047] shrink-0" />
                          ) : src.icon === 'training' ? (
                            <Dumbbell className="w-3 h-3 text-[#0284C7] dark:text-[#7DD3FC] shrink-0" />
                          ) : (
                            <Calendar className="w-3 h-3 text-[#7C3AED] dark:text-[#C4B5FD] shrink-0" />
                          )}
                          <span className="text-[var(--text-primary)] truncate">{src.label}</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-mono shrink-0 tabular-nums">
                          <span
                            className={`inline-flex items-center gap-0.5 font-bold ${
                              pos
                                ? 'text-[#15803D] dark:text-[#86EFAC]'
                                : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                            }`}
                          >
                            {pos ? (
                              <TrendingUp className="w-2.5 h-2.5" />
                            ) : (
                              <TrendingDown className="w-2.5 h-2.5" />
                            )}
                            {pos ? `+${ev.delta}` : ev.delta} {STAT_SHORT_LABELS[ev.statKey]}
                          </span>
                          {ovrChanged && (
                            <span className="text-[9px] text-[var(--text-muted)]">
                              ({ev.ovrBefore}→{ev.ovrAfter})
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
