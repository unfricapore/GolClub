import React from 'react';
import { Check, ListPlus, Plus, Star } from 'lucide-react';
import type { Club, DraftProspect } from '../../types/game';
import { TIER_REVEAL_VISUALS } from '../../config/packBalance';
import { DRAFT_SPRITES, DRAFT_STAR_COST_MAP } from '../../config/draftBalance';
import { formatExactMoney } from '../../engine/calculations';
import { CountryFlag } from '../CountryFlag';
import { PlayerAvatar } from '../PlayerAvatar';
import { ClubCrest } from '../ClubCrest';
import { DraftPickBadge, DraftStarBadge } from './DraftBadges';

interface RookieDraftCardProps {
  prospect: DraftProspect;
  pickedByClub?: Club | null;
  selected: boolean;
  inQueue: boolean;
  queuePosition?: number;
  canSelect: boolean;
  isMyTurn: boolean;
  onToggleSelect: (prospectId: string) => void;
  onToggleQueue: (prospectId: string) => void;
}

/**
 * Cromo ROOKIE — Opción C:
 * Reuses the exact `public/packs/card-frame-{tier}.webp` (239x317 ratio) + 100% untinted `<PlayerAvatar />`,
 * adding ONLY Layer 4B (top-right diagonal `rookie-corner-ribbon.webp` with rotated `ROOKIE` in Chakra Petch Bold)
 * and the bottom-centered star cost pill (`{cost}` + `badge-draft-star.webp`).
 */
