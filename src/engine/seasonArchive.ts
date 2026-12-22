import type {
  ArchivedClubRef,
  ArchivedMatch,
  ArchivedMatchGoal,
  ArchivedRound,
  ArchivedStandingRow,
  ArchivedStandingZone,
  ArchivedTopScorer,
  Club,
  ClubDivision,
  CountryCode,
  LeagueState,
  MatchRecord,
  Player,
  SeasonArchive,
} from '../types/game';
import {
  calculatePlayerTier,
  calculateTopScorers,
  resolveClubCrestConfig,
} from './calculations';
import {
  getClubDivision,
  getDivisionPromoRelegCount,
  getDivisionSize,
  getMatchDivision,
  isDivisionsLeague,
} from './calendarSlots';
import { DIVISIONS_CONFIG } from '../config/botScalingBalance';

const TOP_SCORERS_PER_DIVISION_LIMIT = 25;

/**
 * Resolves which completed season number to archive from `leagueState`:
 * - Right after `completeCurrentRound` closes a season (`status === 'offseason'`),
 *   `currentSeason` has already advanced to `T+1` while `T`'s matches live under `currentSeason - 1`.
 * - If invoked on an active/finished season state before rollover, uses `currentSeason`.
 */
export function resolveArchivedSeasonNumber(leagueState: LeagueState): number {
  const cur = Math.max(1, leagueState.currentSeason || 1);
  const hasCurFinished = leagueState.matches.some(
    (m) => m.season === cur && m.status === 'finished'
  );
  if (hasCurFinished) return cur;
  if (cur > 1) {
    const hasPrevFinished = leagueState.matches.some(
      (m) => m.season === cur - 1 && m.status === 'finished'
    );
    if (hasPrevFinished) return cur - 1;
  }
  return cur > 1 && leagueState.status === 'offseason' ? cur - 1 : cur;
}

/**
 * Pure, deterministic builder for a 100% self-contained `SeasonArchive` document
 * (stored in `leagues/{leagueId}/seasonArchives/{season}` or Demo localStorage).
 *
 * - Never emits `undefined` property values (safe for Firestore `tx.set`).
 * - Reconstructs played divisions and final standings strictly from the closed season's
 *   finished matches so promotions/relegations applied during rollover never corrupt
 *   the historical table.
 * - Accepts optional `preClosePlayers` (the player list immediately before season rollover)
 *   so retired players' exact position/nationality/age/ovr/avatarSeed are preserved in Pichichi.
 */
