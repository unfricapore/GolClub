import React from 'react';
import { Clock, FastForward, X } from 'lucide-react';
import type { Club, DraftState } from '../../types/game';
import { CASH_PER_UNUSED_STAR, DRAFT_SPRITES } from '../../config/draftBalance';
import { formatExactMoney } from '../../engine/calculations';
import { ClubCrest } from '../ClubCrest';
import { DraftStarBadge } from './DraftBadges';

interface DraftRoomHeaderProps {
  draft: DraftState;
  activeClub: Club | null;
  myClub: Club;
  isMyTurn: boolean;
  isAdmin: boolean;
  nowMs: number;
  busy?: boolean;
  onForceAutoPick?: () => void;
  onClose?: () => void;
}

function formatDraftCountdown(deadlineMs: number, nowMs: number): string {
  const diff = Math.max(0, deadlineMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Modular 3-layer Draft Room Header (always night-stadium aesthetic in both Dark and Light themes):
 * 1) Background: `draft-header-bg.webp` (`object-cover object-center`) + dark bottom vignette (`#0B140F`)
 *    + stepped emerald-gold pixel border.
 * 2) Center Emblem: `draft-room-emblem.webp` (`image-rendering: pixelated`) with drop shadow.
 * 3) Dynamic Typography: `SALA DEL DRAFT · TEMPORADA {X}` + live turn pill + countdown + star budget bar.
 */
