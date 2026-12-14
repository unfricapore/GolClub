import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeftRight, Ban, ChevronDown, ChevronUp, Users, X } from 'lucide-react';
import type { ActiveConsumableEffect, Club, Player, Position, PositionLine } from '../types/game';
import {
  getEffectiveOvr,
  getEffectiveOvrBreakdown,
  getPlayerActiveConsumableEffects,
  getPositionCompatibility,
  getPositionFullName,
  getPositionLine,
  getTierLabel,
  hasActiveRoleFit,
  isPlayerAvailableForMatch,
  isPlayerKnocked,
  type PositionCompatibility,
} from '../engine/calculations';
import { CountryFlag } from './CountryFlag';
import { EffectiveOvrBadge } from './EffectiveOvrBadge';
import { EnergyBar } from './EnergyBar';
import {
  getOvrBadgeClass,
  getTierFromOvr,
  PlayerAvatar,
  TIER_STYLES,
} from './PlayerAvatar';
import { PlayerProgressionBadge } from './PlayerProgressionBadge';
import { PlayerStatusBadges } from './PlayerStatusBadges';
import {
  ConsumableCardsIcon,
  ConsumableEffectMicroBadge,
} from './consumables/ConsumableVisual';

export interface EvaluatedSubstitute {
  player: Player;
  effectiveOvr: number;
  ovrDiff: number;
  compat: PositionCompatibility;
  isAvailable: boolean;
  isExactPosition: boolean;
  isSameLine: boolean;
}

export interface GroupedBenchSubstitutes {
  exactPosition: EvaluatedSubstitute[];
  sameLine: EvaluatedSubstitute[];
  otherPositions: EvaluatedSubstitute[];
}

const POSITION_LINE_LABEL: Record<PositionLine, string> = {
  POR: 'Portería',
  DEF: 'Defensa',
  MED: 'Centro del campo',
  DEL: 'Delantera',
};

function compareEvaluatedSubstitutes(
  a: EvaluatedSubstitute,
  b: EvaluatedSubstitute
): number {
  // 1) Available (healthy/knocked, not injured/suspended) before unavailable
  if (a.isAvailable !== b.isAvailable) {
    return a.isAvailable ? -1 : 1;
  }
  // 2) Effective OVR for the target slot descending
  if (b.effectiveOvr !== a.effectiveOvr) {
    return b.effectiveOvr - a.effectiveOvr;
  }
  // 3) Base OVR descending
  if (b.player.ovr !== a.player.ovr) {
    return b.player.ovr - a.player.ovr;
  }
  // 4) Lower out-of-position penalty
  if (a.compat.penaltyPct !== b.compat.penaltyPct) {
    return a.compat.penaltyPct - b.compat.penaltyPct;
  }
  // 5) Higher stamina
  if (b.player.stamina !== a.player.stamina) {
    return b.player.stamina - a.player.stamina;
  }
  // 6) Stable alphabetical order
  return a.player.name.localeCompare(b.player.name, 'es', {
    sensitivity: 'base',
  });
}

/**
 * Evaluates and groups bench substitutes for a given tactical slot position,
 * ordering every group by effective OVR in that slot (descending) with
 * available players prioritized ahead of injured/suspended ones.
 */
export function getOrderedBenchSubstitutesForSlot(
  bench: Player[],
  slotPosition: Position,
  starterEffectiveOvr: number,
  activeEffects?: readonly ActiveConsumableEffect[]
): GroupedBenchSubstitutes {
  const slotLine = getPositionLine(slotPosition);
  const exactPosition: EvaluatedSubstitute[] = [];
  const sameLine: EvaluatedSubstitute[] = [];
  const otherPositions: EvaluatedSubstitute[] = [];

  for (const player of bench) {
    const roleFit = hasActiveRoleFit(player.id, activeEffects);
    const compat = getPositionCompatibility(player.position, slotPosition, roleFit);
    const effectiveOvr = getEffectiveOvr(player, slotPosition, activeEffects);
    const isExactPosition = player.position === slotPosition;
    const isSameLine = !isExactPosition && getPositionLine(player.position) === slotLine;

    const evaluated: EvaluatedSubstitute = {
      player,
      effectiveOvr,
      ovrDiff: effectiveOvr - starterEffectiveOvr,
      compat,
      isAvailable: isPlayerAvailableForMatch(player),
      isExactPosition,
      isSameLine,
    };

    if (isExactPosition) {
      exactPosition.push(evaluated);
    } else if (isSameLine) {
      sameLine.push(evaluated);
    } else {
      otherPositions.push(evaluated);
    }
  }

  exactPosition.sort(compareEvaluatedSubstitutes);
  sameLine.sort(compareEvaluatedSubstitutes);
  otherPositions.sort(compareEvaluatedSubstitutes);

  return { exactPosition, sameLine, otherPositions };
}

