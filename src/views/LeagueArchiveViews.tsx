import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Award,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Info,
  Loader2,
  Star,
} from 'lucide-react';
import type {
  ArchivedClubRef,
  ArchivedMatch,
  ChampionRecord,
  Club,
  ClubDivision,
  SeasonArchive,
  SecondDivisionChampionRecord,
} from '../types/game';
import { getPositionFullName, getTierLabel } from '../engine/calculations';
import { getDivisionPromoRelegCount } from '../engine/calendarSlots';
import { DIVISIONS_CONFIG } from '../config/botScalingBalance';
import { ClubCrest } from '../components/ClubCrest';
import { CountryFlag } from '../components/CountryFlag';
import { CustomSelect } from '../components/CustomSelect';
import {
  getOvrBadgeClass,
  PlayerAvatar,
  TIER_STYLES,
} from '../components/PlayerAvatar';

interface ArchiveStatusBannerProps {
  season: number;
  currentSeason: number;
  onReturnToCurrent: () => void;
}

export const ArchiveStatusBanner: React.FC<ArchiveStatusBannerProps> = ({
  season,
  currentSeason,
  onReturnToCurrent,
}) => (
  <section
    data-testid="season-archive-banner"
    className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
  >
    <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm">
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-inner)] text-[var(--accent-bright)] shrink-0">
        <Archive className="w-3.5 h-3.5" />
      </span>
      <span className="font-semibold text-[var(--text-primary)] truncate">
        Archivo Histórico · Temporada {season}
      </span>
      <span className="hidden sm:inline text-xs text-[var(--text-muted)]">
        (Solo lectura)
      </span>
    </div>
    <button
      type="button"
      data-testid="archive-return-current"
      onClick={onReturnToCurrent}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer shrink-0"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      Volver a T{currentSeason}
    </button>
  </section>
);

export const ArchiveLoadingCard: React.FC<{ season: number }> = ({ season }) => (
  <section className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-8 flex flex-col items-center justify-center gap-2.5 text-center">
    <Loader2 className="w-6 h-6 animate-spin text-[var(--accent-bright)]" />
    <div className="text-sm font-semibold text-[var(--text-primary)]">
      Cargando archivo de la Temporada {season}...
    </div>
    <p className="text-xs text-[var(--text-muted)]">
      Consultando clasificación, calendario y goleadores históricos.
    </p>
  </section>
);

interface LegacyArchiveFallbackCardProps {
  season: number;
  currentSeason: number;
  champion?: ChampionRecord;
  secondDivisionChampion?: SecondDivisionChampionRecord;
  clubMap: ReadonlyMap<string, Club>;
  onReturnToCurrent: () => void;
}

