import React, { useMemo, useState } from 'react';
import { ArrowDownUp, BatteryCharging, Calendar, Star, TrendingUp, Trophy } from 'lucide-react';
import type {
  Club,
  FormationId,
  LeagueState,
  MatchRecord,
  Player,
  Position,
  PositionLine,
} from '../types/game';
import {
  FORMATIONS,
  getEffectiveOvrBreakdown,
  getPlayerActiveConsumableEffects,
  getPlayerAgeStage,
  getPlayerSeasonProgressionSummary,
  getPositionFullName,
  getPositionLine,
  getSquadSeasonStats,
  getTierLabel,
  POSITION_TACTICAL_ORDER,
  type EffectiveOvrBreakdown,
  type PlayerSeasonProgressionSummary,
  type PlayerSeasonStats,
} from '../engine/calculations';
import { computeMatchAnalytics } from '../engine/matchSimulator';
import { getEnergyBandInfo } from '../config/careerBalance';
import { getClubStaffLevel } from '../config/staffBalance';
import { AssistBootIcon } from './AssistBootIcon';
import { CountryFlag } from './CountryFlag';
import { EffectiveOvrBadge } from './EffectiveOvrBadge';
import { EnergyBar } from './EnergyBar';
import {
  getOvrBadgeClass,
  getTierFromOvr,
  PlayerAvatar,
  TIER_STYLES,
} from './PlayerAvatar';
import { PlayerProgressionBadge } from './PlayerProgressionBadge';
import { PlayerStatusBadges } from './PlayerStatusBadges';
import { ConsumableEffectMicroBadge } from './consumables/ConsumableVisual';

export interface SquadDetailedViewProps {
  league: LeagueState;
  myClub: Club;
  myPlayers: Player[];
  /** Current draft starter IDs ordered by formation slots (preserves unsaved tactical changes). */
  draftStarterIds: string[];
  draftFormation: FormationId;
}

type DetailedSortKey =
  | 'default'
  | 'name'
  | 'energy'
  | 'progress'
  | 'goals'
  | 'assists'
  | 'matchesPlayed'
  | 'rating';

type SortDirection = 'asc' | 'desc';

interface DetailedPlayerRow {
  player: Player;
  isStarter: boolean;
  starterSlotIndex: number;
  slotPosition: Position;
  breakdown: EffectiveOvrBreakdown;
  stats: PlayerSeasonStats;
  progress: PlayerSeasonProgressionSummary;
  progressScore: number;
}

const MOBILE_SORT_OPTIONS: { key: DetailedSortKey; label: string }[] = [
  { key: 'default', label: 'Titular' },
  { key: 'progress', label: 'Progreso' },
  { key: 'goals', label: 'Goles' },
  { key: 'assists', label: 'Asistencias' },
  { key: 'energy', label: 'Energía' },
  { key: 'rating', label: 'Nota' },
];

function getDefaultDirection(key: DetailedSortKey): SortDirection {
  if (key === 'name') return 'asc';
  return 'desc';
}

function getRatingBadgeClass(rating: number): string {
  if (rating >= 8.0) {
    return 'bg-[#FEF3C7] text-[#854D0E] border border-[#F5C84B] dark:bg-[#EAB308]/22 dark:text-[#FDE047] dark:border-[#F5C542]/55 font-bold';
  }
  if (rating >= 7.0) {
    return 'bg-[#DCFCE7] text-[#15803D] border border-[#86EFAC] dark:bg-[#15803D]/28 dark:text-[#56D382] dark:border-[#56D382]/45 font-bold';
  }
  if (rating >= 6.0) {
    return 'bg-[#F1F4F0] text-[#14201A] border border-[#CBD6CD] dark:bg-[#17281F] dark:text-[#EDF5F0] dark:border-[rgba(148,197,165,0.25)] font-semibold';
  }
  return 'bg-[#FEE2E2] text-[#B91C1C] border border-[#FCA5A5] dark:bg-[#991B1B]/35 dark:text-[#F87171] dark:border-[#F87171]/50 font-bold';
}

function shortLastName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

