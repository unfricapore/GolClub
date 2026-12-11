import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, Info, X } from 'lucide-react';
import type { Club, ConsumableItem, Player, Position } from '../../types/game';
import {
  CONSUMABLE_DEF_MAP,
  CONSUMABLE_RARITY_META,
  getConsumableDisplayLabels,
  getConsumableEnergyGainPct,
  getPermanentConversionTargets,
} from '../../config/consumableBalance';
import { ENERGY_BALANCE } from '../../config/careerBalance';
import {
  getEligiblePlayersForConsumable,
  previewConsumableApplication,
} from '../../engine/leagueActions';
import {
  getPlayerHealthStatus,
  getPlayerInjuryRounds,
  getPlayerSuspensionRounds,
  getPlayerYellowCards,
  getPositionFullName,
} from '../../engine/calculations';
import { getOvrBadgeClass, getTierFromOvr, PlayerAvatar } from '../PlayerAvatar';
import { CountryFlag } from '../CountryFlag';
import { EnergyBar } from '../EnergyBar';
import { PlayerStatusBadges } from '../PlayerStatusBadges';
import { ConsumableCard, ConsumableCardsIcon } from './ConsumableVisual';

interface ApplyConsumableModalProps {
  consumable: ConsumableItem;
  club: Club;
  clubPlayers: Player[];
  busyAction?: string | null;
  onConfirm: (target?: { playerId?: string; targetPosition?: Position }) => Promise<boolean> | boolean | void;
  onClose: () => void;
}

function getEmptyEligibleCopy(item: ConsumableItem): string {
  switch (item.defId) {
    case 'med_knock_bronze':
      return 'Ningún futbolista de tu plantilla está Tocado en este momento.';
    case 'med_physio_silver':
    case 'med_specialist_gold':
    case 'med_miracle_diamond':
      return '¡Buenas noticias! No tienes futbolistas lesionados en tu plantilla.';
    case 'disc_yellows_bronze':
      return 'Ningún jugador tiene tarjetas amarillas acumuladas esta temporada.';
    case 'disc_appeal_silver':
    case 'disc_partial_pardon_gold':
      return 'No tienes ningún jugador sancionado actualmente.';
    case 'disc_full_pardon_diamond':
      return 'Todos tus jugadores están limpios de sanciones y tarjetas amarillas.';
    case 'ene1_bronze':
    case 'ene1_silver':
    case 'ene1_gold':
      return 'Toda tu plantilla está al 100% de energía.';
    case 'pos_perm_diamond':
      return 'No tienes futbolistas en posiciones convertibles (MCD, MC, MCO, MD, ED, MI, EI).';
    case 'perf_perm_ovr_diamond':
      return 'Todos tus futbolistas ya están al máximo (99 OVR).';
    case 'perf_stat_bronze':
    case 'perf_ovr_silver':
    case 'spec_double_prog_gold':
      return 'Todos los jugadores elegibles ya tienen un potenciador de rendimiento/progresión activo este partido.';
    case 'pos_role_1p_bronze':
    case 'pos_role_3p_silver':
      return 'Todos tus jugadores de campo ya tienen un Ajuste de Rol activo.';
    default:
      return 'No hay jugadores elegibles para este consumible en este momento.';
  }
}

