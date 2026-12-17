import React from 'react';
import { ArrowRight, Check, FastForward, RefreshCw, ShoppingBag } from 'lucide-react';
import type { Club, LeagueState } from '../../types/game';
import { getArcadeRequiredReadyClubs } from '../../engine/leagueActions';
import { ClubCrest } from '../ClubCrest';

interface PostDraftMarketBannerProps {
  league: LeagueState;
  myClub: Club;
  isAdmin: boolean;
  busy?: boolean;
  showMarketLink?: boolean;
  onToggleReady: () => void;
  onAdminCloseRotation: () => void;
  onGoToMarket?: () => void;
}

/**
 * Shared Post-Draft Market Window Banner displayed on both `Inicio` and `Mercado`:
 * - Displays `Mercado Post-Draft · Rotación {current} / {total}`
 * - Unified Ready-Check (`Listos: X / Y`, toggle `Listo para rotar` / `Quitar listo`) for Classic & Arcade
 * - Admin button `Cerrar Pujas y Rotar` (or `Pasar a Jornada 1` on final rotation `K / K`).
 */
export const PostDraftMarketBanner: React.FC<PostDraftMarketBannerProps> = ({
  league,
  myClub,
  isAdmin,
  busy = false,
  showMarketLink = false,
  onToggleReady,
  onAdminCloseRotation,
  onGoToMarket,
}) => {
  const pm = league.preseasonMarketState;
  if (!pm || league.status !== 'offseason') return null;

  const requiredClubs = getArcadeRequiredReadyClubs(league);
  const readySet = new Set(pm.readyClubIds ?? []);
  const readyCount = requiredClubs.filter((c) => readySet.has(c.id)).length;
  const totalRequired = requiredClubs.length;
  const amIReady = readySet.has(myClub.id);
  const isFinalRotation = pm.currentRotation >= pm.totalRotations;

  return (
    <section className="bg-[var(--bg-card)] border-2 border-[#15803D]/55 dark:border-[#56D382]/55 rounded-xl p-3.5 sm:p-5 shadow-sm space-y-3 overflow-hidden">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] dark:bg-[#1A3526] border border-[#15803D]/40 dark:border-[#56D382]/50 text-[#15803D] dark:text-[#56D382] text-[11px] font-card font-bold uppercase tracking-wider">
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>
                Mercado Post-Draft · Rotación {pm.currentRotation} / {pm.totalRotations}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono font-bold text-[var(--text-primary)] tabular-nums">
              Listos: {readyCount} / {totalRequired}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1.5 leading-snug">
            {isFinalRotation
              ? `Última rotación antes de la Jornada 1 de la T${league.currentSeason}. Cierra tus pujas, ofertas y ventas (sin descontar salarios ni energía).`
              : `Reajusta tu plantilla tras el Draft: abre Sobres de Podio, puja o vende jugadores desplazados (los Rookies siguen protegidos). Sin costes de jornada.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {showMarketLink && onGoToMarket && (
            <button
              type="button"
              onClick={onGoToMarket}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <span>Ir al Mercado</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onToggleReady}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              amIReady
                ? 'bg-[var(--bg-elevated)] border border-[#15803D] dark:border-[#56D382] text-[#15803D] dark:text-[#56D382]'
                : 'bg-[#15803D] hover:bg-[#166534] dark:bg-[#56D382] dark:hover:bg-[#6EE798] text-white dark:text-[#0B140F]'
            }`}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>
              {amIReady
                ? 'Quitar listo'
                : totalRequired <= 1
                  ? isFinalRotation
                    ? 'Confirmar y pasar a J1'
                    : 'Listo y rotar ahora'
                  : 'Listo para rotar'}
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              disabled={busy}
              onClick={onAdminCloseRotation}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
            >
              {isFinalRotation ? (
                <>
                  <FastForward className="w-3.5 h-3.5 shrink-0" />
                  <span>Pasar a Jornada 1</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>Cerrar Pujas y Rotar</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Compact per-manager Ready chips when 2+ humans */}
      {totalRequired > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-inner)]">
          {requiredClubs.map((club) => {
            const isReady = readySet.has(club.id);
            return (
              <span
                key={club.id}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  isReady
                    ? 'bg-[#DCFCE7] dark:bg-[#1A3526] border-[#15803D]/50 dark:border-[#56D382]/50 text-[#15803D] dark:text-[#56D382]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                <ClubCrest
                  primaryColor={club.primaryColor}
                  secondaryColor={club.secondaryColor}
                  shortName={club.shortName}
                  crest={club.crest}
                  size={15}
                />
                <span className="truncate max-w-[100px]">{club.managerName}</span>
                {isReady && <Check className="w-3 h-3 shrink-0" />}
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
};