export const SquadDetailedView: React.FC<SquadDetailedViewProps> = ({
  league,
  myClub,
  myPlayers,
  draftStarterIds,
  draftFormation,
}) => {
  const [lineFilter, setLineFilter] = useState<'ALL' | PositionLine>('ALL');
  const [sortKey, setSortKey] = useState<DetailedSortKey>('default');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const activeConsumableEffects = myClub.activeConsumableEffects ?? [];
  const assistantCoachLevel = getClubStaffLevel(
    myClub.staff,
    'assistantCoach',
    Boolean(league.clubStaffEnabled)
  );
  const formationSlots = FORMATIONS[draftFormation].slots;

  const clubMap = useMemo(() => new Map(league.clubs.map((c) => [c.id, c])), [league.clubs]);
  const playersByClubId = useMemo(() => {
    const map = new Map<string, Player[]>();
    for (const p of league.players) {
      if (!p.ownerClubId) continue;
      const arr = map.get(p.ownerClubId);
      if (arr) arr.push(p);
      else map.set(p.ownerClubId, [p]);
    }
    return map;
  }, [league.players]);

  const seasonStatsById = useMemo(() => {
    const reconstruct = (m: MatchRecord) => {
      const home = clubMap.get(m.homeClubId);
      const away = clubMap.get(m.awayClubId);
      if (!home || !away) return null;
      return computeMatchAnalytics(
        m,
        home,
        away,
        playersByClubId.get(home.id) ?? [],
        playersByClubId.get(away.id) ?? []
      );
    };
    return getSquadSeasonStats(
      league.matches,
      league.clubs,
      league.players,
      myClub.id,
      league.currentSeason,
      reconstruct
    );
  }, [clubMap, league.clubs, league.currentSeason, league.matches, league.players, myClub.id, playersByClubId]);

  const rows: DetailedPlayerRow[] = useMemo(() => {
    const starterIndexById = new Map<string, number>();
    draftStarterIds.forEach((id, idx) => starterIndexById.set(id, idx));

    return myPlayers.map((player) => {
      const slotIdx = starterIndexById.get(player.id) ?? -1;
      const isStarter = slotIdx >= 0;
      const slotPosition: Position =
        isStarter && formationSlots[slotIdx] ? formationSlots[slotIdx].position : player.position;
      const breakdown = getEffectiveOvrBreakdown(
        player,
        slotPosition,
        activeConsumableEffects,
        assistantCoachLevel
      );
      const stats: PlayerSeasonStats = seasonStatsById[player.id] ?? {
        playerId: player.id,
        goals: 0,
        assists: 0,
        matchesPlayed: 0,
        averageRating: null,
        ratingSum: 0,
        ratingCount: 0,
        saves: 0,
        cleanSheets: 0,
      };
      const progress = getPlayerSeasonProgressionSummary(player, league.currentSeason);
      // Primary sort score for progression: OVR delta prioritized, then cumulative stat delta
      const progressScore = progress.ovrDelta * 100 + progress.netStatSum;

      return {
        player,
        isStarter,
        starterSlotIndex: slotIdx,
        slotPosition,
        breakdown,
        stats,
        progress,
        progressScore,
      };
    });
  }, [
    activeConsumableEffects,
    assistantCoachLevel,
    draftStarterIds,
    formationSlots,
    league.currentSeason,
    myPlayers,
    seasonStatsById,
  ]);

  // 4 Dressing-Room Micro-KPIs (always computed over full club squad)
  const kpis = useMemo(() => {
    let topScorer: DetailedPlayerRow | null = null;
    let topAssister: DetailedPlayerRow | null = null;
    let topProgress: DetailedPlayerRow | null = null;

    for (const row of rows) {
      if (row.stats.goals > 0) {
        if (
          !topScorer ||
          row.stats.goals > topScorer.stats.goals ||
          (row.stats.goals === topScorer.stats.goals && row.player.ovr > topScorer.player.ovr)
        ) {
          topScorer = row;
        }
      }
      if (row.stats.assists > 0) {
        if (
          !topAssister ||
          row.stats.assists > topAssister.stats.assists ||
          (row.stats.assists === topAssister.stats.assists && row.player.ovr > topAssister.player.ovr)
        ) {
          topAssister = row;
        }
      }
      if (row.progress.ovrDelta > 0 || row.progress.netStatSum > 0) {
        if (
          !topProgress ||
          row.progressScore > topProgress.progressScore ||
          (row.progressScore === topProgress.progressScore && row.player.ovr > topProgress.player.ovr)
        ) {
          topProgress = row;
        }
      }
    }

    const starters = rows.filter((r) => r.isStarter);
    const xiEnergyAvg =
      starters.length > 0
        ? Math.round(starters.reduce((acc, r) => acc + r.player.stamina, 0) / starters.length)
        : rows.length > 0
          ? Math.round(rows.reduce((acc, r) => acc + r.player.stamina, 0) / rows.length)
          : 100;

    return {
      topScorer,
      topAssister,
      topProgress,
      xiEnergyAvg,
      xiEnergyInfo: getEnergyBandInfo(xiEnergyAvg),
      maxGoals: topScorer?.stats.goals ?? 0,
      maxAssists: topAssister?.stats.assists ?? 0,
    };
  }, [rows]);

  const lineCounts = useMemo(() => {
    const counts: Record<PositionLine, number> = { POR: 0, DEF: 0, MED: 0, DEL: 0 };
    for (const p of myPlayers) {
      counts[getPositionLine(p.position)] += 1;
    }
    return counts;
  }, [myPlayers]);

  const sortedRows = useMemo(() => {
    const filtered =
      lineFilter === 'ALL'
        ? rows
        : rows.filter((r) => getPositionLine(r.player.position) === lineFilter);
    const dir = sortDir === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'default': {
          if (a.isStarter !== b.isStarter) {
            return (a.isStarter ? -1 : 1) * (sortDir === 'desc' ? 1 : -1);
          }
          return (
            (a.player.ovr - b.player.ovr) * dir ||
            POSITION_TACTICAL_ORDER[a.player.position] - POSITION_TACTICAL_ORDER[b.player.position] ||
            a.player.name.localeCompare(b.player.name, 'es', { sensitivity: 'base' })
          );
        }
        case 'name':
          return a.player.name.localeCompare(b.player.name, 'es', { sensitivity: 'base' }) * dir;
        case 'energy':
          return (a.player.stamina - b.player.stamina) * dir || b.player.ovr - a.player.ovr;
        case 'progress':
          return (a.progressScore - b.progressScore) * dir || b.player.ovr - a.player.ovr;
        case 'goals':
          return (a.stats.goals - b.stats.goals) * dir || b.player.ovr - a.player.ovr;
        case 'assists':
          return (a.stats.assists - b.stats.assists) * dir || b.player.ovr - a.player.ovr;
        case 'matchesPlayed':
          return (
            (a.stats.matchesPlayed - b.stats.matchesPlayed) * dir ||
            (b.stats.averageRating ?? -1) - (a.stats.averageRating ?? -1) ||
            b.player.ovr - a.player.ovr
          );
        case 'rating': {
          const rA = a.stats.averageRating ?? (sortDir === 'desc' ? -1 : 999);
          const rB = b.stats.averageRating ?? (sortDir === 'desc' ? -1 : 999);
          return (rA - rB) * dir || b.stats.matchesPlayed - a.stats.matchesPlayed || b.player.ovr - a.player.ovr;
        }
        default:
          return b.player.ovr - a.player.ovr;
      }
    });
  }, [lineFilter, rows, sortDir, sortKey]);

  const handleSortClick = (key: DetailedSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(getDefaultDirection(key));
    }
  };

  const renderSortHeader = (
    key: DetailedSortKey,
    label: string,
    align: 'left' | 'right' | 'center' = 'right',
    paddingClass = 'py-2.5 px-2.5'
  ) => {
    const isActive = sortKey === key;
    const ariaSort = isActive ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
    return (
      <th
        aria-sort={ariaSort}
        className={`${paddingClass} ${
          align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
        } select-none`}
      >
        <button
          type="button"
          onClick={() => handleSortClick(key)}
          className={`inline-flex items-center gap-1 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            align === 'right'
              ? 'justify-end ml-auto'
              : align === 'center'
                ? 'justify-center mx-auto'
                : 'justify-start'
          } ${
            isActive
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span>{label}</span>
          <span
            aria-hidden="true"
            className={`text-[9px] leading-none ${
              isActive ? 'text-[var(--accent-bright)] opacity-100' : 'opacity-35'
            }`}
          >
            {isActive ? (sortDir === 'asc' ? '▲' : '▼') : '▼'}
          </span>
        </button>
      </th>
    );
  };

  const renderInlineProgress = (row: DetailedPlayerRow, compactMobile = false) => {
    const { player, progress } = row;
    const ageStage = getPlayerAgeStage(player.age);
    const isUp =
      progress.ovrDelta > 0 || (progress.ovrDelta === 0 && progress.netStatSum > 0);
    const isDown =
      progress.ovrDelta < 0 || (progress.ovrDelta === 0 && progress.netStatSum < 0);

    const ovrLabel =
      progress.ovrDelta > 0
        ? `▲ +${progress.ovrDelta}`
        : progress.ovrDelta < 0
          ? `▼ ${progress.ovrDelta}`
          : '—';

    const ovrColorClass =
      progress.ovrDelta > 0
        ? 'text-[#15803D] dark:text-[#56D382]'
        : progress.ovrDelta < 0
          ? 'text-[#B91C1C] dark:text-[#F87171]'
          : isUp
            ? 'text-[#15803D] dark:text-[#56D382]'
            : isDown
              ? 'text-[#B91C1C] dark:text-[#F87171]'
              : 'text-[var(--text-muted)]';

    const visibleStatChips = progress.statChips.slice(0, compactMobile ? 2 : 3);
    const statChipsText = visibleStatChips
      .map((c) => `${c.delta > 0 ? `+${c.delta}` : c.delta} ${c.label}`)
      .join(' · ');

    const content = (
      <div className={`inline-flex flex-col ${compactMobile ? 'items-start' : 'items-start'} gap-0.5 text-left`}>
        <div className="inline-flex items-center gap-1.5 flex-wrap">
          <span className={`font-mono text-xs font-bold tabular-nums leading-none ${ovrColorClass}`}>
            {ovrLabel}
          </span>
          {statChipsText && (
            <span className="font-mono text-[10px] font-semibold tabular-nums px-1.5 py-[1px] rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-secondary)] whitespace-nowrap">
              {statChipsText}
            </span>
          )}
        </div>
        {!compactMobile && (
          <div className="text-[10px] font-mono text-[var(--text-muted)] whitespace-nowrap">
            <span>{player.age} años</span>
            <span> · </span>
            <span
              className={
                ageStage.stage === 'prospect'
                  ? 'text-[#15803D] dark:text-[#56D382] font-semibold'
                  : ageStage.stage === 'legend'
                    ? 'text-[#B45309] dark:text-[#FDE047] font-semibold'
                    : ''
              }
            >
              {ageStage.label}
            </span>
          </div>
        )}
      </div>
    );

    if (progress.hasCareerProgression) {
      return (
        <PlayerProgressionBadge
          player={player}
          triggerContent={content}
          triggerClassName="group inline-flex items-start rounded-lg px-1.5 py-1 -mx-1.5 -my-1 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-bright)]"
        />
      );
    }

    return <div className="py-0.5">{content}</div>;
  };

  return (
    <div className="space-y-3 sm:space-y-4" data-testid="squad-detailed-view">
      {/* Compact Header: Scope Label + Position Line Filters + 4 Micro-KPIs */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-3 sm:p-5 space-y-2.5 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-none">
              Vista Detallada
            </h2>
            <span
              data-testid="detailed-season-scope"
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono text-[10px] sm:text-[11px] font-bold text-[var(--accent-bright)] whitespace-nowrap"
            >
              <Calendar className="w-3 h-3 shrink-0" />
              <span className="sm:hidden">Temp. actual · T{league.currentSeason}</span>
              <span className="hidden sm:inline">Temporada actual · T{league.currentSeason}</span>
            </span>
          </div>

          {/* Line Filter */}
          <div
            role="group"
            aria-label="Filtrar plantilla por demarcación"
            className="flex items-center gap-1 p-1 bg-[var(--bg-pill)] border border-[var(--border-inner)] rounded-lg w-full sm:w-auto"
          >
            {(['ALL', 'POR', 'DEF', 'MED', 'DEL'] as const).map((pos) => {
              const active = lineFilter === pos;
              const count = pos === 'ALL' ? myPlayers.length : lineCounts[pos];
              return (
                <button
                  key={pos}
                  type="button"
                  data-testid={`detailed-filter-${pos}`}
                  onClick={() => setLineFilter(pos)}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--bg-card)] dark:bg-[#1E3529] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{pos === 'ALL' ? 'Todos' : pos}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-[var(--accent-bright)]' : 'opacity-60'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Dressing-Room Micro-KPIs (4 cols desktop, ultra-compact 2x2 mobile so player cards appear above fold) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-2.5">
          {/* KPI 1: Pichichi del club */}
          <div
            data-testid="detailed-kpi-pichichi"
            className="px-2.5 py-2 sm:p-3 rounded-lg sm:rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)]/70 dark:border-[var(--border-inner)] min-w-0"
          >
            <div className="flex items-center gap-1 text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              <Trophy className="w-3 h-3 text-[#CA8A04] dark:text-[#FACC15] shrink-0" />
              <span className="truncate">
                <span className="sm:hidden">Pichichi</span>
                <span className="hidden sm:inline">Pichichi del club</span>
              </span>
            </div>
            {kpis.topScorer ? (
              <div className="mt-1 sm:mt-1.5 flex items-baseline justify-between gap-1.5 min-w-0">
                <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                  {shortLastName(kpis.topScorer.player.name)}
                </span>
                <span className="inline-flex items-center gap-0.5 font-mono text-xs sm:text-sm font-bold text-[#CA8A04] dark:text-[#FDE047] tabular-nums shrink-0">
                  <span aria-hidden="true">⚽</span>
                  {kpis.topScorer.stats.goals}
                </span>
              </div>
            ) : (
              <div className="mt-1 sm:mt-1.5 font-mono text-xs sm:text-sm font-bold text-[var(--text-muted)]">—</div>
            )}
          </div>

          {/* KPI 2: Máximo asistente */}
          <div
            data-testid="detailed-kpi-assists"
            className="px-2.5 py-2 sm:p-3 rounded-lg sm:rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)]/70 dark:border-[var(--border-inner)] min-w-0"
          >
            <div className="flex items-center gap-1 text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              <AssistBootIcon
                className="w-3.5 h-2.5 text-[#0284C7] dark:text-[#38BDF8]"
                laceColor="currentColor"
              />
              <span className="truncate">
                <span className="sm:hidden">Asistencias</span>
                <span className="hidden sm:inline">Máximo asistente</span>
              </span>
            </div>
            {kpis.topAssister ? (
              <div className="mt-1 sm:mt-1.5 flex items-baseline justify-between gap-1.5 min-w-0">
                <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                  {shortLastName(kpis.topAssister.player.name)}
                </span>
                <span className="inline-flex items-center gap-0.5 font-mono text-xs sm:text-sm font-bold text-[#0284C7] dark:text-[#38BDF8] tabular-nums shrink-0">
                  <AssistBootIcon className="w-3.5 h-2.5" />
                  {kpis.topAssister.stats.assists}
                </span>
              </div>
            ) : (
              <div className="mt-1 sm:mt-1.5 font-mono text-xs sm:text-sm font-bold text-[var(--text-muted)]">—</div>
            )}
          </div>

          {/* KPI 3: Mayor progreso */}
          <div
            data-testid="detailed-kpi-progress"
            className="px-2.5 py-2 sm:p-3 rounded-lg sm:rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)]/70 dark:border-[var(--border-inner)] min-w-0"
          >
            <div className="flex items-center gap-1 text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              <TrendingUp className="w-3 h-3 text-[var(--accent-bright)] shrink-0" />
              <span className="truncate">Mayor progreso</span>
            </div>
            {kpis.topProgress ? (
              <div className="mt-1 sm:mt-1.5 flex items-baseline justify-between gap-1.5 min-w-0">
                <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                  {shortLastName(kpis.topProgress.player.name)}
                </span>
                <span className="font-mono text-[11px] sm:text-sm font-bold text-[var(--accent-bright)] tabular-nums shrink-0">
                  {kpis.topProgress.progress.ovrDelta > 0
                    ? `▲+${kpis.topProgress.progress.ovrDelta}`
                    : `▲+${kpis.topProgress.progress.netStatSum}st`}
                </span>
              </div>
            ) : (
              <div className="mt-1 sm:mt-1.5 font-mono text-xs sm:text-sm font-bold text-[var(--text-muted)]">—</div>
            )}
          </div>

          {/* KPI 4: Energía media del XI */}
          <div
            data-testid="detailed-kpi-energy"
            className="px-2.5 py-2 sm:p-3 rounded-lg sm:rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)]/70 dark:border-[var(--border-inner)] min-w-0"
          >
            <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1 truncate">
                <BatteryCharging className="w-3 h-3 text-[var(--accent-bright)] shrink-0" />
                <span className="truncate">
                  <span className="sm:hidden">Energía XI</span>
                  <span className="hidden sm:inline">Energía media XI</span>
                </span>
              </span>
              <span className="font-mono text-[11px] font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                {kpis.xiEnergyAvg}%
              </span>
            </div>
            <div className="mt-1 sm:mt-2 flex items-center gap-2">
              <EnergyBar
                stamina={kpis.xiEnergyAvg}
                variant="table"
                className="flex-1 w-full"
                testId="detailed-kpi-energy-bar"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main Content: Desktop Table + Mobile 2-Level Cards (zero horizontal scroll) */}
      <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
        {/* Mobile Compact Single-Row Sort Bar (< md) */}
        <div className="md:hidden px-2.5 py-2 border-b border-[var(--border-inner)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto app-scrollbar min-w-0 flex-1 py-0.5">
            {MOBILE_SORT_OPTIONS.map((opt) => {
              const active = sortKey === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSortClick(opt.key)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/45 text-[var(--accent-bright)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            aria-label="Cambiar orden ascendente o descendente"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--bg-card)] border border-[var(--border-strong)] font-mono text-[10px] font-bold text-[var(--text-primary)] shrink-0 cursor-pointer"
          >
            <ArrowDownUp className="w-3 h-3 text-[var(--accent-bright)]" />
            <span>{sortDir === 'desc' ? '↓' : '↑'}</span>
          </button>
        </div>

        {/* Desktop Table (md+) */}
        <div className="hidden md:block overflow-x-auto app-scrollbar">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[11px] font-semibold text-[var(--text-muted)]">
                {renderSortHeader('default', 'Jugador', 'left', 'py-2.5 pl-4 pr-3')}
                {renderSortHeader('energy', 'Energía', 'left', 'py-2.5 px-2.5')}
                {renderSortHeader('progress', 'Progreso', 'left', 'py-2.5 px-2.5')}
                {renderSortHeader('goals', 'Goles', 'right', 'py-2.5 px-2.5')}
                {renderSortHeader('assists', 'Asist.', 'right', 'py-2.5 px-2.5')}
                {renderSortHeader('matchesPlayed', 'PJ', 'right', 'py-2.5 px-2.5')}
                {renderSortHeader('rating', 'Nota Media', 'right', 'py-2.5 pl-2.5 pr-4')}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-inner)]">
              {sortedRows.map((row) => {
                const { player: p, isStarter, slotPosition, breakdown, stats } = row;
                const tier = getTierFromOvr(p.ovr);
                const tierTheme = TIER_STYLES[tier];
                const rowEffects = getPlayerActiveConsumableEffects(p.id, activeConsumableEffects);
                const isGk = p.position === 'POR';
                const isClubPichichi = kpis.maxGoals > 0 && stats.goals === kpis.maxGoals;
                const isClubTopAssist = kpis.maxAssists > 0 && stats.assists === kpis.maxAssists;
                const outOfPos = isStarter && breakdown.isOutOfPosition;
                const isSevereOop =
                  breakdown.positionSeverity === 'severe' ||
                  breakdown.positionSeverity === 'critical';

                return (
                  <tr
                    key={p.id}
                    data-testid={`detailed-row-${p.id}`}
                    className={`${tierTheme.rowBg} transition-colors`}
                  >
                    {/* 1. Jugador */}
                    <td className="py-2.5 pl-4 pr-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PlayerAvatar
                          seed={p.avatarSeed}
                          tier={tier}
                          primaryColor={myClub.primaryColor}
                          secondaryColor={myClub.secondaryColor}
                          size={38}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <CountryFlag code={p.nationality} size={14} />
                            <span className="font-semibold text-sm text-[var(--text-primary)] truncate">
                              {p.name}
                            </span>
                            <PlayerStatusBadges player={p} compact />
                            {rowEffects.map((eff) => (
                              <ConsumableEffectMicroBadge key={eff.id} effect={eff} size={18} />
                            ))}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 flex-wrap text-[11px]">
                            <span
                              title={getPositionFullName(p.position)}
                              className="inline-block px-1.5 py-[1px] rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono text-[10px] font-bold text-[var(--text-primary)] cursor-help"
                            >
                              {p.position}
                            </span>
                            {outOfPos && (
                              <span
                                data-testid={`detailed-oop-badge-${p.id}`}
                                className={`inline-flex items-center px-1.5 py-[1px] rounded font-mono text-[10px] font-bold ${
                                  isSevereOop
                                    ? 'bg-[#FEE2E2] text-[#B91C1C] border border-[#EF4444]/60 dark:bg-[#991B1B]/40 dark:text-[#FCA5A5]'
                                    : 'bg-[#FEF3C7] text-[#B45309] border border-[#F59E0B]/60 dark:bg-[#B45309]/30 dark:text-[#FDE68A]'
                                }`}
                              >
                                en {slotPosition} -{breakdown.positionPenaltyPct}%
                              </span>
                            )}
                            <EffectiveOvrBadge
                              breakdown={breakdown}
                              playerName={p.name}
                              testId={`detailed-ovr-badge-${p.id}`}
                              badgeClassName={`inline-flex items-center font-mono text-[10px] font-bold px-1.5 py-[1px] rounded tabular-nums ${getOvrBadgeClass(
                                breakdown.effectiveOvr
                              )}`}
                            >
                              {breakdown.effectiveOvr}
                              {breakdown.effectiveOvr !== p.ovr && (
                                <span className="ml-0.5 opacity-75 font-normal">({p.ovr})</span>
                              )}
                            </EffectiveOvrBadge>
                            <span className={`text-[10px] font-semibold ${tierTheme.badgeText}`}>
                              {getTierLabel(tier)}
                            </span>
                            <span className="text-[var(--text-muted)]">·</span>
                            <span
                              className={`text-[10px] font-semibold ${
                                isStarter
                                  ? 'text-[var(--accent-bright)]'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              {isStarter ? 'Titular' : 'Suplente'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* 2. Energía (independent channel, never hidden by out-of-position) */}
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <EnergyBar
                        stamina={p.stamina}
                        variant="table"
                        className="w-20"
                        testId={`detailed-energy-${p.id}`}
                      />
                    </td>

                    {/* 3. Progreso inline + clickable Evolución de carrera popover */}
                    <td className="py-2.5 px-2.5">
                      {renderInlineProgress(row, false)}
                    </td>

                    {/* 4. Goles */}
                    <td className="py-2.5 px-2.5 text-right font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap">
                      {isGk && stats.goals === 0 ? (
                        <span className="text-[var(--text-muted)]">—</span>
                      ) : (
                        <span
                          className={`inline-flex items-center justify-end gap-1 px-2 py-0.5 rounded-md ${
                            isClubPichichi
                              ? 'bg-[#FEF3C7] text-[#854D0E] border border-[#F5C84B] dark:bg-[#EAB308]/20 dark:text-[#FDE047] dark:border-[#F5C542]/50 font-bold'
                              : stats.goals > 0
                                ? 'font-bold text-[var(--text-primary)]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          <span aria-hidden="true" className="text-[11px]">
                            ⚽
                          </span>
                          <span>{stats.goals}</span>
                        </span>
                      )}
                    </td>

                    {/* 5. Asistencias (exact football boot icon, never red 'A') */}
                    <td className="py-2.5 px-2.5 text-right font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap">
                      {isGk && stats.assists === 0 ? (
                        <span className="text-[var(--text-muted)]">—</span>
                      ) : (
                        <span
                          className={`inline-flex items-center justify-end gap-1 px-2 py-0.5 rounded-md ${
                            isClubTopAssist
                              ? 'bg-[#E0F2FE] text-[#0369A1] border border-[#7DD3FC] dark:bg-[#0284C7]/25 dark:text-[#38BDF8] dark:border-[#38BDF8]/50 font-bold'
                              : stats.assists > 0
                                ? 'font-bold text-[#0284C7] dark:text-[#38BDF8]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          <AssistBootIcon className="w-3.5 h-2.5" />
                          <span>{stats.assists}</span>
                        </span>
                      )}
                    </td>

                    {/* 6. PJ */}
                    <td className="py-2.5 px-2.5 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                      {stats.matchesPlayed}
                    </td>

                    {/* 7. Nota Media (+ GK clean sheets / saves context) */}
                    <td className="py-2.5 pl-2.5 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="inline-flex flex-col items-end">
                        {stats.averageRating !== null ? (
                          <span
                            title={
                              isGk
                                ? `Nota media: ${stats.averageRating.toFixed(1)} · ${stats.cleanSheets} porterías a cero · ${stats.saves} paradas`
                                : `Nota media en ${stats.matchesPlayed} ${stats.matchesPlayed === 1 ? 'partido' : 'partidos'}`
                            }
                            className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-xs ${getRatingBadgeClass(
                              stats.averageRating
                            )}`}
                          >
                            <Star className="w-2.5 h-2.5 opacity-80" />
                            <span>{stats.averageRating.toFixed(1)}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">—</span>
                        )}
                        {isGk && (stats.cleanSheets > 0 || stats.saves > 0) && (
                          <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            {stats.cleanSheets > 0 ? `${stats.cleanSheets} P0` : ''}
                            {stats.cleanSheets > 0 && stats.saves > 0 ? ' · ' : ''}
                            {stats.saves > 0 ? `🧤 ${stats.saves}` : ''}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile 2-Level Cards (< md, ZERO horizontal overflow at 375-412px) */}
        <div className="md:hidden divide-y divide-[var(--border-inner)]">
          {sortedRows.map((row) => {
            const { player: p, isStarter, slotPosition, breakdown, stats } = row;
            const tier = getTierFromOvr(p.ovr);
            const tierTheme = TIER_STYLES[tier];
            const ageStage = getPlayerAgeStage(p.age);
            const rowEffects = getPlayerActiveConsumableEffects(p.id, activeConsumableEffects);
            const isGk = p.position === 'POR';
            const isClubPichichi = kpis.maxGoals > 0 && stats.goals === kpis.maxGoals;
            const isClubTopAssist = kpis.maxAssists > 0 && stats.assists === kpis.maxAssists;
            const outOfPos = isStarter && breakdown.isOutOfPosition;
            const isSevereOop =
              breakdown.positionSeverity === 'severe' ||
              breakdown.positionSeverity === 'critical';

            return (
              <div
                key={p.id}
                data-testid={`detailed-mobile-card-${p.id}`}
                className={`p-3 space-y-2.5 ${tierTheme.rowBg}`}
              >
                {/* Level 1: Identity, Position/OVR, Starter/Bench & EnergyBar */}
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <PlayerAvatar
                      seed={p.avatarSeed}
                      tier={tier}
                      primaryColor={myClub.primaryColor}
                      secondaryColor={myClub.secondaryColor}
                      size={36}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 flex-wrap">
                        <CountryFlag code={p.nationality} size={13} showTooltip={false} />
                        <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {p.name}
                        </span>
                        <PlayerStatusBadges player={p} compact />
                        {rowEffects.map((eff) => (
                          <ConsumableEffectMicroBadge key={eff.id} effect={eff} size={16} />
                        ))}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 flex-wrap text-[10px]">
                        <span className="px-1.5 py-[1px] rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] font-mono font-bold text-[var(--text-primary)]">
                          {p.position}
                        </span>
                        {outOfPos && (
                          <span
                            className={`px-1 py-[1px] rounded font-mono font-bold ${
                              isSevereOop
                                ? 'bg-[#FEE2E2] text-[#B91C1C] border border-[#EF4444]/60 dark:bg-[#991B1B]/40 dark:text-[#FCA5A5]'
                                : 'bg-[#FEF3C7] text-[#B45309] border border-[#F59E0B]/60 dark:bg-[#B45309]/30 dark:text-[#FDE68A]'
                            }`}
                          >
                            {slotPosition} -{breakdown.positionPenaltyPct}%
                          </span>
                        )}
                        <span className="font-mono text-[var(--text-muted)]">
                          {p.age}a · {ageStage.shortLabel}
                        </span>
                        <span
                          className={`font-semibold ${
                            isStarter ? 'text-[var(--accent-bright)]' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          · {isStarter ? 'Titular' : 'Sup.'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right stack: Effective OVR + EnergyBar (always independent) */}
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <EffectiveOvrBadge
                      breakdown={breakdown}
                      playerName={p.name}
                      badgeClassName={`font-mono text-xs font-bold px-2 py-0.5 rounded-md tabular-nums ${getOvrBadgeClass(
                        breakdown.effectiveOvr
                      )}`}
                    />
                    <EnergyBar
                      stamina={p.stamina}
                      variant="table"
                      className="w-16"
                    />
                  </div>
                </div>

                {/* Level 2: Compact aligned chips for Progress, Goals, Assists (boot icon), PJ/Rating */}
                <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-[var(--border-inner)]">
                  {/* Progress chip (clickable for Evolución de carrera) */}
                  <div className="col-span-2 px-2 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)]/60 dark:border-[var(--border-inner)] flex flex-col justify-center min-w-0">
                    <div className="text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)] leading-none mb-1">
                      Progreso
                    </div>
                    <div className="min-w-0 overflow-hidden">
                      {renderInlineProgress(row, true)}
                    </div>
                  </div>

                  {/* Goals + Assists compact */}
                  <div className="px-2 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)]/60 dark:border-[var(--border-inner)] flex flex-col justify-center">
                    <div className="text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)] leading-none mb-1">
                      G / A
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                      <span
                        className={`inline-flex items-center gap-0.5 ${
                          isClubPichichi
                            ? 'font-bold text-[#CA8A04] dark:text-[#FDE047]'
                            : stats.goals > 0
                              ? 'font-bold text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <span aria-hidden="true" className="text-[10px]">
                          ⚽
                        </span>
                        {isGk && stats.goals === 0 ? '—' : stats.goals}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 ${
                          isClubTopAssist
                            ? 'font-bold text-[#0284C7] dark:text-[#38BDF8]'
                            : stats.assists > 0
                              ? 'font-bold text-[#0284C7] dark:text-[#38BDF8]'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <AssistBootIcon className="w-3 h-2" />
                        {isGk && stats.assists === 0 ? '—' : stats.assists}
                      </span>
                    </div>
                  </div>

                  {/* PJ / Nota */}
                  <div className="px-2 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)]/60 dark:border-[var(--border-inner)] flex flex-col justify-center">
                    <div className="text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)] leading-none mb-1">
                      PJ / Nota
                    </div>
                    <div className="flex items-center justify-between gap-1 font-mono text-[11px] tabular-nums">
                      <span className="text-[var(--text-secondary)]">{stats.matchesPlayed}</span>
                      {stats.averageRating !== null ? (
                        <span
                          className={`px-1 py-[1px] rounded text-[10px] leading-tight ${getRatingBadgeClass(
                            stats.averageRating
                          )}`}
                        >
                          {stats.averageRating.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </div>
                    {isGk && (stats.cleanSheets > 0 || stats.saves > 0) && (
                      <div className="mt-0.5 font-mono text-[9px] text-[var(--text-muted)] truncate">
                        {stats.cleanSheets}P0 · 🧤{stats.saves}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
