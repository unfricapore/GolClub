import type { Club, ClubDivision, LeagueState, Player, PlayerStats, Position } from '../types/game';
import {
  calculateMarketValue,
  calculatePlayerOvr,
  calculatePlayerTier,
  calculateSeasonSalary,
  clampStat,
  getEffectiveOvr,
  getPositionLine,
  getStatPriorityForPosition,
  isPlayerProtectedRookie,
  LINE_SUBPOSITIONS,
  FORMATIONS,
} from './calculations';
import {
  buildAutoLineup,
  createSeededRng,
  generatePlayerForTargetOvr,
} from './generators';
import { BOT_SCALING_CONFIG } from '../config/botScalingBalance';
import { getClubDivision, isDivisionsLeague } from './calendarSlots';

/**
 * Computes a club's effective starting XI average OVR using its optimal Auto-11 lineup
 * (incorporating position compatibility penalties for realistic strength comparison).
 */
export function computeClubStartingXiAvgOvr(club: Club, players: readonly Player[]): number {
  const squad = players.filter((p) => p.ownerClubId === club.id);
  if (squad.length === 0) return BOT_SCALING_CONFIG.ovrMin;

  const lineup = buildAutoLineup(squad, club.tactics.formation);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const slots = FORMATIONS[club.tactics.formation]?.slots ?? FORMATIONS['4-4-2'].slots;
  const starterIds = lineup.starterIds.slice(0, slots.length);
  if (starterIds.length === 0) return BOT_SCALING_CONFIG.ovrMin;

  let total = 0;
  starterIds.forEach((id, idx) => {
    const p = byId.get(id);
    if (!p) return;
    total += getEffectiveOvr(p, slots[idx]?.position ?? p.position);
  });
  return total / starterIds.length;
}

function clampOvr(val: number): number {
  return Math.max(BOT_SCALING_CONFIG.ovrMin, Math.min(BOT_SCALING_CONFIG.ovrMax, Math.round(val)));
}

/**
 * Computes `avgHumanOvr` with the anti-rookie safeguard:
 * Excludes any T2+ newcomer human club (`joinedSeason === completedSeason`) whose XI OVR
 * lags more than `newcomerLagThresholdOvr` below the veteran human average so a newly arrived
 * human manager never drags AI Bot difficulty down.
 */
export function computeFilteredAvgHumanXiOvr(
  humanClubs: readonly Club[],
  players: readonly Player[],
  completedSeason: number
): { avgOvr: number | null; includedClubIds: string[]; excludedNewcomerIds: string[] } {
  if (humanClubs.length === 0) {
    return { avgOvr: null, includedClubIds: [], excludedNewcomerIds: [] };
  }

  const measured = humanClubs.map((club) => ({
    club,
    xiOvr: computeClubStartingXiAvgOvr(club, players),
    isNewcomer: completedSeason > 1 && (club.joinedSeason ?? 1) >= completedSeason,
  }));

  const veterans = measured.filter((m) => !m.isNewcomer);
  if (veterans.length === 0) {
    const sum = measured.reduce((acc, m) => acc + m.xiOvr, 0);
    return {
      avgOvr: sum / measured.length,
      includedClubIds: measured.map((m) => m.club.id),
      excludedNewcomerIds: [],
    };
  }

  const veteranAvg = veterans.reduce((acc, m) => acc + m.xiOvr, 0) / veterans.length;
  const included: typeof measured = [];
  const excludedIds: string[] = [];

  for (const m of measured) {
    if (m.isNewcomer && m.xiOvr < veteranAvg - BOT_SCALING_CONFIG.newcomerLagThresholdOvr) {
      excludedIds.push(m.club.id);
    } else {
      included.push(m);
    }
  }

  const avg = included.reduce((acc, m) => acc + m.xiOvr, 0) / Math.max(1, included.length);
  return {
    avgOvr: avg,
    includedClubIds: included.map((m) => m.club.id),
    excludedNewcomerIds: excludedIds,
  };
}

function pickSummerSigningAge(rng: () => number, position: Position): number {
  const minAge = BOT_SCALING_CONFIG.signingMinAge;
  const maxAge = position === 'POR' ? BOT_SCALING_CONFIG.signingMaxAge : BOT_SCALING_CONFIG.signingMaxAge;
  return minAge + Math.floor(rng() * (maxAge - minAge + 1));
}

