import React, { useMemo } from 'react';
import { Clock, FastForward, Play, Shield, Users } from 'lucide-react';
import type { Club, MatchRecord, Mentality, Player } from '../types/game';
import { getClubStartingXI } from '../engine/matchSimulator';
import { ClubCrest } from '../components/ClubCrest';
import {
  getOvrBadgeClass,
  getTierFromOvr,
  PlayerAvatar,
  TIER_STYLES,
} from '../components/PlayerAvatar';

interface MatchPreviewViewProps {
  match: MatchRecord;
  homeClub: Club;
  awayClub: Club;
  homePlayers: Player[];
  awayPlayers: Player[];
  homeRank: number;
  awayRank: number;
  currentRound: number;
  myClubId: string;
  isDemo: boolean;
  isAdmin: boolean;
  nowMs: number;
  onAdjustLineup: () => void;
  onStartMatch: (forceStart?: boolean) => void;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function mentalityLabel(m: Mentality): string {
  if (m === 'offensive') return 'Ofensiva';
  if (m === 'defensive') return 'Defensiva';
  return 'Equilibrada';
}

export const MatchPreviewView: React.FC<MatchPreviewViewProps> = ({
  match,
  homeClub,
  awayClub,
  homePlayers,
  awayPlayers,
  homeRank,
  awayRank,
  currentRound,
  myClubId,
  isDemo,
  isAdmin,
  nowMs,
  onAdjustLineup,
  onStartMatch,
}) => {
  const homeXI = useMemo(() => getClubStartingXI(homeClub, homePlayers), [homeClub, homePlayers]);
  const awayXI = useMemo(() => getClubStartingXI(awayClub, awayPlayers), [awayClub, awayPlayers]);

  const homeAvgOvr = useMemo(
    () => (homeXI.length ? Math.round(homeXI.reduce((a, p) => a + p.ovr, 0) / homeXI.length) : 0),
    [homeXI]
  );
  const awayAvgOvr = useMemo(
    () => (awayXI.length ? Math.round(awayXI.reduce((a, p) => a + p.ovr, 0) / awayXI.length) : 0),
    [awayXI]
  );

  const isCurrentRound = match.round === currentRound;
  const timeReached = nowMs >= match.scheduledAt;
  const canStartNow = isCurrentRound && (isDemo || timeReached);
  const canAdminForce = isCurrentRound && !isDemo && isAdmin && !timeReached;
  const involvesMyClub = homeClub.id === myClubId || awayClub.id === myClubId;
  const totalAvg = homeAvgOvr + awayAvgOvr || 1;
  const homeSharePct = Math.round((homeAvgOvr / totalAvg) * 100);

  const renderLineupColumn = (club: Club, xi: Player[], avgOvr: number, rank: number, sideLabel: string) => (
    <div className="bg-[#13221A] border border-[#24392E] rounded-xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 bg-[#0E1A14] border-b border-[#24392E] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <ClubCrest
            primaryColor={club.primaryColor}
            secondaryColor={club.secondaryColor}
            shortName={club.shortName}
            size={28}
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">{club.clubName}</div>
            <div className="text-[11px] text-[#8DA497] truncate">
              {sideLabel} · {rank > 0 ? `${rank}º` : '—'} ({club.standing.points} pts) · {club.tactics.formation} ·{' '}
              {mentalityLabel(club.tactics.mentality)}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span
            className={`inline-block font-mono text-xs px-2 py-0.5 rounded-md ${getOvrBadgeClass(
              avgOvr
            )}`}
          >
            XI {avgOvr}
          </span>
        </div>
      </div>

        <div className="divide-y divide-[#1E3127]">
          {xi.map((p, idx) => {
            const tier = getTierFromOvr(p.ovr);
            const tierTheme = TIER_STYLES[tier];
            return (
              <div
                key={p.id}
                className="px-3.5 py-2 flex items-center justify-between gap-2.5 hover:bg-[#192C22] transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-[10px] text-[#6D8578] w-4 text-right shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <PlayerAvatar
                    seed={p.avatarSeed}
                    tier={tier}
                    primaryColor={club.primaryColor}
                    secondaryColor={club.secondaryColor}
                    size={30}
                    darkFrame
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{p.name}</div>
                    <div className="text-[10px] font-mono text-[#8DA497]">
                      <span className="text-[#C4D4CA] font-bold">{p.position}</span>
                      {' · '}
                      <span className={tier === 'gold' ? 'text-[#FDE047]' : tier === 'diamond' ? 'text-[#7DD3FC]' : tier === 'silver' ? 'text-[#CBD5E1]' : 'text-[#FDBA74]'}>
                        {tier === 'diamond' ? 'Diamante' : tier === 'gold' ? 'Oro' : tier === 'silver' ? 'Plata' : 'Bronce'}
                      </span>
                      {' · '}
                      {p.stamina}% E.
                    </div>
                  </div>
                </div>
                <span
                  className={`font-mono text-xs px-2 py-0.5 rounded shrink-0 tabular-nums ${tierTheme.ovrBadge}`}
                >
                  {p.ovr}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      );

      return (
              <div className="flex-1 min-h-0 flex flex-col bg-[#0E1914]">
                {/* Single Internal Scroll Container for Previa Content (both full 11-player XIs, zero nested scroll) */}
                <div className="flex-1 min-h-0 overflow-y-auto match-scrollbar p-4 sm:p-5 space-y-4">
                  {/* Matchup Context & Comparative XI OVR Bar */}
                  <div className="p-4 bg-[#14231B] border border-[#24392E] rounded-xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-[#A3B8AC]">
                        <Shield className="w-4 h-4 text-[#86EFAC] shrink-0" />
                        <span>
                          Previa Oficial · Jornada {match.round} ·{' '}
                          {new Date(match.scheduledAt).toLocaleString('es-ES', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B1410] border border-[#24392E] text-xs font-mono text-[#86EFAC] tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {timeReached
                          ? 'Listo para el pitido inicial'
                          : `Pitido inicial en ${formatCountdown(match.scheduledAt, nowMs)}`}
                      </div>
                    </div>

                      {/* Comparative XI OVR meter */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="text-white font-bold">
                            {homeClub.shortName} · Media XI {homeAvgOvr} ({homeRank}º · {homeClub.standing.points} pts)
                          </span>
                          <span className="text-[#8DA497] text-[11px] font-sans">Fuerza del Once</span>
                          <span className="text-white font-bold">
                            ({awayRank}º · {awayClub.standing.points} pts) Media XI {awayAvgOvr} · {awayClub.shortName}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#24392E] overflow-hidden flex">
                          <div
                            className="h-full transition-all"
                            style={{ width: `${homeSharePct}%`, backgroundColor: homeClub.primaryColor }}
                          />
                          <div
                            className="h-full flex-1 transition-all"
                            style={{ backgroundColor: awayClub.primaryColor }}
                          />
                        </div>
                      </div>
                    </div>

                      {/* Side-by-Side Starting XIs (full 11 players each, scrolled together by the modal body) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {renderLineupColumn(homeClub, homeXI, homeAvgOvr, homeRank, `Local · ${homeClub.isBot ? 'IA Bot' : homeClub.managerName}`)}
                        {renderLineupColumn(awayClub, awayXI, awayAvgOvr, awayRank, `Visitante · ${awayClub.isBot ? 'IA Bot' : awayClub.managerName}`)}
                      </div>
                    </div>

                      {/* Pinned Action Footer */}
                      <div className="shrink-0 px-4 sm:px-5 py-3.5 bg-[#0B1410] border-t border-[#24392E] flex flex-wrap items-center justify-between gap-3">
                        {involvesMyClub ? (
                          <button
                            type="button"
                            onClick={onAdjustLineup}
                            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1B2E24] hover:bg-[#243D30] border border-[#2F4A3C] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                          >
                            <Users className="w-4 h-4 text-[#86EFAC]" />
                            Ajustar alineación
                          </button>
                        ) : (
                          <div />
                        )}

                        <div className="flex flex-wrap items-center gap-2.5">
                          {canStartNow ? (
                            <button
                              type="button"
                              onClick={() => onStartMatch(false)}
                              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                            >
                              <Play className="w-4 h-4" />
                              {isDemo ? 'Iniciar Partido (Modo Demo)' : 'Ver Partido en Vivo'}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#14231B] border border-[#24392E] text-[#9BB0A4] text-xs font-mono rounded-lg">
                              <Clock className="w-3.5 h-3.5 text-[#86EFAC]" />
                              {isCurrentRound ? 'Esperando hora oficial' : `Jornada futura (Actual: J${currentRound})`}
                            </span>
                          )}

                          {canAdminForce && (
                            <button
                              type="button"
                              onClick={() => onStartMatch(true)}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#854D0E] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                              title="Botón temporal solo para el Admin durante pruebas"
                            >
                              <FastForward className="w-4 h-4" />
                              Adelantar jornada (Test)
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    );
};