interface StarterSubstituteModalProps {
  starter: Player;
  slotPosition: Position;
  bench: Player[];
  club: Pick<Club, 'primaryColor' | 'secondaryColor' | 'activeConsumableEffects'>;
  eligibleConsumablesCount?: number;
  onOpenConsumables?: () => void;
  onSelectSubstitute: (substituteId: string) => void;
  onClose: () => void;
}

export const StarterSubstituteModal: React.FC<StarterSubstituteModalProps> = ({
  starter,
  slotPosition,
  bench,
  club,
  eligibleConsumablesCount = 0,
  onOpenConsumables,
  onSelectSubstitute,
  onClose,
}) => {
  const starterActiveEffects = useMemo(
    () => getPlayerActiveConsumableEffects(starter.id, club.activeConsumableEffects),
    [starter.id, club.activeConsumableEffects]
  );
  const starterBreakdown = useMemo(
    () => getEffectiveOvrBreakdown(starter, slotPosition, club.activeConsumableEffects),
    [starter, slotPosition, club.activeConsumableEffects]
  );
  const starterEffOvr = starterBreakdown.effectiveOvr;
  const starterCompat = useMemo(
    () =>
      getPositionCompatibility(
        starter.position,
        slotPosition,
        hasActiveRoleFit(starter.id, club.activeConsumableEffects)
      ),
    [starter.id, starter.position, slotPosition, club.activeConsumableEffects]
  );
  const starterTier = getTierFromOvr(starter.ovr);
  const starterTierTheme = TIER_STYLES[starterTier];
  const starterUnavailable = !isPlayerAvailableForMatch(starter);

  const grouped = useMemo(
    () =>
      getOrderedBenchSubstitutesForSlot(
        bench,
        slotPosition,
        starterEffOvr,
        club.activeConsumableEffects
      ),
    [bench, slotPosition, starterEffOvr, club.activeConsumableEffects]
  );

  const hasRecommendedSubs =
    grouped.exactPosition.length > 0 || grouped.sameLine.length > 0;
  const [showOtherPositions, setShowOtherPositions] = useState(!hasRecommendedSubs);

  useEffect(() => {
    setShowOtherPositions(!hasRecommendedSubs);
  }, [starter.id, slotPosition, hasRecommendedSubs]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Lock background page scroll while modal is open (prevents double scrollbars on desktop & mobile)
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, []);

  const slotFullName = getPositionFullName(slotPosition);
  const slotLine = getPositionLine(slotPosition);
  const slotLineLabel = POSITION_LINE_LABEL[slotLine];

  const renderSubstituteRow = (item: EvaluatedSubstitute) => {
    const { player, effectiveOvr, ovrDiff, compat, isAvailable, isExactPosition } = item;
    const tier = getTierFromOvr(player.ovr);
    const tierTheme = TIER_STYLES[tier];
    const isKnocked = isPlayerKnocked(player);
    const subBreakdown = getEffectiveOvrBreakdown(
      player,
      slotPosition,
      club.activeConsumableEffects
    );
    const tooltip = subBreakdown.lines.map((l) => `${l.label}: ${l.value}`).join(' · ');
    const showEffectiveDiffFromBase = effectiveOvr !== player.ovr;

    const diffLabel = !isAvailable
      ? 'Baja'
      : ovrDiff > 0
        ? `+${ovrDiff}`
        : ovrDiff < 0
          ? `${ovrDiff}`
          : '=';
    const diffClass = !isAvailable
      ? 'bg-[#FEE2E2] text-[#991B1B] dark:bg-[#991B1B]/35 dark:text-[#FCA5A5]'
      : ovrDiff > 0
        ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#15803D]/30 dark:text-[#86EFAC]'
        : ovrDiff < 0
          ? 'bg-[#FEE2E2] text-[#991B1B] dark:bg-[#991B1B]/30 dark:text-[#FCA5A5]'
          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]';

    const penaltyPillClass =
      compat.severity === 'severe' || compat.severity === 'critical'
        ? 'bg-[rgba(220,38,38,0.14)] border border-[#EF4444]/60 text-[#DC2626] dark:text-[#FCA5A5]'
        : compat.severity === 'minor'
          ? 'bg-[rgba(245,158,11,0.14)] border border-[#F59E0B]/50 text-[#B45309] dark:text-[#FDE68A]'
          : 'bg-[rgba(217,119,6,0.16)] border border-[#F59E0B]/60 text-[#B45309] dark:text-[#FCD34D]';

    const rowTooltip = !isAvailable
      ? 'No disponible para alinear (lesionado o sancionado)'
      : tooltip;

    return (
      <button
        key={player.id}
        type="button"
        disabled={!isAvailable}
        aria-disabled={!isAvailable}
        data-testid={`sub-picker-player-${player.id}`}
        onClick={() => {
          if (!isAvailable) return;
          onSelectSubstitute(player.id);
        }}
        title={rowTooltip}
        className={`w-full p-2.5 sm:p-3 rounded-xl border flex items-center justify-between gap-2.5 text-left transition-all ${
          !isAvailable
            ? 'bg-[#FEF2F2]/75 dark:bg-[#450A0A]/30 border-[#EF4444]/45 opacity-65 cursor-not-allowed'
            : `${tierTheme.cardBg} hover:border-[var(--accent-primary)] hover:shadow-xs cursor-pointer`
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={!isAvailable ? 'grayscale opacity-75 shrink-0' : 'shrink-0'}>
            <PlayerAvatar
              seed={player.avatarSeed}
              tier={tier}
              primaryColor={club.primaryColor}
              secondaryColor={club.secondaryColor}
              size={38}
            />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)] min-w-0 flex-wrap">
              <CountryFlag code={player.nationality} size={15} />
              <span className="truncate">{player.name}</span>
              <PlayerStatusBadges player={player} compact />
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--text-secondary)] font-mono tabular-nums">
              <span
                title={getPositionFullName(player.position)}
                className={`px-1.5 py-[1px] rounded text-[11px] font-bold ${
                  isExactPosition
                    ? 'bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/60 text-[var(--accent-bright)]'
                    : 'bg-[var(--bg-elevated)] border border-[var(--border-inner)] text-[var(--text-primary)]'
                }`}
              >
                {player.position}
              </span>
              {compat.isOutOfPosition && (
                <span
                  className={`px-1.5 py-[1px] rounded text-[10px] font-bold ${penaltyPillClass}`}
                >
                  -{compat.penaltyPct}%
                </span>
              )}
              <span>· {player.age}a</span>
              <span className={`font-semibold font-sans ${tierTheme.badgeText}`}>
                · {getTierLabel(tier)}
              </span>
            </div>
            <div className="mt-1 flex items-center">
              <EnergyBar
                stamina={player.stamina}
                variant="table"
                interactive={false}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PlayerProgressionBadge player={player} compact />
          <div className="flex flex-col items-end gap-0.5">
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded ${diffClass}`}
                title={
                  !isAvailable
                    ? 'Jugador no disponible para alinear'
                    : `Diferencia de media efectiva respecto a ${starter.name} en ${slotPosition}`
                }
              >
                {!isAvailable && <Ban className="w-3 h-3 shrink-0" />}
                <span>{diffLabel}</span>
              </span>
              <span
                className={`font-mono text-sm font-bold tabular-nums px-2 py-0.5 rounded-md ${
                  !isAvailable
                    ? 'bg-[#DC2626] text-white'
                    : getOvrBadgeClass(effectiveOvr)
                }`}
              >
                {effectiveOvr}
              </span>
            </div>
            {showEffectiveDiffFromBase && (
              <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                Base {player.ovr}
                {isKnocked ? ' · Tocado' : ''}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sub-picker-title"
      data-testid="starter-substitute-modal"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90dvh] sm:max-h-[86dvh] bg-[var(--bg-card)] border-t sm:border border-[var(--border-subtle)] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-[var(--border-inner)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ArrowLeftRight className="w-4 h-4 text-[var(--accent-bright)] shrink-0" />
            <div className="min-w-0">
              <h3
                id="sub-picker-title"
                className="font-display text-xl font-bold text-[var(--text-primary)] leading-tight truncate"
              >
                Suplentes para {slotPosition}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {slotFullName} · Ordenados por OVR en esta posición
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de suplentes"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selected Starter Summary */}
        <div className="px-5 py-3 bg-[var(--bg-elevated)] border-b border-[var(--border-inner)] shrink-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1.5">
            Titular actual
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <PlayerAvatar
                seed={starter.avatarSeed}
                tier={starterTier}
                primaryColor={club.primaryColor}
                secondaryColor={club.secondaryColor}
                size={38}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)] flex-wrap">
                  <CountryFlag code={starter.nationality} size={15} />
                  <span className="truncate">{starter.name}</span>
                  <PlayerStatusBadges player={starter} compact />
                  {starterActiveEffects.map((eff) => (
                    <ConsumableEffectMicroBadge key={eff.id} effect={eff} size={18} />
                  ))}
                </div>
                <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums flex flex-wrap items-center gap-x-1.5">
                  <span className="font-bold text-[var(--text-primary)]">
                    {starter.position}
                  </span>
                  {starterCompat.isOutOfPosition && (
                    <span className="text-[#DC2626] dark:text-[#FCA5A5] font-semibold">
                      (en {slotPosition} -{starterCompat.penaltyPct}%)
                    </span>
                  )}
                  <span>· {starter.age}a</span>
                  <span className={`font-sans font-semibold ${starterTierTheme.badgeText}`}>
                    · {getTierLabel(starterTier)}
                  </span>
                </div>
                <div className="mt-1 flex items-center">
                  <EnergyBar
                    stamina={starter.stamina}
                    variant="table"
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end shrink-0">
              <EffectiveOvrBadge
                breakdown={starterBreakdown}
                playerName={`${starter.name} · ${slotPosition}`}
                badgeClassName={`font-mono text-sm font-bold tabular-nums px-2 py-0.5 rounded-md ${
                  starterUnavailable
                    ? 'bg-[#DC2626] text-white'
                    : getOvrBadgeClass(starterEffOvr)
                }`}
              />
              {starterEffOvr !== starter.ovr && (
                <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums mt-0.5">
                  Base {starter.ovr}
                </span>
              )}
            </div>
          </div>

          {onOpenConsumables && (
            <div className="mt-2.5 pt-2.5 border-t border-[var(--border-inner)] flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--text-secondary)]">
                {eligibleConsumablesCount > 0
                  ? `${eligibleConsumablesCount} ${eligibleConsumablesCount === 1 ? 'consumible disponible' : 'consumibles disponibles'} para este titular`
                  : 'Sin consumibles aplicables en tu Taquilla'}
              </span>
              <button
                type="button"
                data-testid="starter-modal-apply-consumable-btn"
                onClick={onOpenConsumables}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                  eligibleConsumablesCount > 0
                    ? 'bg-[#15803D] hover:bg-[#166534] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white shadow-2xs'
                    : 'bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <ConsumableCardsIcon className="w-3.5 h-3.5" />
                <span>Aplicar consumible</span>
                {eligibleConsumablesCount > 0 && (
                  <span className="px-1.5 py-[1px] rounded-full bg-white/20 font-mono text-[10px] font-bold tabular-nums">
                    {eligibleConsumablesCount}
                  </span>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Substitutes List */}
        <div className="flex-1 min-h-0 p-3.5 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 overflow-y-auto overscroll-contain match-scrollbar">
          {bench.length === 0 ? (
            <div className="py-8 text-center">
              <Users className="w-8 h-8 text-[var(--text-muted)] mx-auto mb-2 opacity-60" />
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Sin suplentes en el banquillo
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Ficha jugadores en el mercado para disponer de recambios.
              </p>
            </div>
          ) : (
            <>
              {/* Exact Same Position Section */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-[var(--accent-bright)]">
                    Misma posición · {slotPosition} ({grouped.exactPosition.length})
                  </span>
                  {grouped.exactPosition.length > 0 && (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Sin penalización
                    </span>
                  )}
                </div>

                {grouped.exactPosition.length > 0 ? (
                  <div className="space-y-2" data-testid="sub-picker-exact-list">
                    {grouped.exactPosition.map(renderSubstituteRow)}
                  </div>
                ) : (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-inner)] text-xs text-[var(--text-secondary)]">
                    No tienes suplentes naturales de <strong>{slotPosition}</strong> ({slotFullName}) en el banquillo.
                  </div>
                )}
              </div>

              {/* Same Tactical Line Section (only -5% penalty) */}
              {grouped.sameLine.length > 0 && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                      Misma línea · {slotLineLabel} ({grouped.sameLine.length})
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Posición secundaria (-5%)
                    </span>
                  </div>
                  <div className="space-y-2" data-testid="sub-picker-sameline-list">
                    {grouped.sameLine.map(renderSubstituteRow)}
                  </div>
                </div>
              )}

              {/* Other Positions Section (collapsible when exact/same-line exist) */}
              {grouped.otherPositions.length > 0 && (
                <div className="pt-1 border-t border-[var(--border-inner)]">
                  <button
                    type="button"
                    aria-expanded={showOtherPositions}
                    onClick={() => setShowOtherPositions((prev) => !prev)}
                    className="w-full py-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <span>
                      Otros suplentes ({grouped.otherPositions.length})
                    </span>
                    {showOtherPositions ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {showOtherPositions && (
                    <div
                      className="mt-2 space-y-2"
                      data-testid="sub-picker-other-list"
                    >
                      {grouped.otherPositions.map(renderSubstituteRow)}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