function nudgeYoungBotPlayer(
  player: Player,
  deltaSteps: number,
  rng: () => number
): Player {
  const clampedSteps = Math.max(
    -BOT_SCALING_CONFIG.youngOrganicMaxDelta,
    Math.min(BOT_SCALING_CONFIG.youngOrganicMaxDelta, Math.round(deltaSteps))
  );
  if (clampedSteps === 0) return player;

  const priority = getStatPriorityForPosition(player.position);
  const updatedStats: PlayerStats = { ...player.stats };
  const dir = clampedSteps > 0 ? 1 : -1;
  const steps = Math.abs(clampedSteps);

  for (let s = 0; s < steps; s++) {
    const k1 = priority[s % priority.length];
    const k2 = priority[(s + 1) % priority.length];
    updatedStats[k1] = clampStat(updatedStats[k1] + dir * (rng() < 0.6 ? 2 : 1));
    if (k2 !== k1) {
      updatedStats[k2] = clampStat(updatedStats[k2] + dir);
    }
  }

  const nextOvr = calculatePlayerOvr(player.position, updatedStats);
  return {
    ...player,
    stats: updatedStats,
    ovr: nextOvr,
    tier: calculatePlayerTier(nextOvr),
    marketValue: calculateMarketValue(nextOvr),
    seasonSalary: calculateSeasonSalary(nextOvr),
  };
}

function pickNeededLinePosition(squad: readonly Player[], rng: () => number): Position | null {
  const counts = {
    POR: squad.filter((p) => p.position === 'POR').length,
    DEF: squad.filter((p) => getPositionLine(p.position) === 'DEF').length,
    MED: squad.filter((p) => getPositionLine(p.position) === 'MED').length,
    DEL: squad.filter((p) => getPositionLine(p.position) === 'DEL').length,
  };
  if (counts.POR < BOT_SCALING_CONFIG.minCoverageByLine.POR) return 'POR';
  if (counts.DEF < BOT_SCALING_CONFIG.minCoverageByLine.DEF) {
    const opts = LINE_SUBPOSITIONS.DEF;
    return opts[Math.floor(rng() * opts.length)];
  }
  if (counts.MED < BOT_SCALING_CONFIG.minCoverageByLine.MED) {
    const opts = LINE_SUBPOSITIONS.MED;
    return opts[Math.floor(rng() * opts.length)];
  }
  if (counts.DEL < BOT_SCALING_CONFIG.minCoverageByLine.DEL) {
    const opts = LINE_SUBPOSITIONS.DEL;
    return opts[Math.floor(rng() * opts.length)];
  }
  return null;
}

export interface BotSummerMarketClubSummary {
  clubId: string;
  division: ClubDivision;
  ovrBefore: number;
  targetOvr: number;
  ovrAfter: number;
  signingsCount: number;
  youngAdjustedCount: number;
}

export interface BotSummerMarketResult {
  clubs: Club[];
  players: Player[];
  scaledClubCount: number;
  globalDelta: number;
  avgHumanOvr: number | null;
  avgBot1stOvr: number;
  excludedNewcomerIds: string[];
  summaries: BotSummerMarketClubSummary[];
}

/**
 * Automatic Offseason AI Bot Scaling ("Mercado de Verano de Bots") — ALWAYS ACTIVE across
 * Divisions Mode, Draft Mode, and migrated legacy leagues.
 *
 * Replaces `applyBotLowerTableBoost` uniformly:
 * - Computes `globalDelta = Math.round((avgHumanOvr - avgBotOvr) * 0.70)` (works both up & down).
 * - Preserves natural hierarchy among AI Bots via `botCurrentOvr + globalDelta + profileMod`.
 * - In Divisions Mode, anchors 2ª División Bots 7..9 OVR below 1ª División while keeping internal variety.
 * - Executes realistically via Summer Transfers (replacing weak/veteran >=31y non-protected players with
 *   19..30y signings) + small organic adjustments (±1..±3) for young core (<=26y).
 * - Strictly protects `isFranchisePlayer` & active `isRookie` contracts and recalculates `seasonSalary`.
 */