export const LegacyArchiveFallbackCard: React.FC<LegacyArchiveFallbackCardProps> = ({
  season,
  currentSeason,
  champion,
  secondDivisionChampion,
  clubMap,
  onReturnToCurrent,
}) => {
  const liveChamp = champion?.clubId ? clubMap.get(champion.clubId) : undefined;
  const liveDiv2Champ = secondDivisionChampion?.clubId
    ? clubMap.get(secondDivisionChampion.clubId)
    : undefined;

  return (
    <section
      data-testid="legacy-archive-fallback"
      className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] flex items-center justify-center text-[var(--accent-bright)] shrink-0">
            <Info className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-2xl font-bold text-[var(--text-primary)] leading-tight">
              Temporada {season} · Resumen Histórico
            </h3>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
              Archivo completo de jornadas y clasificación disponible para temporadas cerradas a
              partir de esta actualización.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onReturnToCurrent}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Volver a T{currentSeason}
        </button>
      </div>

      {champion && (
        <div className="rounded-xl border border-[var(--border-inner)] bg-[var(--bg-elevated)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ClubCrest
              primaryColor={champion.primaryColor ?? liveChamp?.primaryColor ?? '#15803D'}
              secondaryColor={champion.secondaryColor ?? liveChamp?.secondaryColor ?? '#FDE047'}
              shortName={
                champion.shortName ??
                liveChamp?.shortName ??
                champion.clubName.slice(0, 3).toUpperCase()
              }
              crest={liveChamp?.crest}
              crestShape={liveChamp?.crestShape}
              crestPattern={liveChamp?.crestPattern}
              size={36}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wide text-[#CA8A04] dark:text-[#FDE047]">
                Campeón Temporada {season}
              </div>
              <div className="font-semibold text-sm sm:text-base text-[var(--text-primary)] truncate">
                {champion.clubName}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Mánager: {champion.managerName} ·{' '}
                <strong className="font-mono text-[var(--text-primary)]">{champion.points} pts</strong>
              </div>
            </div>
          </div>
          {champion.topScorerName && (
            <div className="inline-flex items-center gap-1.5 text-xs bg-[var(--bg-card)] border border-[var(--border-inner)] rounded-lg px-3 py-1.5 text-[var(--text-secondary)]">
              <Award className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FDE047]" />
              <span>
                Pichichi:{' '}
                <strong className="text-[var(--text-primary)]">{champion.topScorerName}</strong> (
                {champion.topScorerGoals ?? 0} goles)
              </span>
            </div>
          )}
        </div>
      )}

      {secondDivisionChampion && (
        <div className="rounded-xl border border-[var(--border-inner)] bg-[var(--bg-elevated)] p-4 space-y-2">
          <div className="flex items-center gap-3 min-w-0">
            <ClubCrest
              primaryColor={
                secondDivisionChampion.primaryColor ?? liveDiv2Champ?.primaryColor ?? '#15803D'
              }
              secondaryColor={
                secondDivisionChampion.secondaryColor ?? liveDiv2Champ?.secondaryColor ?? '#F8FAFC'
              }
              shortName={
                secondDivisionChampion.shortName ??
                liveDiv2Champ?.shortName ??
                secondDivisionChampion.clubName.slice(0, 3).toUpperCase()
              }
              crest={liveDiv2Champ?.crest}
              crestShape={liveDiv2Champ?.crestShape}
              crestPattern={liveDiv2Champ?.crestPattern}
              size={30}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wide text-[#15803D] dark:text-[#56D382]">
                Campeón 2ª División T{season}
              </div>
              <div className="font-semibold text-sm text-[var(--text-primary)] truncate">
                {secondDivisionChampion.clubName} · {secondDivisionChampion.points} pts
              </div>
            </div>
          </div>
          {secondDivisionChampion.promotedClubNames &&
            secondDivisionChampion.promotedClubNames.length > 0 && (
              <div className="text-xs text-[var(--text-secondary)]">
                <span className="font-semibold text-[#15803D] dark:text-[#56D382]">
                  ↑ Ascendidos:
                </span>{' '}
                {secondDivisionChampion.promotedClubNames.join(', ')}
              </div>
            )}
          {secondDivisionChampion.relegatedClubNames &&
            secondDivisionChampion.relegatedClubNames.length > 0 && (
              <div className="text-xs text-[var(--text-secondary)]">
                <span className="font-semibold text-[#DC2626] dark:text-[#F87171]">
                  ↓ Descendidos:
                </span>{' '}
                {secondDivisionChampion.relegatedClubNames.join(', ')}
              </div>
            )}
        </div>
      )}
    </section>
  );
};

interface ArchivedStandingsViewProps {
  archive: SeasonArchive;
  activeDivision: ClubDivision;
  myClubId: string;
}

