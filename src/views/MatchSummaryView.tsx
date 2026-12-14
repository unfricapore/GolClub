import React, { useMemo, useState } from 'react';
import { Award, BarChart3, Check, Crown, FastForward, Play, TrendingDown, TrendingUp, Tv, Users } from 'lucide-react';
import type { Club, MatchPlayerRating, MatchRecord, Player } from '../types/game';
import {
  formatExactMoney,
  getMatchPerformanceStatChange,
  getPositionFullName,
  getPositionLine,
  STAT_SHORT_LABELS,
} from '../engine/calculations';
import { computeMatchAnalytics } from '../engine/matchSimulator';
import { ClubCrest } from '../components/ClubCrest';
import { CountryFlag } from '../components/CountryFlag';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { AssistBootIcon } from '../components/AssistBootIcon';
import type { ArcadeReadyControlProps } from './MatchPreviewView';

interface MatchSummaryViewProps {
  match: MatchRecord;
  homeClub: Club;
  awayClub: Club;
  homePlayers: Player[];
  awayPlayers: Player[];
  myClubId: string;
  canSettle: boolean;
  isReadOnlyReplay?: boolean;
  isClassicOnline?: boolean;
  isArcade?: boolean;
  isFeaturedMatch?: boolean;
  extraRevenueEnabled?: boolean;
  arcadeReady?: ArcadeReadyControlProps;
  settledClicked: boolean;
  busyAction?: string | null;
  onSettleRound: () => void;
  onClose: () => void;
}

function getRatingPillClass(rating: number): string {
  if (rating >= 8.0) {
    return 'bg-[#FEF3C7] text-[#854D0E] border border-[#F5C84B] font-bold';
  }
  if (rating >= 7.0) {
    return 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] font-bold';
  }
  if (rating >= 6.0) {
    return 'bg-[#E2E8F0] text-[#1E293B] border border-[#CBD5E1] font-semibold';
  }
  return 'bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] font-bold';
}

function buildMvpContributionLine(p: MatchPlayerRating, cleanSheet: boolean): string {
  const parts: string[] = [];
  const line = getPositionLine(p.position);
  if (p.goals > 0) parts.push(`${p.goals} ${p.goals === 1 ? 'gol' : 'goles'}`);
  if (p.assists > 0) parts.push(`${p.assists} ${p.assists === 1 ? 'asistencia' : 'asistencias'}`);
  if (p.saves > 0) parts.push(`${p.saves} ${p.saves === 1 ? 'parada' : 'paradas'}`);
  if (cleanSheet && (line === 'POR' || line === 'DEF')) {
    parts.push('Portería a cero');
  }
  if (parts.length === 0) {
    parts.push(
      line === 'MED'
        ? 'Control total del mediocampo'
        : line === 'DEF'
          ? 'Muro defensivo infranqueable'
          : line === 'POR'
            ? 'Seguridad bajo palos'
            : 'Peligro constante en ataque'
    );
  }
  return parts.join(' · ');
}

