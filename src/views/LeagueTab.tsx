import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FastForward,
  Flame,
  History,
  ListOrdered,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  Tv,
} from 'lucide-react';
import type { Club, ClubDivision, LeagueState, MatchRecord, SeasonArchive } from '../types/game';
import {
  calculateTopScorers,
  getPositionFullName,
  getTierLabel,
  sortStandings,
  sortStandingsByDivision,
} from '../engine/calculations';
import {
  getClubDivision,
  getDivisionPromoRelegCount,
  getDivisionSize,
  getMatchDivision,
  isDivisionsLeague,
} from '../engine/calendarSlots';
import { DIVISIONS_CONFIG, LEAGUE_TROPHY_SPRITE_PATH } from '../config/botScalingBalance';
import type { ClassicRoundWindowInfo } from '../engine/leagueActions';
import {
  getMatchDurationMinutesLabel,
  getMatchVisualMode,
} from '../engine/matchSimulator';
import {
  getCachedSeasonArchive,
  getSeasonArchive,
} from '../services/seasonArchiveStore';
import {
  ArchivedCalendarView,
  ArchivedStandingsView,
  ArchivedTopScorersView,
  ArchiveLoadingCard,
  ArchiveStatusBanner,
  LegacyArchiveFallbackCard,
} from './LeagueArchiveViews';
import { ClubCrest } from '../components/ClubCrest';
import { CountryFlag } from '../components/CountryFlag';
import { CustomSelect } from '../components/CustomSelect';
import {
  getOvrBadgeClass,
  getTierFromOvr,
  PlayerAvatar,
  TIER_STYLES,
} from '../components/PlayerAvatar';

interface LeagueTabProps {
  league: LeagueState;
  myClub: Club;
  isDemo: boolean;
  isAdmin: boolean;
  busyAction?: string | null;
  nowMs: number;
  classicWindow?: ClassicRoundWindowInfo | null;
  spoilerFreeEnabled?: boolean;
  unseenMatches?: MatchRecord[];
  spoilerProtectedRounds?: ReadonlySet<number>;
  onToggleSpoilerFree?: () => void;
  onRevealMatch?: (matchId: string) => void;
  onRevealAllSpoilers?: () => void;
  onOpenMatch: (match: MatchRecord, forceStart?: boolean, mode?: 'default' | 'replay') => void;
  onInspectClub?: (clubId: string) => void;
  /** Optional initial season selection (primarily for SSR tests / deep links). */
  initialSelectedSeason?: number | 'current';
  /** Optional preloaded archive override (for deterministic SSR testing without async fetch). */
  preloadedArchive?: SeasonArchive | null;
}

type LeagueSubTab = 'standings' | 'calendar' | 'scorers' | 'honours';