export const ApplyConsumableModal: React.FC<ApplyConsumableModalProps> = ({
  consumable,
  club,
  clubPlayers,
  busyAction,
  onConfirm,
  onClose,
}) => {
  const def = CONSUMABLE_DEF_MAP[consumable.defId];
  const labels = getConsumableDisplayLabels(consumable);
  const rarityMeta = CONSUMABLE_RARITY_META[labels.rarity];
  const isTeamScope = def.targetScope === 'team';
  const isEnergyConsumable =
    consumable.category === 'energy_single' || consumable.category === 'energy_squad';

  const eligiblePlayers = useMemo(
    () => (isTeamScope ? [] : getEligiblePlayersForConsumable(club, clubPlayers, consumable)),
    [club, clubPlayers, consumable, isTeamScope]
  );

  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(
    eligiblePlayers[0]?.id ?? null
  );
  const [selectedTargetPosition, setSelectedTargetPosition] = useState<Position | undefined>(() => {
    const first = eligiblePlayers[0];
    if (consumable.defId === 'pos_perm_diamond' && first) {
      const targets = getPermanentConversionTargets(first.position);
      return targets.length === 1 ? targets[0] : undefined;
    }
    return undefined;
  });

  // Reset target position whenever selected player changes
  useEffect(() => {
    if (consumable.defId !== 'pos_perm_diamond') {
      setSelectedTargetPosition(undefined);
      return;
    }
    const p = eligiblePlayers.find((pl) => pl.id === selectedPlayerId);
    if (!p) {
      setSelectedTargetPosition(undefined);
      return;
    }
    const targets = getPermanentConversionTargets(p.position);
    setSelectedTargetPosition(targets.length === 1 ? targets[0] : undefined);
  }, [consumable.defId, eligiblePlayers, selectedPlayerId]);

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
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const selectedPlayer = useMemo(
    () => eligiblePlayers.find((p) => p.id === selectedPlayerId) ?? null,
    [eligiblePlayers, selectedPlayerId]
  );

  const conversionTargets = useMemo(() => {
    if (consumable.defId !== 'pos_perm_diamond' || !selectedPlayer) return [];
    return getPermanentConversionTargets(selectedPlayer.position);
  }, [consumable.defId, selectedPlayer]);

  const preview = useMemo(
    () =>
      previewConsumableApplication(
        club,
        clubPlayers,
        consumable,
        isTeamScope
          ? undefined
          : {
              playerId: selectedPlayer?.id,
              targetPosition: selectedTargetPosition,
            }
      ),
    [club, clubPlayers, consumable, isTeamScope, selectedPlayer?.id, selectedTargetPosition]
  );

  const energyPreview = useMemo(() => {
    if (!isEnergyConsumable || !preview.valid) return null;
    if (consumable.category === 'energy_single' && selectedPlayer) {
      const gain = getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 1);
      const before = Math.round(selectedPlayer.stamina);
      const after = Math.round(
        Math.min(ENERGY_BALANCE.maxStamina, Math.round((selectedPlayer.stamina + gain) * 2) / 2)
      );
      return { before, after, label: `Energía (${selectedPlayer.name})` };
    }
    if (consumable.category === 'energy_squad' && clubPlayers.length > 0) {
      const before = Math.round(
        clubPlayers.reduce((acc, p) => acc + p.stamina, 0) / clubPlayers.length
      );
      const after =
        consumable.defId === 'enesq_full_diamond'
          ? ENERGY_BALANCE.maxStamina
          : Math.round(
              clubPlayers.reduce(
                (acc, p) =>
                  acc +
                  Math.min(
                    ENERGY_BALANCE.maxStamina,
                    p.stamina + getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 1)
                  ),
                0
              ) / clubPlayers.length
            );
      return { before, after, label: 'Energía media de plantilla' };
    }
    return null;
  }, [
    clubPlayers,
    consumable.category,
    consumable.defId,
    def.energyDrainMultiplier,
    isEnergyConsumable,
    preview.valid,
    selectedPlayer,
  ]);

  const isSubmitting = Boolean(busyAction);

  const handleConfirm = async () => {
    if (!preview.valid || isSubmitting) return;
    const ok = await onConfirm(
      isTeamScope
        ? undefined
        : {
            playerId: selectedPlayer?.id,
            targetPosition: selectedTargetPosition,
          }
    );
    if (ok !== false) {
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Aplicar ${labels.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#14201A]/70 dark:bg-[#0B140F]/82 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[var(--bg-card)] border border-[var(--border-strong)] shadow-2xl overflow-hidden">
        {/* Header */}
        <header className="shrink-0 px-4 sm:px-6 py-4 bg-[var(--bg-elevated)] border-b border-[var(--border-inner)] flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-[64px] sm:w-[74px] shrink-0">
              <ConsumableCard consumable={consumable} showFoil={false} />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-2xl font-bold text-[var(--text-primary)] leading-none">
                  {labels.name}
                </h2>
                <span
                  style={{
                    borderColor: `${rarityMeta.accent}90`,
                    color: rarityMeta.accent,
                  }}
                  className="px-2 py-0.5 rounded-full bg-[#111E17] border text-[10px] font-mono font-bold uppercase"
                >
                  {rarityMeta.label}
                </span>
              </div>
              <div className="text-xs font-mono font-bold text-[var(--accent-bright)]">
                {labels.effectPill}
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-snug">
                {labels.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="w-8 h-8 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border-strong)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto app-scrollbar p-4 sm:p-5 space-y-4">
          {isTeamScope ? (
            /* Direct team confirmation */
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Impacto en el Equipo ({club.clubName})
                </div>
                {preview.valid ? (
                  <div className="space-y-2.5">
                    {energyPreview && (
                      <div
                        data-testid="apply-consumable-energy-preview"
                        className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-mono font-bold tabular-nums">
                          <span className="font-sans text-[var(--text-secondary)] font-semibold">
                            {energyPreview.label}
                          </span>
                          <span className="text-[var(--accent-bright)]">
                            {energyPreview.before}% → {energyPreview.after}%
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <EnergyBar
                            stamina={energyPreview.before}
                            variant="table"
                            interactive={false}
                            className="flex-1 w-full"
                          />
                          <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0" />
                          <EnergyBar
                            stamina={energyPreview.after}
                            variant="table"
                            interactive={false}
                            className="flex-1 w-full"
                          />
                        </div>
                      </div>
                    )}
                    <ul className="space-y-1.5">
                      {preview.beforeAfterLines.map((line, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-sm font-medium text-[var(--text-primary)]"
                        >
                          <ArrowRight className="w-4 h-4 text-[var(--accent-bright)] shrink-0 mt-0.5" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-[#FEF3C7] dark:bg-[#B45309]/25 border border-[#F59E0B]/60 flex items-start gap-2 text-xs sm:text-sm text-[#92400E] dark:text-[#FDE68A]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{preview.errorMessage}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Eligible Players Selector */
            <>
              {eligiblePlayers.length === 0 ? (
                <div className="py-10 px-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-center space-y-2">
                  <Info className="w-7 h-7 mx-auto text-[var(--text-secondary)]" />
                  <div className="font-display text-xl font-bold text-[var(--text-primary)]">
                    Sin futbolistas elegibles
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto">
                    {getEmptyEligibleCopy(consumable)}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span className="font-semibold">
                      Futbolistas elegibles ({eligiblePlayers.length})
                    </span>
                    {def.isTemporary && (
                      <span className="font-mono text-[11px]">
                        Efecto temporal · consume 1/3 cupos de partido
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5 max-h-[240px] overflow-y-auto app-scrollbar pr-1">
                    {eligiblePlayers.map((p) => {
                      const isSelected = selectedPlayer?.id === p.id;
                      const tier = getTierFromOvr(p.ovr);
                      const health = getPlayerHealthStatus(p);
                      const injRounds = getPlayerInjuryRounds(p);
                      const suspRounds = getPlayerSuspensionRounds(p);
                      const yellows = getPlayerYellowCards(p);

                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPlayerId(p.id)}
                          data-testid={`apply-consumable-player-${p.id}`}
                          className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--bg-highlight)] border-[var(--accent-bright)] ring-1 ring-[var(--accent-bright)]/40'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent-bright)]/60'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PlayerAvatar
                              seed={p.avatarSeed}
                              tier={tier}
                              primaryColor={club.primaryColor}
                              secondaryColor={club.secondaryColor}
                              size={36}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <CountryFlag code={p.nationality} size={14} showTooltip={false} />
                                <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                                  {p.name}
                                </span>
                                <PlayerStatusBadges player={p} compact />
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 flex-wrap text-xs font-mono text-[var(--text-secondary)] tabular-nums">
                                <span className="font-bold text-[var(--text-primary)]">
                                  {p.position}
                                </span>
                                <span>·</span>
                                <EnergyBar
                                  stamina={p.stamina}
                                  variant="table"
                                  interactive={false}
                                  className="w-14"
                                />
                                {isEnergyConsumable && (
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {Math.round(p.stamina)}%
                                  </span>
                                )}
                                {health === 'injured' && <span>· Lesión {injRounds} jor.</span>}
                                {health === 'knock' && <span>· Tocado</span>}
                                {suspRounds > 0 && <span>· Sanción {suspRounds} jor.</span>}
                                {yellows > 0 && <span>· {yellows} amar.</span>}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`font-mono text-xs font-bold px-2 py-0.5 rounded-md tabular-nums ${getOvrBadgeClass(
                                p.ovr
                              )}`}
                            >
                              {p.ovr}
                            </span>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-[var(--accent-bright)] text-white dark:text-[#0B140F] inline-flex items-center justify-center">
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Permanent Position Destination Picker (MCD/MCO for MC; single target for others) */}
                  {consumable.defId === 'pos_perm_diamond' &&
                    selectedPlayer &&
                    conversionTargets.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] space-y-2">
                        <div className="text-xs font-bold text-[var(--text-primary)]">
                          {conversionTargets.length > 1
                            ? `Elige la nueva posición permanente para ${selectedPlayer.name} (${selectedPlayer.position}):`
                            : `Destino de reconversión permanente (${selectedPlayer.position}):`}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {conversionTargets.map((pos) => {
                            const active = selectedTargetPosition === pos;
                            return (
                              <button
                                key={pos}
                                type="button"
                                onClick={() => setSelectedTargetPosition(pos)}
                                data-testid={`pos-convert-target-${pos}`}
                                className={`px-3.5 py-2 rounded-lg border text-xs font-mono font-bold transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
                                    : 'bg-[var(--bg-card)] border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--accent-bright)]'
                                }`}
                              >
                                {selectedPlayer.position} → {pos} ({getPositionFullName(pos)})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {/* Exact Before -> After Preview Box */}
                  {selectedPlayer && (
                    <div className="p-3.5 rounded-xl bg-[var(--bg-highlight)] border border-[var(--accent-bright)]/35 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-bright)]">
                        <ConsumableCardsIcon className="w-3.5 h-3.5" />
                        Vista previa · Antes → Después
                      </div>
                      {preview.valid ? (
                        <div className="space-y-2">
                          {energyPreview && (
                            <div
                              data-testid="apply-consumable-energy-preview"
                              className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs font-mono font-bold tabular-nums">
                                <span className="font-sans text-[var(--text-secondary)] font-semibold">
                                  Energía
                                </span>
                                <span className="text-[var(--accent-bright)]">
                                  {energyPreview.before}% → {energyPreview.after}%
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <EnergyBar
                                  stamina={energyPreview.before}
                                  variant="table"
                                  interactive={false}
                                  className="flex-1 w-full"
                                />
                                <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0" />
                                <EnergyBar
                                  stamina={energyPreview.after}
                                  variant="table"
                                  interactive={false}
                                  className="flex-1 w-full"
                                />
                              </div>
                            </div>
                          )}
                          <ul className="space-y-1">
                            {preview.beforeAfterLines.map((line, idx) => (
                              <li
                                key={idx}
                                className="text-xs sm:text-sm font-mono font-semibold text-[var(--text-primary)]"
                              >
                                {line}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <div className="flex items-start gap-2 text-xs text-[#92400E] dark:text-[#FDE68A]">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{preview.errorMessage}</span>
                        </div>
                      )}
                      {preview.spilloverNotice && (
                        <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#F59E0B]/55 text-[11px] font-medium text-[#92400E] dark:text-[#FDE68A]">
                          {preview.spilloverNotice}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <footer className="shrink-0 px-4 sm:px-6 py-3.5 bg-[var(--bg-elevated)] border-t border-[var(--border-inner)] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!preview.valid || isSubmitting}
            onClick={() => void handleConfirm()}
            data-testid="confirm-apply-consumable-btn"
            className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
              preview.valid && !isSubmitting
                ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer shadow-sm'
                : 'bg-[var(--bg-pill)] border border-[var(--border-strong)] text-[var(--text-muted)] cursor-not-allowed'
            }`}
          >
            <Check className="w-4 h-4" />
            {isSubmitting ? 'Aplicando...' : 'Aplicar consumible'}
          </button>
        </footer>
      </div>
    </div>
  );
};
