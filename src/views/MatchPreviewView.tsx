import React, { useMemo } from 'react';
import { Check, ClipboardList, Clock, FastForward, Play, Shield, Tv, Users, Zap } from 'lucide-react';
import type { ArcadeRoundPhase, Club, MatchRecord, Mentality, Player, PositionLine } from '../types/game';
import {
  FORMATIONS,
  getEffectiveOvrBreakdown,
  getPlayerActiveConsumableEffects,
  getPositionFullName,
  getPositionLine,
} from '../engine/calculations';
import { getClubStaffLevel } from '../config/staffBalance';
import {
  resolveEffectiveMatchLineup,
  type EffectiveMatchLineup,
} from '../engine/matchSimulator';
import { PlayerStatusBadges } from '../components/PlayerStatusBadges';
import { ConsumableEffectMicroBadge } from '../components/consumables/ConsumableVisual';
import { ClubCrest } from '../components/ClubCrest';
import { CountryFlag } from '../components/CountryFlag';
import { EffectiveOvrBadge } from '../components/EffectiveOvrBadge';
import { EnergyBar } from '../components/EnergyBar';
import {
  getOvrBadgeClass,
  getTierFromOvr,
  PlayerAvatar,
  TIER_STYLES,
} from '../components/PlayerAvatar';