function formatMatchDate(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const LeagueTab: React.FC<LeagueTabProps> = ({
  league,
  myClub,
  isDemo,
  isAdmin,
  busyAction,
  nowMs,
  classicWindow,
  spoilerFreeEnabled = false,
  unseenMatches = [],
  spoilerProtectedRounds,
  onToggleSpoilerFree,
  onRevealMatch,
  onRevealAllSpoilers,
  onOpenMatch,
  onInspectClub,
  initialSelectedSeason = 'current',
  preloadedArchive,
}) => {
  const isArcade = league.gameMode === 'arcade';
  const divisionsMode = isDivisionsLeague(league);
  const isOffseasonRecap =
    league.status === 'offseason' &&
    league.currentSeason > 1 &&
    !league.matches.some((m) => m.season === league.currentSeason) &&
    league.matches.some((m) => m.season === league.currentSeason - 1);
  const displaySeason = isOffseasonRecap ? league.currentSeason - 1 : league.currentSeason;

  // Historical seasons selector state (lazy-loaded on explicit user selection)
  const completedPastSeasons = useMemo(() => {
    const maxChampSeason = league.champions.reduce((mx, c) => Math.max(mx, c.season), 0);
    const maxCompleted = Math.max(league.currentSeason - 1, maxChampSeason);
    if (maxCompleted < 1) return [];
    const list: number[] = [];
    for (let s = maxCompleted; s >= 1; s--) {
      list.push(s);
    }
    return list;
  }, [league.champions, league.currentSeason]);

  const [selectedSeason, setSelectedSeason] = useState<number | 'current'>(initialSelectedSeason);
  const [loadedArchiveEntry, setLoadedArchiveEntry] = useState<{
    key: string;
    archive: SeasonArchive | null;
  } | null>(null);

  // Automatically reset season selector when switching active leagues
  useEffect(() => {
    setSelectedSeason('current');
    setLoadedArchiveEntry(null);
  }, [league.id]);

  const isViewingArchive = typeof selectedSeason === 'number';
  const requestedArchiveKey = isViewingArchive ? `${league.id}:${selectedSeason}` : null;
  const syncCachedArchive =
    isViewingArchive && preloadedArchive === undefined
      ? getCachedSeasonArchive(league.id, selectedSeason)
      : undefined;

  useEffect(() => {
    if (!isViewingArchive || preloadedArchive !== undefined) return;
    const key = `${league.id}:${selectedSeason}`;
    const cached = getCachedSeasonArchive(league.id, selectedSeason);
    if (cached !== undefined) {
      setLoadedArchiveEntry({ key, archive: cached });
      return;
    }
    let cancelled = false;
    void getSeasonArchive(league.id, selectedSeason, isDemo).then((res) => {
      if (cancelled) return;
      setLoadedArchiveEntry({ key, archive: res });
    });
    return () => {
      cancelled = true;
    };
  }, [isDemo, isViewingArchive, league.id, preloadedArchive, selectedSeason]);

  const archiveResolved =
    !isViewingArchive ||
    preloadedArchive !== undefined ||
    syncCachedArchive !== undefined ||
    loadedArchiveEntry?.key === requestedArchiveKey;
  const archiveLoading = isViewingArchive && !archiveResolved;
  const activeArchive: SeasonArchive | null = !isViewingArchive
    ? null
    : preloadedArchive !== undefined
      ? preloadedArchive
      : syncCachedArchive !== undefined
        ? syncCachedArchive
        : loadedArchiveEntry?.key === requestedArchiveKey
          ? loadedArchiveEntry.archive
          : null;

  const seasonMatches = useMemo(
    () => league.matches.filter((m) => m.season === displaySeason),
    [displaySeason, league.matches]
  );

  // During offseason recap in Divisions Mode, reconstruct each club's played division in `displaySeason`
  // from `seasonMatches` so final T1 standings & promotion/relegation zones stay 100% faithful!
  const playedDivByClubId = useMemo(() => {
    const map = new Map<string, ClubDivision>();
    if (!divisionsMode || !isOffseasonRecap) return map;
    for (const m of seasonMatches) {
      const div = getMatchDivision(m);
      map.set(m.homeClubId, div);
      map.set(m.awayClubId, div);
    }
    return map;
  }, [divisionsMode, isOffseasonRecap, seasonMatches]);

  const myDivision: ClubDivision =
    (isOffseasonRecap ? playedDivByClubId.get(myClub.id) : undefined) ?? getClubDivision(myClub);
  const [selectedDivision, setSelectedDivision] = useState<ClubDivision>(myDivision);
  const effectiveDivisionsMode = isViewingArchive
    ? Boolean(activeArchive && activeArchive.leagueStructure === 'divisions')
    : divisionsMode;
  const activeDivision: ClubDivision = effectiveDivisionsMode ? selectedDivision : 1;
  const effectivePromoRelegCount = isViewingArchive && activeArchive
    ? getDivisionPromoRelegCount(activeArchive.divisionSize ?? 10)
    : getDivisionPromoRelegCount(getDivisionSize(league));
  const myEffectiveDivision: ClubDivision | null = isViewingArchive
    ? activeArchive?.clubs.find((c) => c.id === myClub.id)?.division ?? null
    : myDivision;
  const promoRelegCount = effectivePromoRelegCount;
  const protectedRounds = spoilerProtectedRounds ?? new Set<number>();
  const unseenMatchIdSet = useMemo(
    () => new Set(unseenMatches.map((m) => m.id)),
    [unseenMatches]
  );
  const oldestUnseenMatch = unseenMatches[0] ?? null;
  const hasUnseenSpoilers = spoilerFreeEnabled && unseenMatches.length > 0;
  const [subTab, setSubTab] = useState<LeagueSubTab>('standings');
  const maxRound = Math.max(
    1,
    league.totalRounds || 0,
    seasonMatches.reduce((mx, m) => Math.max(mx, m.round), 0) || 18
  );
  const [selectedRound, setSelectedRound] = useState<number>(() =>
    isOffseasonRecap ? maxRound : Math.min(maxRound, Math.max(1, league.currentRound || 1))
  );
  const [onlyMyMatches, setOnlyMyMatches] = useState(false);

  const standings = useMemo(() => {
    if (!divisionsMode) return sortStandings(league.clubs);
    if (isOffseasonRecap && playedDivByClubId.size > 0) {
      const clubsInPlayedDiv = league.clubs.filter(
        (c) =>
          c.status === 'approved' &&
          (playedDivByClubId.get(c.id) ?? getClubDivision(c)) === activeDivision
      );
      return sortStandings(clubsInPlayedDiv);
    }
    return sortStandingsByDivision(league.clubs, activeDivision);
  }, [activeDivision, divisionsMode, isOffseasonRecap, league.clubs, playedDivByClubId]);
  const firstDivisionStandings = useMemo(() => {
    if (!divisionsMode) return sortStandings(league.clubs);
    if (isOffseasonRecap && playedDivByClubId.size > 0) {
      return sortStandings(
        league.clubs.filter(
          (c) =>
            c.status === 'approved' &&
            (playedDivByClubId.get(c.id) ?? getClubDivision(c)) === 1
        )
      );
    }
    return sortStandingsByDivision(league.clubs, 1);
  }, [divisionsMode, isOffseasonRecap, league.clubs, playedDivByClubId]);
  const clubMap = useMemo(() => new Map(league.clubs.map((c) => [c.id, c])), [league.clubs]);

  const divisionSeasonMatches = useMemo(
    () =>
      divisionsMode
        ? seasonMatches.filter((m) => getMatchDivision(m) === activeDivision)
        : seasonMatches,
    [activeDivision, divisionsMode, seasonMatches]
  );

  const displayedMatches = useMemo(() => {
    if (onlyMyMatches) {
      return seasonMatches
        .filter((m) => m.homeClubId === myClub.id || m.awayClubId === myClub.id)
        .sort((a, b) => a.round - b.round);
    }
    return divisionSeasonMatches
      .filter((m) => m.round === selectedRound)
      .sort((a, b) => {
        const aMine = a.homeClubId === myClub.id || a.awayClubId === myClub.id ? 0 : 1;
        const bMine = b.homeClubId === myClub.id || b.awayClubId === myClub.id ? 0 : 1;
        return aMine - bMine || a.scheduledAt - b.scheduledAt;
      });
  }, [divisionSeasonMatches, myClub.id, onlyMyMatches, seasonMatches, selectedRound]);

  const topScorers = useMemo(
    () =>
      calculateTopScorers(
        league.matches,
        league.clubs,
        league.players,
        displaySeason,
        divisionsMode ? activeDivision : undefined
      ),
    [activeDivision, displaySeason, divisionsMode, league.clubs, league.matches, league.players]
  );

  const titleCounts = useMemo(() => {
    const map = new Map<
      string,
      {
        clubName: string;
        shortName: string;
        primaryColor: string;
        secondaryColor: string;
        crest?: Club['crest'];
        crestShape?: Club['crestShape'];
        crestPattern?: Club['crestPattern'];
        managerName: string;
        titles: number;
        seasons: number[];
      }
    >();
    for (const ch of league.champions) {
      const key = ch.clubId || ch.clubName;
      const existing = map.get(key);
      if (existing) {
        existing.titles += 1;
        existing.seasons.push(ch.season);
      } else {
        const liveClub = ch.clubId ? clubMap.get(ch.clubId) : undefined;
        map.set(key, {
          clubName: ch.clubName,
          shortName: ch.shortName ?? liveClub?.shortName ?? ch.clubName.slice(0, 3).toUpperCase(),
          primaryColor: ch.primaryColor ?? liveClub?.primaryColor ?? '#15803D',
          secondaryColor: ch.secondaryColor ?? liveClub?.secondaryColor ?? '#FDE047',
          crest: liveClub?.crest,
          crestShape: liveClub?.crestShape,
          crestPattern: liveClub?.crestPattern,
          managerName: ch.managerName,
          titles: 1,
          seasons: [ch.season],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.titles - a.titles || a.clubName.localeCompare(b.clubName));
  }, [clubMap, league.champions]);

  const finishedCount = divisionSeasonMatches.filter((m) => m.status === 'finished').length;
  const archiveStatsSummary = useMemo(() => {
    if (!isViewingArchive || !activeArchive) return null;
    const isArchDiv = activeArchive.leagueStructure === 'divisions';
    const clubCount = activeArchive.standings.filter((r) =>
      isArchDiv ? r.division === activeDivision : true
    ).length;
    const matchCount = activeArchive.rounds.reduce(
      (sum, r) =>
        sum +
        r.matches.filter((m) => (!isArchDiv ? true : m.division === activeDivision)).length,
      0
    );
    return { clubCount, matchCount };
  }, [activeArchive, activeDivision, isViewingArchive]);

  const showSeasonSelector = completedPastSeasons.length > 0 && subTab !== 'honours';
  const seasonSelectorOptions = useMemo(() => {
    const opts: {
      value: string;
      label: string;
      statusPill?: { label: string; tone: 'green' | 'amber' | 'neutral' };
    }[] = [
      {
        value: 'current',
        label: `Temporada ${league.currentSeason} (Actual)`,
        statusPill: { label: isOffseasonRecap ? 'Pretemp.' : 'Actual', tone: 'green' },
      },
    ];
    for (const s of completedPastSeasons) {
      opts.push({
        value: String(s),
        label: `Temporada ${s}`,
        statusPill: { label: 'Archivo', tone: 'neutral' },
      });
    }
    return opts;
  }, [completedPastSeasons, isOffseasonRecap, league.currentSeason]);

  const legacyChampionForSelected = isViewingArchive
    ? league.champions.find((c) => c.season === selectedSeason)
    : undefined;
  const legacyDiv2ChampionForSelected = isViewingArchive
    ? (league.secondDivisionChampions ?? []).find((c) => c.season === selectedSeason)
    : undefined;

  const subTabs: { id: LeagueSubTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'standings', label: 'Clasificación', shortLabel: 'Tabla', icon: ListOrdered },
    { id: 'calendar', label: 'Calendario', shortLabel: 'Jornadas', icon: Calendar },
    { id: 'scorers', label: 'Goleadores', shortLabel: 'Pichichi', icon: Flame },
    { id: 'honours', label: 'Palmarés', shortLabel: 'Títulos', icon: Trophy },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header & Responsive Sub-Navigation */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-3.5 sm:p-5 space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-tight">
              {league.name}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              {isViewingArchive
                ? `Archivo Histórico · Temporada ${selectedSeason} (${activeArchive?.leagueStructure === 'divisions' ? 'Modo Divisiones' : 'Liga'})`
                : isOffseasonRecap
                  ? `Resumen Final Temporada ${displaySeason} (Pretemporada T${league.currentSeason} abierta)`
                  : `Temporada ${league.currentSeason} · Jornada ${league.currentRound || 0}/${league.totalRounds || 0}`}{' '}
              {!isViewingArchive && (
                <>
                  ·{' '}
                  {isArcade
                    ? `Modo Arcade (Ready-Check · ${getMatchDurationMinutesLabel(league)} · ${getMatchVisualMode(league) === '25d' ? '2.5D' : '2D'})`
                    : `${league.matchesPerDay} partido(s)/día (${league.matchHours?.join(' y ') || '20:00'}) · ${getMatchVisualMode(league) === '25d' ? '2.5D' : '2D'}`}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto justify-between sm:justify-end">
            {showSeasonSelector && (
              <div
                data-testid="season-archive-selector"
                className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial"
              >
                <History className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 hidden sm:block" />
                <CustomSelect
                  ariaLabel="Seleccionar temporada"
                  compact
                  className="w-full sm:w-[218px]"
                  value={selectedSeason === 'current' ? 'current' : String(selectedSeason)}
                  onChange={(val) => {
                    if (val === 'current') {
                      setSelectedSeason('current');
                    } else {
                      const num = Number(val);
                      if (Number.isInteger(num) && num >= 1) {
                        setSelectedSeason(num);
                      }
                    }
                  }}
                  options={seasonSelectorOptions}
                />
              </div>
            )}
            <div className="flex items-center gap-2 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border-inner)] rounded-lg px-3 py-1.5 text-[var(--text-secondary)] shrink-0">
              <span>{archiveStatsSummary ? archiveStatsSummary.clubCount : standings.length} clubes</span>
              <span className="text-[var(--text-muted)]">·</span>
              <span>
                {archiveStatsSummary
                  ? `${archiveStatsSummary.matchCount} jugados`
                  : `${finishedCount}/${divisionSeasonMatches.length} jugados`}
              </span>
            </div>
          </div>
        </div>

        {/* 4-column grid on mobile so it NEVER overflows */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[var(--bg-pill)] rounded-lg border border-[var(--border-inner)]">
          {subTabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${active
                    ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.label}</span>
                <span className="sm:hidden">{t.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* 1ª División | 2ª División Switcher (Divisions Mode across Standings, Calendar & Scorers) */}
        {effectiveDivisionsMode && subTab !== 'honours' && (
          <div
            data-testid="division-switcher"
            className="flex items-center justify-between flex-wrap gap-2 pt-0.5"
          >
            <div className="inline-flex p-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] gap-1">
              {([1, 2] as ClubDivision[]).map((div) => {
                const active = activeDivision === div;
                const isMineDiv = myEffectiveDivision === div;
                return (
                  <button
                    key={div}
                    type="button"
                    data-testid={`division-tab-${div}`}
                    onClick={() => setSelectedDivision(div)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{div === 1 ? '1ª División' : '2ª División'}</span>
                    {isMineDiv && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-semibold leading-none ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--accent-bright)]'
                        }`}
                      >
                        Tu div.
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              {activeDivision === 1
                ? `${promoRelegCount} descensos directos a 2ª`
                : `${promoRelegCount} ascensos directos a 1ª`}
            </span>
          </div>
        )}
      </section>

      {/* Historical Archive Mode Status Strip (shown when inspecting a past season outside Palmarés) */}
      {isViewingArchive && subTab !== 'honours' && (
        <ArchiveStatusBanner
          season={selectedSeason}
          currentSeason={league.currentSeason}
          onReturnToCurrent={() => setSelectedSeason('current')}
        />
      )}

      {/* Anti-Spoiler Banner (never applied to archived historical seasons) */}
      {!isViewingArchive && hasUnseenSpoilers && oldestUnseenMatch && (
        <section className="bg-[#EEF7F0] dark:bg-[#13291E] border border-[#15803D]/50 dark:border-[#56D382]/50 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Shield className="w-4 h-4 text-[#15803D] dark:text-[#56D382] shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0 text-xs sm:text-sm">
              <strong className="text-[var(--text-primary)]">
                Tienes {unseenMatches.length}{' '}
                {unseenMatches.length === 1
                  ? 'partido disputado sin ver'
                  : 'partidos disputados sin ver'}.
              </strong>{' '}
              <span className="text-[var(--text-secondary)]">
                Clasificación, goleadores y tus marcadores están protegidos.
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenMatch(oldestUnseenMatch, false, 'replay')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Ver en diferido (J{oldestUnseenMatch.round})
            </button>
            {onRevealAllSpoilers && (
              <button
                type="button"
                onClick={onRevealAllSpoilers}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                Revelar resultados
              </button>
            )}
          </div>
        </section>
      )}

      {/* ARCHIVED SEASON CONTENT (Standings / Calendar / Scorers) */}
      {isViewingArchive && subTab !== 'honours' && (
        archiveLoading ? (
          <ArchiveLoadingCard season={selectedSeason} />
        ) : !activeArchive ? (
          <LegacyArchiveFallbackCard
            season={selectedSeason}
            currentSeason={league.currentSeason}
            champion={legacyChampionForSelected}
            secondDivisionChampion={legacyDiv2ChampionForSelected}
            clubMap={clubMap}
            onReturnToCurrent={() => setSelectedSeason('current')}
          />
        ) : subTab === 'standings' ? (
          <ArchivedStandingsView
            archive={activeArchive}
            activeDivision={activeDivision}
            myClubId={myClub.id}
          />
        ) : subTab === 'calendar' ? (
          <ArchivedCalendarView
            key={`arch_cal_${activeArchive.season}`}
            archive={activeArchive}
            activeDivision={activeDivision}
            myClubId={myClub.id}
          />
        ) : (
          <ArchivedTopScorersView
            archive={activeArchive}
            activeDivision={activeDivision}
          />
        )
      )}

      {/* SUBTAB 1: FULL STANDINGS */}
      {!isViewingArchive && subTab === 'standings' && (
        <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-inner)] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Clasificación{divisionsMode ? ` · ${activeDivision}ª División` : ''} ·{' '}
                {isOffseasonRecap ? `Final T${displaySeason}` : `Temporada ${displaySeason}`}
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Desempate por puntos, diferencia de goles (DG) y goles a favor (GF).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
              {divisionsMode ? (
                activeDivision === 1 ? (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#CA8A04] dark:bg-[#FDE047]" /> Campeón
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] dark:bg-[#38BDF8]" /> Top {DIVISIONS_CONFIG.europeTopSlots} Europa
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] dark:bg-[#F87171]" /> Descenso ({promoRelegCount})
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#CA8A04] dark:bg-[#FDE047]" /> Campeón 2ª
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#15803D] dark:bg-[#56D382]" /> Ascenso directo ({promoRelegCount})
                    </span>
                  </>
                )
              ) : (
                <>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#CA8A04] dark:bg-[#FDE047]" /> Líder
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#15803D] dark:bg-[#56D382]" /> Podio
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="relative">
            {protectedRounds.size > 0 && oldestUnseenMatch && (
              <div className="absolute inset-0 z-10 backdrop-blur-md bg-[var(--bg-card)]/80 flex flex-col items-center justify-center p-6 text-center gap-3">
                <Shield className="w-7 h-7 text-[#15803D] dark:text-[#56D382]" />
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  Clasificación oculta · Modo Sin Spoilers
                </div>
                <p className="text-xs text-[var(--text-secondary)] max-w-xs">
                  Mira tus partidos pendientes en diferido o revela los resultados para consultar la tabla.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenMatch(oldestUnseenMatch, false, 'replay')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Ver en diferido (J{oldestUnseenMatch.round})
                  </button>
                  {onRevealAllSpoilers && (
                    <button
                      type="button"
                      onClick={onRevealAllSpoilers}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Revelar igual
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="overflow-x-auto app-scrollbar">
              <table className="w-full table-fixed sm:table-auto text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[11px] font-semibold text-[var(--text-muted)]">
                  <th className="py-2.5 pl-3 pr-1 sm:pl-4 sm:pr-2 w-9 sm:w-10">#</th>
                  <th className="py-2.5 px-1.5 sm:px-2">Club</th>
                  <th className="py-2.5 px-1 sm:px-2 w-8 sm:w-auto text-right">PJ</th>
                  <th className="py-2.5 px-2 text-right hidden sm:table-cell">G</th>
                  <th className="py-2.5 px-2 text-right hidden sm:table-cell">E</th>
                  <th className="py-2.5 px-2 text-right hidden sm:table-cell">P</th>
                  <th className="py-2.5 px-2 text-right hidden sm:table-cell">GF</th>
                  <th className="py-2.5 px-2 text-right hidden sm:table-cell">GC</th>
                  <th className="py-2.5 px-1 sm:px-2 w-10 sm:w-auto text-right">DG</th>
                  <th className="py-2.5 pl-1 pr-3 sm:pl-2 sm:pr-4 w-11 sm:w-auto text-right">PTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-inner)]">
                {standings.map((club, idx) => {
                  const rank = idx + 1;
                  const gd = club.standing.goalsFor - club.standing.goalsAgainst;
                  const isMine = club.id === myClub.id;
                  const isRelegationZone =
                    divisionsMode &&
                    activeDivision === 1 &&
                    standings.length > promoRelegCount &&
                    rank > standings.length - promoRelegCount;
                  const isEuropeZone =
                    divisionsMode &&
                    activeDivision === 1 &&
                    rank > 1 &&
                    rank <= DIVISIONS_CONFIG.europeTopSlots;
                  const isPromotionZone =
                    divisionsMode && activeDivision === 2 && rank <= promoRelegCount;
                  return (
                    <tr
                      key={club.id}
                      className={
                        isMine
                          ? 'bg-[var(--bg-highlight)] font-semibold'
                          : isRelegationZone
                            ? 'bg-[#FEF2F2]/75 hover:bg-[#FEE2E2]/80 dark:bg-[#7F1D1D]/18 dark:hover:bg-[#7F1D1D]/28 transition-colors'
                            : rank === 1
                              ? 'bg-[#FFFDF2] hover:bg-[#FEF9DC] dark:bg-[#EAB308]/10 dark:hover:bg-[#EAB308]/16'
                              : isPromotionZone
                                ? 'bg-[#F0FDF4]/70 hover:bg-[#DCFCE7]/75 dark:bg-[#14532D]/18 dark:hover:bg-[#14532D]/28 transition-colors'
                                : 'hover:bg-[var(--bg-hover)]/50 transition-colors'
                      }
                    >
                      <td className="py-2.5 pl-3 pr-1 sm:pl-4 sm:pr-2 font-mono text-xs tabular-nums">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-bold ${
                            rank === 1
                              ? 'tier-ovr-gold'
                              : isRelegationZone
                                ? 'bg-[#FEE2E2] text-[#991B1B] dark:bg-[#991B1B]/45 dark:text-[#FCA5A5]'
                                : isPromotionZone
                                  ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#3E8E52]/30 dark:text-[#56D382]'
                                  : isEuropeZone
                                    ? 'bg-[#E0F2FE] text-[#0369A1] dark:bg-[#0C4A6E]/45 dark:text-[#38BDF8]'
                                    : !divisionsMode && rank <= 3
                                      ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#3E8E52]/25 dark:text-[#56D382]'
                                      : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {rank}
                        </span>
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
                            size={24}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[var(--text-primary)] group-hover:text-[var(--accent-bright)] group-hover:underline underline-offset-2 transition-colors truncate">
                              {club.clubName}
                            </div>
                            <div className="text-[10px] sm:text-[11px] font-normal text-[var(--text-muted)] truncate">
                              {club.isBot ? 'Bot IA' : club.managerName}
                              <span className="sm:hidden font-mono ml-1.5 opacity-80">
                                · {club.standing.wins}G-{club.standing.draws}E-{club.standing.losses}P
                              </span>
                            </div>
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 px-1 sm:px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                        {club.standing.played}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--accent-bright)] hidden sm:table-cell">
                        {club.standing.wins}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--text-muted)] hidden sm:table-cell">
                        {club.standing.draws}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--danger-text)] hidden sm:table-cell">
                        {club.standing.losses}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] hidden sm:table-cell">
                        {club.standing.goalsFor}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] hidden sm:table-cell">
                        {club.standing.goalsAgainst}
                      </td>
                      <td
                        className={`py-2.5 px-1 sm:px-2 text-right font-mono text-xs tabular-nums ${gd > 0 ? 'text-[var(--accent-bright)]' : gd < 0 ? 'text-[var(--danger-text)]' : 'text-[var(--text-muted)]'
                          }`}
                      >
                        {gd > 0 ? `+${gd}` : gd}
                      </td>
                      <td className="py-2.5 pl-1 pr-3 sm:pl-2 sm:pr-4 text-right font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
                        {club.standing.points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        </section>
      )}

      {/* SUBTAB 2: CALENDAR & RESULTS */}
      {!isViewingArchive && subTab === 'calendar' && (
        <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl">
          <div className="px-4 sm:px-5 py-4 border-b border-[var(--border-inner)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {!onlyMyMatches && (
                <>
                  <button
                    type="button"
                    disabled={selectedRound <= 1}
                    onClick={() => setSelectedRound((r) => Math.max(1, r - 1))}
                    aria-label="Jornada anterior"
                    className="p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <CustomSelect
                    ariaLabel="Seleccionar jornada"
                    compact
                    className="min-w-[164px]"
                    value={String(selectedRound)}
                    onChange={(v) => setSelectedRound(Number(v))}
                      options={Array.from({ length: maxRound }, (_, i) => i + 1).map((r) => ({
                        value: String(r),
                        label: `Jornada ${r}`,
                        badge: isOffseasonRecap
                          ? r === maxRound
                            ? 'Última'
                            : undefined
                          : r === league.currentRound
                            ? 'Actual'
                            : undefined,
                      }))}
                  />
                  <button
                    type="button"
                    disabled={selectedRound >= maxRound}
                    onClick={() => setSelectedRound((r) => Math.min(maxRound, r + 1))}
                    aria-label="Jornada siguiente"
                    className="p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
              {onlyMyMatches && (
                <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  Calendario de {myClub.clubName}
                </h3>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onToggleSpoilerFree && (
                <button
                  type="button"
                  onClick={onToggleSpoilerFree}
                  data-testid="calendar-spoiler-toggle"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    spoilerFreeEnabled
                      ? 'bg-[#EEF7F0] dark:bg-[#183024] border-[#15803D] dark:border-[#56D382] text-[#15803D] dark:text-[#56D382]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                  }`}
                >
                  {spoilerFreeEnabled ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  Sin spoilers
                </button>
              )}
              <button
                type="button"
                onClick={() => setOnlyMyMatches((v) => !v)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${onlyMyMatches
                    ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                  }`}
              >
                {onlyMyMatches ? 'Ver por jornadas' : 'Solo mis partidos'}
              </button>
            </div>
          </div>

          {displayedMatches.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">
              Todavía no hay calendario generado para esta temporada.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-inner)]">
              {displayedMatches.map((m) => {
                const home = clubMap.get(m.homeClubId);
                const away = clubMap.get(m.awayClubId);
                if (!home || !away) return null;
                const isMine = home.id === myClub.id || away.id === myClub.id;
                const isCurrentRound = m.round === league.currentRound;
                const isClassicLiveRow =
                  !isDemo &&
                  !isArcade &&
                  isCurrentRound &&
                  classicWindow?.window === 'live' &&
                  m.status !== 'finished';
                const isUnseenMine =
                  spoilerFreeEnabled &&
                  isMine &&
                  m.status === 'finished' &&
                  unseenMatchIdSet.has(m.id);
                const timeReached = nowMs >= m.scheduledAt;
                const canAdminForce =
                  !isArcade &&
                  !isDemo &&
                  isAdmin &&
                  isCurrentRound &&
                  m.status === 'scheduled' &&
                  !timeReached &&
                  !isClassicLiveRow;
                const liveMinText = classicWindow
                  ? classicWindow.liveMinute > 90
                    ? `90+${classicWindow.liveMinute - 90}'`
                    : `${classicWindow.liveMinute}'`
                  : '';

                return (
                  <div
                    key={m.id}
                    className={`px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isMine ? 'bg-[var(--bg-highlight)]/80' : ''
                      }`}
                  >
                    <div className="flex items-center justify-between sm:justify-start gap-2 text-[11px] font-mono text-[var(--text-muted)] sm:w-40 shrink-0 flex-wrap">
                      <span className="font-bold text-[var(--text-primary)]">J{m.round}</span>
                      {isClassicLiveRow ? (
                        <span className="inline-flex items-center gap-1 text-[#DC2626] dark:text-[#F87171] font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] dark:bg-[#F87171] animate-pulse" />
                          EN DIRECTO · {liveMinText}
                        </span>
                      ) : (
                        <span>
                          {isArcade && m.status === 'scheduled'
                            ? isCurrentRound
                              ? 'Ready-Check'
                              : 'Modo Arcade'
                            : formatMatchDate(m.scheduledAt)}
                        </span>
                      )}
                      {league.extraRevenueEnabled && league.featuredMatchId === m.id && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/55 text-[#92400E] dark:text-[#FDE047] text-[9px] font-bold leading-none">
                          <Tv className="w-2.5 h-2.5" />
                          TV
                        </span>
                      )}
                    </div>

                    <div className="flex-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3 min-w-0">
                      <div className="flex items-center justify-end gap-2 min-w-0">
                        <span
                          className={`text-xs sm:text-sm truncate text-right ${home.id === myClub.id ? 'font-bold text-[var(--accent-bright)]' : 'font-medium text-[var(--text-primary)]'
                            }`}
                        >
                          {home.clubName}
                        </span>
                        <ClubCrest
                          primaryColor={home.primaryColor}
                          secondaryColor={home.secondaryColor}
                          shortName={home.shortName}
                          crest={home.crest}
                          crestShape={home.crestShape}
                          crestPattern={home.crestPattern}
                          size={24}
                        />
                      </div>

                      <div
                        className={`px-2.5 py-1 rounded-md border font-mono text-xs sm:text-sm font-bold tabular-nums text-center min-w-[58px] ${
                          isUnseenMine
                            ? 'bg-[#EEF7F0] dark:bg-[#183024] border-[#15803D]/50 dark:border-[#56D382]/50 text-[#15803D] dark:text-[#56D382]'
                            : isClassicLiveRow
                              ? 'bg-[#FEE2E2]/70 dark:bg-[#7F1D1D]/40 border-[#EF4444]/60 text-[#DC2626] dark:text-[#FCA5A5]'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-primary)]'
                        }`}
                      >
                        {isUnseenMine
                          ? '? - ?'
                          : isClassicLiveRow
                            ? 'LIVE'
                            : m.status === 'scheduled'
                              ? 'vs'
                              : `${m.homeScore} - ${m.awayScore}`}
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <ClubCrest
                          primaryColor={away.primaryColor}
                          secondaryColor={away.secondaryColor}
                          shortName={away.shortName}
                          crest={away.crest}
                          crestShape={away.crestShape}
                          crestPattern={away.crestPattern}
                          size={24}
                        />
                        <span
                          className={`text-xs sm:text-sm truncate ${away.id === myClub.id ? 'font-bold text-[var(--accent-bright)]' : 'font-medium text-[var(--text-primary)]'
                            }`}
                        >
                          {away.clubName}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 sm:w-56 shrink-0">
                      {m.status === 'finished' && isUnseenMine && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenMatch(m, false, 'replay')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] sm:min-h-0 sm:px-2.5 sm:py-1 rounded-md text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Ver en diferido
                          </button>
                          {onRevealMatch && (
                            <button
                              type="button"
                              onClick={() => onRevealMatch(m.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] sm:min-h-0 sm:px-2.5 sm:py-1 rounded-md text-xs font-semibold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3 h-3" />
                              Revelar
                            </button>
                          )}
                        </>
                      )}
                      {m.status === 'finished' && !isUnseenMine && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenMatch(m, false, 'replay')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 sm:px-2 sm:py-1 rounded-md text-xs font-semibold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--accent-bright)] cursor-pointer whitespace-nowrap"
                            title="Revivir este partido en diferido desde el minuto 0'"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span className="hidden sm:inline">Ver en diferido</span>
                            <span className="sm:hidden">Diferido</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenMatch(m)}
                            className="px-3 py-1.5 min-h-[36px] sm:min-h-0 sm:px-2.5 sm:py-1 rounded-md text-xs font-semibold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                          >
                            Ver Resumen
                          </button>
                        </>
                      )}
                      {(m.status === 'live' || isClassicLiveRow) && (
                        <button
                          type="button"
                          onClick={() => onOpenMatch(m)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] sm:min-h-0 sm:px-2.5 sm:py-1 rounded-md text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" />
                          En vivo
                        </button>
                      )}
                      {m.status === 'scheduled' && !isClassicLiveRow && (
                        <button
                          type="button"
                          onClick={() => onOpenMatch(m)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] sm:min-h-0 sm:px-2.5 sm:py-1 rounded-md text-xs font-semibold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3 h-3" />
                          Ver Previa
                        </button>
                      )}
                      {canAdminForce && isMine && (
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => onOpenMatch(m, true)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold tier-ovr-gold ${busyAction ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                            }`}
                          title="Botón temporal de Admin para pruebas"
                        >
                          <FastForward className="w-3 h-3" />
                          {busyAction === 'advance_round' ? '...' : 'Test'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUBTAB 3: TOP SCORERS */}
      {!isViewingArchive && subTab === 'scorers' && (
        <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-[var(--border-inner)]">
            <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Máximos Goleadores{divisionsMode ? ` · ${activeDivision}ª División` : ''} ·{' '}
              {isOffseasonRecap ? `Final T${displaySeason}` : `Temporada ${displaySeason}`}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Tabla de Pichichi contabilizando todos los partidos liquidados de la temporada actual.
            </p>
          </div>

          {topScorers.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">
              Aún no se han registrado goles en jornadas finalizadas esta temporada. ¡Disputa y liquida la Jornada 1 para inaugurar el Pichichi!
            </div>
          ) : (
            <div className="relative">
              {protectedRounds.size > 0 && oldestUnseenMatch && (
                <div className="absolute inset-0 z-10 backdrop-blur-md bg-[var(--bg-card)]/80 flex flex-col items-center justify-center p-6 text-center gap-3">
                  <Shield className="w-7 h-7 text-[#15803D] dark:text-[#56D382]" />
                  <div className="text-sm font-bold text-[var(--text-primary)]">
                    Goleadores ocultos · Modo Sin Spoilers
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] max-w-xs">
                    Mira tus partidos pendientes en diferido o revela los resultados para ver el Pichichi.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenMatch(oldestUnseenMatch, false, 'replay')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Ver en diferido (J{oldestUnseenMatch.round})
                    </button>
                    {onRevealAllSpoilers && (
                      <button
                        type="button"
                        onClick={onRevealAllSpoilers}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Revelar igual
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="overflow-x-auto app-scrollbar">
                <table className="w-full table-fixed sm:table-auto text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[11px] font-semibold text-[var(--text-muted)]">
                    <th className="py-2.5 pl-3 pr-1 sm:pl-4 sm:pr-2 w-9 sm:w-10">#</th>
                    <th className="py-2.5 px-1.5 sm:px-2">Futbolista</th>
                    <th className="py-2.5 px-2 hidden sm:table-cell">Club</th>
                    <th className="py-2.5 px-1.5 sm:px-2 w-12 sm:w-auto text-right">OVR</th>
                    <th className="py-2.5 px-2 text-right hidden sm:table-cell">Partidos c/ gol</th>
                    <th className="py-2.5 pl-1.5 pr-3 sm:pl-2 sm:pr-4 w-12 sm:w-auto text-right">Goles</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-inner)]">
                  {topScorers.slice(0, 25).map((sc, idx) => {
                    const rank = idx + 1;
                    const tier = getTierFromOvr(sc.ovr);
                    const tierTheme = TIER_STYLES[tier];
                    return (
                      <tr key={sc.key} className={`${tierTheme.rowBg} transition-colors`}>
                        <td className="py-2.5 pl-3 pr-1 sm:pl-4 sm:pr-2 font-mono text-xs tabular-nums">
                          <span
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-bold ${rank === 1
                                ? 'tier-ovr-gold'
                                : rank === 2
                                  ? 'tier-ovr-silver'
                                  : rank === 3
                                    ? 'tier-ovr-bronze'
                                    : 'text-[var(--text-secondary)]'
                              }`}
                          >
                            {rank}
                          </span>
                        </td>
                        <td className="py-2.5 px-1.5 sm:px-2 min-w-0">
                          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                            <PlayerAvatar
                              seed={sc.avatarSeed}
                              tier={tier}
                              primaryColor={sc.primaryColor}
                              secondaryColor={sc.secondaryColor}
                              size={34}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] min-w-0">
                                {sc.nationality && <CountryFlag code={sc.nationality} size={14} />}
                                <span className="truncate">{sc.playerName}</span>
                              </div>
                              <div className="text-[10px] sm:text-[11px] text-[var(--text-secondary)] truncate">
                                <span
                                  title={getPositionFullName(sc.position)}
                                  className="font-mono font-bold text-[var(--text-primary)] cursor-help"
                                >
                                  {sc.position}
                                </span>
                                {typeof sc.age === 'number' ? ` · ${sc.age}a` : ''}
                                <span className="hidden sm:inline">
                                  {' · '}
                                  <span className={`font-semibold ${tierTheme.badgeText}`}>
                                    {getTierLabel(tier)}
                                  </span>
                                </span>
                                <span className="sm:hidden"> · {sc.clubName}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 hidden sm:table-cell">
                          <div className="flex items-center gap-2 min-w-0">
                            <ClubCrest
                              primaryColor={sc.primaryColor}
                              secondaryColor={sc.secondaryColor}
                              shortName={sc.clubShortName}
                              crest={clubMap.get(sc.clubId)?.crest}
                              crestShape={clubMap.get(sc.clubId)?.crestShape}
                              crestPattern={clubMap.get(sc.clubId)?.crestPattern}
                              size={22}
                            />
                            <span className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[110px] sm:max-w-none">
                              {sc.clubName}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-1.5 sm:px-2 text-right font-mono text-xs tabular-nums">
                          <span className={`inline-block px-1.5 sm:px-2 py-0.5 rounded ${getOvrBadgeClass(sc.ovr)}`}>
                            {sc.ovr}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] hidden sm:table-cell">
                          {sc.matchesScoredIn}
                        </td>
                        <td className="py-2.5 pl-1.5 pr-3 sm:pl-2 sm:pr-4 text-right font-mono text-base font-bold tabular-nums text-[var(--accent-bright)]">
                          {sc.goals}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </div>
          )}
        </section>
      )}

      {/* SUBTAB 4: HISTORICAL HONOURS / PALMARES */}
      {subTab === 'honours' && (
        <div className="space-y-5">
          {league.champions.length === 0 ? (
            <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-6 text-center space-y-2.5">
              <div className="mx-auto w-20 h-24 sm:w-24 sm:h-28 flex items-center justify-center">
                <img
                  src={LEAGUE_TROPHY_SPRITE_PATH}
                  alt="Trofeo de Liga Footbito"
                  draggable={false}
                  style={{ imageRendering: 'pixelated' }}
                  className="max-h-full max-w-full object-contain drop-shadow-[0_6px_14px_rgba(14,165,233,0.22)]"
                />
              </div>
              <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Palmarés Histórico sin inaugurar
              </h3>
              <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
                Todavía se está disputando la Temporada {league.currentSeason}. Al completar las{' '}
                {league.totalRounds || 18} jornadas, el campeón{divisionsMode ? ' de 1ª División' : ''} y el máximo goleador levantarán el Trofeo de Liga y quedarán grabados aquí para siempre.
              </p>
              {firstDivisionStandings[0] && (
                <div className="pt-2 inline-flex items-center gap-2.5 px-4 py-2 tier-card-gold border rounded-lg text-xs">
                  <ClubCrest
                    primaryColor={firstDivisionStandings[0].primaryColor}
                    secondaryColor={firstDivisionStandings[0].secondaryColor}
                    shortName={firstDivisionStandings[0].shortName}
                    crest={firstDivisionStandings[0].crest}
                    crestShape={firstDivisionStandings[0].crestShape}
                    crestPattern={firstDivisionStandings[0].crestPattern}
                    size={22}
                  />
                  <span className="text-[var(--text-secondary)]">
                    Líder provisional{divisionsMode ? ' (1ª Div.)' : ''}:{' '}
                    <strong className="text-[var(--text-primary)]">{firstDivisionStandings[0].clubName}</strong> (
                    {firstDivisionStandings[0].standing.points} pts)
                  </span>
                </div>
              )}
            </section>
          ) : (
            <>
              {/* Trophy Cabinet Summary — Multi-competition layout ready for Phase 2 Cup & Europe */}
              <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-inner)]">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-16 sm:w-16 sm:h-20 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center p-1.5 shrink-0">
                      <img
                        src={LEAGUE_TROPHY_SPRITE_PATH}
                        alt="Trofeo de Liga Footbito"
                        draggable={false}
                        style={{ imageRendering: 'pixelated' }}
                        className="max-h-full max-w-full object-contain drop-shadow-[0_4px_10px_rgba(14,165,233,0.22)]"
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#E0F2FE] dark:bg-[#0C4A6E]/45 text-[#0369A1] dark:text-[#38BDF8]">
                        {divisionsMode ? '1ª División · Liga' : 'Campeonato de Liga'}
                      </span>
                      <h3 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-tight mt-0.5">
                        Campeones de Liga
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {league.champions.length}{' '}
                        {league.champions.length === 1 ? 'temporada completada' : 'temporadas completadas'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {titleCounts.map((item, idx) => (
                    <div
                      key={item.clubName}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${idx === 0
                          ? 'tier-card-gold'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-inner)]'
                        }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClubCrest
                          primaryColor={item.primaryColor}
                          secondaryColor={item.secondaryColor}
                          shortName={item.shortName}
                          crest={item.crest}
                          crestShape={item.crestShape}
                          crestPattern={item.crestPattern}
                          size={34}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[var(--text-primary)] truncate">
                            {item.clubName}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] truncate">
                            {item.managerName} · Temp. {item.seasons.map((s) => `T${s}`).join(', ')}
                          </div>
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg tier-ovr-gold font-mono text-sm shrink-0">
                        <img
                          src={LEAGUE_TROPHY_SPRITE_PATH}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          style={{ imageRendering: 'pixelated' }}
                          className="w-4 h-5 object-contain"
                        />
                        {item.titles}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Season-by-Season Champions List */}
              <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--border-inner)]">
                  <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                    Historial de Temporadas{divisionsMode ? ' · 1ª División' : ''}
                  </h3>
                </div>
                <div className="divide-y divide-[var(--border-inner)]">
                  {league.champions.map((ch) => {
                    const liveClub = ch.clubId ? clubMap.get(ch.clubId) : undefined;
                    return (
                      <div
                        key={ch.season}
                        className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="px-2.5 py-1 rounded-lg bg-[#14201A] dark:bg-[#1E3529] text-[#FDE047] font-mono text-xs font-bold shrink-0">
                            T{ch.season}
                          </span>
                          <ClubCrest
                            primaryColor={ch.primaryColor ?? liveClub?.primaryColor ?? '#15803D'}
                            secondaryColor={ch.secondaryColor ?? liveClub?.secondaryColor ?? '#FDE047'}
                            shortName={ch.shortName ?? liveClub?.shortName ?? ch.clubName.slice(0, 3).toUpperCase()}
                            crest={liveClub?.crest}
                            crestShape={liveClub?.crestShape}
                            crestPattern={liveClub?.crestPattern}
                            size={32}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-[var(--text-primary)] truncate">
                              {ch.clubName}
                            </div>
                            <div className="text-xs text-[var(--text-secondary)]">
                              Mánager: {ch.managerName} · <strong className="font-mono text-[var(--text-primary)]">{ch.points} pts</strong>
                            </div>
                          </div>
                        </div>
                        {ch.topScorerName && (
                          <div className="inline-flex items-center gap-1.5 text-xs bg-[var(--bg-elevated)] border border-[var(--border-inner)] rounded-lg px-2.5 py-1 text-[var(--text-secondary)]">
                            <Award className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FDE047]" />
                            <span>
                              Pichichi: <strong className="text-[var(--text-primary)]">{ch.topScorerName}</strong> ({ch.topScorerGoals ?? 0} goles)
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Separate 2ª División Honours & Promotions History (never mixed into 1ª title counts) */}
              {divisionsMode && (league.secondDivisionChampions?.length ?? 0) > 0 && (
                <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[var(--border-inner)]">
                    <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                      2ª División · Campeones y Ascensos
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Historial separado de la categoría de plata (no computa como título de 1ª División).
                    </p>
                  </div>
                  <div className="divide-y divide-[var(--border-inner)]">
                    {(league.secondDivisionChampions ?? []).map((ch2) => {
                      const liveClub = ch2.clubId ? clubMap.get(ch2.clubId) : undefined;
                      return (
                        <div
                          key={`d2_${ch2.season}`}
                          className="px-4 sm:px-5 py-3.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="px-2.5 py-1 rounded-lg bg-[#DCFCE7] dark:bg-[#14532D]/40 text-[#166534] dark:text-[#56D382] font-mono text-xs font-bold shrink-0">
                                T{ch2.season} · 2ª
                              </span>
                              <ClubCrest
                                primaryColor={ch2.primaryColor ?? liveClub?.primaryColor ?? '#15803D'}
                                secondaryColor={ch2.secondaryColor ?? liveClub?.secondaryColor ?? '#F8FAFC'}
                                shortName={ch2.shortName ?? liveClub?.shortName ?? ch2.clubName.slice(0, 3).toUpperCase()}
                                crest={liveClub?.crest}
                                crestShape={liveClub?.crestShape}
                                crestPattern={liveClub?.crestPattern}
                                size={28}
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-[var(--text-primary)] truncate">
                                  {ch2.clubName}
                                </div>
                                <div className="text-xs text-[var(--text-secondary)]">
                                  Campeón 2ª · {ch2.managerName} · <strong className="font-mono text-[var(--text-primary)]">{ch2.points} pts</strong>
                                </div>
                              </div>
                            </div>
                          </div>
                          {ch2.promotedClubNames && ch2.promotedClubNames.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pl-1 text-[11px] text-[var(--text-secondary)]">
                              <span className="font-semibold text-[#15803D] dark:text-[#56D382]">↑ Ascendidos a 1ª:</span>
                              {ch2.promotedClubNames.map((name) => (
                                <span
                                  key={`up_${name}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-inner)] text-[var(--text-primary)] font-medium"
                                >
                                  {name}
                                </span>
                              ))}
                            </div>
                          )}
                          {ch2.relegatedClubNames && ch2.relegatedClubNames.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pl-1 text-[11px] text-[var(--text-secondary)]">
                              <span className="font-semibold text-[#DC2626] dark:text-[#F87171]">↓ Descendidos a 2ª:</span>
                              {ch2.relegatedClubNames.map((name) => (
                                <span
                                  key={`dn_${name}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-inner)] text-[var(--text-primary)] font-medium"
                                >
                                  {name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

