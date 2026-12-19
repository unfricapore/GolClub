import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Player } from '../types/game';
import {
  getPlayerHealthStatus,
  getPlayerInjuryRounds,
  getPlayerSuspensionRounds,
  getPlayerYellowCards,
  getSuspensionReasonLabel,
  isPlayerProtectedRookie,
} from '../engine/calculations';
import { DRAFT_SPRITES } from '../config/draftBalance';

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
    | 'isRookie'
    | 'rookieSeasonsLeft'
    | 'draftPickNumber'
  >;
  compact?: boolean;
  className?: string;
  interactive?: boolean;
}

interface StatusBadgeItem {
  key: string;
  icon: string;
  spriteSrc?: string;
  label: string;
  title: string;
  detail: string;
  pillClass: string;
}

/**
 * Reusable medical & disciplinary status badges with tap-friendly viewport-clamped popovers:
 * - Lesionado (X jor.) in red
 * - Tocado (-12%) in amber
 * - Sancionado (X jor.) in intense red
 * - Apercibido (4/5) in subtle yellow when 1 yellow away from accumulation ban
 */
export const PlayerStatusBadges: React.FC<PlayerStatusBadgesProps> = ({
  player,
  compact = false,
  className = '',
  interactive = true,
}) => {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number } | null>(null);
  const activeAnchorRef = useRef<HTMLSpanElement | null>(null);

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
  const showRookie = isPlayerProtectedRookie(player);

  useEffect(() => {
    if (!openKey) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      const target = ev.target as Node | null;
      if (target && activeAnchorRef.current?.contains(target)) return;
      setOpenKey(null);
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpenKey(null);
    };
    const handleScroll = () => setOpenKey(null);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [openKey]);

  const items: StatusBadgeItem[] = [];
  if (showInjured) {
    items.push({
      key: 'injured',
      icon: '🚑',
      label: compact ? `${injRounds}j` : `Lesionado (${injRounds} jor.)`,
      title: `Lesionado · ${injRounds} ${injRounds === 1 ? 'jornada' : 'jornadas'}`,
      detail: `${player.injuryType ?? 'Lesión'} · ${injRounds} ${injRounds === 1 ? 'jornada' : 'jornadas'} de baja`,
      pillClass:
        'bg-[#FEE2E2] dark:bg-[#991B1B]/45 border border-[#FCA5A5] dark:border-[#EF4444]/60 text-[#991B1B] dark:text-[#FCA5A5]',
    });
  }
  if (showKnock) {
    items.push({
      key: 'knock',
      icon: '🩹',
      label: compact ? '-12%' : 'Tocado (-12%)',
      title: 'Tocado (-12% OVR)',
      detail: `${player.injuryType ?? 'Molestias'}: puede jugar con -12% de media efectiva y ~30% de riesgo de recaída. Si descansa 1 jornada en el banquillo (0 min), sana automáticamente.`,
      pillClass:
        'bg-[#FEF3C7] dark:bg-[#B45309]/30 border border-[#F5C84B] dark:border-[#D97706]/60 text-[#92400E] dark:text-[#FDE68A]',
    });
  }
  if (showSuspended) {
    items.push({
      key: 'suspended',
      icon: '🟥',
      label: compact ? `${suspRounds}j` : `Sancionado (${suspRounds} jor.)`,
      title: `Sancionado · ${suspRounds} ${suspRounds === 1 ? 'jornada' : 'jornadas'}`,
      detail: `${getSuspensionReasonLabel(player.suspensionReason)} · ${suspRounds} ${suspRounds === 1 ? 'jornada' : 'jornadas'} de sanción`,
      pillClass:
        'bg-[#DC2626] dark:bg-[#B91C1C] border border-[#991B1B] dark:border-[#F87171]/60 text-white',
    });
  }
  if (showCaution) {
    items.push({
      key: 'caution',
      icon: '🟨',
      label: compact ? '4/5' : 'Apercibido (4/5)',
      title: 'Apercibido (4/5 amarillas)',
      detail:
        'Apercibido de sanción: 4 de 5 tarjetas amarillas acumuladas. La próxima amarilla conlleva 1 jornada de sanción.',
      pillClass:
        'bg-[#FEF9C3] dark:bg-[#854D0E]/35 border border-[#FACC15] dark:border-[#EAB308]/55 text-[#854D0E] dark:text-[#FEF08A]',
    });
  }
  if (showFranchise) {
    items.push({
      key: 'franchise',
      icon: '★',
      label: 'Insignia',
      title: 'Jugador Insignia',
      detail: 'Jugador Insignia: estrella del proyecto del club. Intransferible.',
      pillClass:
        'font-bold bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706] dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451]',
    });
  }
  if (showRookie) {
    const pickNote = player.draftPickNumber ? ` (Pick #${player.draftPickNumber})` : '';
    items.push({
      key: 'rookie',
      icon: '★',
      spriteSrc: DRAFT_SPRITES.badgeRookieSeal,
      label: 'Rookie',
      title: `Rookie del Draft${pickNote}`,
      detail: `Contrato Rookie activo${pickNote}: salario al 50% e intransferible durante su primera temporada completa.`,
      pillClass:
        'font-bold bg-[#DCFCE7] dark:bg-[#1A3526] border border-[#15803D]/60 dark:border-[#56D382]/60 text-[#15803D] dark:text-[#56D382]',
    });
    if (!compact) {
      items.push({
        key: 'rookie_lock',
        icon: '🔒',
        spriteSrc: DRAFT_SPRITES.badgeDraftLock,
        label: 'Protegido Draft',
        title: 'Protegido Draft (1 temp.)',
        detail:
          'Intransferible durante 1 temporada (incluida la ventana de mercado post-Draft). Al finalizar el curso pasa a ser transferible con salario normal.',
        pillClass:
          'font-semibold bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/60 text-[#92400E] dark:text-[#FACC15]',
      });
    }
  }
  if (showRetiring) {
    items.push({
      key: 'retiring',
      icon: '⏳',
      label: compact ? 'Retiro' : 'Última temp.',
      title: 'Última temporada',
      detail:
        'Última temporada: este futbolista ha anunciado que colgará las botas al finalizar la temporada actual y no puede ser transferido.',
      pillClass:
        'bg-[#FEF3C7] dark:bg-[#92400E]/30 border border-[#F5C84B] dark:border-[#D97706]/55 text-[#92400E] dark:text-[#FDE68A]',
    });
  }

  if (items.length === 0) {
    return null;
  }

  const sizeClass = compact
    ? 'text-[9px] px-1.5 py-0.5 leading-none'
    : 'text-[10px] px-2 py-0.5 leading-tight';

  const openItem = openKey ? items.find((i) => i.key === openKey) ?? null : null;

  const handleToggle = (key: string, el: HTMLSpanElement) => {
    if (openKey === key) {
      setOpenKey(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    const popWidth = Math.min(248, window.innerWidth - 16);
    const left = Math.max(
      8,
      Math.min(rect.left + rect.width / 2 - popWidth / 2, window.innerWidth - popWidth - 8)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow > 110 ? rect.bottom + 6 : Math.max(8, rect.top - 96);
    activeAnchorRef.current = el;
    setPopoverCoords({ top, left });
    setOpenKey(key);
  };

  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {items.map((item) => (
        <span
          key={item.key}
          title={item.detail}
          onClick={
            interactive
              ? (e) => {
                  e.stopPropagation();
                  handleToggle(item.key, e.currentTarget);
                }
              : undefined
          }
          className={`inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap ${
            interactive ? 'cursor-pointer' : 'cursor-help'
          } ${item.pillClass} ${sizeClass}`}
        >
          {item.spriteSrc ? (
            <img
              src={item.spriteSrc}
              alt=""
              aria-hidden="true"
              style={{ width: compact ? 14 : 16, height: compact ? 14 : 16, imageRendering: 'pixelated' }}
              className="inline-block shrink-0 object-contain"
            />
          ) : (
            <span aria-hidden="true">{item.icon}</span>
          )}
          <span>{item.label}</span>
        </span>
      ))}

      {interactive &&
        openItem &&
        popoverCoords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            onClick={(e) => e.stopPropagation()}
            style={{ top: popoverCoords.top, left: popoverCoords.left }}
            className="fixed z-[90] w-[248px] max-w-[calc(100vw-16px)] rounded-xl bg-[var(--bg-card)] border border-[var(--border-strong)] shadow-xl p-2.5 text-left"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              {openItem.spriteSrc ? (
                <img
                  src={openItem.spriteSrc}
                  alt=""
                  aria-hidden="true"
                  style={{ width: 18, height: 18, imageRendering: 'pixelated' }}
                  className="inline-block shrink-0 object-contain"
                />
              ) : (
                <span aria-hidden="true">{openItem.icon}</span>
              )}
              <span>{openItem.title}</span>
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)] leading-snug">
              {openItem.detail}
            </p>
          </div>,
          document.body
        )}
    </span>
  );
};