export const MatchSummaryView: React.FC<MatchSummaryViewProps> = ({
  match,
  homeClub,
  awayClub,
  homePlayers,
  awayPlayers,
  myClubId,
  canSettle,
  isReadOnlyReplay = false,
  isClassicOnline = false,
  isArcade = false,
  isFeaturedMatch = false,
  extraRevenueEnabled = false,
  arcadeReady,
  settledClicked,
  busyAction,
  onSettleRound,
  onClose,
}) => {
  const [summaryTab, setSummaryTab] = useState<'stats' | 'ratings'>('stats');
  const isSettling = busyAction === 'settle_round';
  const arcadeSettleActive = Boolean(
    !isReadOnlyReplay && isArcade && !settledClicked && arcadeReady && arcadeReady.phase === 'live'
  );
  const arcadeReadySet = useMemo(
    () => new Set(arcadeReady?.readyClubIds ?? []),
    [arcadeReady?.readyClubIds]
  );
  const amIReady = arcadeReadySet.has(myClubId);
  const readyCount = arcadeReady
    ? arcadeReady.requiredClubs.filter((c) => arcadeReadySet.has(c.id)).length
    : 0;
  const totalRequired = arcadeReady?.requiredClubs.length ?? 0;

  const analytics = useMemo(() => {
    if (!match.analytics) {
      return computeMatchAnalytics(match, homeClub, awayClub, homePlayers, awayPlayers);
    }
    // For older compacted matches where only MVP was persisted in playerRatings, reconstruct full ratings on-demand
    if (!match.forfeit && match.analytics.playerRatings.length <= 1) {
      const rebuilt = computeMatchAnalytics(match, homeClub, awayClub, homePlayers, awayPlayers);
      return {
        ...match.analytics,
        playerRatings: rebuilt.playerRatings,
        mvpPlayerId: match.analytics.mvpPlayerId || rebuilt.mvpPlayerId,
      };
    }
    return match.analytics;
  }, [awayClub, awayPlayers, homeClub, homePlayers, match]);

  const homeGoalEvents = useMemo(
    () =>
      match.timeline.filter(
        (ev) => (ev.kind === 'goal' || ev.kind === 'penalty_goal') && ev.team === 'home'
      ),
    [match.timeline]
  );
  const awayGoalEvents = useMemo(
    () =>
      match.timeline.filter(
        (ev) => (ev.kind === 'goal' || ev.kind === 'penalty_goal') && ev.team === 'away'
      ),
    [match.timeline]
  );

  const homeRatings = useMemo(
    () => analytics.playerRatings.filter((r) => r.clubId === homeClub.id),
    [analytics.playerRatings, homeClub.id]
  );
  const awayRatings = useMemo(
    () => analytics.playerRatings.filter((r) => r.clubId === awayClub.id),
    [analytics.playerRatings, awayClub.id]
  );

  const mvp = useMemo(
    () =>
      analytics.playerRatings.find((r) => r.playerId === analytics.mvpPlayerId) ??
      analytics.playerRatings[0] ??
      null,
    [analytics.mvpPlayerId, analytics.playerRatings]
  );
  const mvpClub = mvp ? (mvp.clubId === homeClub.id ? homeClub : awayClub) : null;
  const mvpCleanSheet =
    mvp !== null &&
    ((mvp.clubId === homeClub.id && match.awayScore === 0) ||
      (mvp.clubId === awayClub.id && match.homeScore === 0));

  const myEcon =
    match.economics &&
    (match.economics.home.clubId === myClubId
      ? match.economics.home
      : match.economics.away.clubId === myClubId
        ? match.economics.away
        : null);

  // Arcade performance stat deltas preview / settled summary
  const arcadePerfEntries = useMemo(() => {
    if (!isArcade) return [];
    const targetRatings =
      homeClub.id === myClubId
        ? homeRatings
        : awayClub.id === myClubId
          ? awayRatings
          : analytics.playerRatings;
    return targetRatings
      .map((r) => {
        const change = getMatchPerformanceStatChange(
          r.rating,
          r.position,
          r.playerId === analytics.mvpPlayerId
        );
        if (!change) return null;
        return { rating: r, ...change };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.delta - a.delta || b.rating.rating - a.rating.rating);
  }, [analytics.mvpPlayerId, analytics.playerRatings, awayClub.id, awayRatings, homeClub.id, homeRatings, isArcade, myClubId]);

  const { homeStats, awayStats } = analytics;
  const statRows: {
    label: string;
    homeVal: number;
    awayVal: number;
    homeText: string;
    awayText: string;
  }[] = [
      {
        label: 'Posesión',
        homeVal: homeStats.possessionPct,
        awayVal: awayStats.possessionPct,
        homeText: `${homeStats.possessionPct}%`,
        awayText: `${awayStats.possessionPct}%`,
      },
      {
        label: 'Disparos totales',
        homeVal: homeStats.shots,
        awayVal: awayStats.shots,
        homeText: String(homeStats.shots),
        awayText: String(awayStats.shots),
      },
      {
        label: 'Disparos a puerta',
        homeVal: homeStats.shotsOnTarget,
        awayVal: awayStats.shotsOnTarget,
        homeText: String(homeStats.shotsOnTarget),
        awayText: String(awayStats.shotsOnTarget),
      },
      {
        label: 'Faltas',
        homeVal: homeStats.fouls,
        awayVal: awayStats.fouls,
        homeText: String(homeStats.fouls),
        awayText: String(awayStats.fouls),
      },
      {
        label: 'Tarjetas (A / R)',
        homeVal: homeStats.yellowCards + homeStats.redCards * 2,
        awayVal: awayStats.yellowCards + awayStats.redCards * 2,
        homeText: `${homeStats.yellowCards}A · ${homeStats.redCards}R`,
        awayText: `${awayStats.yellowCards}A · ${awayStats.redCards}R`,
      },
      {
        label: 'Penaltis',
        homeVal: homeStats.penaltiesWon,
        awayVal: awayStats.penaltiesWon,
        homeText:
          homeStats.penaltiesWon > 0
            ? `${homeStats.penaltiesScored}/${homeStats.penaltiesWon}`
            : '0',
        awayText:
          awayStats.penaltiesWon > 0
            ? `${awayStats.penaltiesScored}/${awayStats.penaltiesWon}`
            : '0',
      },
    ];

  const renderRatingsColumn = (club: Club, list: MatchPlayerRating[]) => (
    <div className="bg-[#13221A] border border-[#24392E] rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 bg-[#0E1A14] border-b border-[#24392E] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ClubCrest
            primaryColor={club.primaryColor}
            secondaryColor={club.secondaryColor}
            shortName={club.shortName}
            crest={club.crest}
            crestShape={club.crestShape}
            crestPattern={club.crestPattern}
            size={26}
          />
          <span className="text-sm font-bold text-white truncate">{club.clubName}</span>
        </div>
        <span className="text-[11px] font-mono text-[#8DA497]">{club.tactics.formation}</span>
      </div>

      <div className="divide-y divide-[#1E3127]">
        {list.map((p) => {
          const isMvp = p.playerId === analytics.mvpPlayerId;
          const perf = isArcade
            ? getMatchPerformanceStatChange(p.rating, p.position, isMvp)
            : null;
          const perfBadge = perf ? (
            <span
              title={
                settledClicked
                  ? `Stat ${STAT_SHORT_LABELS[perf.statKey]} modificado por rendimiento`
                  : `Evolución por rendimiento`
              }
              className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border tabular-nums whitespace-nowrap shrink-0 ${
                perf.delta > 0
                  ? 'bg-[#15803D]/25 border-[#4ADE80]/50 text-[#86EFAC]'
                  : 'bg-[#991B1B]/30 border-[#F87171]/50 text-[#FCA5A5]'
              }`}
            >
              {perf.delta > 0 ? `▲ +${perf.delta}` : `▼ ${perf.delta}`} {STAT_SHORT_LABELS[perf.statKey]}
            </span>
          ) : null;

          return (
            <div
              key={p.playerId}
              className={`px-3 sm:px-3.5 py-2 flex items-center justify-between gap-2 ${isMvp ? 'bg-[#2C2813]/70' : 'hover:bg-[#192C22]'
                }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <PlayerAvatar
                  seed={p.avatarSeed}
                  tier={p.tier}
                  primaryColor={club.primaryColor}
                  secondaryColor={club.secondaryColor}
                  size={30}
                  darkFrame
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {p.nationality && <CountryFlag code={p.nationality} size={14} />}
                    <span className="text-xs font-semibold text-white truncate">{p.name}</span>
                    {isMvp && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#FEF3C7] text-[#854D0E] text-[9px] font-bold shrink-0">
                        <Crown className="w-2.5 h-2.5" />
                        MVP
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px] font-mono text-[#8DA497]">
                    <span
                      title={getPositionFullName(p.position)}
                      className="font-bold text-[#C4D4CA] cursor-help"
                    >
                      {p.position}
                    </span>
                    {typeof p.age === 'number' && <span>· {p.age}a</span>}
                    {p.goals > 0 && <span className="text-[#FDE047]">⚽×{p.goals}</span>}
                    {p.assists > 0 && (
                      <span
                        title={`${p.assists} ${p.assists === 1 ? 'asistencia' : 'asistencias'}`}
                        className="inline-flex items-center gap-0.5 text-[#38BDF8] font-bold"
                      >
                        <AssistBootIcon className="w-3.5 h-2.5" />
                        <span>×{p.assists}</span>
                      </span>
                    )}
                    {p.position === 'POR' && p.saves > 0 && (
                      <span className="text-[#7DD3FC]">🧤×{p.saves}</span>
                    )}
                    {p.yellowCards > 0 && <span>🟨{p.yellowCards > 1 ? `×${p.yellowCards}` : ''}</span>}
                    {p.redCard && <span>🟥</span>}
                    {p.injured && <span title="Lesionado">🚑</span>}
                    {p.knocked && <span title="Tocado (-12%)">🩹</span>}
                    {p.penaltyMissed && <span className="text-[#FCA5A5]">🎯❌</span>}
                    {typeof p.minuteIn === 'number' && p.minuteIn > 0 && (
                      <span className="text-[#86EFAC]" title={`Entró en el minuto ${p.minuteIn}'`}>
                        ↑{p.minuteIn}&apos;
                      </span>
                    )}
                    {typeof p.minuteOut === 'number' && p.minuteOut < 90 && (
                      <span className="text-[#FCA5A5]" title={`Salió en el minuto ${p.minuteOut}'`}>
                        ↓{p.minuteOut}&apos;
                      </span>
                    )}
                    {typeof p.minutesPlayed === 'number' && p.minutesPlayed < 90 && (
                      <span className="text-[#6D8578]">({p.minutesPlayed}&apos;)</span>
                    )}
                    {/* Mobile: show perf stat pill cleanly in row 2 so player name stays wide & legible */}
                    {perfBadge && <span className="sm:hidden inline-flex">{perfBadge}</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {perfBadge && <span className="hidden sm:inline-flex">{perfBadge}</span>}
                <span
                  className={`font-mono text-xs px-2 py-0.5 rounded-md tabular-nums shrink-0 ${getRatingPillClass(
                    p.rating
                  )}`}
                >
                  {p.rating.toFixed(1)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="p-3 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 bg-[#0E1914] space-y-3.5 sm:space-y-4">
      {/* Technical Forfeit Banner (when a club had < 7 available players) */}
      {match.forfeit && (
        <div className="px-4 py-3.5 bg-[#991B1B]/35 border border-[#EF4444]/60 rounded-xl space-y-1">
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#FCA5A5]">
            ⚠️ Derrota técnica por incomparecencia
          </div>
          <p className="text-sm font-medium text-white">{match.forfeit.reason}</p>
        </div>
      )}

      {/* Goalscorers Summary Strip */}
      {(homeGoalEvents.length > 0 || awayGoalEvents.length > 0) && (
        <div className="px-4 py-3 bg-[#13221A] border border-[#24392E] rounded-xl grid grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            {homeGoalEvents.length === 0 ? (
              <span className="text-[#6D8578] italic">Sin goles</span>
            ) : (
              homeGoalEvents.map((g, i) => (
                <div key={i} className="text-[#E2ECE6] flex items-center gap-1.5">
                  <span>⚽</span>
                  <span className="font-semibold truncate">{g.playerName}</span>
                  <span className="font-mono text-[#86EFAC] shrink-0">
                    {g.minute}&apos;{g.isPenalty ? ' (p)' : ''}
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="space-y-1 text-right">
            {awayGoalEvents.length === 0 ? (
              <span className="text-[#6D8578] italic">Sin goles</span>
            ) : (
              awayGoalEvents.map((g, i) => (
                <div key={i} className="text-[#E2ECE6] flex items-center justify-end gap-1.5">
                  <span className="font-mono text-[#86EFAC] shrink-0">
                    {g.minute}&apos;{g.isPenalty ? ' (p)' : ''}
                  </span>
                  <span className="font-semibold truncate">{g.playerName}</span>
                  <span>⚽</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Settlement & Economics Action Banner */}
      <div className="p-4 bg-[#14231B] border border-[#2A4236] rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-display text-xl font-bold text-white">
                Resumen Post-Partido · Jornada {match.round}
              </h4>
              {(isFeaturedMatch || (myEcon?.tvBonusIncome ?? 0) > 0) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7]/15 border border-[#F5C84B]/55 text-[#FDE047] font-mono text-[10px] font-bold">
                  <Tv className="w-3 h-3" />
                  PARTIDAZO TV
                </span>
              )}
            </div>
            <p className="text-xs text-[#9BB0A4]">
              {isReadOnlyReplay
                ? `Reproducción en diferido (solo lectura) · Acta oficial de la Jornada ${match.round}.`
                : settledClicked
                  ? isArcade
                    ? 'Jornada liquidada: puntos, economía y evolución de stats por rendimiento aplicados.'
                    : 'Jornada liquidada: puntos, taquilla, patrocinadores y salarios aplicados.'
                  : arcadeSettleActive && arcadeReady?.isFinalRound
                    ? totalRequired > 0 && readyCount >= totalRequired
                      ? canSettle
                        ? `¡Todos listos (${readyCount}/${totalRequired})! Pulsa Cerrar Temporada ${arcadeReady.currentSeason} para repartir premios y abrir pretemporada.`
                        : `¡Todos listos (${readyCount}/${totalRequired})! Esperando a que el administrador cierre la Temporada ${arcadeReady.currentSeason}.`
                      : `Última jornada · Ready-Check (${readyCount}/${totalRequired}): cuando todos confirmen, el administrador cerrará la Temporada ${arcadeReady.currentSeason}.`
                    : arcadeSettleActive
                      ? `Ready-Check para liquidar (${readyCount}/${totalRequired}): cuando todos estén listos se aplicarán puntos, economía y cambios de stats.`
                      : isClassicOnline
                        ? 'En Modo Clásico la jornada se liquida automáticamente al completarse el reloj oficial.'
                        : canSettle
                          ? 'Procesa el cierre de jornada para acreditar taquilla, patrocinadores y descontar salarios.'
                          : 'Marcador y estadísticas listas. Solo el administrador puede liquidar la jornada para avanzar.'}
            </p>
          </div>
          {arcadeSettleActive && arcadeReady ? (() => {
            const allReadyForSeasonClose =
              arcadeReady.isFinalRound && totalRequired > 0 && readyCount >= totalRequired;
            return (
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => arcadeReady.onToggleReady('live')}
                  className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] sm:min-h-0 text-sm font-semibold rounded-lg transition-colors ${
                    busyAction
                      ? 'bg-[#15803D]/60 opacity-70 cursor-not-allowed text-white'
                      : amIReady
                        ? 'bg-[#14532D] hover:bg-[#166534] border border-[#4ADE80]/60 text-[#DCFCE7] cursor-pointer'
                        : 'bg-[#15803D] hover:bg-[#16A34A] text-white cursor-pointer'
                  }`}
                >
                  <Check className="w-4 h-4 shrink-0" />
                  {amIReady
                    ? `Listo (${readyCount}/${totalRequired}) · Cancelar`
                    : arcadeReady.isFinalRound
                      ? `Confirmar cierre (${readyCount}/${totalRequired})`
                      : `Listo para Liquidar J${match.round} (${readyCount}/${totalRequired})`}
                </button>
                {canSettle && allReadyForSeasonClose && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => arcadeReady.onAdminForce('live')}
                    className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] sm:min-h-0 text-sm font-semibold rounded-lg transition-colors ${
                      busyAction
                        ? 'bg-[#EAB308]/50 opacity-65 cursor-not-allowed text-[#14201A]'
                        : 'bg-[#EAB308] hover:bg-[#FACC15] text-[#14201A] cursor-pointer'
                    }`}
                  >
                    <Award className="w-4 h-4" />
                    Cerrar Temporada {arcadeReady.currentSeason}
                  </button>
                )}
                {canSettle && !allReadyForSeasonClose && totalRequired > 1 && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => arcadeReady.onAdminForce('live')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] sm:min-h-0 text-[#854D0E] text-xs font-semibold rounded-lg transition-colors ${
                      busyAction
                        ? 'bg-[#FEF3C7]/60 opacity-65 cursor-not-allowed'
                        : 'bg-[#FEF3C7] hover:bg-[#FDE68A] cursor-pointer'
                    }`}
                    title="Liquidar la jornada ahora sin esperar al resto (Admin)"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    Forzar (Admin)
                  </button>
                )}
              </div>
            );
          })() : !isReadOnlyReplay && !settledClicked && canSettle ? (
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={onSettleRound}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] sm:min-h-0 text-white text-sm font-semibold rounded-lg transition-colors ${busyAction
                ? 'bg-[#15803D]/60 opacity-70 cursor-not-allowed'
                : 'bg-[#15803D] hover:bg-[#16A34A] cursor-pointer'
              }`}
          >
            <Play className="w-4 h-4" />
            {isSettling ? 'Liquidando...' : `Liquidar Jornada ${match.round}`}
          </button>
          ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] sm:min-h-0 bg-[#1F3128] hover:bg-[#2A4236] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Cerrar Resumen
          </button>
          )}
        </div>

        {arcadeSettleActive && arcadeReady && arcadeReady.requiredClubs.length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-[#24372D] flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-[#8DA497] font-semibold">Estado mánagers:</span>
            {arcadeReady.requiredClubs.map((c) => {
              const ready = arcadeReadySet.has(c.id);
              return (
                <span
                  key={c.id}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-medium ${
                    ready
                      ? 'bg-[#15803D]/25 border-[#4ADE80]/50 text-[#86EFAC]'
                      : 'bg-[#0E1914] border-[#2A4236] text-[#9BB0A4]'
                  }`}
                >
                  <span>{ready ? '✓' : '⏳'}</span>
                  <span>{c.managerName}</span>
                </span>
              );
            })}
          </div>
        )}

        {myEcon && (
          <div className="mt-3 pt-3 border-t border-[#24372D] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
            <div>
              <div className="text-[#8DA497]">Taquilla ({myEcon.attendance.toLocaleString('es-ES')} esp.)</div>
              <div className="text-[#86EFAC] font-bold">+{formatExactMoney(myEcon.gateReceipts)}</div>
            </div>
            <div>
              <div className="text-[#8DA497]">Patrocinadores</div>
              <div className="text-[#86EFAC] font-bold">+{formatExactMoney(myEcon.sponsorIncome)}</div>
              {(myEcon.sponsorMissionBonus ?? 0) > 0 && (
                <div className="text-[10px] text-[#FDE047]">
                  Prima misión +{formatExactMoney(myEcon.sponsorMissionBonus ?? 0)}
                </div>
              )}
            </div>
            {(extraRevenueEnabled || (myEcon.merchandisingIncome ?? 0) > 0) && (
              <div>
                <div className="text-[#8DA497]">Merchandising</div>
                <div className="text-[#86EFAC] font-bold">
                  +{formatExactMoney(myEcon.merchandisingIncome ?? 0)}
                </div>
              </div>
            )}
            {(myEcon.tvBonusIncome ?? 0) > 0 && (
              <div>
                <div className="text-[#FDE047]">Partidazo TV</div>
                <div className="text-[#FDE047] font-bold">
                  +{formatExactMoney(myEcon.tvBonusIncome ?? 0)}
                </div>
              </div>
            )}
            <div>
              <div className="text-[#8DA497]">Salarios Jornada</div>
              <div className="text-[#FCA5A5] font-bold">-{formatExactMoney(myEcon.salaryExpense)}</div>
            </div>
            {(myEcon.loanPaymentExpense ?? 0) > 0 && (
              <div>
                <div className="text-[#8DA497]">Cuota Crédito</div>
                <div className="text-[#FCA5A5] font-bold">
                  -{formatExactMoney(myEcon.loanPaymentExpense ?? 0)}
                </div>
              </div>
            )}
            <div>
              <div className="text-[#8DA497]">Balance Neto</div>
              <div className={`font-bold ${myEcon.netBalance >= 0 ? 'text-[#FDE047]' : 'text-[#FCA5A5]'}`}>
                {myEcon.netBalance >= 0 ? '+' : ''}
                {formatExactMoney(myEcon.netBalance)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sub-Tabs: Stats & MVP vs Player Ratings (hidden on 0-3 technical forfeit where no minutes were played) */}
      {match.forfeit ? (
        <div className="p-4 bg-[#13221A] border border-[#24392E] rounded-xl text-center text-xs text-[#9BB0A4]">
          Partido resuelto administrativamente por incomparecencia · No se disputaron minutos, estadísticas ni valoraciones individuales. Los jugadores lesionados y sancionados cumplen 1 jornada de recuperación/sanción.
        </div>
      ) : (
      <>
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#14231B] border border-[#24392E] rounded-lg">
        <button
          type="button"
          onClick={() => setSummaryTab('stats')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 sm:px-3 min-h-[38px] sm:min-h-0 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${summaryTab === 'stats'
              ? 'bg-[#15803D] text-white'
              : 'text-[#9BB0A4] hover:text-white'
            }`}
        >
          <BarChart3 className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Resumen y Estadísticas</span>
          <span className="sm:hidden">Estadísticas</span>
        </button>
        <button
          type="button"
          onClick={() => setSummaryTab('ratings')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 sm:px-3 min-h-[38px] sm:min-h-0 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${summaryTab === 'ratings'
              ? 'bg-[#15803D] text-white'
              : 'text-[#9BB0A4] hover:text-white'
            }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Notas de Jugadores ({analytics.playerRatings.length})</span>
          <span className="sm:hidden">Notas ({analytics.playerRatings.length})</span>
        </button>
      </div>

      {/* TAB 1: MVP CARD + COMPARATIVE TEAM STATS */}
      {summaryTab === 'stats' && (
        <div className="space-y-4">
          {mvp && mvpClub && (
            <div className="p-4 rounded-xl bg-gradient-to-r from-[#2D2610] via-[#222B1A] to-[#13221A] border border-[#EAB308]/55 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <PlayerAvatar
                  seed={mvp.avatarSeed}
                  tier={mvp.tier}
                  primaryColor={mvpClub.primaryColor}
                  secondaryColor={mvpClub.secondaryColor}
                  size={56}
                  darkFrame
                />
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#854D0E] text-[10px] font-bold tracking-wide">
                    <Crown className="w-3 h-3" />
                    MVP DEL PARTIDO
                  </div>
                  <div className="mt-1 flex items-center gap-2 min-w-0">
                    {mvp.nationality && <CountryFlag code={mvp.nationality} size={18} />}
                    <span className="font-display text-2xl font-bold text-white truncate leading-none">
                      {mvp.name}
                    </span>
                    <ClubCrest
                      primaryColor={mvpClub.primaryColor}
                      secondaryColor={mvpClub.secondaryColor}
                      shortName={mvpClub.shortName}
                      crest={mvpClub.crest}
                      crestShape={mvpClub.crestShape}
                      crestPattern={mvpClub.crestPattern}
                      size={24}
                    />
                  </div>
                  <div className="mt-0.5 text-xs text-[#D5E2DA]">
                    {mvpClub.clubName} · {mvp.position}
                    {typeof mvp.age === 'number' ? ` · ${mvp.age} años` : ''} ·{' '}
                    <span className="text-[#FDE047] font-medium">
                      {buildMvpContributionLine(mvp, mvpCleanSheet)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-center px-4 py-2 rounded-xl bg-[#0B1410]/80 border border-[#F5C84B]/60 shrink-0">
                <div className="text-[10px] font-mono text-[#FDE047] uppercase flex items-center justify-center gap-1">
                  <Award className="w-3 h-3" />
                  Nota
                </div>
                <div className="font-mono text-3xl font-bold text-white tabular-nums leading-tight">
                  {mvp.rating.toFixed(1)}
                </div>
              </div>
            </div>
          )}

          {/* Match Performance Stat Evolution Summary */}
          {isArcade && arcadePerfEntries.length > 0 && (
            <div className="p-4 bg-[#13221A] border border-[#24392E] rounded-xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#86EFAC]" />
                  Evolución por Rendimiento
                </div>
                {settledClicked && (
                  <span className="text-[11px] text-[#8DA497]">Aplicado a tus jugadores</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {arcadePerfEntries.map(({ rating: r, statKey, delta }) => {
                  const positive = delta > 0;
                  return (
                    <span
                      key={r.playerId}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs ${
                        positive
                          ? 'bg-[#15803D]/20 border-[#4ADE80]/45 text-[#DCFCE7]'
                          : 'bg-[#991B1B]/25 border-[#F87171]/45 text-[#FEE2E2]'
                      }`}
                    >
                      {positive ? (
                        <TrendingUp className="w-3 h-3 text-[#86EFAC]" />
                      ) : (
                        <TrendingDown className="w-3 h-3 text-[#FCA5A5]" />
                      )}
                      <span className="font-semibold">{r.name}</span>
                      <span className="font-mono text-[11px] font-bold">
                        {positive ? `+${delta}` : delta} {STAT_SHORT_LABELS[statKey]}
                      </span>
                      <span className="font-mono text-[10px] opacity-75">({r.rating.toFixed(1)})</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mirrored Team Comparison Bars */}
          <div className="p-4 bg-[#13221A] border border-[#24392E] rounded-xl space-y-3.5">
            <div className="pb-2.5 border-b border-[#24392E] space-y-2 sm:space-y-0">
              {/* Mobile-only centered ESTADÍSTICAS label on its own clean top row */}
              <div className="sm:hidden text-center text-[#8DA497] font-mono text-[11px] tracking-wider font-semibold">
                ESTADÍSTICAS
              </div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs font-semibold text-[#C4D4CA]">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <ClubCrest
                    primaryColor={homeClub.primaryColor}
                    secondaryColor={homeClub.secondaryColor}
                    shortName={homeClub.shortName}
                    crest={homeClub.crest}
                    crestShape={homeClub.crestShape}
                    crestPattern={homeClub.crestPattern}
                    size={22}
                  />
                  <span className="truncate">{homeClub.clubName}</span>
                </span>
                <span className="hidden sm:inline text-[#8DA497] font-mono text-[11px] px-2">
                  ESTADÍSTICAS
                </span>
                <span className="sm:hidden text-[#5E7769] font-mono text-[10px]">vs</span>
                <span className="inline-flex items-center justify-end gap-2 min-w-0">
                  <span className="truncate text-right">{awayClub.clubName}</span>
                  <ClubCrest
                    primaryColor={awayClub.primaryColor}
                    secondaryColor={awayClub.secondaryColor}
                    shortName={awayClub.shortName}
                    crest={awayClub.crest}
                    crestShape={awayClub.crestShape}
                    crestPattern={awayClub.crestPattern}
                    size={22}
                  />
                </span>
              </div>
            </div>

            {statRows.map((row) => {
              const total = row.homeVal + row.awayVal;
              const homePct = total > 0 ? Math.round((row.homeVal / total) * 100) : 50;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="font-bold text-white w-20">{row.homeText}</span>
                    <span className="text-[#9BB0A4] font-sans text-center flex-1">{row.label}</span>
                    <span className="font-bold text-white w-20 text-right">{row.awayText}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#1E3127] overflow-hidden flex gap-0.5">
                    <div
                      className="h-full rounded-l-full transition-all"
                      style={{
                        width: `${homePct}%`,
                        backgroundColor: homeClub.primaryColor,
                      }}
                    />
                    <div
                      className="h-full flex-1 rounded-r-full transition-all"
                      style={{
                        backgroundColor:
                          awayClub.primaryColor.toLowerCase() === homeClub.primaryColor.toLowerCase()
                            ? '#38BDF8'
                            : awayClub.primaryColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: INDIVIDUAL PLAYER RATINGS */}
      {summaryTab === 'ratings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderRatingsColumn(homeClub, homeRatings)}
          {renderRatingsColumn(awayClub, awayRatings)}
        </div>
      )}
      </>
      )}
    </div>
  );
};

