import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowRight, Check, Info, X } from 'lucide-react';
import type { Club, ConsumableItem, Player, Position } from '../../types/game';
import {
  CONSUMABLE_DEF_MAP,
  CONSUMABLE_LOCKER_LIMIT,
  CONSUMABLE_RARITY_META,
  getConsumableDisplayLabels,
  getConsumableEnergyGainPct,
  getPermanentConversionTargets,
  MAX_TEMP_CONSUMABLES_PER_MATCH,
} from '../../config/consumableBalance';
import { ENERGY_BALANCE } from '../../config/careerBalance';
import {
  getEligibleConsumablesForPlayer,
  previewConsumableApplication,
} from '../../engine/leagueActions';
import {
  getPlayerActiveConsumableEffects,
  getPositionFullName,
} from '../../engine/calculations';
import { getOvrBadgeClass, getTierFromOvr, PlayerAvatar } from '../PlayerAvatar';
import { CountryFlag } from '../CountryFlag';
import { EnergyBar } from '../EnergyBar';
import { PlayerStatusBadges } from '../PlayerStatusBadges';
import {
  ConsumableCard,
  ConsumableCardsIcon,
  ConsumableEffectMicroBadge,
} from './ConsumableVisual';

interface PlayerConsumableModalProps {
  player: Player;
  club: Club;
  clubPlayers: Player[];
  busyAction?: string | null;
  onApply: (
    consumableId: string,
    target?: { playerId?: string; targetPosition?: Position }
  ) => Promise<boolean> | boolean | void;
  onOpenLocker?: () => void;
  onClose: () => void;
}

/**
 * Player-first consumable application modal opened directly from Plantilla
 * (starter modal on pitch click, bench shortcut, or roster table row).
 */
