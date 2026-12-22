import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  FastForward,
  FileText,
  Pencil,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  TrendingUp,
  Trophy,
  Tv,
  Zap,
} from 'lucide-react';
import type { Club, LeagueState, MatchRecord, TabId } from '../types/game';
import {
  formatExactMoney,
  getClubRecurringPerRoundBreakdown,
  getTrainingRoundKey,
  isPlayerAvailableForMatch,
  MINIGAME_META,
  sortStandings,
  sortStandingsByDivision,
} from '../engine/calculations';
import { getClubDivision, getDivisionSize, isDivisionsLeague } from '../engine/calendarSlots';
import { LEAGUE_TROPHY_SPRITE_PATH } from '../config/botScalingBalance';
import type { ClassicRoundWindowInfo } from '../engine/leagueActions';
import { getMatchDurationMinutesLabel } from '../engine/matchSimulator';
import { isFeedEventSpoiler } from '../utils/spoilerShield';
import { ClubCrest } from '../components/ClubCrest';
import { MATCH_PERFORMANCE_THRESHOLDS } from '../config/careerBalance';
import { DRAFT_SPRITES } from '../config/draftBalance';
import { DraftStarBadge } from '../components/draft/DraftBadges';
import { PostDraftMarketBanner } from '../components/draft/PostDraftMarketBanner';
import type { ArcadeReadyControlProps } from './MatchPreviewView';