export function buildSeasonArchive(
  leagueState: LeagueState,
  archivedAt: number,
  preClosePlayers?: readonly Player[]
): SeasonArchive {
  const season = resolveArchivedSeasonNumber(leagueState);
  const divisionsMode = isDivisionsLeague(leagueState);
  const leagueStructure = divisionsMode ? 'divisions' : 'draft';
  const divisionSize = divisionsMode ? getDivisionSize(leagueState) : undefined;
  const promoRelegCount = divisionsMode ? getDivisionPromoRelegCount(divisionSize ?? 10) : 0;

  const seasonMatches: MatchRecord[] = leagueState.matches
    .filter((m) => m.season === season && m.status === 'finished')
    .sort((a, b) => a.round - b.round || a.scheduledAt - b.scheduledAt || a.id.localeCompare(b.id));

  // Reconstruct the exact division each club played in during `season` from finished matches
  const playedDivByClubId = new Map<string, ClubDivision>();
  const participatingClubIds = new Set<string>();
  for (const m of seasonMatches) {
    const div: ClubDivision = divisionsMode ? getMatchDivision(m) : 1;
    playedDivByClubId.set(m.homeClubId, div);
    playedDivByClubId.set(m.awayClubId, div);
    participatingClubIds.add(m.homeClubId);
    participatingClubIds.add(m.awayClubId);
  }

  // Approved clubs that competed in this season
  const clubById = new Map<string, Club>();
  for (const c of leagueState.clubs) {
    clubById.set(c.id, c);
  }

  const archivedClubs: ArchivedClubRef[] = leagueState.clubs
    .filter((c) => c.status === 'approved' && (participatingClubIds.size === 0 || participatingClubIds.has(c.id)))
    .map((c) => {
      const playedDiv: ClubDivision = divisionsMode
        ? (playedDivByClubId.get(c.id) ?? getClubDivision(c))
        : 1;
      const ref: ArchivedClubRef = {
        id: c.id,
        name: c.clubName,
        shortName: c.shortName,
        primaryColor: c.primaryColor,
        secondaryColor: c.secondaryColor,
        crest: resolveClubCrestConfig(c),
        division: playedDiv,
        isBot: Boolean(c.isBot),
      };
      if (!c.isBot && c.managerName) {
        ref.managerName = c.managerName;
      }
      return ref;
    });

  const archivedClubMap = new Map(archivedClubs.map((c) => [c.id, c]));

  // Compute exact final standings per division directly from `seasonMatches`
  // (falls back to club.standing if no finished matches exist in synthetic test cases)
  type AccRow = {
    clubId: string;
    division: ClubDivision;
    clubName: string;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    gf: number;
    ga: number;
    pts: number;
  };

  const accByClubId = new Map<string, AccRow>();
  for (const ref of archivedClubs) {
    const liveClub = clubById.get(ref.id);
    const useLiveFallback = seasonMatches.length === 0 && liveClub;
    accByClubId.set(ref.id, {
      clubId: ref.id,
      division: ref.division,
      clubName: ref.name,
      played: useLiveFallback ? liveClub.standing.played : 0,
      won: useLiveFallback ? liveClub.standing.wins : 0,
      drawn: useLiveFallback ? liveClub.standing.draws : 0,
      lost: useLiveFallback ? liveClub.standing.losses : 0,
      gf: useLiveFallback ? liveClub.standing.goalsFor : 0,
      ga: useLiveFallback ? liveClub.standing.goalsAgainst : 0,
      pts: useLiveFallback ? liveClub.standing.points : 0,
    });
  }

  for (const m of seasonMatches) {
    const h = accByClubId.get(m.homeClubId);
    const a = accByClubId.get(m.awayClubId);
    if (h) {
      h.played += 1;
      h.gf += m.homeScore;
      h.ga += m.awayScore;
      if (m.homeScore > m.awayScore) {
        h.won += 1;
        h.pts += 3;
      } else if (m.homeScore === m.awayScore) {
        h.drawn += 1;
        h.pts += 1;
      } else {
        h.lost += 1;
      }
    }
    if (a) {
      a.played += 1;
      a.gf += m.awayScore;
      a.ga += m.homeScore;
      if (m.awayScore > m.homeScore) {
        a.won += 1;
        a.pts += 3;
      } else if (m.awayScore === m.homeScore) {
        a.drawn += 1;
        a.pts += 1;
      } else {
        a.lost += 1;
      }
    }
  }

  const sortAccRows = (rows: AccRow[]): AccRow[] =>
    [...rows].sort((a, b) => {
      if (b.pts !== a.pts) return b.pts - a.pts;
      const gdA = a.gf - a.ga;
      const gdB = b.gf - b.ga;
      if (gdB !== gdA) return gdB - gdA;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return a.clubName.localeCompare(b.clubName);
    });

  const standings: ArchivedStandingRow[] = [];
  const divisionsToProcess: ClubDivision[] = divisionsMode ? [1, 2] : [1];
  let promotedClubIds: string[] = [];
  let relegatedClubIds: string[] = [];

  for (const div of divisionsToProcess) {
    const sorted = sortAccRows(
      Array.from(accByClubId.values()).filter((r) => r.division === div)
    );
    const divLen = sorted.length;
    sorted.forEach((row, idx) => {
      const pos = idx + 1;
      let zone: ArchivedStandingZone | undefined;
      if (divisionsMode) {
        if (div === 1) {
          if (pos === 1) {
            zone = 'champion';
          } else if (pos <= DIVISIONS_CONFIG.europeTopSlots) {
            zone = 'europe';
          } else if (divLen > promoRelegCount && pos > divLen - promoRelegCount) {
            zone = 'relegated';
          }
        } else {
          if (pos === 1) {
            zone = 'champion';
          } else if (pos <= promoRelegCount) {
            zone = 'promoted';
          }
        }
      } else if (pos === 1) {
        zone = 'champion';
      }

      const standingRow: ArchivedStandingRow = {
        division: div,
        position: pos,
        clubId: row.clubId,
        played: row.played,
        won: row.won,
        drawn: row.drawn,
        lost: row.lost,
        gf: row.gf,
        ga: row.ga,
        gd: row.gf - row.ga,
        pts: row.pts,
      };
      if (zone) {
        standingRow.zone = zone;
      }
      standings.push(standingRow);
    });

    if (divisionsMode) {
      if (div === 1 && divLen > promoRelegCount) {
        relegatedClubIds = sorted.slice(divLen - promoRelegCount).map((r) => r.clubId);
      } else if (div === 2) {
        promotedClubIds = sorted.slice(0, promoRelegCount).map((r) => r.clubId);
      }
    }
  }

  // Merge preClosePlayers (if supplied) with current players so retired scorers keep exact metadata
  const mergedPlayersById = new Map<string, Player>();
  for (const p of leagueState.players) {
    mergedPlayersById.set(p.id, p);
  }
  if (preClosePlayers) {
    for (const p of preClosePlayers) {
      // Prefer pre-rollover metadata (accurate age/OVR during the closed season & includes retirees)
      mergedPlayersById.set(p.id, p);
    }
  }
  const mergedPlayers = Array.from(mergedPlayersById.values());

  // Build rounds with matches, goals (minute, clubId, scorerName, assistName?, isPenalty?) & mvpName?
  const matchesByRound = new Map<number, ArchivedMatch[]>();
  for (const m of seasonMatches) {
    const div: ClubDivision = divisionsMode ? getMatchDivision(m) : 1;
    const goals: ArchivedMatchGoal[] = m.timeline
      .filter((ev) => (ev.kind === 'goal' || ev.kind === 'penalty_goal') && ev.team !== 'neutral')
      .map((ev) => {
        const clubId = ev.team === 'home' ? m.homeClubId : m.awayClubId;
        const matchedScorer = ev.playerId ? mergedPlayersById.get(ev.playerId) : undefined;
        const scorerName = ev.playerName || matchedScorer?.name || 'Jugador';
        const g: ArchivedMatchGoal = {
          minute: ev.minute,
          clubId,
          scorerName,
        };
        const matchedAssist = ev.assistPlayerId ? mergedPlayersById.get(ev.assistPlayerId) : undefined;
        const assistName = ev.assistPlayerName || matchedAssist?.name;
        if (assistName) {
          g.assistName = assistName;
        }
        if (ev.kind === 'penalty_goal' || ev.isPenalty) {
          g.isPenalty = true;
        }
        return g;
      });

    let mvpName: string | undefined;
    if (m.analytics?.mvpPlayerId) {
      const mvpRating = m.analytics.playerRatings.find(
        (r) => r.playerId === m.analytics!.mvpPlayerId
      );
      mvpName = mvpRating?.name || mergedPlayersById.get(m.analytics.mvpPlayerId)?.name;
    }

    const archivedMatch: ArchivedMatch = {
      id: m.id,
      division: div,
      homeClubId: m.homeClubId,
      awayClubId: m.awayClubId,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      goals,
    };
    if (m.forfeit) {
      archivedMatch.forfeit = true;
    }
    if (mvpName) {
      archivedMatch.mvpName = mvpName;
    }

    const bucket = matchesByRound.get(m.round);
    if (bucket) {
      bucket.push(archivedMatch);
    } else {
      matchesByRound.set(m.round, [archivedMatch]);
    }
  }

  const rounds: ArchivedRound[] = Array.from(matchesByRound.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([round, matches]) => ({ round, matches }));

  // Build Top 25 scorers per division using exact `calculateTopScorers` logic
  const topScorers: ArchivedTopScorer[] = [];
  for (const div of divisionsToProcess) {
    const rawScorers = calculateTopScorers(
      seasonMatches,
      leagueState.clubs,
      mergedPlayers,
      season,
      divisionsMode ? div : undefined
    ).slice(0, TOP_SCORERS_PER_DIVISION_LIMIT);

    for (const sc of rawScorers) {
      const liveP = sc.playerId ? mergedPlayersById.get(sc.playerId) : undefined;
      const ovr = liveP?.ovr ?? sc.ovr;
      const tier = calculatePlayerTier(ovr);
      const clubId = archivedClubMap.has(sc.clubId) ? sc.clubId : sc.clubId;
      topScorers.push({
        division: div,
        playerName: sc.playerName,
        clubId,
        position: sc.position,
        nationality: (liveP?.nationality ?? sc.nationality ?? 'ES') as CountryCode,
        age: typeof liveP?.age === 'number' && Number.isFinite(liveP.age)
          ? liveP.age
          : typeof sc.age === 'number' && Number.isFinite(sc.age)
            ? sc.age
            : 24,
        ovr,
        tier,
        avatarSeed: sc.avatarSeed,
        goals: sc.goals,
        matchesScored: sc.matchesScoredIn,
      });
    }
  }

  const archive: SeasonArchive = {
    version: 1,
    season,
    archivedAt: Math.round(archivedAt),
    leagueStructure,
    clubs: archivedClubs,
    standings,
    rounds,
    topScorers,
  };
  if (divisionsMode && divisionSize) {
    archive.divisionSize = divisionSize;
  }
  if (divisionsMode) {
    archive.promotionsRelegations = {
      promotedClubIds,
      relegatedClubIds,
    };
  }

  return archive;
}