export const PlayerConsumableModal: React.FC<PlayerConsumableModalProps> = ({
  player,
  club,
  clubPlayers,
  busyAction,
  onApply,
  onOpenLocker,
  onClose,
}) => {
  const locker = club.consumables ?? [];
  const activeEffects = club.activeConsumableEffects ?? [];
  const playerEffects = useMemo(
    () => getPlayerActiveConsumableEffects(player.id, activeEffects),
    [player.id, activeEffects]
  );

  const eligibleConsumables = useMemo(
    () => getEligibleConsumablesForPlayer(club, player),
    [club, player]
  );

  const [selectedConsumableId, setSelectedConsumableId] = useState<string | null>(
    () => eligibleConsumables[0]?.id ?? null
  );
  const [selectedTargetPos, setSelectedTargetPos] = useState<Position | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  // Keep selection valid if eligible list updates
  useEffect(() => {
    if (!selectedConsumableId || !eligibleConsumables.some((c) => c.id === selectedConsumableId)) {
      setSelectedConsumableId(eligibleConsumables[0]?.id ?? null);
    }
  }, [eligibleConsumables, selectedConsumableId]);

  const selectedConsumable: ConsumableItem | null = useMemo(
    () => eligibleConsumables.find((c) => c.id === selectedConsumableId) ?? null,
    [eligibleConsumables, selectedConsumableId]
  );

  const isPermPos = selectedConsumable?.defId === 'pos_perm_diamond';
  const permPosTargets = useMemo(() => {
    if (!isPermPos) return [];
    return getPermanentConversionTargets(player.position);
  }, [isPermPos, player.position]);

  // Auto-select single target position (e.g. MD -> ED) or default first for MC (MCD / MCO)
  useEffect(() => {
    if (!isPermPos) {
      setSelectedTargetPos(undefined);
      return;
    }
    if (permPosTargets.length === 1) {
      setSelectedTargetPos(permPosTargets[0]);
    } else if (
      permPosTargets.length > 1 &&
      (!selectedTargetPos || !permPosTargets.includes(selectedTargetPos))
    ) {
      setSelectedTargetPos(permPosTargets[0]);
    }
  }, [isPermPos, permPosTargets, selectedTargetPos]);

  // Lock background scroll (with scrollbar width compensation) & close on Escape
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, submitting]);

  const selectedLabels = selectedConsumable
    ? getConsumableDisplayLabels(selectedConsumable)
    : null;

  const preview = useMemo(() => {
    if (!selectedConsumable) return null;
    return previewConsumableApplication(club, clubPlayers, selectedConsumable, {
      playerId: player.id,
      targetPosition: isPermPos ? selectedTargetPos : undefined,
    });
  }, [club, clubPlayers, isPermPos, player.id, selectedConsumable, selectedTargetPos]);

  const selectedEnergyPreview = useMemo(() => {
    if (!selectedConsumable || selectedConsumable.category !== 'energy_single' || !preview?.valid) {
      return null;
    }
    const def = CONSUMABLE_DEF_MAP[selectedConsumable.defId];
    const gain = getConsumableEnergyGainPct(def?.energyDrainMultiplier ?? 1);
    const before = Math.round(player.stamina);
    const after = Math.round(
      Math.min(ENERGY_BALANCE.maxStamina, Math.round((player.stamina + gain) * 2) / 2)
    );
    return { before, after };
  }, [player.stamina, preview?.valid, selectedConsumable]);

  const isBusy = submitting || Boolean(busyAction);
  const canConfirm = Boolean(selectedConsumable && preview?.valid && !isBusy);
  const otherLockerCount = Math.max(0, locker.length - eligibleConsumables.length);
  const shortPlayerName = player.name.split(' ').slice(1).join(' ') || player.name;

  const handleConfirm = async () => {
    if (!selectedConsumable || !canConfirm) return;
    setSubmitting(true);
    try {
      const res = await onApply(selectedConsumable.id, {
        playerId: player.id,
        ...(isPermPos && selectedTargetPos ? { targetPosition: selectedTargetPos } : {}),
      });
      if (res !== false) {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Aplicar consumible a ${player.name}`}
      data-testid="player-consumable-modal"
      className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border-t sm:border border-[var(--border-strong)] shadow-2xl overflow-hidden"
      >
        {/* Header with selected player summary */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-inner)] bg-[var(--bg-elevated)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar
              seed={player.avatarSeed}
              tier={getTierFromOvr(player.ovr)}
              primaryColor={club.primaryColor}
              secondaryColor={club.secondaryColor}
              size={42}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <CountryFlag code={player.nationality} size={14} showTooltip={false} />
                <h3 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] leading-tight truncate">
                  {player.name}
                </h3>
                <span
                  className={`font-mono text-xs font-bold px-1.5 py-0.5 rounded ${getOvrBadgeClass(player.ovr)}`}
                >
                  {player.ovr}
                </span>
                <PlayerStatusBadges player={player} compact />
                {playerEffects.map((eff) => (
                  <ConsumableEffectMicroBadge key={eff.id} effect={eff} size={18} />
                ))}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
                <span className="font-bold text-[var(--text-primary)]">
                  {player.position}
                </span>
                <span>· {player.age} años</span>
                <span>·</span>
                <EnergyBar stamina={player.stamina} variant="table" className="w-14" />
                <span className="text-[var(--accent-bright)] font-semibold">
                  · Activos {activeEffects.length}/{MAX_TEMP_CONSUMABLES_PER_MATCH}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Cerrar selector de consumibles"
            className="w-8 h-8 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain app-scrollbar p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
          {eligibleConsumables.length === 0 ? (
            <div className="py-8 px-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-center space-y-2.5">
              <div className="w-11 h-11 mx-auto rounded-xl bg-[var(--bg-card)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--accent-bright)]">
                <ConsumableCardsIcon className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {locker.length === 0
                  ? 'Tu Taquilla está vacía'
                  : `Sin consumibles aplicables a ${shortPlayerName}`}
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
                {locker.length === 0
                  ? 'Consigue Sobres de Consumibles en el Correo del Club al liquidar cada jornada.'
                  : 'Los consumibles actuales de tu Taquilla son de equipo o no cumplen los requisitos para este jugador (por ejemplo, posición, lesión, sanción o límite de mejora de rendimiento).'}
              </p>
              {onOpenLocker && locker.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLocker();
                  }}
                  className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  <ConsumableCardsIcon className="w-3.5 h-3.5" />
                  Abrir Taquilla ({locker.length}/{CONSUMABLE_LOCKER_LIMIT})
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[var(--text-secondary)]">
                  Consumibles disponibles para este jugador ({eligibleConsumables.length})
                </div>
                {onOpenLocker && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenLocker();
                    }}
                    className="text-[11px] font-semibold text-[var(--accent-bright)] hover:underline cursor-pointer"
                  >
                    Ver Taquilla ({locker.length}/{CONSUMABLE_LOCKER_LIMIT})
                  </button>
                )}
              </div>

              {/* Eligible Consumable Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                {eligibleConsumables.map((item) => {
                  const isSelected = selectedConsumableId === item.id;
                  const def = CONSUMABLE_DEF_MAP[item.defId];
                  const labels = getConsumableDisplayLabels(item);
                  const rMeta = CONSUMABLE_RARITY_META[labels.rarity];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`player-consumable-option-${item.id}`}
                      onClick={() => setSelectedConsumableId(item.id)}
                      className={`p-2.5 rounded-xl border flex flex-col items-center text-center transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--bg-highlight)] border-[var(--accent-bright)] ring-1 ring-[var(--accent-bright)]/40'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent-bright)]/60'
                      }`}
                    >
                      <div className="w-[86px] sm:w-[96px]">
                        <ConsumableCard
                          consumable={item}
                          selected={isSelected}
                          showFoil={isSelected || item.rarity === 'gold' || item.rarity === 'diamond'}
                        />
                      </div>
                      <div className="mt-2 w-full min-w-0 space-y-0.5">
                        <div className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                          {labels.name}
                        </div>
                        <div className="flex items-center justify-center gap-1 flex-wrap">
                          <span
                            style={{
                              backgroundColor: rMeta.badgeBg,
                              color: rMeta.badgeText,
                              borderColor: `${rMeta.accent}60`,
                            }}
                            className="px-1.5 py-[1px] rounded border text-[9px] font-mono font-bold uppercase"
                          >
                            {rMeta.label}
                          </span>
                          <span className="text-[9px] font-mono text-[var(--text-secondary)]">
                            {def.isTemporary ? 'Temporal' : 'Directo'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Target position picker for MC -> MCD / MCO */}
              {isPermPos && permPosTargets.length > 1 && (
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] space-y-2">
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    Elige la nueva posición permanente para {player.name}:
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {permPosTargets.map((pos) => {
                      const active = selectedTargetPos === pos;
                      return (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => setSelectedTargetPos(pos)}
                          className={`px-3 py-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--bg-highlight)] border-[var(--accent-bright)] text-[var(--accent-bright)]'
                              : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          {pos} · {getPositionFullName(pos)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Before -> After Preview */}
              {selectedConsumable && selectedLabels && preview && (
                <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--accent-bright)]">
                      <ConsumableCardsIcon className="w-3.5 h-3.5" />
                      <span>Vista previa · Antes → Después</span>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-[var(--text-primary)]">
                      {selectedLabels.effectPill}
                    </span>
                  </div>

                  {!preview.valid && preview.errorMessage ? (
                    <div className="flex items-start gap-2 text-xs text-[var(--danger-text)]">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{preview.errorMessage}</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedEnergyPreview && (
                        <div className="p-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs font-mono font-bold tabular-nums">
                            <span className="font-sans text-[var(--text-secondary)] font-semibold">
                              Energía
                            </span>
                            <span className="text-[var(--accent-bright)]">
                              {selectedEnergyPreview.before}% → {selectedEnergyPreview.after}%
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <EnergyBar
                              stamina={selectedEnergyPreview.before}
                              variant="table"
                              interactive={false}
                              className="flex-1 w-full"
                            />
                            <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0" />
                            <EnergyBar
                              stamina={selectedEnergyPreview.after}
                              variant="table"
                              interactive={false}
                              className="flex-1 w-full"
                            />
                          </div>
                        </div>
                      )}
                      <ul className="space-y-1">
                        {preview.beforeAfterLines.map((line, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-1.5 text-xs text-[var(--text-primary)]"
                          >
                            <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0 mt-0.5" />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {preview.spilloverNotice && (
                    <div className="flex items-start gap-1.5 pt-1 text-[11px] text-[#B45309] dark:text-[#FDE047]">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{preview.spilloverNotice}</span>
                    </div>
                  )}
                </div>
              )}

              {otherLockerCount > 0 && (
                <p className="text-[11px] text-[var(--text-muted)] text-center">
                  Tienes {otherLockerCount}{' '}
                  {otherLockerCount === 1
                    ? 'otro consumible en Taquilla'
                    : 'otros consumibles en Taquilla'}{' '}
                  (de equipo o no aplicables a este jugador).
                </p>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-3.5 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-3.5 border-t border-[var(--border-inner)] bg-[var(--bg-elevated)] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-4 py-2 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            Cancelar
          </button>
          {eligibleConsumables.length > 0 && (
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => void handleConfirm()}
              data-testid="player-consumable-confirm-btn"
              className={`w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2.5 sm:py-2 rounded-xl sm:rounded-lg text-xs sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                canConfirm
                  ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer shadow-xs'
                  : 'bg-[var(--bg-pill)] border border-[var(--border-strong)] text-[var(--text-muted)] cursor-not-allowed'
              }`}
            >
              <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span>{isBusy ? 'Aplicando...' : `Aplicar a ${shortPlayerName}`}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