export function runOffseasonBotSummerMarket(params: {
  clubs: Club[];
  players: Player[];
  league: Pick<LeagueState, 'id' | 'leagueStructure'>;
  completedSeason: number;
  /** Optional rank order (1-based) per clubId from the season that just ended (for top/mid/bottom profile mod). */
  rankByClubId?: ReadonlyMap<string, number>;
  /** Optional division size (count of clubs in the club's completed division) for tier buckets. */
  divisionClubCountById?: ReadonlyMap<string, number>;
  /** Optional set of clubIds that just promoted into 1ª División (treated as lower-profile newcomers in 1ª). */
  promotedClubIds?: ReadonlySet<string>;
  seedSuffix?: string;
}): BotSummerMarketResult {
  const {
    clubs,
    players,
    league,
    completedSeason,
    rankByClubId,
    divisionClubCountById,
    promotedClubIds,
    seedSuffix = '',
  } = params;

  const approvedClubs = clubs.filter((c) => c.status === 'approved');
  const divisionsMode = isDivisionsLeague(league);
  const botClubs = approvedClubs.filter((c) => c.isBot);
  if (botClubs.length === 0) {
    return {
      clubs,
      players,
      scaledClubCount: 0,
      globalDelta: 0,
      avgHumanOvr: null,
      avgBot1stOvr: 0,
      excludedNewcomerIds: [],
      summaries: [],
    };
  }

  const botsDiv1 = divisionsMode
    ? botClubs.filter((c) => getClubDivision(c) === 1)
    : botClubs;
  const botsDiv2 = divisionsMode
    ? botClubs.filter((c) => getClubDivision(c) === 2)
    : [];

  const avgBot1stOvr =
    botsDiv1.length > 0
      ? botsDiv1.reduce((acc, c) => acc + computeClubStartingXiAvgOvr(c, players), 0) / botsDiv1.length
      : botClubs.reduce((acc, c) => acc + computeClubStartingXiAvgOvr(c, players), 0) / botClubs.length;

  const avgBot2ndOvr =
    botsDiv2.length > 0
      ? botsDiv2.reduce((acc, c) => acc + computeClubStartingXiAvgOvr(c, players), 0) / botsDiv2.length
      : Math.max(BOT_SCALING_CONFIG.ovrMin, avgBot1stOvr - 8);

  const humansDiv1 = divisionsMode
    ? approvedClubs.filter((c) => !c.isBot && getClubDivision(c) === 1)
    : approvedClubs.filter((c) => !c.isBot);
  const humansDiv2 = divisionsMode
    ? approvedClubs.filter((c) => !c.isBot && getClubDivision(c) === 2)
    : [];

  let avgHumanOvr: number | null = null;
  let excludedNewcomerIds: string[] = [];

  if (humansDiv1.length > 0) {
    const res = computeFilteredAvgHumanXiOvr(humansDiv1, players, completedSeason);
    avgHumanOvr = res.avgOvr;
    excludedNewcomerIds = res.excludedNewcomerIds;
  } else if (divisionsMode && humansDiv2.length > 0) {
    // All humans started "Desde Abajo" in 2ª División: project 1ª División reference with +8 category offset
    // without ever sinking 1ª División below its natural level.
    const res2 = computeFilteredAvgHumanXiOvr(humansDiv2, players, completedSeason);
    excludedNewcomerIds = res2.excludedNewcomerIds;
    if (res2.avgOvr !== null) {
      avgHumanOvr = Math.min(BOT_SCALING_CONFIG.ovrMax, Math.max(avgBot1stOvr, res2.avgOvr + 8));
    }
  }

  const globalDelta =
    avgHumanOvr !== null
      ? Math.round((avgHumanOvr - avgBot1stOvr) * BOT_SCALING_CONFIG.scalingFactor)
      : 0;

  const firstDivScaledAnchor = clampOvr(avgBot1stOvr + globalDelta);
  const rng = createSeededRng(`bot_summer_${league.id}_s${completedSeason}${seedSuffix}`);
  const usedNames = new Set(players.map((p) => p.name.toLowerCase()));

  let nextPlayers = [...players];
  let nextClubs = [...clubs];
  const summaries: BotSummerMarketClubSummary[] = [];

  // Process 1ª División Bots FIRST so 2ª División Bots anchor 7..9 OVR below the actual scaled 1ª average
  const orderedBotClubs = divisionsMode ? [...botsDiv1, ...botsDiv2] : botClubs;
  let actualDiv1SumAfter = 0;
  let actualDiv1CountAfter = 0;

  for (const club of orderedBotClubs) {
    const clubDiv = divisionsMode ? getClubDivision(club) : 1;
    const ovrBefore = computeClubStartingXiAvgOvr(club, nextPlayers);

    // Deterministic profile modifier based on season rank (or promoted newcomer status)
    const finishRank = rankByClubId?.get(club.id);
    const totalInDiv = divisionClubCountById?.get(club.id) ?? (divisionsMode ? Math.max(10, botsDiv1.length + humansDiv1.length) : approvedClubs.length);
    let profileMod = 0;
    if (promotedClubIds?.has(club.id)) {
      profileMod =
        BOT_SCALING_CONFIG.profileModifiers.bottomZoneMin +
        Math.floor(
          rng() *
            (BOT_SCALING_CONFIG.profileModifiers.bottomZoneMax -
              BOT_SCALING_CONFIG.profileModifiers.bottomZoneMin +
              1)
        );
    } else if (typeof finishRank === 'number' && totalInDiv > 0) {
      const ratio = finishRank / totalInDiv;
      if (ratio <= 0.34) {
        profileMod =
          BOT_SCALING_CONFIG.profileModifiers.topZoneMin +
          Math.floor(
            rng() *
              (BOT_SCALING_CONFIG.profileModifiers.topZoneMax -
                BOT_SCALING_CONFIG.profileModifiers.topZoneMin +
                1)
          );
      } else if (ratio >= 0.67) {
        profileMod =
          BOT_SCALING_CONFIG.profileModifiers.bottomZoneMin +
          Math.floor(
            rng() *
              (BOT_SCALING_CONFIG.profileModifiers.bottomZoneMax -
                BOT_SCALING_CONFIG.profileModifiers.bottomZoneMin +
                1)
          );
      }
    } else {
      // Deterministic gentle spread when no rank table is supplied
      const roll = rng();
      profileMod = roll < 0.33 ? -2 : roll > 0.66 ? 2 : 0;
    }

    let targetOvr: number;
    if (divisionsMode && clubDiv === 2) {
      const gap =
        BOT_SCALING_CONFIG.secondDivisionGapMin +
        Math.floor(
          rng() *
            (BOT_SCALING_CONFIG.secondDivisionGapMax - BOT_SCALING_CONFIG.secondDivisionGapMin + 1)
        );
      const effectiveDiv1Anchor =
        actualDiv1CountAfter > 0 ? actualDiv1SumAfter / actualDiv1CountAfter : firstDivScaledAnchor;
      const div2Anchor = effectiveDiv1Anchor - gap;
      const relHierarchy = Math.max(-4, Math.min(4, Math.round(ovrBefore - avgBot2ndOvr)));
      targetOvr = clampOvr(div2Anchor + relHierarchy + Math.round(profileMod * 0.7));
    } else {
      targetOvr = clampOvr(ovrBefore + globalDelta + profileMod);
    }

    const gapToTarget = targetOvr - ovrBefore;
    let botSquad = nextPlayers.filter((p) => p.ownerClubId === club.id);
    const protectedSet = new Set(
      botSquad
        .filter((p) => Boolean(p.isFranchisePlayer) || isPlayerProtectedRookie(p))
        .map((p) => p.id)
    );

    const eligibleForTransfer = botSquad.filter((p) => !protectedSet.has(p.id));
    let signingsCount = 0;
    let youngAdjustedCount = 0;

    // 1. Summer Market Transfers: replace weakest/veteran (>=31y) non-protected players with realistic 19..30y signings
    const absGap = Math.abs(gapToTarget);
    const desiredTransfers =
      absGap >= 11
        ? Math.min(10, Math.round(absGap * 0.65))
        : absGap >= 7
          ? Math.max(BOT_SCALING_CONFIG.maxTransfersPerBot, 7)
          : absGap >= 4.5
            ? 5
            : absGap >= 2.5
              ? 4
              : absGap >= 1.2
                ? 3
                : BOT_SCALING_CONFIG.minTransfersPerBot;

    const transferCandidates = [...eligibleForTransfer].sort((a, b) => {
      if (gapToTarget >= 0) {
        // Scaling up: replace veterans (>=31y) & lowest-OVR players first
        const aVet = a.age >= BOT_SCALING_CONFIG.veteranReplacementMinAge ? 0 : 1;
        const bVet = b.age >= BOT_SCALING_CONFIG.veteranReplacementMinAge ? 0 : 1;
        if (aVet !== bVet) return aVet - bVet;
        return a.ovr - b.ovr || b.age - a.age;
      }
      // Scaling down: sell oldest/highest-OVR non-protected players & sign slightly younger/cheaper replacements
      const aVet = a.age >= BOT_SCALING_CONFIG.veteranReplacementMinAge ? 0 : 1;
      const bVet = b.age >= BOT_SCALING_CONFIG.veteranReplacementMinAge ? 0 : 1;
      if (aVet !== bVet) return aVet - bVet;
      return b.ovr - a.ovr || b.age - a.age;
    });

    const toReplace = transferCandidates.slice(
      0,
      Math.min(desiredTransfers, Math.max(0, eligibleForTransfer.length - 2))
    );
    const replacedIds = new Set(toReplace.map((p) => p.id));

    if (toReplace.length > 0) {
      // Remove replaced players from botSquad & nextPlayers
      const keptSquad = botSquad.filter((p) => !replacedIds.has(p.id));
      nextPlayers = nextPlayers.filter((p) => !replacedIds.has(p.id));

      const signedPlayers: Player[] = [];
      for (let i = 0; i < toReplace.length; i++) {
        const outgoing = toReplace[i];
        const currentCombined = [...keptSquad, ...signedPlayers];
        const neededPos = pickNeededLinePosition(currentCombined, rng);
        const pos: Position = neededPos ?? outgoing.position;

        // Calibrate signing OVR so the resulting XI lands right near `targetOvr`
        const jitter = Math.round((rng() * 2 - 1) * 2.5);
        const signingBias =
          gapToTarget > 2
            ? Math.min(6, Math.round(gapToTarget * 0.4))
            : gapToTarget < -2
              ? Math.max(-6, Math.round(gapToTarget * 0.4))
              : 0;
        const signingTargetOvr = clampOvr(targetOvr + signingBias + jitter);
        const rawSigning = generatePlayerForTargetOvr(
          `bsm_s${completedSeason + 1}_${club.id}_${i + 1}_${Math.floor(rng() * 9999)}`,
          club.id,
          pos,
          signingTargetOvr,
          rng,
          usedNames
        );
        const realisticAge = pickSummerSigningAge(rng, pos);
        const cleanSigning: Player = {
          ...rawSigning,
          age: realisticAge,
          seasonSalary: calculateSeasonSalary(rawSigning.ovr),
        };
        signedPlayers.push(cleanSigning);
        signingsCount++;
      }

      botSquad = [...keptSquad, ...signedPlayers];
      nextPlayers = [...nextPlayers, ...signedPlayers];
    }

    // 2. Organic young-core progression / trim (<= 26y, non-protected, capped strictly at ±1..±3)
    const midXi = computeClubStartingXiAvgOvr(club, nextPlayers);
    const remainingGap = targetOvr - midXi;
    if (Math.abs(remainingGap) >= 1.0) {
      const youngEligible = botSquad
        .filter(
          (p) =>
            !protectedSet.has(p.id) &&
            p.age <= BOT_SCALING_CONFIG.youngOrganicMaxAge &&
            !p.id.startsWith(`bsm_s${completedSeason + 1}_`)
        )
        .sort((a, b) => (remainingGap > 0 ? a.ovr - b.ovr : b.ovr - a.ovr));

      const maxYoungToAdjust = Math.min(youngEligible.length, 4);
      const stepMag = Math.min(
        BOT_SCALING_CONFIG.youngOrganicMaxDelta,
        Math.max(1, Math.round(Math.abs(remainingGap) * 0.45))
      );
      const signedSteps = remainingGap > 0 ? stepMag : -stepMag;

      const updatedById = new Map<string, Player>();
      for (let i = 0; i < maxYoungToAdjust; i++) {
        const orig = youngEligible[i];
        const nudged = nudgeYoungBotPlayer(orig, signedSteps, rng);
        if (nudged !== orig) {
          updatedById.set(orig.id, nudged);
          youngAdjustedCount++;
        }
      }
      if (updatedById.size > 0) {
        nextPlayers = nextPlayers.map((p) => updatedById.get(p.id) ?? p);
        botSquad = botSquad.map((p) => updatedById.get(p.id) ?? p);
      }
    }

    // 3. Refresh Bot Auto-11 lineup cleanly
    const refreshed = buildAutoLineup(botSquad, club.tactics.formation);
    const updatedClub: Club = {
      ...club,
      tactics: {
        ...club.tactics,
        starterIds: refreshed.starterIds,
        benchIds: refreshed.benchIds,
      },
    };
    nextClubs = nextClubs.map((c) => (c.id === club.id ? updatedClub : c));

    const ovrAfter = computeClubStartingXiAvgOvr(updatedClub, nextPlayers);
    if (!divisionsMode || clubDiv === 1) {
      actualDiv1SumAfter += ovrAfter;
      actualDiv1CountAfter += 1;
    }
    summaries.push({
      clubId: club.id,
      division: clubDiv,
      ovrBefore: Math.round(ovrBefore * 10) / 10,
      targetOvr,
      ovrAfter: Math.round(ovrAfter * 10) / 10,
      signingsCount,
      youngAdjustedCount,
    });
  }

  return {
    clubs: nextClubs,
    players: nextPlayers,
    scaledClubCount: summaries.filter((s) => s.signingsCount > 0 || s.youngAdjustedCount > 0).length,
    globalDelta,
    avgHumanOvr: avgHumanOvr !== null ? Math.round(avgHumanOvr * 10) / 10 : null,
    avgBot1stOvr: Math.round(avgBot1stOvr * 10) / 10,
    excludedNewcomerIds,
    summaries,
  };
}
