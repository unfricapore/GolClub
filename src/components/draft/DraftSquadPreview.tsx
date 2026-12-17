import React, { useMemo, useState } from 'react';
import { AlertTriangle, Sparkles, TrendingUp, Users } from 'lucide-react';
import type { Club, DraftProspect, Player, PositionLine } from '../../types/game';
import {
  formatExactMoney,
  getPositionLine,
  isPlayerProtectedRookie,
} from '../../engine/calculations';
import { buildAutoLineup } from '../../engine/generators';
import { getClubStartingXISlots } from '../../engine/matchSimulator';
import { getOvrBadgeClass } from '../PlayerAvatar';
import { RookieSealBadge } from './DraftBadges';

interface DraftSquadPreviewProps {
  club: Club;
  squad: Player[];
  cartProspects: DraftProspect[];
}

const LINE_IDEAL_MIN: Readonly<Record<PositionLine, number>> = {
  POR: 2,
  DEF: 4,
  MED: 4,
  DEL: 3,
};

const LINES: readonly PositionLine[] = ['POR', 'DEF', 'MED', 'DEL'] as const;

function calcAvgXiOvr(club: Club, players: Player[]): number {
  if (players.length === 0) return 0;
  const slots = getClubStartingXISlots(club, players);
  if (slots.length === 0) return 0;
  return slots.reduce((acc, s) => acc + s.effectiveOvr, 0) / slots.length;
}

/**
 * Compact live Squad Preview embedded inside the Draft Room so managers can inspect
 * positional depth, aging/retiring players, weak XI spots, and projected XI gain from
 * prospects currently in their Draft Cart without leaving the Draft Room.
 */
