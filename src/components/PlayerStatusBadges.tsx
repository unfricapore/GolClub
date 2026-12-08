import React from 'react';
import type { Player } from '../types/game';
import {
  getPlayerHealthStatus,
  getPlayerInjuryRounds,
  getPlayerSuspensionRounds,
  getPlayerYellowCards,
  getSuspensionReasonLabel,
} from '../engine/calculations';

interface PlayerStatusBadgesProps {
  player: Pick<
    Player,
    | 'healthStatus'
    | 'injuryType'
    | 'injuryRoundsRemaining'
    | 'yellowCardsSeason'
    | 'suspensionRoundsRemaining'
    | 'suspensionReason'
    | 'retiringAfterSeason'
    | 'isFranchisePlayer'
  >;
  compact?: boolean;
  className?: string;
}

/**
 * Reusable medical & disciplinary status badges with descriptive tooltips:
 * - Lesionado (X jor.) in red
 * - Tocado (-12%) in amber
 * - Sancionado (X jor.) in intense red
 * - Apercibido (4/5) in subtle yellow when 1 yellow away from accumulation ban
 */
export const PlayerStatusBadges: React.FC<PlayerStatusBadgesProps> = ({
  player,
  compact = false,
  className = '',
}) => {
  const health = getPlayerHealthStatus(player);
  const injRounds = getPlayerInjuryRounds(player);
  const suspRounds = getPlayerSuspensionRounds(player);
  const yellows = getPlayerYellowCards(player);

  const showInjured = health === 'injured' && injRounds > 0;
  const showKnock = health === 'knock';
  const showSuspended = suspRounds > 0;
  const showCaution = yellows === 4 && !showSuspended;
  const showRetiring = Boolean(player.retiringAfterSeason);
  const showFranchise = Boolean(player.isFranchisePlayer);

  if (!showInjured && !showKnock && !showSuspended && !showCaution && !showRetiring && !showFranchise) {
    return null;
  }

  const sizeClass = compact
    ? 'text-[9px] px-1.5 py-0.5 leading-none'
    : 'text-[10px] px-2 py-0.5 leading-tight';

  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {showInjured && (
        <span
          title={`${player.injuryType ?? 'Lesión'} · ${injRounds} ${injRounds === 1 ? 'jornada' : 'jornadas'} de baja`}
          className={`inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap cursor-help bg-[#FEE2E2] dark:bg-[#991B1B]/45 border border-[#FCA5A5] dark:border-[#EF4444]/60 text-[#991B1B] dark:text-[#FCA5A5] ${sizeClass}`}
        >
          <span aria-hidden="true">🚑</span>
          <span>{compact ? `${injRounds}j` : `Lesionado (${injRounds} jor.)`}</span>
        </span>
      )}

      {showKnock && (
        <span
          title={`${player.injuryType ?? 'Molestias'}: puede jugar con -12% de media efectiva y ~30% de riesgo de recaída. Si descansa 1 jornada en el banquillo (0 min), sana automáticamente.`}
          className={`inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap cursor-help bg-[#FEF3C7] dark:bg-[#B45309]/30 border border-[#F5C84B] dark:border-[#D97706]/60 text-[#92400E] dark:text-[#FDE68A] ${sizeClass}`}
        >
          <span aria-hidden="true">🩹</span>
          <span>{compact ? '-12%' : 'Tocado (-12%)'}</span>
        </span>
      )}

      {showSuspended && (
        <span
          title={`${getSuspensionReasonLabel(player.suspensionReason)} · ${suspRounds} ${suspRounds === 1 ? 'jornada' : 'jornadas'} de sanción`}
          className={`inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap cursor-help bg-[#DC2626] dark:bg-[#B91C1C] border border-[#991B1B] dark:border-[#F87171]/60 text-white ${sizeClass}`}
        >
          <span aria-hidden="true">🟥</span>
          <span>{compact ? `${suspRounds}j` : `Sancionado (${suspRounds} jor.)`}</span>
        </span>
      )}

      {showCaution && (
        <span
          title="Apercibido de sanción: 4 de 5 tarjetas amarillas acumuladas. La próxima amarilla conlleva 1 jornada de sanción."
          className={`inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap cursor-help bg-[#FEF9C3] dark:bg-[#854D0E]/35 border border-[#FACC15] dark:border-[#EAB308]/55 text-[#854D0E] dark:text-[#FEF08A] ${sizeClass}`}
        >
          <span aria-hidden="true">🟨</span>
          <span>{compact ? '4/5' : 'Apercibido (4/5)'}</span>
        </span>
      )}

      {showFranchise && (
        <span
          title="Jugador Insignia: estrella del proyecto del club. Intransferible."
          className={`inline-flex items-center gap-1 rounded-full font-bold whitespace-nowrap cursor-help bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706] dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451] ${sizeClass}`}
        >
          <span aria-hidden="true">★</span>
          <span>Insignia</span>
        </span>
      )}

      {showRetiring && (
        <span
          title="Última temporada: este futbolista ha anunciado que colgará las botas al finalizar la temporada actual y no puede ser transferido."
          className={`inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap cursor-help bg-[#FEF3C7] dark:bg-[#92400E]/30 border border-[#F5C84B] dark:border-[#D97706]/55 text-[#92400E] dark:text-[#FDE68A] ${sizeClass}`}
        >
          <span aria-hidden="true">⏳</span>
          <span>{compact ? 'Retiro' : 'Última temp.'}</span>
        </span>
      )}
    </span>
  );
};
