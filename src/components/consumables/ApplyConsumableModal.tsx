import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, Info, X } from 'lucide-react';
import type { Club, ConsumableItem, Player, Position } from '../../types/game';
import {
  CONSUMABLE_DEF_MAP,
  CONSUMABLE_RARITY_META,
  getConsumableDisplayLabels,
  getPermanentConversionTargets,
} from '../../config/consumableBalance';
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

  // Lock background scroll & close on Escape
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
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
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#FFFFFF] dark:bg-[#111E17] border border-[#CBD6CD] dark:border-[#254634] shadow-2xl overflow-hidden">
        {/* Header */}
        <header className="shrink-0 px-4 sm:px-6 py-4 bg-[#F7F9F6] dark:bg-[#17281F] border-b border-[#E6EBE5] dark:border-[#1F382B] flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-[64px] sm:w-[74px] shrink-0">
              <ConsumableCard consumable={consumable} showFoil={false} />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-2xl font-bold text-[#14201A] dark:text-[#EDF5F0] leading-none">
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
              <div className="text-xs font-mono font-bold text-[#15803D] dark:text-[#56D382]">
                {labels.effectPill}
              </div>
              <p className="text-xs text-[#54665D] dark:text-[#9AB3A3] leading-snug">
                {labels.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="w-8 h-8 rounded-lg bg-[#FFFFFF] dark:bg-[#111E17] hover:bg-[#EEF7F0] dark:hover:bg-[#1E3529] border border-[#CBD6CD] dark:border-[#254634] text-[#54665D] dark:text-[#9AB3A3] inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto app-scrollbar p-4 sm:p-5 space-y-4">
          {isTeamScope ? (
            /* Direct team confirmation */
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#F7F9F6] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[#254634] space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#54665D] dark:text-[#9AB3A3]">
                  Impacto en el Equipo ({club.clubName})
                </div>
                {preview.valid ? (
                  <ul className="space-y-1.5">
                    {preview.beforeAfterLines.map((line, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-sm font-medium text-[#14201A] dark:text-[#EDF5F0]"
                      >
                        <ArrowRight className="w-4 h-4 text-[#15803D] dark:text-[#56D382] shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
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
                <div className="py-10 px-4 rounded-xl bg-[#F7F9F6] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[#254634] text-center space-y-2">
                  <Info className="w-7 h-7 mx-auto text-[#54665D] dark:text-[#9AB3A3]" />
                  <div className="font-display text-xl font-bold text-[#14201A] dark:text-[#EDF5F0]">
                    Sin futbolistas elegibles
                  </div>
                  <p className="text-xs sm:text-sm text-[#54665D] dark:text-[#9AB3A3] max-w-md mx-auto">
                    {getEmptyEligibleCopy(consumable)}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#54665D] dark:text-[#9AB3A3]">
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
                              ? 'bg-[#EEF7F0] dark:bg-[#1A3526] border-[#15803D] dark:border-[#56D382] ring-1 ring-[#15803D]/40 dark:ring-[#56D382]/40'
                              : 'bg-[#F7F9F6] dark:bg-[#17281F] border-[#CBD6CD] dark:border-[#1F382B] hover:border-[#15803D]/60 dark:hover:border-[#56D382]/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PlayerAvata
                              seed={p.avatarSeed}
                              tier={tier}
                              primaryColor={club.primaryColor}
                              secondaryColor={club.secondaryColor}
                              size={36}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <CountryFlag code={p.nationality} size={14} showTooltip={false} />
                                <span className="text-sm font-bold text-[#14201A] dark:text-[#EDF5F0] truncate">
                                  {p.name}
                                </span>
                                <PlayerStatusBadges player={p} compact />
                              </div>
                              <div className="text-xs font-mono text-[#54665D] dark:text-[#9AB3A3] tabular-nums">
                                <span className="font-bold text-[#14201A] dark:text-[#EDF5F0]">
                                  {p.position}
                                </span>
                                {' · '}
                                {Math.round(p.stamina)}% E.
                                {health === 'injured' && ` · Lesión ${injRounds} jor.`}
                                {health === 'knock' && ' · Tocado'}
                                {suspRounds > 0 && ` · Sanción ${suspRounds} jor.`}
                                {yellows > 0 && ` · ${yellows} amar.`}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`font-mono text-xs font-bold px-2 py-0.5 rounded-md tabular-nums ${getOvrBadgeClass(
                                p.ov
                              )}`}
                            >
                              {p.ovr}
                            </span>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F] inline-flex items-center justify-center">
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
                      <div className="p-3.5 rounded-xl bg-[#F7F9F6] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[#254634] space-y-2">
                        <div className="text-xs font-bold text-[#14201A] dark:text-[#EDF5F0]">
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
                                    ? 'bg-[#15803D] dark:bg-[#3E8E52] border-[#15803D] dark:border-[#56D382] text-white'
                                    : 'bg-[#FFFFFF] dark:bg-[#111E17] border-[#CBD6CD] dark:border-[#254634] text-[#14201A] dark:text-[#EDF5F0] hover:border-[#15803D] dark:hover:border-[#56D382]'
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
                    <div className="p-3.5 rounded-xl bg-[#EEF7F0] dark:bg-[#13291E] border border-[#15803D]/35 dark:border-[#56D382]/35 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#15803D] dark:text-[#56D382]">
                        <ConsumableCardsIcon className="w-3.5 h-3.5" />
                        Vista previa · Antes → Después
                      </div>
                      {preview.valid ? (
                        <ul className="space-y-1">
                          {preview.beforeAfterLines.map((line, idx) => (
                            <li
                              key={idx}
                              className="text-xs sm:text-sm font-mono font-semibold text-[#14201A] dark:text-[#EDF5F0]"
                            >
                              {line}
                            </li>
                          ))}
                        </ul>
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
        <footer className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#F7F9F6] dark:bg-[#17281F] border-t border-[#E6EBE5] dark:border-[#1F382B] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#111E17] hover:bg-[#EEF3EE] dark:hover:bg-[#1E3529] border border-[#CBD6CD] dark:border-[#254634] text-xs font-semibold text-[#54665D] dark:text-[#9AB3A3] cursor-pointer transition-colors"
          >
            Cancela
          </button>
          <button
            type="button"
            disabled={!preview.valid || isSubmitting}
            onClick={() => void handleConfirm()}
            data-testid="confirm-apply-consumable-btn"
            className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
              preview.valid && !isSubmitting
                ? 'bg-[#15803D] hover:bg-[#166534] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white cursor-pointer shadow-sm'
                : 'bg-[#E6EBE5] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[#254634] text-[#64756C] dark:text-[#6B8574] cursor-not-allowed'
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