export const DraftSquadPreview: React.FC<DraftSquadPreviewProps> = ({
  club,
  squad,
  cartProspects,
}) => {
  const [lineFilter, setLineFilter] = useState<'ALL' | PositionLine>('ALL');

  const cartPlayerIds = useMemo(
    () => new Set(cartProspects.map((pr) => pr.id)),
    [cartProspects]
  );

  const starterIdSet = useMemo(() => {
    const valid = new Set(squad.map((p) => p.id));
    const configured = club.tactics.starterIds.filter((id) => valid.has(id));
    if (configured.length === 11) return new Set(configured);
    return new Set(buildAutoLineup(squad, club.tactics.formation).starterIds);
  }, [club.tactics.formation, club.tactics.starterIds, squad]);

  const currentXiAvg = useMemo(() => calcAvgXiOvr(club, squad), [club, squad]);

  const projectedXiAvg = useMemo(() => {
    if (cartProspects.length === 0) return currentXiAvg;
    const combined: Player[] = [
      ...squad,
      ...cartProspects.map((pr) => ({ ...pr.player, ownerClubId: club.id })),
    ];
    const auto = buildAutoLineup(combined, club.tactics.formation);
    const projectedClub: Club = {
      ...club,
      tactics: {
        ...club.tactics,
        starterIds: auto.starterIds,
        benchIds: auto.benchIds,
      },
    };
    return calcAvgXiOvr(projectedClub, combined);
  }, [cartProspects, club, currentXiAvg, squad]);

  const xiDelta = projectedXiAvg - currentXiAvg;

  const lineSummary = useMemo(() => {
    return LINES.map((line) => {
      const currentInLine = squad
        .filter((p) => getPositionLine(p.position) === line)
        .sort((a, b) => b.ovr - a.ovr);
      const cartInLine = cartProspects.filter(
        (pr) => getPositionLine(pr.player.position) === line
      );
      const topTwo = currentInLine.slice(0, line === 'POR' ? 1 : 3);
      const avgOvr =
        topTwo.length > 0
          ? Math.round(topTwo.reduce((acc, p) => acc + p.ovr, 0) / topTwo.length)
          : 0;
      const retiringInLine = currentInLine.filter((p) => p.retiringAfterSeason).length;
      const isShort = currentInLine.length + cartInLine.length < LINE_IDEAL_MIN[line];
      return {
        line,
        count: currentInLine.length,
        cartAdded: cartInLine.length,
        avgOvr,
        retiringInLine,
        isShort,
      };
    });
  }, [cartProspects, squad]);

  const combinedRows = useMemo(() => {
    const existingRows = squad.map((p) => ({
      player: p,
      isCart: false,
      isStarter: starterIdSet.has(p.id),
      cost: undefined as number | undefined,
    }));
    const cartRows = cartProspects.map((pr) => ({
      player: pr.player,
      isCart: true,
      isStarter: false,
      cost: pr.cost,
    }));
    const all = [...cartRows, ...existingRows].filter((row) =>
      lineFilter === 'ALL' ? true : getPositionLine(row.player.position) === lineFilter
    );
    const lineOrder: Record<PositionLine, number> = { POR: 0, DEF: 1, MED: 2, DEL: 3 };
    all.sort((a, b) => {
      if (a.isCart !== b.isCart) return a.isCart ? -1 : 1;
      const la = lineOrder[getPositionLine(a.player.position)];
      const lb = lineOrder[getPositionLine(b.player.position)];
      if (la !== lb) return la - lb;
      return b.player.ovr - a.player.ovr;
    });
    return all;
  }, [cartProspects, lineFilter, squad, starterIdSet]);

  const totalWages = useMemo(
    () =>
      squad.reduce((acc, p) => acc + p.seasonSalary, 0) +
      cartProspects.reduce((acc, pr) => acc + pr.player.seasonSalary, 0),
    [cartProspects, squad]
  );

  const projectedCount = squad.length + cartProspects.length;

  return (
    <div className="flex flex-col">
      {/* Top XI + Squad Count KPI Strip */}
      <div className="px-3 py-2.5 bg-[#F7F9F6] dark:bg-[#17281F] border-b border-[#E6EBE5] dark:border-[rgba(148,197,165,0.14)] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <Users className="w-3.5 h-3.5 text-[#15803D] dark:text-[#56D382] shrink-0" />
            <span className="font-bold text-[#14201A] dark:text-[#EDF5F0] truncate">
              {club.clubName}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#111E17] border border-[#CBD6CD] dark:border-[rgba(148,197,165,0.2)] font-mono text-[10px] font-bold text-[#54665D] dark:text-[#9AB3A3]">
              {club.tactics.formation}
            </span>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums shrink-0">
            <span
              className={`font-bold ${
                projectedCount < 11
                  ? 'text-[#B91C1C] dark:text-[#F87171]'
                  : 'text-[#14201A] dark:text-[#EDF5F0]'
              }`}
            >
              {squad.length}
              {cartProspects.length > 0 && (
                <span className="text-[#15803D] dark:text-[#56D382]">
                  +{cartProspects.length}
                </span>
              )}{' '}
              jug.
            </span>
            <span className="text-[#64756C] dark:text-[#6B8574]">·</span>
            <span className="font-bold text-[#14201A] dark:text-[#EDF5F0]">
              XI {currentXiAvg.toFixed(1)}
            </span>
            {cartProspects.length > 0 && Math.abs(xiDelta) >= 0.05 && (
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  xiDelta > 0
                    ? 'bg-[#DCFCE7] dark:bg-[#1A3526] text-[#15803D] dark:text-[#56D382]'
                    : 'bg-[#F7F9F6] dark:bg-[#111E17] text-[#54665D] dark:text-[#9AB3A3]'
                }`}
              >
                <TrendingUp className="w-3 h-3" />
                {projectedXiAvg.toFixed(1)} ({xiDelta > 0 ? '+' : ''}
                {xiDelta.toFixed(1)})
              </span>
            )}
          </div>
        </div>

        {/* 4 Positional Line Depth Chips (click to filter) */}
        <div className="grid grid-cols-4 gap-1.5">
          {lineSummary.map((item) => {
            const active = lineFilter === item.line;
            return (
              <button
                key={item.line}
                type="button"
                onClick={() =>
                  setLineFilter((prev) => (prev === item.line ? 'ALL' : item.line))
                }
                className={`p-1.5 rounded-lg border text-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#EEF7F0] dark:bg-[#1A3526] border-[#15803D] dark:border-[#56D382]'
                    : item.isShort
                      ? 'bg-[#FEF3C7]/75 dark:bg-[#2B2210]/70 border-[#D97706]/60'
                      : 'bg-[#FFFFFF] dark:bg-[#111E17] border-[#CBD6CD] dark:border-[rgba(148,197,165,0.16)]'
                }`}
              >
                <div className="flex items-center justify-center gap-0.5 text-[10px] font-bold text-[#54665D] dark:text-[#9AB3A3]">
                  <span>{item.line}</span>
                  {item.isShort && (
                    <AlertTriangle
                      className="w-2.5 h-2.5 text-[#D97706] dark:text-[#FACC15]"
                      aria-label={`Poca profundidad en ${item.line}`}
                    />
                  )}
                </div>
                <div className="font-mono text-xs font-bold text-[#14201A] dark:text-[#EDF5F0] tabular-nums leading-tight mt-0.5">
                  {item.count}
                  {item.cartAdded > 0 && (
                    <span className="text-[#15803D] dark:text-[#56D382]">
                      +{item.cartAdded}
                    </span>
                  )}
                </div>
                <div className="font-mono text-[9.5px] text-[#64756C] dark:text-[#6B8574] tabular-nums leading-tight">
                  {item.avgOvr > 0 ? `Ø ${item.avgOvr}` : 'Sin jug.'}
                </div>
              </button>
            );
          })}
        </div>

        {projectedCount < 11 && (
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#92400E] dark:text-[#FDE68A] bg-[#FEF3C7]/80 dark:bg-[#2B2210] border border-[#D97706]/50 rounded-lg px-2.5 py-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              Tienes menos de 11 jugadores ({projectedCount}/11). Refuerza aquí o en el Mercado Post-Draft.
            </span>
          </div>
        )}
      </div>

      {/* Scrollable Roster List */}
      <div className="divide-y divide-[#E6EBE5] dark:divide-[rgba(148,197,165,0.1)] max-h-[430px] overflow-y-auto app-scrollbar">
        {combinedRows.length === 0 ? (
          <div className="p-5 text-center text-xs text-[#64756C] dark:text-[#6B8574]">
            No tienes jugadores en la línea {lineFilter}.
          </div>
        ) : (
          combinedRows.map(({ player, isCart, isStarter, cost }) => {
            const isRookie = isPlayerProtectedRookie(player);
            return (
              <div
                key={`${isCart ? 'cart_' : ''}${player.id}`}
                className={`px-3 py-1.5 flex items-center justify-between gap-2 text-xs ${
                  isCart
                    ? 'bg-[#EEF7F0] dark:bg-[#1A3526]/85'
                    : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 text-center font-mono text-[10px] font-bold px-1 py-0.5 rounded bg-[#F7F9F6] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[rgba(148,197,165,0.2)] text-[#14201A] dark:text-[#EDF5F0] shrink-0">
                    {player.position}
                  </span>
                  <span
                    className={`w-7 text-center font-mono text-[11px] font-bold py-0.5 rounded tabular-nums shrink-0 ${getOvrBadgeClass(player.ovr)}`}
                  >
                    {player.ovr}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-[#14201A] dark:text-[#EDF5F0] truncate flex items-center gap-1">
                      <span className="truncate">{player.name}</span>
                      {player.isFranchisePlayer && (
                        <span
                          title="Jugador Insignia"
                          className="text-[#CA8A04] dark:text-[#FACC15] text-[10px] shrink-0"
                        >
                          ★
                        </span>
                      )}
                      {isRookie && !isCart && <RookieSealBadge size={14} />}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-[#54665D] dark:text-[#9AB3A3] font-mono tabular-nums">
                      <span
                        className={
                          player.age >= 33
                            ? 'text-[#B45309] dark:text-[#FBBF24] font-semibold'
                            : ''
                        }
                      >
                        {player.age}a
                      </span>
                      {isCart ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#15803D] dark:bg-[#56D382] text-white dark:text-[#0B140F] font-sans font-bold text-[9.5px]">
                          <Sparkles className="w-2.5 h-2.5" />
                          Carrito ({cost}★)
                        </span>
                      ) : isStarter ? (
                        <span className="text-[#15803D] dark:text-[#56D382] font-sans font-semibold">
                          Titular
                        </span>
                      ) : (
                        <span className="font-sans">Suplente</span>
                      )}
                      {player.retiringAfterSeason && (
                        <span className="px-1 rounded bg-[#FEF3C7] dark:bg-[#92400E]/40 text-[#92400E] dark:text-[#FDE68A] font-sans font-bold text-[9px]">
                          Última temp.
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <span className="font-mono text-[10.5px] text-[#54665D] dark:text-[#9AB3A3] tabular-nums shrink-0">
                  {formatExactMoney(player.seasonSalary)}/t
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Compact Footer Wage Summary */}
      <div className="px-3 py-2 bg-[#F7F9F6] dark:bg-[#17281F] border-t border-[#E6EBE5] dark:border-[rgba(148,197,165,0.14)] flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[#54665D] dark:text-[#9AB3A3]">
          Masa salarial {cartPlayerIds.size > 0 ? '(proyectada)' : 'actual'}:
        </span>
        <span className="font-mono font-bold text-[#14201A] dark:text-[#EDF5F0] tabular-nums">
          {formatExactMoney(totalWages)}/t
        </span>
      </div>
    </div>
  );
};