export interface ArcadeReadyControlProps {
  phase: ArcadeRoundPhase;
  isFinalRound: boolean;
  currentSeason: number;
  requiredClubs: Club[];
  readyClubIds: string[];
  onToggleReady: (phase: 'prep' | 'live') => void;
  onAdminForce: (phase: 'prep' | 'live') => void;
}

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
  isArcade?: boolean;
  matchDurationLabel?: string;
  isFeaturedMatch?: boolean;
  clubStaffEnabled?: boolean;
  arcadeReady?: ArcadeReadyControlProps;
  busyAction?: string | null;
  isLaunchingMatch?: boolean;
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
  isArcade = false,
  matchDurationLabel = '2 min',
  isFeaturedMatch = false,
  clubStaffEnabled = false,
  arcadeReady,
  busyAction,
  isLaunchingMatch = false,
  nowMs,
  onAdjustLineup,
  onStartMatch,
}) => {
  const homeAssistantLevel = getClubStaffLevel(homeClub.staff, 'assistantCoach', clubStaffEnabled);
  const awayAssistantLevel = getClubStaffLevel(awayClub.staff, 'assistantCoach', clubStaffEnabled);

  const homeEffective = useMemo(
    () => resolveEffectiveMatchLineup(homeClub, homePlayers, { clubStaffEnabled }),
    [homeClub, homePlayers, clubStaffEnabled]
  );
  const awayEffective = useMemo(
    () => resolveEffectiveMatchLineup(awayClub, awayPlayers, { clubStaffEnabled }),
    [awayClub, awayPlayers, clubStaffEnabled]
  );

  const homeAvgOvr = useMemo(
    () =>
      Math.round(
        homeEffective.slots.reduce((a, s) => a + (s ? s.effectiveOvr : 0), 0) / 11
      ),
    [homeEffective]
  );
  const awayAvgOvr = useMemo(
    () =>
      Math.round(
        awayEffective.slots.reduce((a, s) => a + (s ? s.effectiveOvr : 0), 0) / 11
      ),
    [awayEffective]
  );

  const isCurrentRound = match.round === currentRound;
  const timeReached = nowMs >= match.scheduledAt;
  const canStartNow = !isArcade && isCurrentRound && (isDemo || timeReached);
  const canAdminForce = !isArcade && isCurrentRound && !isDemo && isAdmin && !timeReached;
  const arcadePrepActive = Boolean(isArcade && isCurrentRound && arcadeReady?.phase === 'prep');
  const arcadeReadySet = useMemo(
    () => new Set(arcadeReady?.readyClubIds ?? []),
    [arcadeReady?.readyClubIds]
  );
  const amIReady = arcadeReadySet.has(myClubId);
  const readyCount = arcadeReady
    ? arcadeReady.requiredClubs.filter((c) => arcadeReadySet.has(c.id)).length
    : 0;
  const totalRequired = arcadeReady?.requiredClubs.length ?? 0;
  const involvesMyClub = homeClub.id === myClubId || awayClub.id === myClubId;
  const totalAvg = homeAvgOvr + awayAvgOvr || 1;
  const homeSharePct = Math.round((homeAvgOvr / totalAvg) * 100);

  // Assistant Coach Lv2+ Tactical Scouting Report against Bot IA opponents
  const botScoutingReport = useMemo(() => {
    if (!clubStaffEnabled || !involvesMyClub) return null;
    const mySideClub = homeClub.id === myClubId ? homeClub : awayClub;
    const oppClub = homeClub.id === myClubId ? awayClub : homeClub;
    const oppEffective = homeClub.id === myClubId ? awayEffective : homeEffective;
    const myAssistantLevel = getClubStaffLevel(mySideClub.staff, 'assistantCoach', true);
    if (myAssistantLevel < 2 || !oppClub.isBot) return null;

    const lineBuckets: Record<PositionLine, number[]> = { POR: [], DEF: [], MED: [], DEL: [] };
    for (const slot of oppEffective.slots) {
      if (!slot) continue;
      lineBuckets[getPositionLine(slot.slotPosition)].push(slot.effectiveOvr);
    }
    const lineLabels: Record<PositionLine, string> = {
      POR: 'Portería',
      DEF: 'Defensa',
      MED: 'Mediocampo',
      DEL: 'Ataque',
    };
    const avgs = (Object.keys(lineBuckets) as PositionLine[])
      .filter((k) => lineBuckets[k].length > 0)
      .map((k) => ({
        line: k,
        label: lineLabels[k],
        avg: Math.round(
          lineBuckets[k].reduce((a, b) => a + b, 0) / lineBuckets[k].length
        ),
      }));
    if (avgs.length === 0) return null;
    const strongest = avgs.reduce((a, b) => (b.avg > a.avg ? b : a), avgs[0]);
    const weakest = avgs.reduce((a, b) => (b.avg < a.avg ? b : a), avgs[0]);
    const tip =
      oppClub.tactics.mentality === 'offensive'
        ? 'El rival deja espacios atrás: una mentalidad equilibrada o contragolpe puede castigarlos.'
        : oppClub.tactics.mentality === 'defensive'
          ? 'Bloque bajo rival: conviene apostar por mentalidad ofensiva para romper líneas.'
          : 'Planteamiento equilibrado: explotar su línea más débil marcará la diferencia.';
    return {
      oppName: oppClub.clubName,
      formation: oppClub.tactics.formation,
      mentality: mentalityLabel(oppClub.tactics.mentality),
      strongest,
      weakest,
      tip,
    };
  }, [awayClub, awayEffective, clubStaffEnabled, homeClub, homeEffective, involvesMyClub, myClubId]);

  const renderLineupColumn = (
    club: Club,
    effective: EffectiveMatchLineup,
    avgOvr: number,
    rank: number,
    sideLabel: string,
    assistantLevel: number
  ) => {
    const slotsDef = FORMATIONS[club.tactics.formation].slots;
    const filledCount = effective.slots.filter(Boolean).length;
    const masterPlanEffect = (club.activeConsumableEffects ?? []).find(
      (e) => e.kind === 'master_plan' && e.remainingMatches > 0
    );
    return (
    <div className="bg-[#13221A] border border-[#24392E] rounded-xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 bg-[#0E1A14] border-b border-[#24392E] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <ClubCrest
            primaryColor={club.primaryColor}
            secondaryColor={club.secondaryColor}
            shortName={club.shortName}
            crest={club.crest}
            crestShape={club.crestShape}
            crestPattern={club.crestPattern}
            size={30}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-sm font-bold text-white truncate">{club.clubName}</span>
              {masterPlanEffect && (
                <ConsumableEffectMicroBadge effect={masterPlanEffect} size={18} />
              )}
            </div>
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

      {effective.isForfeit ? (
        <div className="px-3.5 py-2.5 bg-[#991B1B]/35 border-b border-[#EF4444]/50 text-[11px] text-[#FECACA] font-medium">
          ⚠️ Solo {effective.availableCount} jugadores disponibles (mínimo 7): derrota técnica automática 0–3 por incomparecencia.
        </div>
      ) : (
        <>
          {effective.autoReplacements.length > 0 && (
            <div className="px-3.5 py-2 bg-[#B45309]/25 border-b border-[#F59E0B]/40 text-[11px] text-[#FDE68A]">
              Segundo entrenador: {effective.autoReplacements.length}{' '}
              {effective.autoReplacements.length === 1 ? 'baja cubierta' : 'bajas cubiertas'} automáticamente desde el banquillo.
            </div>
          )}
          {filledCount < 11 && (
            <div className="px-3.5 py-2 bg-[#991B1B]/25 border-b border-[#EF4444]/40 text-[11px] text-[#FCA5A5]">
              Plantilla mermada: jugará con {filledCount}/11 jugadores ({11 - filledCount}{' '}
              {11 - filledCount === 1 ? 'hueco vacío' : 'huecos vacíos'} con media 0).
            </div>
          )}
        </>
      )}

        <div className="divide-y divide-[#1E3127]">
          {effective.slots.map((slot, idx) => {
            if (!slot) {
              const emptyPos = slotsDef[idx]?.position ?? 'MC';
              return (
                <div
                  key={`empty-${idx}`}
                  className="px-3.5 py-2 flex items-center justify-between gap-2.5 bg-[#991B1B]/15 text-[#FCA5A5]"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[10px] text-[#6D8578] w-4 text-right shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="text-xs font-semibold">
                      Hueco vacío ({emptyPos}) — sin suplente disponible
                    </span>
                  </div>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#991B1B]/40 text-[#FECACA]">
                    0
                  </span>
                </div>
              );
            }
            const { player: p, slotPosition, compatibility, effectiveOvr } = slot;
            const tier = getTierFromOvr(p.ovr);
            const tierTheme = TIER_STYLES[tier];
            const outOfPos = compatibility.isOutOfPosition;
            const isMinor = compatibility.severity === 'minor';
            const isSevere = compatibility.severity === 'severe' || compatibility.severity === 'critical';
            const playerEffects = getPlayerActiveConsumableEffects(
              p.id,
              club.activeConsumableEffects
            );
            const breakdown = getEffectiveOvrBreakdown(
              p,
              slotPosition,
              club.activeConsumableEffects,
              assistantLevel
            );
            const isFatigued = breakdown.fatiguePenaltyPct > 0;
            const isHeavyFatigue = p.stamina < 30;
            const alertPillClass = isSevere
              ? 'bg-[rgba(220,38,38,0.25)] border border-[#EF4444] text-[#FCA5A5]'
              : isMinor
                ? 'bg-[rgba(245,158,11,0.18)] border border-[#FBBF24]/75 text-[#FEF3C7]'
                : 'bg-[rgba(245,158,11,0.25)] border border-[#F59E0B] text-[#FDE68A]';
            const alertOvrClass = isSevere
              ? 'bg-[rgba(220,38,38,0.28)] border border-[#EF4444] text-[#FEE2E2] font-bold'
              : isMinor
                ? 'bg-[rgba(245,158,11,0.2)] border border-[#FBBF24]/80 text-[#FEF9C3] font-bold'
                : 'bg-[rgba(245,158,11,0.28)] border border-[#F59E0B] text-[#FEF3C7] font-bold';
            const fatigueOvrClass = isHeavyFatigue
              ? 'bg-[rgba(220,38,38,0.28)] border border-[#EF4444] text-[#FEE2E2] font-bold'
              : 'bg-[rgba(245,158,11,0.22)] border border-[#F59E0B] text-[#FEF3C7] font-bold';
            const avatarHaloClass = outOfPos
              ? isSevere
                ? 'rounded-md ring-2 ring-[#EF4444] shadow-[0_0_10px_rgba(239,68,68,0.55)]'
                : isMinor
                  ? 'rounded-md ring-2 ring-[#FBBF24]/75 shadow-[0_0_8px_rgba(251,191,36,0.35)]'
                  : 'rounded-md ring-2 ring-[#F59E0B] shadow-[0_0_10px_rgba(245,158,11,0.45)]'
              : '';
            return (
              <div
                key={p.id}
                className="px-3.5 py-2 flex items-center justify-between gap-2.5 hover:bg-[#192C22] transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-[10px] text-[#6D8578] w-4 text-right shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className={`shrink-0 ${avatarHaloClass}`}>
                    <PlayerAvatar
                      seed={p.avatarSeed}
                      tier={tier}
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      size={30}
                      darkFrame
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <CountryFlag code={p.nationality} size={14} />
                      <span className="text-xs font-semibold text-white truncate">{p.name}</span>
                      <PlayerStatusBadges player={p} compact />
                      {playerEffects.map((eff) => (
                        <ConsumableEffectMicroBadge key={eff.id} effect={eff} size={18} />
                      ))}
                      {outOfPos && (
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded font-mono text-[9px] font-bold leading-none shrink-0 ${alertPillClass}`}
                        >
                          {!isMinor && '⚠ '}
                          {slotPosition} -{compatibility.penaltyPct}%
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 flex-wrap text-[10px] font-mono text-[#8DA497]">
                      <span
                        title={getPositionFullName(p.position)}
                        className="text-[#C4D4CA] font-bold cursor-help"
                      >
                        {p.position}
                      </span>
                      <span>· {p.age}a</span>
                      <span>·</span>
                      <span className={tier === 'gold' ? 'text-[#FDE047]' : tier === 'diamond' ? 'text-[#7DD3FC]' : tier === 'silver' ? 'text-[#CBD5E1]' : 'text-[#FDBA74]'}>
                        {tier === 'diamond' ? 'Diamante' : tier === 'gold' ? 'Oro' : tier === 'silver' ? 'Plata' : 'Bronce'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <EnergyBar
                    stamina={p.stamina}
                    variant="table"
                    forceDark
                  />
                  <EffectiveOvrBadge
                    breakdown={breakdown}
                    playerName={`${p.name} · ${slotPosition}`}
                    forceDark
                    badgeClassName={`font-mono text-xs px-2 py-0.5 rounded shrink-0 tabular-nums ${
                      outOfPos
                        ? alertOvrClass
                        : isFatigued
                          ? fatigueOvrClass
                          : tierTheme.ovrBadge
                    }`}
                  >
                    {effectiveOvr}
                  </EffectiveOvrBadge>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

      return (
              <div className="flex-1 min-h-0 flex flex-col bg-[#0E1914]">
                {/* Single Internal Scroll Container for Previa Content (both full 11-player XIs, zero nested scroll) */}
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain match-scrollbar p-3 sm:p-5 space-y-3 sm:space-y-4">
                  {/* Matchup Context & Comparative XI OVR Bar */}
                  <div className="p-3 sm:p-4 bg-[#14231B] border border-[#24392E] rounded-xl space-y-2.5 sm:space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#A3B8AC]">
                        <Shield className="w-4 h-4 text-[#86EFAC] shrink-0" />
                        <span>
                          {isArcade ? (
                            <>Previa Oficial · Jornada {match.round} · Modo Arcade ({matchDurationLabel})</>
                          ) : (
                            <>
                              Previa Oficial · Jornada {match.round} · 6 min reales ·{' '}
                              {new Date(match.scheduledAt).toLocaleString('es-ES', {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </>
                          )}
                        </span>
                        {isFeaturedMatch && (
                          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7]/15 border border-[#F5C84B]/55 text-[#FDE047] font-mono text-[10px] font-bold">
                            <Tv className="w-3 h-3" />
                            PARTIDAZO TV
                          </span>
                        )}
                      </div>

                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B1410] border border-[#24392E] text-xs font-mono text-[#86EFAC] tabular-nums">
                        {isArcade ? (
                          <>
                            <Zap className="w-3.5 h-3.5 text-[#FDE047]" />
                            {arcadePrepActive
                              ? `Ready-Check · ${readyCount}/${totalRequired} listos`
                              : isCurrentRound
                                ? 'Modo Arcade · Ready-Check'
                                : `Jornada futura (Actual: J${currentRound})`}
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            {timeReached
                              ? 'Listo para el pitido inicial'
                              : `Pitido inicial en ${formatCountdown(match.scheduledAt, nowMs)}`}
                          </>
                        )}
                      </div>
                    </div>

                      {/* Comparative XI OVR meter */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-mono tabular-nums">
                          <span className="text-white font-bold truncate">
                            {homeClub.shortName} · XI {homeAvgOvr}
                            <span className="hidden sm:inline"> ({homeRank}º · {homeClub.standing.points} pts)</span>
                          </span>
                          <span className="text-[#8DA497] text-[10px] sm:text-[11px] font-sans shrink-0">Fuerza del Once</span>
                          <span className="text-white font-bold truncate text-right">
                            <span className="hidden sm:inline">({awayRank}º · {awayClub.standing.points} pts) </span>
                            XI {awayAvgOvr} · {awayClub.shortName}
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

                      {/* Assistant Coach Lv2+ Tactical Scouting Report (Bot IA opponents only) */}
                      {botScoutingReport && (
                        <div className="p-3.5 bg-[#12251C] border border-[#3E8E52]/55 rounded-xl space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#86EFAC]">
                              <ClipboardList className="w-4 h-4 shrink-0" />
                              <span>Informe Táctico del Rival · {botScoutingReport.oppName} (Bot IA)</span>
                            </div>
                            <span className="font-mono text-[11px] text-[#C4D4CA]">
                              {botScoutingReport.formation} · {botScoutingReport.mentality}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                            <span className="px-2 py-0.5 rounded bg-[#15803D]/25 border border-[#4ADE80]/45 text-[#DCFCE7]">
                              Línea fuerte: {botScoutingReport.strongest.label} ({botScoutingReport.strongest.avg})
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#B45309]/25 border border-[#F59E0B]/45 text-[#FDE68A]">
                              Punto débil: {botScoutingReport.weakest.label} ({botScoutingReport.weakest.avg})
                            </span>
                          </div>
                          <p className="text-xs text-[#B5C7BD] leading-snug">
                            {botScoutingReport.tip}
                          </p>
                        </div>
                      )}

                      {/* Side-by-Side Starting XIs (full 11 players each, scrolled together by the modal body) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {renderLineupColumn(homeClub, homeEffective, homeAvgOvr, homeRank, `Local · ${homeClub.isBot ? 'IA Bot' : homeClub.managerName}`, homeAssistantLevel)}
                        {renderLineupColumn(awayClub, awayEffective, awayAvgOvr, awayRank, `Visitante · ${awayClub.isBot ? 'IA Bot' : awayClub.managerName}`, awayAssistantLevel)}
                      </div>
                    </div>

                      {/* Pinned Action Footer */}
                      <div className="shrink-0 px-3 sm:px-5 py-2.5 sm:py-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3.5 bg-[#0B1410] border-t border-[#24392E] flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                        {isLaunchingMatch ? (
                          <div className="w-full py-1.5 flex items-center justify-center gap-2 text-xs font-semibold text-[#86EFAC]">
                            <span className="w-3.5 h-3.5 rounded-full border-2 border-[#56D382]/35 border-t-[#56D382] animate-spin" />
                            <span>Preparando partido...</span>
                          </div>
                        ) : (
                        <>
                        {involvesMyClub ? (
                          <button
                            type="button"
                            onClick={onAdjustLineup}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 min-h-[42px] sm:min-h-0 bg-[#1B2E24] hover:bg-[#243D30] border border-[#2F4A3C] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Users className="w-4 h-4 text-[#86EFAC] shrink-0" />
                            <span className="hidden sm:inline">Ajustar alineación</span>
                            <span className="sm:hidden">Alineación</span>
                          </button>
                        ) : (
                          <div />
                        )}

                        <div className="flex flex-1 sm:flex-none flex-wrap items-center justify-end gap-2 sm:gap-2.5">
                          {arcadePrepActive && arcadeReady ? (() => {
                            const isFinalClose = arcadeReady.isFinalRound && totalRequired > 1;
                            const allReadyForClose = isFinalClose && readyCount >= totalRequired;
                            return (
                              <>
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() => arcadeReady.onToggleReady('prep')}
                                  className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 min-h-[42px] sm:min-h-0 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                                    busyAction
                                      ? 'opacity-65 cursor-not-allowed bg-[#1F3429] text-[#9BB0A4]'
                                      : amIReady
                                        ? 'bg-[#14532D] hover:bg-[#166534] border border-[#4ADE80]/60 text-[#DCFCE7]'
                                        : 'bg-[#15803D] hover:bg-[#16A34A] text-white'
                                  }`}
                                >
                                  <Check className="w-4 h-4 shrink-0" />
                                  {amIReady
                                    ? `Listo (${readyCount}/${totalRequired})`
                                    : isFinalClose
                                      ? `Confirmar cierre (${readyCount}/${totalRequired})`
                                      : `Estoy Listo (${readyCount}/${totalRequired})`}
                                </button>
                                {isAdmin && allReadyForClose && (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyAction)}
                                    onClick={() => arcadeReady.onAdminForce('prep')}
                                    className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[42px] sm:min-h-0 text-[#14201A] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                                      busyAction
                                        ? 'bg-[#EAB308]/50 opacity-65 cursor-not-allowed'
                                        : 'bg-[#EAB308] hover:bg-[#FACC15] cursor-pointer'
                                    }`}
                                  >
                                    <FastForward className="w-3.5 h-3.5" />
                                    Cerrar T{arcadeReady.currentSeason}
                                  </button>
                                )}
                                {isAdmin && !allReadyForClose && totalRequired > 1 && (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyAction)}
                                    onClick={() => arcadeReady.onAdminForce('prep')}
                                    className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 min-h-[42px] sm:min-h-0 text-[#854D0E] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                                      busyAction
                                        ? 'bg-[#FEF3C7]/60 opacity-65 cursor-not-allowed'
                                        : 'bg-[#FEF3C7] hover:bg-[#FDE68A] cursor-pointer'
                                    }`}
                                    title="Forzar cierre de jornada y rotación de mercado sin esperar (Admin)"
                                  >
                                    <FastForward className="w-3.5 h-3.5" />
                                    Forzar
                                  </button>
                                )}
                              </>
                            );
                          })() : canStartNow ? (
                            <button
                              type="button"
                              onClick={() => onStartMatch(false)}
                              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2.5 min-h-[42px] sm:min-h-0 bg-[#15803D] hover:bg-[#16A34A] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Play className="w-4 h-4 shrink-0" />
                              <span className="hidden sm:inline">{isDemo ? 'Iniciar Partido (Modo Demo)' : 'Ver Partido en Vivo'}</span>
                              <span className="sm:hidden">{isDemo ? 'Iniciar Partido' : 'Ver en Vivo'}</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 bg-[#14231B] border border-[#24392E] text-[#9BB0A4] text-[11px] sm:text-xs font-mono rounded-lg">
                              <Clock className="w-3.5 h-3.5 text-[#86EFAC] shrink-0" />
                              {isCurrentRound
                                ? isArcade
                                  ? 'Esperando Ready-Check'
                                  : 'Esperando hora oficial'
                                : `Jornada futura (Actual: J${currentRound})`}
                            </span>
                          )}

                          {canAdminForce && (
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => onStartMatch(true)}
                              className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 min-h-[42px] sm:min-h-0 text-[#854D0E] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                                busyAction
                                  ? 'bg-[#FEF3C7]/60 opacity-65 cursor-not-allowed'
                                  : 'bg-[#FEF3C7] hover:bg-[#FDE68A] cursor-pointer'
                              }`}
                              title="Botón temporal solo para el Admin durante pruebas"
                            >
                              <FastForward className="w-4 h-4" />
                              <span className="hidden sm:inline">
                                {busyAction === 'advance_round' ? 'Adelantando...' : 'Adelantar jornada (Test)'}
                              </span>
                              <span className="sm:hidden">
                                {busyAction === 'advance_round' ? '...' : 'Adelantar'}
                              </span>
                            </button>
                          )}
                        </div>
                        </>
                        )}
                      </div>
                    </div>
                    );
};
