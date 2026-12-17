import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { Club, Player } from '../../types/game';
import { buildRookieStayMessage } from '../../config/clubMailTemplates';
import { getPositionFullName } from '../../engine/calculations';
import { getTierFromOvr, PlayerAvatar } from '../PlayerAvatar';
import { PostageStampSprite } from '../mailbox/MailboxSprites';
import { PixelLetterCard, PixelModalFrame } from '../mailbox/PixelFrame';
import { DraftLockBadge, DraftPickBadge, RookieContractBadge, RookieSealBadge } from './DraftBadges';

interface RookieStayModalProps {
  player: Player;
  club: Club;
  season: number;
  round: number;
  onClose: () => void;
}

/**
 * Ephemeral pixel-art veto modal shown when a manager attempts to sell a protected Draft Rookie
 * (`isRookie === true` & `rookieSeasonsLeft > 0`). NEVER writes to Firestore or mailbox.
 */
export const RookieStayModal: React.FC<RookieStayModalProps> = ({
  player,
  club,
  season,
  round,
  onClose,
}) => {
  const draft = buildRookieStayMessage(player, club);
  const fullPosition = getPositionFullName(player.position);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#DFE6DF]/80 dark:bg-[#0B140F]/82 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-label={`Contrato Rookie protegido de ${player.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <PixelModalFrame className="w-full max-w-[540px] max-h-[92dvh] sm:max-h-[90dvh] flex flex-col">
        <header className="shrink-0 px-4 sm:px-5 py-3.5 bg-[#F7F9F6] dark:bg-[#14231B] border-b border-[#E6EBE5] dark:border-[#1F382B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#FFFFFF] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[#254634] flex items-center justify-center shrink-0">
              <DraftLockBadge size={26} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold leading-none text-[#14201A] dark:text-[#EDF5F0] tracking-tight truncate">
                Protegido por Contrato Rookie
              </h2>
              <p className="text-xs text-[#54665D] dark:text-[#8EA89A] truncate mt-1">
                {club.clubName} · Intransferible durante su 1ª temporada
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar aviso"
            className="w-9 h-9 rounded-lg bg-[#FFFFFF] dark:bg-[#17281F] hover:bg-[#EEF7F0] dark:hover:bg-[#183024] border border-[#CBD6CD] dark:border-[#254634] text-[#54665D] dark:text-[#8EA89A] hover:text-[#14201A] dark:hover:text-[#EDF5F0] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain app-scrollbar p-4 sm:p-6 bg-[#FFFFFF] dark:bg-[#111E17] space-y-4">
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
                <div className="flex items-center gap-1.5 font-bold text-base text-[#14201A] dark:text-[#EDF5F0] truncate">
                  <RookieSealBadge size={18} />
                  <span className="truncate">{player.name}</span>
                  {player.draftPickNumber && (
                    <DraftPickBadge pickNumber={player.draftPickNumber} size={26} />
                  )}
                </div>
                <div className="text-xs text-[#54665D] dark:text-[#8EA89A] truncate mt-0.5">
                  {player.position} · {player.ovr} OVR · {fullPosition}
                </div>
              </div>
            </div>
            <span className="hidden sm:inline-flex shrink-0">
              <PostageStampSprite season={season} round={round} size={70} />
            </span>
          </div>

          <PixelLetterCard>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] dark:bg-[#1A3526] border border-[#15803D]/60 dark:border-[#56D382]/60 text-[#15803D] dark:text-[#56D382] text-[11px] font-bold tracking-wider uppercase leading-none">
                <DraftLockBadge size={14} />
                <span>Protegido Draft · 1 temp.</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/60 text-[#92400E] dark:text-[#FACC15] text-[10px] font-semibold leading-none">
                <RookieContractBadge size={14} />
                <span>Salario al 50%</span>
              </span>
            </div>

            <h3 className="font-display text-2xl font-bold text-[#14201A] dark:text-[#EDF5F0] leading-tight mt-3">
              {draft.subject}
            </h3>

            <p className="mt-3 text-sm leading-relaxed text-[#14201A]/90 dark:text-[#EDF5F0]/90 whitespace-pre-line">
              {draft.body}
            </p>
          </PixelLetterCard>
        </div>

        <div className="shrink-0 px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3.5 bg-[#F7F9F6] dark:bg-[#14231B] border-t border-[#E6EBE5] dark:border-[#1F382B] flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs text-[#54665D] dark:text-[#8EA89A]">
            Se liberará automáticamente al finalizar esta temporada.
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