export const ArchivedStandingsView: React.FC<ArchivedStandingsViewProps> = ({
  archive,
  activeDivision,
  myClubId,
}) => {
  const isDivisions = archive.leagueStructure === 'divisions';
  const promoRelegCount = isDivisions
    ? getDivisionPromoRelegCount(archive.divisionSize ?? 10)
    : 0;
  const clubById = useMemo(
    () => new Map<string, ArchivedClubRef>(archive.clubs.map((c) => [c.id, c])),
    [archive.clubs]
  );
  const rows = useMemo(
    () =>
      archive.standings
        .filter((r) => (isDivisions ? r.division === activeDivision : true))
        .sort((a, b) => a.position - b.position),
    [activeDivision, archive.standings, isDivisions]
  );

  const promotedClubs = (archive.promotionsRelegations?.promotedClubIds ?? [])
    .map((id) => clubById.get(id))
    .filter((c): c is ArchivedClubRef => Boolean(c));
  const relegatedClubs = (archive.promotionsRelegations?.relegatedClubIds ?? [])
    .map((id) => clubById.get(id))
    .filter((c): c is ArchivedClubRef => Boolean(c));

  return (
    <section
      data-testid="archive-standings-section"
      className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-inner)] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Clasificación Final{isDivisions ? ` · ${activeDivision}ª División` : ''} · Temporada{' '}
            {archive.season}
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Tabla oficial al cierre de la temporada {archive.season}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
          {isDivisions ? (
            activeDivision === 1 ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#CA8A04] dark:bg-[#FDE047]" /> Campeón
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] dark:bg-[#38BDF8]" /> Top{' '}
                  {DIVISIONS_CONFIG.europeTopSlots} Europa
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] dark:bg-[#F87171]" />{' '}
                  Descenso ({promoRelegCount})
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#CA8A04] dark:bg-[#FDE047]" />{' '}
                  Campeón 2ª
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#15803D] dark:bg-[#56D382]" />{' '}
                  Ascenso directo ({promoRelegCount})
                </span>
              </>
            )
          ) : (
            <>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#CA8A04] dark:bg-[#FDE047]" /> Campeón
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#15803D] dark:bg-[#56D382]" /> Podio
              </span>
            </>
          )}
        </div>
      </div>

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
            {rows.map((row) => {
              const club = clubById.get(row.clubId);
              const clubName = club?.name ?? row.clubId;
              const shortName = club?.shortName ?? clubName.slice(0, 3).toUpperCase();
              const isMine = row.clubId === myClubId;
              const isChampion = row.zone === 'champion' || row.position === 1;
              const isRelegated = row.zone === 'relegated';
              const isPromoted = row.zone === 'promoted';
              const isEurope = row.zone === 'europe';

              return (
                <tr
                  key={`${row.division}_${row.clubId}`}
                  className={
                    isMine
                      ? 'bg-[var(--bg-highlight)] font-semibold'
                      : isRelegated
                        ? 'bg-[#FEF2F2]/75 dark:bg-[#7F1D1D]/18'
                        : isChampion
                          ? 'bg-[#FFFDF2] dark:bg-[#EAB308]/10'
                          : isPromoted
                            ? 'bg-[#F0FDF4]/70 dark:bg-[#14532D]/18'
                            : 'hover:bg-[var(--bg-hover)]/40 transition-colors'
                  }
                >
                  <td className="py-2.5 pl-3 pr-1 sm:pl-4 sm:pr-2 font-mono text-xs tabular-nums">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-bold ${
                        isChampion
                          ? 'tier-ovr-gold'
                          : isRelegated
                            ? 'bg-[#FEE2E2] text-[#991B1B] dark:bg-[#991B1B]/45 dark:text-[#FCA5A5]'
                            : isPromoted
                              ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#3E8E52]/30 dark:text-[#56D382]'
                              : isEurope
                                ? 'bg-[#E0F2FE] text-[#0369A1] dark:bg-[#0C4A6E]/45 dark:text-[#38BDF8]'
                                : !isDivisions && row.position <= 3
                                  ? 'bg-[#DCFCE7] text-[#166534] dark:bg-[#3E8E52]/25 dark:text-[#56D382]'
                                  : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {row.position}
                    </span>
                  </td>
                  <td className="py-2.5 px-1.5 sm:px-2 min-w-0">
                    <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                      <ClubCrest
                        primaryColor={club?.primaryColor ?? '#15803D'}
                        secondaryColor={club?.secondaryColor ?? '#FDE047'}
                        shortName={shortName}
                        crest={club?.crest}
                        size={24}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[var(--text-primary)] truncate">{clubName}</div>
                        <div className="text-[10px] sm:text-[11px] font-normal text-[var(--text-muted)] truncate">
                          {club?.isBot ? 'Bot IA' : club?.managerName || 'Mánager'}
                          <span className="sm:hidden font-mono ml-1.5 opacity-80">
                            · {row.won}G-{row.drawn}E-{row.lost}P
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-1 sm:px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    {row.played}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--accent-bright)] hidden sm:table-cell">
                    {row.won}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--text-muted)] hidden sm:table-cell">
                    {row.drawn}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--danger-text)] hidden sm:table-cell">
                    {row.lost}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] hidden sm:table-cell">
                    {row.gf}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] hidden sm:table-cell">
                    {row.ga}
                  </td>
                  <td
                    className={`py-2.5 px-1 sm:px-2 text-right font-mono text-xs tabular-nums ${
                      row.gd > 0
                        ? 'text-[var(--accent-bright)]'
                        : row.gd < 0
                          ? 'text-[var(--danger-text)]'
                          : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {row.gd > 0 ? `+${row.gd}` : row.gd}
                  </td>
                  <td className="py-2.5 pl-1 pr-3 sm:pl-2 sm:pr-4 text-right font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {row.pts}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {isDivisions && (promotedClubs.length > 0 || relegatedClubs.length > 0) && (
        <div className="px-4 sm:px-5 py-3.5 border-t border-[var(--border-inner)] bg-[var(--bg-elevated)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          {promotedClubs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#15803D] dark:text-[#56D382]">
                ↑ Ascendidos a 1ª:
              </span>
              {promotedClubs.map((c) => (
                <span
                  key={`arch_up_${c.id}`}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-inner)] text-[var(--text-primary)] font-medium"
                >
                  <ClubCrest
                    primaryColor={c.primaryColor}
                    secondaryColor={c.secondaryColor}
                    shortName={c.shortName}
                    crest={c.crest}
                    size={16}
                  />
                  {c.name}
                </span>
              ))}
            </div>
          )}
          {relegatedClubs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#DC2626] dark:text-[#F87171]">
                ↓ Descendidos a 2ª:
              </span>
              {relegatedClubs.map((c) => (
                <span
                  key={`arch_dn_${c.id}`}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-inner)] text-[var(--text-primary)] font-medium"
                >
                  <ClubCrest
                    primaryColor={c.primaryColor}
                    secondaryColor={c.secondaryColor}
                    shortName={c.shortName}
                    crest={c.crest}
                    size={16}
                  />
                  {c.name}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

interface ArchivedCalendarViewProps {
  archive: SeasonArchive;
  activeDivision: ClubDivision;
  myClubId: string;
}

export const ArchivedCalendarView: React.FC<ArchivedCalendarViewProps> = ({
  archive,
  activeDivision,
  myClubId,
}) => {
  const isDivisions = archive.leagueStructure === 'divisions';
  const clubById = useMemo(
    () => new Map<string, ArchivedClubRef>(archive.clubs.map((c) => [c.id, c])),
    [archive.clubs]
  );
  const roundNumbers = useMemo(
    () => archive.rounds.map((r) => r.round).sort((a, b) => a - b),
    [archive.rounds]
  );
  const maxRound = roundNumbers[roundNumbers.length - 1] ?? 1;
  const minRound = roundNumbers[0] ?? 1;
  const [selectedRound, setSelectedRound] = useState<number>(maxRound);
  const [onlyMyMatches, setOnlyMyMatches] = useState(false);
  const [expandedMatchIds, setExpandedMatchIds] = useState<Record<string, boolean>>({});

  const effectiveRound = roundNumbers.includes(selectedRound) ? selectedRound : maxRound;

  const myClubPlayedInArchive = useMemo(
    () =>
      archive.rounds.some((r) =>
        r.matches.some((m) => m.homeClubId === myClubId || m.awayClubId === myClubId)
      ),
    [archive.rounds, myClubId]
  );

  const displayedMatches = useMemo((): { round: number; match: ArchivedMatch }[] => {
    if (onlyMyMatches) {
      const list: { round: number; match: ArchivedMatch }[] = [];
      for (const r of archive.rounds) {
        for (const m of r.matches) {
          if (m.homeClubId === myClubId || m.awayClubId === myClubId) {
            list.push({ round: r.round, match: m });
          }
        }
      }
      return list.sort((a, b) => a.round - b.round);
    }
    const targetRound = archive.rounds.find((r) => r.round === effectiveRound);
    if (!targetRound) return [];
    return targetRound.matches
      .filter((m) => (!isDivisions ? true : m.division === activeDivision))
      .sort((a, b) => {
        const aMine = a.homeClubId === myClubId || a.awayClubId === myClubId ? 0 : 1;
        const bMine = b.homeClubId === myClubId || b.awayClubId === myClubId ? 0 : 1;
        return aMine - bMine || a.id.localeCompare(b.id);
      })
      .map((match) => ({ round: targetRound.round, match }));
  }, [activeDivision, archive.rounds, effectiveRound, isDivisions, myClubId, onlyMyMatches]);

  const toggleExpand = (matchId: string) => {
    setExpandedMatchIds((prev) => ({ ...prev, [matchId]: !prev[matchId] }));
  };

  const myClubName = clubById.get(myClubId)?.name ?? 'Tu Club';

  return (
    <section
      data-testid="archive-calendar-section"
      className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl"
    >
      <div className="px-4 sm:px-5 py-4 border-b border-[var(--border-inner)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {!onlyMyMatches ? (
            <>
              <button
                type="button"
                disabled={effectiveRound <= minRound}
                onClick={() => setSelectedRound((r) => Math.max(minRound, r - 1))}
                aria-label="Jornada anterior"
                className="p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <CustomSelect
                ariaLabel="Seleccionar jornada archivada"
                compact
                className="min-w-[164px]"
                value={String(effectiveRound)}
                onChange={(v) => setSelectedRound(Number(v))}
                options={roundNumbers.map((r) => ({
                  value: String(r),
                  label: `Jornada ${r}`,
                  badge: r === maxRound ? 'Final' : undefined,
                }))}
              />
              <button
                type="button"
                disabled={effectiveRound >= maxRound}
                onClick={() => setSelectedRound((r) => Math.min(maxRound, r + 1))}
                aria-label="Jornada siguiente"
                className="p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Calendario T{archive.season} · {myClubName}
            </h3>
          )}
        </div>

        <div className="flex items-center gap-2">
          {myClubPlayedInArchive && (
            <button
              type="button"
              onClick={() => setOnlyMyMatches((v) => !v)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                onlyMyMatches
                  ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
              }`}
            >
              {onlyMyMatches ? 'Ver por jornadas' : 'Solo mis partidos'}
            </button>
          )}
        </div>
      </div>

      {displayedMatches.length === 0 ? (
        <div className="p-8 text-center text-sm text-[var(--text-muted)]">
          No hay partidos registrados en esta jornada archivada.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-inner)]">
          {displayedMatches.map(({ round, match }) => {
            const home = clubById.get(match.homeClubId);
            const away = clubById.get(match.awayClubId);
            const isMine = match.homeClubId === myClubId || match.awayClubId === myClubId;
            const isExpanded = Boolean(expandedMatchIds[match.id]);
            const homeGoals = match.goals
              .filter((g) => g.clubId === match.homeClubId)
              .sort((a, b) => a.minute - b.minute);
            const awayGoals = match.goals
              .filter((g) => g.clubId === match.awayClubId)
              .sort((a, b) => a.minute - b.minute);

            return (
              <div
                key={match.id}
                className={isMine ? 'bg-[var(--bg-highlight)]/70' : ''}
              >
                <button
                  type="button"
                  data-testid={`archive-match-row-${match.id}`}
                  aria-expanded={isExpanded}
                  onClick={() => toggleExpand(match.id)}
                  className="w-full px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left hover:bg-[var(--bg-hover)]/45 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between sm:justify-start gap-2 text-[11px] font-mono text-[var(--text-muted)] sm:w-28 shrink-0">
                    <span className="font-bold text-[var(--text-primary)]">J{round}</span>
                    {match.forfeit ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#FEE2E2] dark:bg-[#7F1D1D]/40 text-[#991B1B] dark:text-[#FCA5A5] text-[10px] font-bold">
                        Incomp.
                      </span>
                    ) : (
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {match.goals.length > 0
                          ? `${match.goals.length} ${match.goals.length === 1 ? 'gol' : 'goles'}`
                          : '0 goles'}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3 min-w-0">
                    <div className="flex items-center justify-end gap-2 min-w-0">
                      <span
                        className={`text-xs sm:text-sm truncate text-right ${
                          match.homeClubId === myClubId
                            ? 'font-bold text-[var(--accent-bright)]'
                            : 'font-medium text-[var(--text-primary)]'
                        }`}
                      >
                        {home?.name ?? match.homeClubId}
                      </span>
                      <ClubCrest
                        primaryColor={home?.primaryColor ?? '#15803D'}
                        secondaryColor={home?.secondaryColor ?? '#FDE047'}
                        shortName={home?.shortName ?? 'LOC'}
                        crest={home?.crest}
                        size={24}
                      />
                    </div>

                    <div className="px-2.5 py-1 rounded-md border bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-primary)] font-mono text-xs sm:text-sm font-bold tabular-nums text-center min-w-[60px]">
                      {match.homeScore} - {match.awayScore}
                      {match.penaltyShootout && (
                        <div className="text-[9px] font-semibold text-[var(--text-muted)] leading-none mt-0.5">
                          ({match.penaltyShootout.home}-{match.penaltyShootout.away} p.)
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 min-w-0">
                      <ClubCrest
                        primaryColor={away?.primaryColor ?? '#1D4ED8'}
                        secondaryColor={away?.secondaryColor ?? '#FEF08A'}
                        shortName={away?.shortName ?? 'VIS'}
                        crest={away?.crest}
                        size={24}
                      />
                      <span
                        className={`text-xs sm:text-sm truncate ${
                          match.awayClubId === myClubId
                            ? 'font-bold text-[var(--accent-bright)]'
                            : 'font-medium text-[var(--text-primary)]'
                        }`}
                      >
                        {away?.name ?? match.awayClubId}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)] sm:w-28 shrink-0">
                    <span>{isExpanded ? 'Ocultar' : 'Detalle'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div
                    data-testid={`archive-match-detail-${match.id}`}
                    className="px-4 sm:px-5 pb-4 pt-1 bg-[var(--bg-elevated)]/60 border-t border-[var(--border-inner)]/70 space-y-2.5 text-xs"
                  >
                    {match.forfeit ? (
                      <p className="text-[var(--text-secondary)] py-1">
                        Resultado 0–3 / 3–0 decretado por incomparecencia reglamentaria.
                      </p>
                    ) : match.goals.length === 0 ? (
                      <p className="text-[var(--text-muted)] py-1 text-center">
                        Empate sin goles.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1">
                          <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold">
                            {home?.name ?? 'Local'}
                          </div>
                          {homeGoals.length === 0 ? (
                            <div className="text-[11px] text-[var(--text-muted)]">Sin goles</div>
                          ) : (
                            homeGoals.map((g, idx) => (
                              <div
                                key={`hg_${idx}_${g.minute}_${g.scorerName}`}
                                className="flex flex-wrap items-center gap-1.5 text-[var(--text-primary)]"
                              >
                                <span className="font-mono text-[11px] font-bold text-[var(--accent-bright)] w-7">
                                  {g.minute}&apos;
                                </span>
                                <span className="font-semibold">{g.scorerName}</span>
                                {g.isPenalty && (
                                  <span className="text-[10px] font-mono px-1 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-inner)] text-[var(--text-secondary)]">
                                    (p.)
                                  </span>
                                )}
                                {g.assistName && (
                                  <span className="text-[11px] text-[var(--text-muted)]">
                                    · asist. {g.assistName}
                                  </span>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                        <div className="space-y-1">
                          <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold">
                            {away?.name ?? 'Visitante'}
                          </div>
                          {awayGoals.length === 0 ? (
                            <div className="text-[11px] text-[var(--text-muted)]">Sin goles</div>
                          ) : (
                            awayGoals.map((g, idx) => (
                              <div
                                key={`ag_${idx}_${g.minute}_${g.scorerName}`}
                                className="flex flex-wrap items-center gap-1.5 text-[var(--text-primary)]"
                              >
                                <span className="font-mono text-[11px] font-bold text-[var(--accent-bright)] w-7">
                                  {g.minute}&apos;
                                </span>
                                <span className="font-semibold">{g.scorerName}</span>
                                {g.isPenalty && (
                                  <span className="text-[10px] font-mono px-1 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-inner)] text-[var(--text-secondary)]">
                                    (p.)
                                  </span>
                                )}
                                {g.assistName && (
                                  <span className="text-[11px] text-[var(--text-muted)]">
                                    · asist. {g.assistName}
                                  </span>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {match.mvpName && (
                      <div className="pt-1.5 border-t border-[var(--border-inner)]/60 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                        <Star className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FDE047] fill-current shrink-0" />
                        <span>
                          MVP del partido:{' '}
                          <strong className="text-[var(--text-primary)]">{match.mvpName}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

interface ArchivedTopScorersViewProps {
  archive: SeasonArchive;
  activeDivision: ClubDivision;
}

export const ArchivedTopScorersView: React.FC<ArchivedTopScorersViewProps> = ({
  archive,
  activeDivision,
}) => {
  const isDivisions = archive.leagueStructure === 'divisions';
  const clubById = useMemo(
    () => new Map<string, ArchivedClubRef>(archive.clubs.map((c) => [c.id, c])),
    [archive.clubs]
  );
  const scorers = useMemo(
    () =>
      archive.topScorers.filter((sc) => (!isDivisions ? true : sc.division === activeDivision)),
    [activeDivision, archive.topScorers, isDivisions]
  );

  return (
    <section
      data-testid="archive-scorers-section"
      className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-4 border-b border-[var(--border-inner)]">
        <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
          Máximos Goleadores{isDivisions ? ` · ${activeDivision}ª División` : ''} · Temporada{' '}
          {archive.season}
        </h3>
        <p className="text-xs text-[var(--text-secondary)]">
          Tabla final de Pichichi de la temporada {archive.season}.
        </p>
      </div>

      {scorers.length === 0 ? (
        <div className="p-8 text-center text-sm text-[var(--text-muted)]">
          No se registraron goleadores en esta división durante la Temporada {archive.season}.
        </div>
      ) : (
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
              {scorers.slice(0, 25).map((sc, idx) => {
                const rank = idx + 1;
                const club = clubById.get(sc.clubId);
                const tierTheme = TIER_STYLES[sc.tier];
                return (
                  <tr
                    key={`${sc.division}_${sc.clubId}_${sc.playerName}_${idx}`}
                    className={`${tierTheme.rowBg} transition-colors`}
                  >
                    <td className="py-2.5 pl-3 pr-1 sm:pl-4 sm:pr-2 font-mono text-xs tabular-nums">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-bold ${
                          rank === 1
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
                          tier={sc.tier}
                          primaryColor={club?.primaryColor ?? '#15803D'}
                          secondaryColor={club?.secondaryColor ?? '#FDE047'}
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
                            {` · ${sc.age}a`}
                            <span className="hidden sm:inline">
                              {' · '}
                              <span className={`font-semibold ${tierTheme.badgeText}`}>
                                {getTierLabel(sc.tier)}
                              </span>
                            </span>
                            <span className="sm:hidden"> · {club?.name ?? sc.clubId}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 hidden sm:table-cell">
                      <div className="flex items-center gap-2 min-w-0">
                        <ClubCrest
                          primaryColor={club?.primaryColor ?? '#15803D'}
                          secondaryColor={club?.secondaryColor ?? '#FDE047'}
                          shortName={club?.shortName ?? 'CLB'}
                          crest={club?.crest}
                          size={22}
                        />
                        <span className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[110px] sm:max-w-none">
                          {club?.name ?? sc.clubId}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5 sm:px-2 text-right font-mono text-xs tabular-nums">
                      <span
                        className={`inline-block px-1.5 sm:px-2 py-0.5 rounded ${getOvrBadgeClass(sc.ovr)}`}
                      >
                        {sc.ovr}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] hidden sm:table-cell">
                      {sc.matchesScored}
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
      )}
    </section>
  );
};