export const RookieDraftCard: React.FC<RookieDraftCardProps> = ({
  prospect,
  pickedByClub,
  selected,
  inQueue,
  queuePosition,
  canSelect,
  isMyTurn,
  onToggleSelect,
  onToggleQueue,
}) => {
  const { player, cost } = prospect;
  const isPicked = Boolean(prospect.pickedByClubId);
  const visuals = TIER_REVEAL_VISUALS[player.tier];
  const tierInfo = DRAFT_STAR_COST_MAP[cost];
  const isGoldPill = cost >= 4;

  const primaryColors = pickedByClub
    ? { p: pickedByClub.primaryColor, s: pickedByClub.secondaryColor }
    : { p: '#15803D', s: '#FEF3C7' };

  const isCardInteractive = !isPicked && isMyTurn && (selected || canSelect);

  return (
    <div
      className={`group relative flex flex-col rounded-xl border transition-all duration-150 overflow-hidden ${
        selected
          ? 'bg-[var(--bg-highlight)] border-[#56D382] -translate-y-1 shadow-[0_0_18px_rgba(86,211,130,0.45)]'
          : isPicked
            ? 'bg-[var(--bg-card)]/75 border-[var(--border-inner)] opacity-75'
            : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[#15803D]/60 dark:hover:border-[#56D382]/50'
      }`}
    >
      {/* Top interactive Cromo Opción C container */}
      <div
        role={isCardInteractive ? 'button' : undefined}
        tabIndex={isCardInteractive ? 0 : undefined}
        aria-pressed={isCardInteractive ? selected : undefined}
        aria-label={
          isCardInteractive
            ? `${selected ? 'Quitar del carrito' : 'Elegir'} a ${player.name} (${player.position}, ${player.ovr} OVR, ${cost} estrellas)`
            : undefined
        }
        onClick={() => {
          if (isCardInteractive) {
            onToggleSelect(prospect.id);
          }
        }}
        onKeyDown={(e) => {
          if (isCardInteractive && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onToggleSelect(prospect.id);
          }
        }}
        className={`relative pt-3 pb-4 px-2.5 flex flex-col items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] dark:focus-visible:ring-[#56D382] rounded-t-xl ${
          isCardInteractive ? 'cursor-pointer' : ''
        }`}
      >
        {/* Exact 239:317 card frame wrapper */}
        <div className="relative w-full max-w-[164px] aspect-[239/317] select-none">
          {/* LAYER 2: Reused official tier frame */}
          <img
            src={visuals.frameSrc}
            alt={`Carta ${visuals.label}`}
            draggable={false}
            decoding="async"
            className="w-full h-full object-fill pointer-events-none drop-shadow-[0_8px_18px_rgba(0,0,0,0.48)]"
          />

          {/* LAYER 3: 100% untinted frameless PlayerAvatar dead-center */}
          <div
            style={{
              top: '21.5%',
              filter: 'drop-shadow(0 3px 5px rgba(11, 20, 15, 0.45))',
            }}
            className="absolute left-1/2 -translate-x-1/2 z-10 pointer-events-none"
          >
            <PlayerAvatar
              seed={player.avatarSeed}
              tier={player.tier}
              primaryColor={primaryColors.p}
              secondaryColor={primaryColors.s}
              size={84}
              frameless
            />
          </div>

          {/* LAYER 4A: Top-left OVR + POS badge */}
          <div
            style={{
              top: '7.5%',
              left: '9.5%',
              backgroundColor: 'rgba(11, 20, 15, 0.80)',
              border: `2px solid ${visuals.glow}`,
              boxShadow: 'inset 0 1px 4px rgba(0,0,0,0.5), 0 0 0 1.5px #14201A',
            }}
            className="absolute z-20 flex flex-col items-center justify-center px-1.5 py-0.5 rounded-[4px] leading-none pointer-events-none min-w-[36px]"
          >
            <span
              style={{
                color: visuals.core,
                WebkitTextStroke: '1.5px #14201A',
                paintOrder: 'stroke fill',
              }}
              className="font-card font-bold text-lg tabular-nums leading-none"
            >
              {player.ovr}
            </span>
            <span
              style={{ color: visuals.ribbonNameColor }}
              className="mt-0.5 font-card font-bold text-[10px] tracking-[0.04em] uppercase leading-none"
            >
              {player.position}
            </span>
          </div>

          {/* LAYER 4B: ROOKIE Corner Diagonal Ribbon Overlay (top-right, never covers OVR/POS or face) */}
          <div
            style={{ top: '-2%', right: '-2%', width: '44%' }}
            className="absolute aspect-square z-30 pointer-events-none"
          >
            <img
              src={DRAFT_SPRITES.rookieCornerRibbon}
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="async"
              style={{ imageRendering: 'pixelated' }}
              className="w-full h-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]"
            />
            <span
              style={{
                top: '31%',
                left: '55%',
                transform: 'translate(-50%, -50%) rotate(45deg)',
                color: '#FEF3C7',
                WebkitTextStroke: '1.5px #14201A',
                paintOrder: 'stroke fill',
              }}
              className="absolute font-card font-bold uppercase text-[9.5px] tracking-[0.08em] leading-none whitespace-nowrap"
            >
              ROOKIE
            </span>
          </div>

          {/* Nationality Flag + Age centered below portrait */}
          <div
            style={{ top: '65.5%' }}
            className="absolute left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 pointer-events-none"
          >
            <div className="inline-flex rounded-[2px] overflow-hidden border border-[#14201A] bg-[#14201A] shadow">
              <CountryFlag
                code={player.nationality}
                size={24}
                showTooltip={false}
                className="!rounded-none !ring-0"
              />
            </div>
            <span className="px-1 py-0.5 rounded bg-[#0B140F]/85 border border-[#56D382]/40 text-[#EDF5F0] font-mono text-[9px] font-bold leading-none tabular-nums">
              {player.age}a
            </span>
          </div>

          {/* Player Name centered inside bottom ribbon */}
          <div
            style={{ top: '81.1%', height: '13.5%', left: '13%', right: '13%' }}
            className="absolute z-20 flex items-center justify-center text-center pointer-events-none px-0.5"
          >
            <span
              style={{
                color: visuals.ribbonNameColor,
                WebkitTextStroke: '2.2px #14201A',
                paintOrder: 'stroke fill',
                textShadow: '0 1.5px 0 #14201A',
              }}
              className="font-card font-bold text-[11px] leading-none truncate max-w-full"
            >
              {player.name}
            </span>
          </div>

          {/* Star Cost Pill centered on bottom border */}
          <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-display font-extrabold text-sm tracking-wide leading-none shadow-md ${
                isGoldPill
                  ? 'bg-gradient-to-b from-[#FDE047] to-[#F59E0B] text-[#2A1804] border border-[#FEF9C3]'
                  : 'bg-[#111E17] text-[#FEF9C3] border border-[#FACC15]'
              }`}
            >
              <span className="tabular-nums">{cost}</span>
              <DraftStarBadge size={14} />
            </span>
          </div>

          {/* Picked overlay stamp if already drafted */}
          {isPicked && prospect.pickNumber && (
            <div className="absolute inset-0 z-30 rounded-lg bg-[#0B140F]/55 flex flex-col items-center justify-center p-2 text-center">
              <DraftPickBadge pickNumber={prospect.pickNumber} size={36} />
              {pickedByClub && (
                <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#111E17]/95 border border-[rgba(148,197,165,0.3)] max-w-full">
                  <ClubCrest
                    primaryColor={pickedByClub.primaryColor}
                    secondaryColor={pickedByClub.secondaryColor}
                    shortName={pickedByClub.shortName}
                    crest={pickedByClub.crest}
                    size={16}
                  />
                  <span className="text-[10px] font-bold text-[#EDF5F0] truncate">
                    {pickedByClub.shortName}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Compact stats + Rookie 50% wage metadata + Action buttons */}
      <div className="px-2.5 pb-2.5 pt-1 flex flex-col gap-2 mt-auto">
        <div className="flex items-center justify-between gap-1 text-[10px] text-[var(--text-secondary)]">
          <span className="font-semibold truncate">{tierInfo.label}</span>
          <span className="font-mono tabular-nums shrink-0" title="Salario Rookie al 50% durante 1 temporada">
            {formatExactMoney(player.seasonSalary)}/t
          </span>
        </div>

        {/* 5 key attributes */}
        <div className="grid grid-cols-5 gap-1 text-center font-mono text-[9.5px] tabular-nums">
          {(
            [
              ['ATQ', player.stats.atk],
              ['DEF', player.stats.def],
              ['POR', player.stats.gk],
              ['PAS', player.stats.pas],
              ['REG', player.stats.dri],
            ] as const
          ).map(([lbl, val]) => (
            <div
              key={lbl}
              className="rounded bg-[var(--bg-card)] border border-[var(--border-inner)] py-0.5"
            >
              <div className="text-[8px] text-[var(--text-muted)] leading-tight">
                {lbl}
              </div>
              <div className="font-bold text-[var(--text-primary)] leading-tight">
                {val}
              </div>
            </div>
          ))}
        </div>

        {!isPicked ? (
          <div className="flex items-center gap-1.5">
            {isMyTurn ? (
              <button
                type="button"
                disabled={!selected && !canSelect}
                onClick={() => onToggleSelect(prospect.id)}
                className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  selected
                    ? 'bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F]'
                    : 'bg-[#15803D] hover:bg-[#166534] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white'
                }`}
              >
                {selected ? (
                  <>
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>En carrito</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Elegir ({cost}★)</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleQueue(prospect.id)}
                className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  inQueue
                    ? 'bg-[var(--bg-highlight)] border-[#15803D] dark:border-[#56D382] text-[#15803D] dark:text-[#56D382]'
                    : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {inQueue ? (
                  <>
                    <Star className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>En cola #{queuePosition}</span>
                  </>
                ) : (
                  <>
                    <ListPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>A mi cola</span>
                  </>
                )}
              </button>
            )}

            {isMyTurn && (
              <button
                type="button"
                onClick={() => onToggleQueue(prospect.id)}
                title={inQueue ? `Quitar de Mi Cola (#${queuePosition})` : 'Añadir a Mi Cola de Prioridades'}
                aria-label={inQueue ? 'Quitar de mi cola' : 'Añadir a mi cola'}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  inQueue
                    ? 'bg-[#FEF3C7] dark:bg-[#2B2210] border-[#D97706] text-[#92400E] dark:text-[#FACC15]'
                    : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${inQueue ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>
        ) : (
          <div className="text-center text-[11px] font-semibold text-[var(--text-muted)] py-1">
            Elegido {prospect.pickNumber ? `(#${prospect.pickNumber})` : ''}
          </div>
        )}
      </div>
    </div>
  );
};
