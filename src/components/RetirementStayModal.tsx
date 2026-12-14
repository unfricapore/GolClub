import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { Club, Player } from '../types/game';
import { buildRetirementStayMessage } from '../config/clubMailTemplates';
import { getPositionFullName } from '../engine/calculations';
import { getTierFromOvr, PlayerAvatar } from './PlayerAvatar';
import {
  ClosedEnvelopeSprite,
  PostageStampSprite,
  RetirementBootSprite,
} from './mailbox/MailboxSprites';
import { PixelLetterCard, PixelModalFrame } from './mailbox/PixelFrame';

interface RetirementStayModalProps {
  player: Player;
  club: Club;
  season: number;
  round: number;
  onClose: () => void;
}

/**
 * Ephemeral 32-bit pixel-art popup card shown ONLY when a manager clicks "Poner en Venta"
 * on a veteran in their final season (`retiringAfterSeason === true`).
 * Never writes to Firestore and never persists to `club.mailbox`.
 */
export const RetirementStayModal: React.FC<RetirementStayModalProps> = ({
  player,
  club,
  season,
  round,
  onClose,
}) => {
  const draft = buildRetirementStayMessage(player, club);
  const fullPosition = getPositionFullName(player.position);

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

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#DFE6DF]/80 dark:bg-[#0B140F]/82 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-label={`Mensaje de ${player.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <PixelModalFrame className="w-full max-w-[540px] max-h-[92dvh] sm:max-h-[90dvh] flex flex-col">
        {/* Consistent Header */}
        <header className="shrink-0 px-4 sm:px-5 py-3.5 bg-[#F7F9F6] dark:bg-[#14231B] border-b border-[#E6EBE5] dark:border-[#1F382B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#FFFFFF] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[#254634] flex items-center justify-center shrink-0">
              <ClosedEnvelopeSprite size={26} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold leading-none text-[#14201A] dark:text-[#EDF5F0] tracking-tight truncate">
                Nota personal del vestuario
              </h2>
              <p className="text-xs text-[#54665D] dark:text-[#8EA89A] truncate mt-1">
                {club.clubName} · Respuesta directa del futbolista
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar mensaje"
            className="w-9 h-9 rounded-lg bg-[#FFFFFF] dark:bg-[#17281F] hover:bg-[#EEF7F0] dark:hover:bg-[#183024] border border-[#CBD6CD] dark:border-[#254634] text-[#54665D] dark:text-[#8EA89A] hover:text-[#14201A] dark:hover:text-[#EDF5F0] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain app-scrollbar p-4 sm:p-6 bg-[#FFFFFF] dark:bg-[#111E17] space-y-4">
          {/* Sender Header + Postage Stamp */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <PlayerAvatar
                seed={player.avatarSeed}
                tier={getTierFromOvr(player.ovr)}
                primaryColor={club.primaryColor}
                secondaryColor={club.secondaryColor}
                size={50}
              />
              <div className="min-w-0">
                <div className="font-bold text-base text-[#14201A] dark:text-[#EDF5F0] truncate">
                  {player.name}
                </div>
                <div className="text-xs text-[#54665D] dark:text-[#8EA89A] truncate mt-0.5">
                  {player.position} · {player.age} años · {club.clubName}
                </div>
              </div>
            </div>
            <span className="sm:hidden shrink-0">
              <PostageStampSprite season={season} round={round} size={54} />
            </span>
            <span className="hidden sm:inline-flex shrink-0">
              <PostageStampSprite season={season} round={round} size={74} />
            </span>
          </div>

          {/* Stepped Pixel-Art Letter Card */}
          <PixelLetterCard>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706] dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451] text-[11px] font-bold tracking-wider uppercase leading-none">
                <RetirementBootSprite size={15} />
                <span>AVISO DE RETIRO</span>
              </span>
              <span className="inline-flex items-center px-2 py-1 rounded-full bg-[#FEF3C7]/80 dark:bg-[#2B2210]/85 border border-[#D97706]/75 dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451] text-[10px] font-semibold leading-none">
                Última temp.
              </span>
            </div>

            <h3 className="font-display text-2xl sm:text-[26px] font-bold text-[#14201A] dark:text-[#EDF5F0] leading-tight mt-3">
              {draft.subject}
            </h3>

            <p className="mt-3 text-sm leading-relaxed text-[#14201A]/90 dark:text-[#EDF5F0]/90">
              {draft.body}
            </p>

            <footer className="mt-5 pt-3 border-t border-[#E6EBE5] dark:border-[#1F382B] text-xs flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#14201A] dark:text-[#EDF5F0]">
                {player.name}
              </span>
              <span className="text-[#54665D] dark:text-[#8EA89A]">·</span>
              <span className="text-[#54665D] dark:text-[#8EA89A]">{fullPosition}</span>
            </footer>
          </PixelLetterCard>
        </div>

        {/* Pinned Footer Action */}
        <div className="shrink-0 px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3.5 bg-[#F7F9F6] dark:bg-[#14231B] border-t border-[#E6EBE5] dark:border-[#1F382B] flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs text-[#54665D] dark:text-[#8EA89A]">
            Este futbolista no puede ponerse en venta.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-lg bg-[#15803D] hover:bg-[#166534] dark:bg-[#56D382] dark:hover:bg-[#6EE798] text-[#FFFFFF] dark:text-[#0B140F] text-xs font-bold cursor-pointer transition-colors shrink-0"
          >
            Entendido
          </button>
        </div>
      </PixelModalFrame>
    </div>
  );
};