interface DashboardTabProps {
  league: LeagueState;
  myClub: Club;
  isDemo: boolean;
  isAdmin: boolean;
  nowMs: number;
  classicWindow?: ClassicRoundWindowInfo | null;
  spoilerFreeEnabled?: boolean;
  unseenMatches?: MatchRecord[];
  spoilerProtectedRounds?: ReadonlySet<number>;
  onToggleSpoilerFree?: () => void;
  onRevealAllSpoilers?: () => void;
  arcadeReady?: ArcadeReadyControlProps;
  busyAction?: string | null;
  onNavigate: (tab: TabId) => void;
  onOpenMatch: (match: MatchRecord, forceStart?: boolean, mode?: 'default' | 'replay') => void;
  onOpenLeagueAdmin: () => void;
  onCustomizeClub?: () => void;
  onInspectClub?: (clubId: string) => void;
  onOpenDraftRoom?: () => void;
  onTogglePostDraftReady?: () => void;
  onAdminClosePostDraftRotation?: () => void;
  onSimulateDemoSeason?: () => void;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  league,
  myClub,
  isDemo,
  isAdmin,
  nowMs,
  classicWindow,
  spoilerFreeEnabled = false,
  unseenMatches = [],
  spoilerProtectedRounds,
  onToggleSpoilerFree,
  onRevealAllSpoilers,
  arcadeReady,
  busyAction,
  onNavigate,
  onOpenMatch,
  onOpenLeagueAdmin,
  onCustomizeClub,
  onInspectClub,
  onOpenDraftRoom,
  onTogglePostDraftReady,
  onAdminClosePostDraftRotation,
  onSimulateDemoSeason,
}) => {
  const isArcade = league.gameMode === 'arcade';
  const divisionsMode = isDivisionsLeague(league);
  const myDivision = getClubDivision(myClub);
  const protectedRounds = spoilerProtectedRounds ?? new Set<number>();
  const hasUnseenSpoilers = spoilerFreeEnabled && unseenMatches.length > 0;
  const oldestUnseenMatch = unseenMatches[0] ?? null;
  const arcadeReadySet = useMemo(
    () => new Set(arcadeReady?.readyClubIds ?? []),
    [arcadeReady?.readyClubIds]
  );
  const arcadeReadyCount = arcadeReady
    ? arcadeReady.requiredClubs.filter((c) => arcadeReadySet.has(c.id)).length
    : 0;
  const arcadeTotalRequired = arcadeReady?.requiredClubs.length ?? 0;
  const amIReady = arcadeReadySet.has(myClub.id);
  const [showFullTable, setShowFullTable] = useState(false);

  const standings = useMemo(
    () =>
      divisionsMode
        ? sortStandingsByDivision(league.clubs, myDivision)
        : sortStandings(league.clubs),
    [divisionsMode, league.clubs, myDivision]
  );
  const myPosition = standings.findIndex((c) => c.id === myClub.id) + 1;
  const clubMap = useMemo(() => new Map(league.clubs.map((c) => [c.id, c])), [league.clubs]);

  const lastPlayedOffseasonMatch = useMemo(() => {
    if (league.status !== 'offseason' || league.currentSeason <= 1) return null;
    const prevSeason = league.currentSeason - 1;
    const myPrevFinished = league.matches
      .filter(
        (m) =>
          m.season === prevSeason &&
          m.status === 'finished' &&
          (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
      )
      .sort((a, b) => b.round - a.round);
    return myPrevFinished[0] ?? null;
  }, [league.currentSeason, league.matches, league.status, myClub.id]);

  const nextMatch = useMemo(() => {
    return league.matches.find(
      (m) =>
        m.season === league.currentSeason &&
        m.status !== 'finished' &&
        (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
    );
  }, [league.currentSeason, league.matches, myClub.id]);

  const homeClub = nextMatch ? clubMap.get(nextMatch.homeClubId) : undefined;
  const awayClub = nextMatch ? clubMap.get(nextMatch.awayClubId) : undefined;

  const myPlayers = useMemo(
    () => league.players.filter((p) => p.ownerClubId === myClub.id),
    [league.players, myClub.id]
  );

  const netPerRound = useMemo(
    () => getClubRecurringPerRoundBreakdown(league, myClub, myPlayers).netBase,
    [league, myClub, myPlayers]
  );
  const isNextMatchFeatured = Boolean(
    league.extraRevenueEnabled && nextMatch && league.featuredMatchId === nextMatch.id
  );
  const needsFirstSponsor = Boolean(
    league.dynamicSponsorsEnabled &&
      league.status === 'active' &&
      (myClub.dynamicSponsors?.length ?? 0) === 0
  );

  const isActiveSeason = league.status === 'active';
  const activeTrainingKey = getTrainingRoundKey(league.currentSeason, league.currentRound || 1);

  const playedDisciplinesThisRound = useMemo(() => {
    if (!isActiveSeason) return 0;
    const set = new Set(
      league.minigameScores
        .filter((s) => s.clubId === myClub.id && s.date === activeTrainingKey && s.attemptsUsed > 0)
        .map((s) => s.type)
    );
    return set.size;
  }, [activeTrainingKey, isActiveSeason, league.minigameScores, myClub.id]);

  const compactStandings = useMemo(() => {
    if (showFullTable) return standings;
    const top3 = standings.slice(0, 3);
    const inTop3 = top3.some((c) => c.id === myClub.id);
    return inTop3 ? top3 : [...top3, myClub];
  }, [myClub, showFullTable, standings]);

  const feedLabel = (cat: string) => {
    switch (cat) {
      case 'transfer':
        return 'Mercado';
      case 'training':
        return 'Entreno';
      case 'match':
        return 'Jornada';
      case 'stadium':
        return 'Estadio';
      default:
        return 'Liga';
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Persistent Draft Room Banner when Draft is active (0 per-pick mail spam) */}
      {league.draftState?.status === 'active' && (() => {
        const draft = league.draftState;
        const activeDraftClub = clubMap.get(draft.activeClubId);
        const isMyDraftTurn = draft.activeClubId === myClub.id;
        const myDraftStars = draft.clubBudgets[myClub.id] ?? 0;
        return (
          <section className="relative rounded-xl overflow-hidden bg-[#0B140F] border-2 border-[#56D382]/75 text-[#EDF5F0] shadow-lg">
            <img
              src={DRAFT_SPRITES.headerBg}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-45 pointer-events-none"
            />
            <div
              aria-hidden="true"
              style={{
                background:
                  'linear-gradient(90deg, rgba(11,20,15,0.92) 0%, rgba(11,20,15,0.78) 65%, rgba(11,20,15,0.92) 100%)',
              }}
              className="absolute inset-0 pointer-events-none"
            />
            <div className="relative z-10 p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={DRAFT_SPRITES.roomEmblem}
                  alt="Sala del Draft"
                  style={{ imageRendering: 'pixelated' }}
                  className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#111E17] border border-[#56D382] text-[11px] font-card font-bold uppercase tracking-wider text-[#56D382]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#56D382] animate-pulse" />
                      {isMyDraftTurn ? 'TU TURNO EN EL DRAFT' : 'DRAFT EN DIRECTO'}
                    </span>
                    <span className="font-mono text-xs text-[#FEF9C3] tabular-nums">
                      ⏱ {formatCountdown(draft.turnDeadline, nowMs)}
                    </span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#FEF9C3] leading-tight mt-1">
                    Sala del Draft · Temporada {draft.season}
                  </h2>
                  <p className="text-xs text-[#9AB3A3] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>
                      Turno actual:{' '}
                      <strong className="text-[#EDF5F0]">
                        {activeDraftClub?.clubName ?? '—'}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[#FEF9C3]">
                      · Tu presupuesto: {myDraftStars}
                      <DraftStarBadge size={14} />
                    </span>
                  </p>
                </div>
              </div>

              {onOpenDraftRoom && (
                <button
                  type="button"
                  onClick={onOpenDraftRoom}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#56D382] hover:bg-[#6EE798] text-[#0B140F] text-xs sm:text-sm font-bold shadow cursor-pointer transition-colors shrink-0"
                >
                  <span>Entrar a la Sala del Draft</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              )}
            </div>
          </section>
        );
      })()}

      {/* Post-Draft Market Window Banner (2 rotations default + Unified Ready-Check) */}
      {league.preseasonMarketState && onTogglePostDraftReady && onAdminClosePostDraftRotation && (
        <PostDraftMarketBanner
          league={league}
          myClub={myClub}
          isAdmin={isAdmin}
          busy={Boolean(busyAction)}
          showMarketLink
          onToggleReady={onTogglePostDraftReady}
          onAdminCloseRotation={onAdminClosePostDraftRotation}
          onGoToMarket={() => onNavigate('market')}
        />
      )}

      {/* League Lobby / Offseason Notice Banner */}
      {league.status !== 'active' && (() => {
        const latestChamp = league.status === 'offseason' ? league.champions[0] : undefined;
        return (
        <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 overflow-hidden">
          <div className="flex items-start gap-3 min-w-0">
            {latestChamp && (
              <div className="w-12 h-14 sm:w-14 sm:h-16 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center p-1 shrink-0">
                <img
                  src={LEAGUE_TROPHY_SPRITE_PATH}
                  alt="Trofeo de Liga"
                  draggable={false}
                  style={{ imageRendering: 'pixelated' }}
                  className="max-h-full max-w-full object-contain drop-shadow-[0_3px_8px_rgba(14,165,233,0.25)]"
                />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                {league.status === 'lobby'
                  ? 'Pretemporada abierta · Esperando inicio de liga'
                  : `Pretemporada · Temporada ${league.currentSeason}`}
              </h2>
              {latestChamp && (
                <p className="text-xs font-semibold text-[#B45309] dark:text-[#FDE047] mt-0.5">
                  Vigente Campeón T{latestChamp.season}: {latestChamp.clubName} ({latestChamp.points} pts)
                </p>
              )}
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                Comparte el código <strong className="font-mono text-[var(--text-primary)]">{league.inviteCode}</strong> con tus amigos.{' '}
                {divisionsMode
                  ? `Al iniciar la temporada se completarán 1ª y 2ª División con Bots IA (${getDivisionSize(league)} clubes por división · ${getDivisionSize(league) * 2} totales).`
                  : `Al iniciar la temporada se rellenarán los huecos con Bots IA hasta completar los ${league.maxTeams} clubes de la liga.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto lg:shrink-0">
            {lastPlayedOffseasonMatch && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenMatch(lastPlayedOffseasonMatch, false, 'replay')}
                  data-testid="offseason-last-match-replay-btn"
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--accent-primary)]/50 text-[var(--accent-bright)] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Diferido J{lastPlayedOffseasonMatch.round}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMatch(lastPlayedOffseasonMatch)}
                  data-testid="offseason-last-match-summary-btn"
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-strong)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Resumen J{lastPlayedOffseasonMatch.round}</span>
                </button>
              </>
            )}
            {onCustomizeClub && (
              <button
                type="button"
                onClick={onCustomizeClub}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-strong)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0" />
                <span className="truncate">Personalizar club</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenLeagueAdmin}
              className="flex-1 sm:flex-none inline-flex items-center justify-center px-3 sm:px-4 py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <span className="truncate">Gestionar Liga y Lobby</span>
            </button>
          </div>
        </section>
        );
      })()}

      {/* Free Sponsor Slot Reminder when Dynamic Sponsors are ON and club has 0 active sponsors */}
      {needsFirstSponsor && (
        <section className="bg-[#FEF3C7]/85 dark:bg-[#2B2210] border border-[#D97706]/55 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#92400E] dark:text-[#FDE68A]">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              <strong>Espacio de patrocinador libre:</strong> elige tu primera marca con mini-misión para empezar a generar ingresos fijos cada jornada.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('stadium')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white font-semibold cursor-pointer shrink-0"
          >
            Elegir patrocinador
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* Anti-Spoiler Banner when user has unseen finished matches */}
      {hasUnseenSpoilers && oldestUnseenMatch && (
        <section
          data-testid="anti-spoiler-banner"
          className="bg-[#EEF7F0] dark:bg-[#13291E] border border-[#15803D]/50 dark:border-[#56D382]/50 rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Shield className="w-5 h-5 text-[#15803D] dark:text-[#56D382] shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-[var(--text-primary)]">
                Tienes {unseenMatches.length}{' '}
                {unseenMatches.length === 1
                  ? 'partido disputado sin ver'
                  : 'partidos disputados sin ver'}
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Modo Sin Spoilers activo: tus resultados, la clasificación y el muro están protegidos hasta que los veas.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenMatch(oldestUnseenMatch, false, 'replay')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Ver en diferido (J{oldestUnseenMatch.round})
            </button>
            {onRevealAllSpoilers && (
              <button
                type="button"
                onClick={onRevealAllSpoilers}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                Revelar resultados
              </button>
            )}
          </div>
        </section>
      )}

      {/* Primary Focal Anchor: Next Match + Quick Action Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        {/* Next Match Hero Card (7 cols) */}
        <section className="lg:col-span-7 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  Próximo partido · Jornada {nextMatch?.round ?? league.currentRound}/{league.totalRounds || 18}
                </span>
                {divisionsMode && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono text-[10px] font-bold text-[var(--text-primary)]">
                    {myDivision}ª Div.
                  </span>
                )}
                {isNextMatchFeatured && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/60 text-[#92400E] dark:text-[#FDE047] font-mono text-[10px] font-bold">
                    <Tv className="w-3 h-3" />
                    PARTIDAZO TV
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {onToggleSpoilerFree && (
                  <button
                    type="button"
                    onClick={onToggleSpoilerFree}
                    data-testid="dashboard-spoiler-toggle"
                    title={
                      spoilerFreeEnabled
                        ? 'Modo Sin Spoilers activado (pulsa para desactivar)'
                        : 'Activar Modo Sin Spoilers para ocultar resultados no vistos'
                    }
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      spoilerFreeEnabled
                        ? 'bg-[#EEF7F0] dark:bg-[#183024] border-[#15803D] dark:border-[#56D382] text-[#15803D] dark:text-[#56D382]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {spoilerFreeEnabled ? (
                      <EyeOff className="w-3 h-3" />
                    ) : (
                      <Eye className="w-3 h-3" />
                    )}
                    Sin spoilers
                  </button>
                )}
                {nextMatch && (() => {
                  const isClassicLiveNow =
                    !isDemo &&
                    !isArcade &&
                    classicWindow?.window === 'live' &&
                    nextMatch.round === league.currentRound;
                  const liveMinText = classicWindow
                    ? classicWindow.liveMinute > 90
                      ? `90+${classicWindow.liveMinute - 90}'`
                      : `${classicWindow.liveMinute}'`
                    : '';
                  return (
                    <span
                      className={`inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums ${
                        nextMatch.status === 'live' || isClassicLiveNow
                          ? 'text-[#DC2626] dark:text-[#F87171]'
                          : nextMatch.status === 'finished'
                            ? 'text-[var(--text-muted)]'
                            : 'text-[#B45309] dark:text-[#FBBF24]'
                      }`}
                    >
                      {isClassicLiveNow ? (
                        <>
                          <span className="w-2 h-2 rounded-full bg-[#DC2626] dark:bg-[#F87171] animate-pulse" />
                          EN DIRECTO · {liveMinText}
                        </>
                      ) : nextMatch.status === 'live' ? (
                        <>
                          <span className="w-2 h-2 rounded-full bg-[#16A34A] dark:bg-[#56D382] animate-pulse" />
                          {isArcade ? `En juego · ${getMatchDurationMinutesLabel(league)}` : 'EN DIRECTO'}
                        </>
                      ) : nextMatch.status === 'finished' ? (
                        'Finalizado'
                      ) : isArcade ? (
                        `Ready-Check · ${arcadeReadyCount}/${arcadeTotalRequired} listos`
                      ) : nowMs < nextMatch.scheduledAt ? (
                        `Próximo · ${formatCountdown(nextMatch.scheduledAt, nowMs)}`
                      ) : (
                        isDemo ? 'Próximo · Listo' : 'EN DIRECTO'
                      )}
                    </span>
                  );
                })()}
              </div>
            </div>

            {nextMatch && homeClub && awayClub ? (
              <div className="mt-3.5 sm:mt-5 py-4 sm:py-5 px-3 sm:px-4 bg-[var(--bg-elevated)] rounded-lg border border-[var(--border-inner)] grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
                <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 min-w-0 text-center sm:text-left">
                  <ClubCrest
                    primaryColor={homeClub.primaryColor}
                    secondaryColor={homeClub.secondaryColor}
                    shortName={homeClub.shortName}
                    crest={homeClub.crest}
                    crestShape={homeClub.crestShape}
                    crestPattern={homeClub.crestPattern}
                    size={42}
                  />
                  <div className="min-w-0 w-full">
                    <div className="font-display text-base sm:text-2xl font-bold text-[var(--text-primary)] leading-tight line-clamp-2 sm:line-clamp-none sm:truncate">
                      {homeClub.clubName}
                    </div>
                    <div className="text-[11px] sm:text-xs text-[var(--text-secondary)] truncate">
                      Local · {homeClub.managerName}
                    </div>
                  </div>
                </div>

                <div className="text-center px-1 sm:px-2 shrink-0">
                  <div className="font-display text-xl sm:text-3xl font-bold text-[var(--text-primary)]">VS</div>
                  <div className="text-[10px] sm:text-[11px] font-mono text-[var(--text-muted)] whitespace-nowrap">
                    {isArcade ? `${getMatchDurationMinutesLabel(league)} · Arcade` : '6 min reales'}
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row items-center gap-1.5 sm:gap-3 min-w-0 sm:justify-end text-center sm:text-right">
                  <div className="min-w-0 w-full">
                    <div className="font-display text-base sm:text-2xl font-bold text-[var(--text-primary)] leading-tight line-clamp-2 sm:line-clamp-none sm:truncate">
                      {awayClub.clubName}
                    </div>
                    <div className="text-[11px] sm:text-xs text-[var(--text-secondary)] truncate">
                      Visitante · {awayClub.managerName}
                    </div>
                  </div>
                  <ClubCrest
                    primaryColor={awayClub.primaryColor}
                    secondaryColor={awayClub.secondaryColor}
                    shortName={awayClub.shortName}
                    crest={awayClub.crest}
                    crestShape={awayClub.crestShape}
                    crestPattern={awayClub.crestPattern}
                    size={42}
                  />
                </div>
              </div>
            ) : (
              <div className="mt-5 py-8 text-center bg-[var(--bg-elevated)] rounded-lg border border-[var(--border-inner)] text-sm text-[var(--text-secondary)]">
                No hay partidos programados todavía. Abre el panel de liga para iniciar temporada.
              </div>
            )}
            {(() => {
              const availableCount = myPlayers.filter((p) => isPlayerAvailableForMatch(p)).length;
              const unavailableStarters = myClub.tactics.starterIds
                .map((id) => myPlayers.find((p) => p.id === id))
                .filter((p): p is NonNullable<typeof p> => Boolean(p))
                .filter((p) => !isPlayerAvailableForMatch(p));
              if (availableCount < 7) {
                return (
                  <div className="mt-3 px-3 py-2 rounded-lg bg-[#FEE2E2] dark:bg-[#991B1B]/35 border border-[#EF4444]/55 flex items-start gap-2 text-xs text-[#991B1B] dark:text-[#FECACA]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      <strong>Riesgo de derrota 0–3:</strong> solo tienes {availableCount} jugadores disponibles (mínimo 7).
                    </span>
                  </div>
                );
              }
              if (unavailableStarters.length > 0 || availableCount < 11) {
                return (
                  <div className="mt-3 px-3 py-2 rounded-lg bg-[#FEF3C7] dark:bg-[#B45309]/25 border border-[#F59E0B]/50 flex items-start gap-2 text-xs text-[#92400E] dark:text-[#FDE68A]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      {unavailableStarters.length > 0
                        ? `Tienes ${unavailableStarters.length} ${unavailableStarters.length === 1 ? 'baja' : 'bajas'} en el XI titular. Ajústala en Plantilla o la cubrirá el segundo entrenador.`
                        : `Solo dispones de ${availableCount}/11 jugadores para el partido.`}
                    </span>
                  </div>
                );
              }
              return null;
            })()}
          </div>

          <div className="mt-4 sm:mt-5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate('squad')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-bright)] transition-colors cursor-pointer min-h-[36px] sm:min-h-0"
            >
              Ajustar alineación ({myClub.tactics.formation})
              <ArrowRight className="w-4 h-4" />
            </button>

            {nextMatch && (() => {
              const isClassicLiveNow =
                !isDemo &&
                !isArcade &&
                classicWindow?.window === 'live' &&
                nextMatch.round === league.currentRound;
              const isLive = nextMatch.status === 'live' || isClassicLiveNow;
              const isFinished = nextMatch.status === 'finished';
              const timeReached = nowMs >= nextMatch.scheduledAt;
              const canAdminForce =
                !isArcade &&
                !isDemo &&
                isAdmin &&
                nextMatch.status === 'scheduled' &&
                !timeReached &&
                !isClassicLiveNow;

              return (
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  {isLive ? (
                    <button
                      type="button"
                      onClick={() => onOpenMatch(nextMatch)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] sm:min-h-0 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-4 h-4" />
                      Ver Partido en Vivo
                    </button>
                  ) : isFinished ? (
                    <button
                      type="button"
                      onClick={() => onOpenMatch(nextMatch)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] sm:min-h-0 bg-[#14201A] hover:bg-[#15803D] dark:bg-[#1F3A2B] dark:hover:bg-[#3E8E52] dark:border dark:border-[#4DA864]/70 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="w-4 h-4" />
                      Ver Resumen
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenMatch(nextMatch)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] sm:min-h-0 bg-[#14201A] hover:bg-[#15803D] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-4 h-4" />
                      Ver Previa
                    </button>
                  )}

                  {canAdminForce && (
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => onOpenMatch(nextMatch, true)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#F5C84B] dark:border-[#F5C542]/55 text-[#854D0E] dark:text-[#FDE047] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${busyAction
                        ? 'bg-[#FEF3C7]/60 dark:bg-[#EAB308]/10 opacity-65 cursor-not-allowed'
                        : 'bg-[#FEF3C7] hover:bg-[#FDE68A] dark:bg-[#EAB308]/20 dark:hover:bg-[#EAB308]/30 cursor-pointer'
                        }`}
                      title="Botón temporal solo para el Admin durante pruebas"
                    >
                      <FastForward className="w-3.5 h-3.5" />
                      {busyAction === 'advance_round' ? 'Adelantando...' : 'Adelantar jornada (Test)'}
                    </button>
                  )}

                  {isDemo && league.status === 'active' && onSimulateDemoSeason && (
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={onSimulateDemoSeason}
                      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[42px] sm:min-h-0 border border-[#F5C84B] dark:border-[#F5C542]/55 text-[#854D0E] dark:text-[#FDE047] text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${busyAction
                        ? 'bg-[#FEF3C7]/60 dark:bg-[#EAB308]/10 opacity-65 cursor-not-allowed'
                        : 'bg-[#FEF3C7] hover:bg-[#FDE68A] dark:bg-[#EAB308]/20 dark:hover:bg-[#EAB308]/30 cursor-pointer'
                        }`}
                      title="Simula todas las jornadas restantes en Modo Demo para llegar directamente al cierre de temporada y al Draft"
                    >
                      <FastForward className="w-3.5 h-3.5 shrink-0" />
                      <span>Simular Temporada (Demo)</span>
                    </button>
                  )}
                </div>
              );
            })()}
          </div>
        </section>

        {/* Right Card (5 cols): Arcade Control Panel OR Daily Training */}
        {isArcade ? (
          <section className="lg:col-span-5 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-bold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Zap className="w-5 h-5 text-[#CA8A04] dark:text-[#FDE047]" />
                  Modo Arcade · Ready-Check
                </h2>
                {arcadeReady && arcadeReady.phase !== 'idle' && (
                  <span className="font-mono text-sm font-bold text-[var(--accent-bright)] tabular-nums">
                    {arcadeReadyCount}/{arcadeTotalRequired} listos
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                {arcadeReady?.phase === 'prep'
                  ? arcadeReady.isFinalRound && arcadeTotalRequired > 1
                    ? arcadeReadyCount >= arcadeTotalRequired
                      ? isAdmin
                        ? `¡Todos listos! Pulsa Cerrar Temporada ${league.currentSeason} para jugar la última jornada, repartir premios y abrir pretemporada.`
                        : `¡Todos listos! Esperando a que el administrador cierre la Temporada ${league.currentSeason}.`
                      : `Última jornada (${getMatchDurationMinutesLabel(league)}). Cuando todos confirmen Listo, el administrador cerrará la Temporada ${league.currentSeason}.`
                    : `Prepara tu alineación, consumibles y pujas. Con 1 solo Listo de los ${arcadeTotalRequired} mánagers se juega la Jornada ${league.currentRound}, se liquidan puntos y stats, y rota el mercado para la siguiente.`
                  : 'Inicia la temporada desde el panel de Liga para activar el Ready-Check entre amigos.'}
              </p>

              {arcadeReady && arcadeReady.requiredClubs.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {arcadeReady.requiredClubs.map((club) => {
                    const ready = arcadeReadySet.has(club.id);
                    return (
                      <div
                        key={club.id}
                        className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${ready
                          ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]/60 text-[var(--text-primary)] font-semibold'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-secondary)]'
                          }`}
                      >
                        <ClubCrest
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          shortName={club.shortName}
                          crest={club.crest}
                          crestShape={club.crestShape}
                          crestPattern={club.crestPattern}
                          size={18}
                        />
                        <span className="truncate max-w-[110px]">{club.managerName}</span>
                        <span className="font-mono text-[11px]">{ready ? '✅' : '⏳'}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {arcadeReady && arcadeReady.phase === 'prep' && (() => {
                const isFinalClose = arcadeReady.isFinalRound && arcadeTotalRequired > 1;
                const allReadyForClose =
                  isFinalClose && arcadeReadyCount >= arcadeTotalRequired;
                return (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => arcadeReady.onToggleReady('prep')}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${busyAction
                        ? 'opacity-65 cursor-not-allowed bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                        : amIReady
                          ? 'bg-[#14532D] hover:bg-[#166534] border border-[#4ADE80]/60 text-[#DCFCE7] cursor-pointer'
                          : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                        }`}
                    >
                      <Check className="w-4 h-4" />
                      {amIReady
                        ? 'Listo · Cancelar'
                        : isFinalClose
                          ? `Confirmar última jornada T${league.currentSeason}`
                          : `Estoy Listo · Jugar J${league.currentRound}`}
                    </button>
                    {isAdmin && allReadyForClose && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => arcadeReady.onAdminForce('prep')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-[#CA8A04] hover:bg-[#A16207] dark:bg-[#EAB308] dark:hover:bg-[#FACC15] text-white dark:text-[#14201A] cursor-pointer"
                      >
                        <Trophy className="w-4 h-4" />
                        Cerrar Temporada {league.currentSeason}
                      </button>
                    )}
                    {isAdmin && !allReadyForClose && arcadeTotalRequired > 1 && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => arcadeReady.onAdminForce('prep')}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold border border-[#F5C84B] dark:border-[#F5C542]/55 bg-[#FEF3C7] hover:bg-[#FDE68A] dark:bg-[#EAB308]/20 dark:hover:bg-[#EAB308]/30 text-[#854D0E] dark:text-[#FDE047] cursor-pointer"
                        title="Forzar avance de jornada sin esperar al resto (Admin)"
                      >
                        <FastForward className="w-3.5 h-3.5" />
                        Forzar
                      </button>
                    )}
                  </div>
                );
              })()}

              <div className="mt-4 p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] flex items-start gap-2 text-xs text-[var(--text-secondary)]">
                <TrendingUp className="w-4 h-4 text-[var(--accent-bright)] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[var(--text-primary)]">Progresión por partido:</strong> los minijuegos están desactivados; tus titulares suben (+1/+2) si brillan (≥{MATCH_PERFORMANCE_THRESHOLDS.plusOne.toFixed(1)}) o bajan (-1/-2) si rinden mal (≤{MATCH_PERFORMANCE_THRESHOLDS.minusOne.toFixed(1)}).
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-inner)] flex items-center justify-between gap-3">
              <div className="text-xs text-[var(--text-secondary)]">
                Balance base / jornada:{' '}
                <strong
                  className={`font-mono tabular-nums ${netPerRound >= 0 ? 'text-[var(--accent-bright)]' : 'text-[var(--danger-text)]'
                    }`}
                >
                  {netPerRound >= 0 ? '+' : ''}
                  {formatExactMoney(netPerRound)}
                </strong>
                {' '}sin taquilla
              </div>
              <button
                type="button"
                onClick={() => onNavigate('market')}
                className="text-sm font-semibold text-[var(--accent-bright)] hover:underline whitespace-nowrap cursor-pointer"
              >
                Ir al Mercado
              </button>
            </div>
          </section>
        ) : (
          <section className="lg:col-span-5 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  {isActiveSeason
                    ? `Entrenamiento · Jornada ${league.currentRound || 1}`
                    : 'Entrenamiento · Pretemporada'}
                </h2>
                <span className="font-mono text-sm font-bold text-[var(--accent-bright)] tabular-nums">
                  {isActiveSeason ? `${playedDisciplinesThisRound}/5 jugados` : 'Modo práctica'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {isActiveSeason
                  ? 'La mitad superior del ranking (jugando al menos 1 intento) gana +1 en esa demarcación · Sin restas · Ponderado por edad.'
                  : 'Modo práctica: prueba los 5 minijuegos antes de que arranque la temporada.'}
              </p>

              <div className="mt-4 grid grid-cols-3 sm:grid-cols-5 gap-2">
                {(Object.keys(MINIGAME_META) as (keyof typeof MINIGAME_META)[]).map((key) => {
                  const entry = isActiveSeason
                    ? league.minigameScores.find(
                        (s) => s.clubId === myClub.id && s.date === activeTrainingKey && s.type === key
                      )
                    : undefined;
                  const done = (entry?.attemptsUsed ?? 0) > 0;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onNavigate('training')}
                      className={`p-2.5 rounded-lg border text-center transition-colors cursor-pointer ${done
                        ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]/45 text-[var(--accent-bright)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--bg-hover)]'
                        }`}
                    >
                      <div className="text-[11px] font-semibold truncate">{MINIGAME_META[key].name}</div>
                      <div className="font-mono text-xs font-bold mt-1 tabular-nums text-[var(--text-primary)]">
                        {isActiveSeason ? `${entry?.attemptsUsed ?? 0}/3` : 'Libre'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-inner)] flex items-center justify-between gap-3">
              <div className="text-xs text-[var(--text-secondary)]">
                Balance base / jornada:{' '}
                <strong
                  className={`font-mono tabular-nums ${netPerRound >= 0 ? 'text-[var(--accent-bright)]' : 'text-[var(--danger-text)]'
                    }`}
                >
                  {netPerRound >= 0 ? '+' : ''}
                  {formatExactMoney(netPerRound)}
                </strong>
                {' '}sin taquilla
              </div>
              <button
                type="button"
                onClick={() => onNavigate('training')}
                className="text-sm font-semibold text-[var(--accent-bright)] hover:underline whitespace-nowrap cursor-pointer"
              >
                Ir a Entrenar
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Bottom Split: League Standings + Social Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Standings (6 cols) */}
        <section className="lg:col-span-6 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
          <div className="px-3.5 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-inner)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Clasificación{divisionsMode ? ` · ${myDivision}ª Div.` : ''}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                Tu posición: {protectedRounds.size > 0 ? '?' : `${myPosition}º`} de {standings.length} · Temporada {league.currentSeason}
              </p>
            </div>
            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowFullTable((v) => !v)}
                className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
              >
                {showFullTable ? 'Resumen' : `Expandir (${standings.length})`}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('league')}
                className="text-xs font-semibold text-[var(--accent-bright)] hover:underline cursor-pointer whitespace-nowrap"
              >
                Ir a Liga →
              </button>
            </div>
          </div>

          <div className="relative overflow-hidden">
            {protectedRounds.size > 0 && oldestUnseenMatch && (
              <div
                data-testid="dashboard-standings-spoiler-veil"
                className="absolute inset-0 z-10 backdrop-blur-md bg-[var(--bg-card)]/80 flex flex-col items-center justify-center p-4 text-center gap-2.5"
              >
                <Shield className="w-6 h-6 text-[#15803D] dark:text-[#56D382]" />
                <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  Clasificación oculta · Modo Sin Spoilers
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenMatch(oldestUnseenMatch, false, 'replay')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Ver en diferido (J{oldestUnseenMatch.round})
                  </button>
                  {onRevealAllSpoilers && (
                    <button
                      type="button"
                      onClick={onRevealAllSpoilers}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Revelar igual
                    </button>
                  )}
                </div>
              </div>
            )}
            <table className="w-full table-fixed text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-inner)] text-[11px] font-semibold text-[var(--text-muted)] bg-[var(--bg-elevated)]">
                  <th className="py-2.5 pl-3 pr-1 sm:px-4 w-7 sm:w-10">#</th>
                  <th className="py-2.5 px-1.5 sm:px-2">Club</th>
                  <th className="py-2.5 px-1 sm:px-2 w-8 sm:w-11 text-right">PJ</th>
                  <th className="py-2.5 px-1 sm:px-2 w-9 sm:w-12 text-right">DG</th>
                  <th className="py-2.5 pl-1 pr-3 sm:px-4 w-11 sm:w-14 text-right">PTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-inner)]">
                {compactStandings.map((club) => {
                  const rank = standings.findIndex((c) => c.id === club.id) + 1;
                  const gd = club.standing.goalsFor - club.standing.goalsAgainst;
                  const isMine = club.id === myClub.id;
                  return (
                    <tr
                      key={club.id}
                      className={
                        isMine
                          ? 'bg-[var(--bg-highlight)] font-semibold'
                          : 'hover:bg-[var(--bg-hover)]/60 transition-colors'
                      }
                    >
                      <td className="py-2.5 pl-3 pr-1 sm:px-4 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                        {rank}
                      </td>
                      <td className="py-2.5 px-1.5 sm:px-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspectClub?.(club.id)}
                          title={isMine ? 'Ir a tu plantilla' : 'Ver plantilla en Clubes Rivales'}
                          className="flex items-center gap-2 sm:gap-2.5 w-full min-w-0 text-left group cursor-pointer"
                        >
                          <ClubCrest
                            primaryColor={club.primaryColor}
                            secondaryColor={club.secondaryColor}
                            shortName={club.shortName}
                            crest={club.crest}
                            crestShape={club.crestShape}
                            crestPattern={club.crestPattern}
                            size={22}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[var(--text-primary)] group-hover:text-[var(--accent-bright)] group-hover:underline underline-offset-2 transition-colors truncate">
                              {club.clubName}
                            </div>
                            <div className="text-[10px] sm:text-[11px] font-normal text-[var(--text-muted)] truncate">
                              {club.isBot ? 'Bot IA' : club.managerName}
                            </div>
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 px-1 sm:px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                        {club.standing.played}
                      </td>
                      <td className="py-2.5 px-1 sm:px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                        {gd > 0 ? `+${gd}` : gd}
                      </td>
                      <td className="py-2.5 pl-1 pr-3 sm:px-4 text-right font-mono font-bold tabular-nums text-[var(--text-primary)]">
                        {club.standing.points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {league.champions.length > 0 && (
            <div className="px-5 py-3 bg-[var(--bg-elevated)] border-t border-[var(--border-inner)] flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <Trophy className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FDE047] shrink-0" />
              <span>
                Último campeón (T{league.champions[0].season}):{' '}
                <strong className="text-[var(--text-primary)]">{league.champions[0].clubName}</strong> (
                {league.champions[0].points} pts)
              </span>
            </div>
          )}
        </section>

        {/* League Social Feed (6 cols) */}
        <section className="lg:col-span-6 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
          <div className="px-3.5 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-inner)] flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">Muro de la Liga</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Fichajes, entrenamientos por jornada y resultados
              </p>
            </div>
            <span className="text-xs font-mono text-[var(--text-muted)]">{league.inviteCode}</span>
          </div>

          <ul className="divide-y divide-[var(--border-inner)] max-h-[360px] overflow-y-auto app-scrollbar">
            {league.feed.length === 0 ? (
              <li className="p-6 text-sm text-[var(--text-muted)] text-center">
                Aún no hay actividad registrada en la liga.
              </li>
            ) : (
              league.feed.slice(0, 14).map((ev) => {
                const hideFeed =
                  protectedRounds.size > 0 &&
                  isFeedEventSpoiler(ev, protectedRounds, myClub.clubName);
                return (
                  <li key={ev.id} className="px-3.5 sm:px-5 py-3 sm:py-3.5 hover:bg-[var(--bg-hover)]/50 transition-colors">
                    <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span className="font-semibold text-[var(--accent-bright)]">{feedLabel(ev.category)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(ev.createdAt).toLocaleTimeString('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    {hideFeed ? (
                      <div className="relative mt-1">
                        <p className="text-sm text-[var(--text-primary)] leading-snug blur-sm select-none pointer-events-none">
                          {ev.message}
                        </p>
                        <div className="absolute inset-0 flex items-center">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-elevated)]/95 border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                            <EyeOff className="w-3 h-3 text-[#15803D] dark:text-[#56D382]" />
                            Oculto · Modo Sin Spoilers
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1 text-sm text-[var(--text-primary)] leading-snug">{ev.message}</p>
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </section>
      </div>
    </div>
  );
};