export const DraftRoomHeader: React.FC<DraftRoomHeaderProps> = ({
  draft,
  activeClub,
  myClub,
  isMyTurn,
  isAdmin,
  nowMs,
  busy = false,
  onForceAutoPick,
  onClose,
}) => {
  const myStars = draft.clubBudgets[myClub.id] ?? 0;
  const myInitialStars = draft.clubInitialBudgets[myClub.id] ?? myStars;
  const countdown = formatDraftCountdown(draft.turnDeadline, nowMs);
  const isExpired = nowMs >= draft.turnDeadline;
  const activeIsHuman = Boolean(activeClub && !activeClub.isBot);

  return (
    <header className="relative shrink-0 overflow-hidden bg-[#0B140F] text-[#EDF5F0] border-b-2 border-[#3E8E52]/65 shadow-[inset_0_-2px_0_rgba(250,204,21,0.35)]">
      {/* LAYER 1: 21:9 Night Stadium Background + protective vertical vignette */}
      <img
        src={DRAFT_SPRITES.headerBg}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
      />
      <div
        aria-hidden="true"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,20,15,0.28) 0%, rgba(11,20,15,0.62) 55%, rgba(11,20,15,0.92) 100%)',
        }}
        className="absolute inset-0 pointer-events-none"
      />

      {/* Top utility row (Close button + Admin Force Auto-pick) */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-5 pt-2.5 sm:pt-3">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111E17]/90 border border-[#FACC15]/45 text-[11px] font-card font-bold uppercase tracking-wider text-[#FEF9C3]">
          {draft.format === 'snake_rounds'
            ? `Rondas Serpiente · R${draft.round}`
            : 'Turno Único · Carrito'}
        </span>

        <div className="flex items-center gap-2">
          {isAdmin && activeIsHuman && onForceAutoPick && (
            <button
              type="button"
              disabled={busy}
              onClick={onForceAutoPick}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#D97706]/90 hover:bg-[#B45309] text-white text-[11px] font-bold border border-[#FDE047]/50 transition-colors cursor-pointer disabled:opacity-50"
            >
              <FastForward className="w-3.5 h-3.5 shrink-0" />
              <span>Forzar Auto-pick</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Salir de la Sala del Draft"
              className="w-8 h-8 rounded-lg bg-[#111E17]/90 hover:bg-[#1E3529] border border-[rgba(148,197,165,0.3)] text-[#EDF5F0] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* LAYER 2 + 3: Emblem + Dynamic Title + Status Pill + Star Budget */}
      <div className="relative z-10 px-3 sm:px-6 pt-1 pb-3.5 sm:pb-4 flex flex-col items-center text-center gap-2">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4">
          <h2
            style={{ textShadow: '0 2px 0 #0B140F, 0 4px 12px rgba(0,0,0,0.75)' }}
            className="hidden sm:block font-display font-extrabold text-2xl md:text-3xl tracking-wide uppercase text-[#FEF9C3]"
          >
            SALA DEL DRAFT
          </h2>

          <img
            src={DRAFT_SPRITES.roomEmblem}
            alt="Emblema Sala del Draft"
            draggable={false}
            style={{
              imageRendering: 'pixelated',
              filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.65))',
            }}
            className="w-16 h-16 sm:w-20 sm:h-20 object-contain select-none shrink-0"
          />

          <h2
            style={{ textShadow: '0 2px 0 #0B140F, 0 4px 12px rgba(0,0,0,0.75)' }}
            className="hidden sm:block font-display font-extrabold text-2xl md:text-3xl tracking-wide uppercase text-white"
          >
            TEMPORADA {draft.season}
          </h2>

          {/* Mobile combined title below emblem */}
          <h2
            style={{ textShadow: '0 2px 0 #0B140F, 0 4px 12px rgba(0,0,0,0.75)' }}
            className="sm:hidden font-display font-extrabold text-2xl tracking-wide uppercase text-[#FEF9C3] leading-none"
          >
            SALA DEL DRAFT · TEMPORADA {draft.season}
          </h2>
        </div>

        {/* Status Pill + Countdown + My Star Budget Bar */}
        <div className="w-full max-w-3xl flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          {/* Live Turn Pill */}
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#111E17]/95 border text-xs font-card font-bold uppercase tracking-wider shadow ${
              isMyTurn
                ? 'border-[#56D382] text-[#56D382] shadow-[0_0_12px_rgba(86,211,130,0.3)]'
                : 'border-[#56D382]/60 text-[#EDF5F0]'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#56D382] animate-pulse shrink-0" />
            <span>{isMyTurn ? 'TU TURNO' : 'TURNO EN DIRECTO'}</span>
            {activeClub && !isMyTurn && (
              <span className="inline-flex items-center gap-1 pl-1 border-l border-[rgba(148,197,165,0.28)] normal-case font-sans font-semibold text-[#FEF9C3]">
                <ClubCrest
                  primaryColor={activeClub.primaryColor}
                  secondaryColor={activeClub.secondaryColor}
                  shortName={activeClub.shortName}
                  crest={activeClub.crest}
                  size={16}
                />
                <span className="max-w-[110px] truncate">{activeClub.clubName}</span>
              </span>
            )}
          </div>

          {/* Countdown */}
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#111E17]/95 border font-mono text-xs font-bold tabular-nums ${
              isExpired
                ? 'border-[#F87171] text-[#F87171]'
                : 'border-[rgba(148,197,165,0.28)] text-[#EDF5F0]'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-[#56D382] shrink-0" />
            <span>{isExpired ? 'Resolviendo...' : countdown}</span>
          </div>

          {/* My Visual Star Budget + Cash Equivalent */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#111E17]/95 border border-[#FACC15]/55">
            <span className="text-[11px] font-semibold text-[#9AB3A3]">Tu presupuesto:</span>
            <span className="inline-flex items-center gap-0.5">
              {Array.from({ length: Math.max(0, myInitialStars) }).map((_, idx) => (
                <span
                  key={idx}
                  className={idx < myStars ? 'opacity-100' : 'opacity-25 grayscale'}
                >
                  <DraftStarBadge size={16} />
                </span>
              ))}
            </span>
            <span className="font-mono text-xs font-bold text-[#FEF9C3] tabular-nums">
              {myStars}★
            </span>
            <span className="hidden sm:inline text-[11px] font-mono text-[#56D382] tabular-nums border-l border-[rgba(148,197,165,0.25)] pl-2">
              = {formatExactMoney(myStars * CASH_PER_UNUSED_STAR)}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
