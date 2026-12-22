import type {
  Club,
  ClubMailMessage,
  DraftAutoPickStrategy,
  DraftClubQueue,
  DraftFormat,
  DraftLotteryEntry,
  DraftLotteryResult,
  DraftLotteryWeightMode,
  DraftPickLogEntry,
  DraftProspect,
  DraftState,
  DraftTurnDurationHours,
  FeedEvent,
  LeagueState,
  Player,
  PlayerStats,
  Position,
  PositionLine,
  PostDraftMarketRotations,
  PreseasonMarketState,
} from '../types/game';
import {
  BOT_LOWER_TABLE_BOOST,
  CASH_PER_UNUSED_STAR,
  DRAFT_LOTTERY_WEIGHT_MODE,
  DRAFT_ONE_STAR_CUSHION_RATIO,
  DRAFT_POSITION_LINE_WEIGHTS,
  DRAFT_PREVENT_CONSECUTIVE_FIRST_PICK,
  DRAFT_PROSPECT_MAX_AGE,
  DRAFT_PROSPECT_MAX_OVR,
  DRAFT_PROSPECT_MIN_AGE,
  DRAFT_PROSPECT_MIN_OVR,
  DRAFT_STAR_COST_MAP,
  getDraftBudgetForPosition,
  getGenerationalFiveStarCount,
  MAX_PICKS_PER_CLUB,
  ROOKIE_PROTECTED_SEASONS,
  ROOKIE_SALARY_MULTIPLIER,
  SOFT_LOTTERY_WEIGHTS,
} from '../config/draftBalance';
import {
  calculateMarketValue,
  calculatePlayerOvr,
  calculatePlayerTier,
  calculateRookieSeasonSalary,
  calculateSeasonSalary,
  clampStat,
  formatExactMoney,
  getEffectiveOvr,
  getPositionLine,
  getStatPriorityForPosition,
  isPlayerProtectedRookie,
  LINE_SUBPOSITIONS,
  pruneClubMailbox,
  sortStandings,
} from './calculations';
import { getTrustedNow } from '../utils/trustedClock';
import {
  buildAutoLineup,
  createSeededRng,
  generateDailyMarketPlayers,
  generateProspectPlayer,
} from './generators';
import { getClubStartingXISlots } from './matchSimulator';
import { buildDraftActaMail } from '../config/clubMailTemplates';
import { runOffseasonBotSummerMarket } from './botScaling';

const HOUR_MS = 60 * 60 * 1000;

function makeDraftFeed(message: string, suffix = '', nowMs = getTrustedNow()): FeedEvent {
  const cleanSuffix = suffix ? suffix.replace(/^_+/, '') : String(nowMs);
  return {
    id: `fd_${cleanSuffix}`,
    category: 'league',
    message,
    createdAt: nowMs,
  };
}

function appendMailToClub(club: Club, message: ClubMailMessage): Club {
  const existing = Array.isArray(club.mailbox) ? club.mailbox : [];
  return {
    ...club,
    mailbox: pruneClubMailbox([message, ...existing]),
  };
}

function collectUsedNames(players: Player[]): Set<string> {
  return new Set(players.map((p) => p.name.toLowerCase()));
}

function computeClubAvgXiOvr(club: Club, allPlayers: Player[]): number {
  const squad = allPlayers.filter((p) => p.ownerClubId === club.id);
  if (squad.length === 0) return 0;
  const slots = getClubStartingXISlots(club, squad);
  if (slots.length === 0) return 0;
  const total = slots.reduce((acc, s) => acc + s.effectiveOvr, 0);
  return total / slots.length;
}

/**
 * Updates configurable Draft & Post-Draft settings for a league.
 * Strictly blocked during an active season or while a Draft/Post-Draft Market is in progress.
 */
export function setLeagueDraftSettings(
  league: LeagueState,
  patch: {
    draftEnabled?: boolean;
    draftFormat?: DraftFormat;
    draftTurnDurationHours?: DraftTurnDurationHours;
    postDraftMarketRotations?: PostDraftMarketRotations;
  }
): LeagueState {
  if (league.status === 'active' || league.draftState || league.preseasonMarketState) {
    return league;
  }
  // Draft is mutually exclusive with Divisions Mode
  if (league.leagueStructure === 'divisions') {
    return league;
  }
  const nextEnabled =
    typeof patch.draftEnabled === 'boolean' ? patch.draftEnabled : Boolean(league.draftEnabled);
  const nextFormat: DraftFormat =
    patch.draftFormat === 'snake_rounds' || patch.draftFormat === 'single_turn'
      ? patch.draftFormat
      : league.draftFormat === 'snake_rounds'
        ? 'snake_rounds'
        : 'single_turn';
  const nextHours: DraftTurnDurationHours =
    patch.draftTurnDurationHours === 1 ||
    patch.draftTurnDurationHours === 12 ||
    patch.draftTurnDurationHours === 24
      ? patch.draftTurnDurationHours
      : league.draftTurnDurationHours === 12 || league.draftTurnDurationHours === 24
        ? league.draftTurnDurationHours
        : 1;
  const nextRotations: PostDraftMarketRotations =
    patch.postDraftMarketRotations === 0 ||
    patch.postDraftMarketRotations === 2 ||
    patch.postDraftMarketRotations === 3
      ? patch.postDraftMarketRotations
      : league.postDraftMarketRotations === 2 || league.postDraftMarketRotations === 3
        ? league.postDraftMarketRotations
        : 0;

  if (
    Boolean(league.draftEnabled) === nextEnabled &&
    (league.draftFormat ?? 'single_turn') === nextFormat &&
    (league.draftTurnDurationHours ?? 1) === nextHours &&
    (league.postDraftMarketRotations ?? 0) === nextRotations
  ) {
    return league;
  }

  return {
    ...league,
    draftEnabled: nextEnabled,
    draftFormat: nextFormat,
    draftTurnDurationHours: nextHours,
    postDraftMarketRotations: nextRotations,
  };
}

/**
 * Executes the atomic 6★ tail-club Draft Lottery (anti-tanking + anti-consecutive-#1 + anti-reroll).
 * - Includes ALL clubs (humans & AI Bots) in the 6★ tail bracket.
 * - Preserves exact reverse standings order for 5★ -> 4★ -> 3★ tiers.
 */
export function runDraftLottery(params: {
  standings: Club[];
  lastDraftFirstPickClubId?: string;
  weightMode?: DraftLotteryWeightMode;
  preventConsecutiveFirstPick?: boolean;
  rng: () => number;
}): {
  lotteryResult: DraftLotteryResult;
  turnOrder: string[];
  clubBudgets: Record<string, number>;
} {
  const {
    standings,
    lastDraftFirstPickClubId,
    weightMode = DRAFT_LOTTERY_WEIGHT_MODE,
    preventConsecutiveFirstPick = DRAFT_PREVENT_CONSECUTIVE_FIRST_PICK,
    rng,
  } = params;

  const n = standings.length;
  const clubBudgets: Record<string, number> = {};
  const lotteryCandidates: { club: Club; finishPos: number }[] = [];
  const nonLotteryClubs: { club: Club; finishPos: number }[] = [];

  for (let idx = 0; idx < n; idx++) {
    const finishPos = idx + 1;
    const club = standings[idx];
    const { stars, inLottery } = getDraftBudgetForPosition(finishPos, n);
    clubBudgets[club.id] = stars;
    if (inLottery) {
      lotteryCandidates.push({ club, finishPos });
    } else {
      nonLotteryClubs.push({ club, finishPos });
    }
  }

  // Order lottery clubs from worst standing (N) to highest standing inside 6★ bracket
  lotteryCandidates.sort((a, b) => b.finishPos - a.finishPos);
  const k = lotteryCandidates.length;

  const baseWeights: number[] = lotteryCandidates.map((_, idx) => {
    if (weightMode === 'soft_weighted') {
      if (k === 3) return SOFT_LOTTERY_WEIGHTS[3][idx];
      if (k === 4) return SOFT_LOTTERY_WEIGHTS[4][idx];
      return Math.max(10, 40 - idx * 8);
    }
    return 1;
  });

  const canBlockFirstPick =
    preventConsecutiveFirstPick &&
    k >= 2 &&
    Boolean(lastDraftFirstPickClubId) &&
    lotteryCandidates.some((c) => c.club.id === lastDraftFirstPickClubId);

  const firstPickWeights = lotteryCandidates.map((c, idx) =>
    canBlockFirstPick && c.club.id === lastDraftFirstPickClubId ? 0 : baseWeights[idx]
  );
  const totalFirstPickWeight = firstPickWeights.reduce((acc, w) => acc + w, 0);

  const oddsFirstPickPctByClubId = new Map<string, number>();
  lotteryCandidates.forEach((c, idx) => {
    const pct =
      totalFirstPickWeight > 0
        ? Math.round((firstPickWeights[idx] / totalFirstPickWeight) * 1000) / 10
        : 0;
    oddsFirstPickPctByClubId.set(c.club.id, pct);
  });

  // Draw picks #1 .. #K without replacement
  const remaining = lotteryCandidates.map((item, idx) => ({
    ...item,
    baseWeight: baseWeights[idx],
    blockedFirstPick: canBlockFirstPick && item.club.id === lastDraftFirstPickClubId,
  }));
  const drawnEntries: DraftLotteryEntry[] = [];

  for (let pickNum = 1; pickNum <= k; pickNum++) {
    const roundWeights = remaining.map((r) =>
      pickNum === 1 && r.blockedFirstPick ? 0 : r.baseWeight
    );
    const totalW = roundWeights.reduce((acc, w) => acc + w, 0);
    let roll = rng() * totalW;
    let chosenIdx = remaining.length - 1;
    for (let i = 0; i < remaining.length; i++) {
      if (roundWeights[i] <= 0) continue;
      roll -= roundWeights[i];
      if (roll <= 0) {
        chosenIdx = i;
        break;
      }
    }
    const [picked] = remaining.splice(chosenIdx, 1);
    drawnEntries.push({
      clubId: picked.club.id,
      finishPos: picked.finishPos,
      oddsFirstPickPct: oddsFirstPickPctByClubId.get(picked.club.id) ?? 0,
      ...(picked.blockedFirstPick ? { blockedFirstPick: true } : {}),
      drawnPick: pickNum,
    });
  }

  // Remaining tiers (5★ -> 4★ -> 3★) strictly preserve reverse standings order
  nonLotteryClubs.sort((a, b) => b.finishPos - a.finishPos);
  const turnOrder = [
    ...drawnEntries.map((e) => e.clubId),
    ...nonLotteryClubs.map((c) => c.club.id),
  ];

  return {
    lotteryResult: {
      weightMode,
      entries: drawnEntries,
    },
    turnOrder,
    clubBudgets,
  };
}

/**
 * Generates the global Draft Prospect Pool (`17–20` years, strict `61–85` OVR) with:
 * - Strict mathematical guarantee: `sum(cost of 2★..5★ prospects) >= totalLeagueStars`
 * - Extra `1★` (`61–65` OVR) cushion (`~22%` of total league stars) for combos (`5+1`, `4+1+1`, `3+2+1`)
 * - Balanced positional distribution (`POR ~10%`, `DEF ~30%`, `MED ~35%`, `DEL ~25%`).
 */
export function generateDraftPool(params: {
  totalTeams: number;
  totalLeagueStars: number;
  season: number;
  leagueId: string;
  usedNames: Set<string>;
  rng: () => number;
}): DraftProspect[] {
  const { totalTeams, totalLeagueStars, season, leagueId, usedNames, rng } = params;

  const count5 = getGenerationalFiveStarCount(totalTeams);
  let stars2to5 = count5 * 5;

  // Target 2★..5★ star supply >= totalLeagueStars + small safety margin so podium clubs always have 2★-3★ choices
  const targetStars2to5 = Math.max(totalLeagueStars + 4, Math.ceil(totalLeagueStars * 1.08));
  const remainingStarsNeeded = Math.max(0, targetStars2to5 - stars2to5);

  // Indicative proportions among 4★ (~14%), 3★ (~24%), 2★ (~30%)
  const count4 = Math.max(2, Math.round((remainingStarsNeeded * 0.24) / 4));
  const count3 = Math.max(3, Math.round((remainingStarsNeeded * 0.36) / 3));
  stars2to5 = count5 * 5 + count4 * 4 + count3 * 3;
  let count2 = Math.max(4, Math.ceil(Math.max(0, targetStars2to5 - stars2to5) / 2));

  // Double-check strict mathematical invariant: sum(2★..5★) >= totalLeagueStars
  while (count5 * 5 + count4 * 4 + count3 * 3 + count2 * 2 < totalLeagueStars) {
    count2 += 1;
  }

  // Add 1★ cushion ON TOP of the 2★..5★ guarantee
  const count1 = Math.max(
    Math.max(4, Math.ceil(totalTeams * 0.7)),
    Math.ceil(totalLeagueStars * DRAFT_ONE_STAR_CUSHION_RATIO)
  );

  const costSlots: (1 | 2 | 3 | 4 | 5)[] = [
    ...Array<5>(count5).fill(5),
    ...Array<4>(count4).fill(4),
    ...Array<3>(count3).fill(3),
    ...Array<2>(count2).fill(2),
    ...Array<1>(count1).fill(1),
  ];
  const totalProspects = costSlots.length;

  // Balanced positional line counts (~10% POR, ~30% DEF, ~35% MED, ~25% DEL)
  const porCount = Math.max(2, Math.round(totalProspects * DRAFT_POSITION_LINE_WEIGHTS.POR));
  const defCount = Math.max(3, Math.round(totalProspects * DRAFT_POSITION_LINE_WEIGHTS.DEF));
  const medCount = Math.max(3, Math.round(totalProspects * DRAFT_POSITION_LINE_WEIGHTS.MED));
  const delCount = Math.max(2, totalProspects - porCount - defCount - medCount);

  const lineBag: PositionLine[] = [
    ...Array<PositionLine>(porCount).fill('POR'),
    ...Array<PositionLine>(defCount).fill('DEF'),
    ...Array<PositionLine>(medCount).fill('MED'),
    ...Array<PositionLine>(delCount).fill('DEL'),
  ];
  while (lineBag.length < totalProspects) lineBag.push('MED');
  while (lineBag.length > totalProspects) lineBag.pop();

  // Deterministic Fisher-Yates shuffle of lines so positions distribute cleanly across star tiers
  for (let i = lineBag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [lineBag[i], lineBag[j]] = [lineBag[j], lineBag[i]];
  }
  // Ensure 5★ generational stars are rarely all GKs (at most 1 POR among 5★ slots if >1)
  if (count5 >= 2) {
    let porIn5 = 0;
    for (let i = 0; i < count5; i++) {
      if (lineBag[i] === 'POR') {
        porIn5++;
        if (porIn5 > 1) {
          const swapIdx = lineBag.findIndex((l, idx) => idx >= count5 && l !== 'POR');
          if (swapIdx >= 0) {
            [lineBag[i], lineBag[swapIdx]] = [lineBag[swapIdx], lineBag[i]];
          }
        }
      }
    }
  }

  const prospects: DraftProspect[] = costSlots.map((cost, idx) => {
    const tierCfg = DRAFT_STAR_COST_MAP[cost];
    const line = lineBag[idx];
    const position: Position =
      line === 'POR'
        ? 'POR'
        : LINE_SUBPOSITIONS[line][Math.floor(rng() * LINE_SUBPOSITIONS[line].length)];
    const prospectId = `drp_${leagueId.slice(-6)}_s${season}_${idx + 1}`;
    const rawPlayer = generateProspectPlayer({
      id: prospectId,
      ownerClubId: null,
      position,
      minAge: DRAFT_PROSPECT_MIN_AGE,
      maxAge: DRAFT_PROSPECT_MAX_AGE,
      minOvr: Math.max(DRAFT_PROSPECT_MIN_OVR, tierCfg.minOvr),
      maxOvr: Math.min(DRAFT_PROSPECT_MAX_OVR, tierCfg.maxOvr),
      rng,
      usedNames,
      salaryMultiplier: ROOKIE_SALARY_MULTIPLIER,
    });

    const rookiePlayer: Player = {
      ...rawPlayer,
      seasonSalary: calculateRookieSeasonSalary(rawPlayer.ovr),
      isRookie: true,
      rookieSeasonsLeft: ROOKIE_PROTECTED_SEASONS,
    };

    return {
      id: prospectId,
      cost,
      player: rookiePlayer,
    };
  });

  prospects.sort((a, b) => b.cost - a.cost || b.player.ovr - a.player.ovr || a.player.age - b.player.age);
  return prospects;
}

function getAvailableProspects(draft: DraftState): DraftProspect[] {
  return draft.pool.filter((p) => !p.pickedByClubId);
}

function canClubStillPick(draft: DraftState, clubId: string): boolean {
  if (draft.doneClubIds.includes(clubId)) return false;
  const stars = draft.clubBudgets[clubId] ?? 0;
  const count = draft.clubPickCounts[clubId] ?? 0;
  if (stars <= 0 || count >= MAX_PICKS_PER_CLUB) return false;
  return draft.pool.some((p) => !p.pickedByClubId && p.cost <= stars);
}

/**
 * Scores a single prospect for a club based on positional need & XI upgrade,
 * preventing GK stacking (heavily penalizing a 3rd+ GK).
 */
function scoreProspectForClubNeed(
  prospect: DraftProspect,
  club: Club,
  clubSquad: Player[],
  strategy: DraftAutoPickStrategy
): number {
  const p = prospect.player;
  const line = getPositionLine(p.position);
  const gkCount = clubSquad.filter((pl) => pl.position === 'POR').length;
  const lineCount = clubSquad.filter((pl) => getPositionLine(pl.position) === line).length;

  // Evaluate direct upgrade over current XI slots
  const xiSlots = getClubStartingXISlots(club, clubSquad);
  let bestGain = 0;
  let fillsOopOrMissing = false;

  if (xiSlots.length < 11) {
    fillsOopOrMissing = true;
    bestGain = p.ovr - 45;
  } else {
    for (const slot of xiSlots) {
      const eff = getEffectiveOvr(p, slot.slotPosition);
      const gain = eff - slot.effectiveOvr;
      if (gain > bestGain) {
        bestGain = gain;
        fillsOopOrMissing = slot.compatibility.isOutOfPosition;
      }
    }
  }

  let score = p.ovr * 1.4 + prospect.cost * 8 + Math.max(0, bestGain) * 2.2;
  if (fillsOopOrMissing) score += 10;

  // Hard GK anti-stacking & emergency GK priority
  if (p.position === 'POR') {
    if (gkCount === 0) score += 45;
    else if (gkCount === 1) score += 4;
    else score -= 60;
  } else {
    const idealByLine: Record<PositionLine, number> = { POR: 2, DEF: 5, MED: 5, DEL: 4 };
    if (lineCount < idealByLine[line]) {
      score += (idealByLine[line] - lineCount) * 7;
    }
  }

  if (strategy === 'highest_star') {
    score += prospect.cost * 16;
  } else if (strategy === 'weakest_position') {
    score += Math.max(0, bestGain) * 3.0;
  } else if (strategy === 'spread_talent') {
    // Slightly favors solid 2★–3★ prospects when spreading talent
    if (prospect.cost === 2 || prospect.cost === 3) score += 10;
  }

  // Slight youth bonus (17-18y have extra ceiling)
  score += (21 - p.age) * 0.8;
  return score;
}

/**
 * Selects the optimal prospect(s) for an AI Bot or human auto-pick:
 * - Respects `remainingStars`, `MAX_PICKS_PER_CLUB`, and `format` (`single_turn` vs `snake_rounds`).
 * - Honors the human's editable priority queue first before falling back to smart strategy heuristics.
 */
export function selectAutoPickProspects(params: {
  draft: DraftState;
  club: Club;
  allPlayers: Player[];
  rng: () => number;
}): string[] {
  const { draft, club, allPlayers, rng } = params;
  const remainingStars = draft.clubBudgets[club.id] ?? 0;
  const currentPicks = draft.clubPickCounts[club.id] ?? 0;
  const slotsLeft = Math.max(0, MAX_PICKS_PER_CLUB - currentPicks);
  if (remainingStars <= 0 || slotsLeft <= 0) return [];

  const available = getAvailableProspects(draft);
  if (available.length === 0) return [];

  const maxPicksThisTurn = draft.format === 'snake_rounds' ? 1 : slotsLeft;
  const queueEntry: DraftClubQueue | undefined = draft.queues[club.id];
  const strategy: DraftAutoPickStrategy =
    queueEntry?.strategy ??
    (club.isBot ? (remainingStars >= 5 && rng() < 0.55 ? 'spread_talent' : 'weakest_position') : 'weakest_position');

  const chosenIds: string[] = [];
  let starsLeft = remainingStars;
  let workingSquad = allPlayers.filter((p) => p.ownerClubId === club.id);
  const pickedSet = new Set<string>();

  // 1. Honor explicit human priority queue first
  if (!club.isBot && queueEntry && queueEntry.prospectIds.length > 0) {
    const availById = new Map(available.map((pr) => [pr.id, pr]));
    for (const qId of queueEntry.prospectIds) {
      if (chosenIds.length >= maxPicksThisTurn || starsLeft <= 0) break;
      const cand = availById.get(qId);
      if (!cand || pickedSet.has(cand.id) || cand.cost > starsLeft) continue;
      chosenIds.push(cand.id);
      pickedSet.add(cand.id);
      starsLeft -= cand.cost;
      workingSquad = [...workingSquad, cand.player];
    }
  }

  if (chosenIds.length >= maxPicksThisTurn || starsLeft <= 0) {
    return chosenIds;
  }

  // 2. Smart heuristic fallback (handles single_turn multi-pick combos & snake_rounds 1-pick)
  const remainingAvailable = available.filter((p) => !pickedSet.has(p.id) && p.cost <= starsLeft);
  if (remainingAvailable.length === 0) return chosenIds;

  // In single_turn with spread_talent or Bot having >= 5★, compare single top pick vs multi-pick combo
  if (
    draft.format === 'single_turn' &&
    chosenIds.length === 0 &&
    maxPicksThisTurn >= 2 &&
    starsLeft >= 4 &&
    (strategy === 'spread_talent' || club.isBot)
  ) {
    // Score top affordable prospects
    const scored = remainingAvailable
      .map((pr) => ({
        pr,
        score: scoreProspectForClubNeed(pr, club, workingSquad, strategy),
      }))
      .sort((a, b) => b.score - a.score);

    // Evaluate best 1-pick, 2-pick, and 3-pick combinations from top 14 candidates
    const topPool = scored.slice(0, 14);
    let bestCombo: DraftProspect[] = [];
    let bestComboScore = -Infinity;

    const evalCombo = (combo: DraftProspect[]) => {
      const totalCost = combo.reduce((a, c) => a + c.cost, 0);
      if (totalCost > starsLeft || combo.length > maxPicksThisTurn) return;
      // Avoid picking 2 GKs in the same turn
      const gkInCombo = combo.filter((c) => c.player.position === 'POR').length;
      if (gkInCombo > 1) return;
      const unusedStars = starsLeft - totalCost;
      // Compute combined score (with diminishing weight slightly on 3rd pick unless spread_talent)
      let totalScore = combo.reduce((acc, c, idx) => {
        const entry = topPool.find((t) => t.pr.id === c.id);
        const base = entry ? entry.score : c.player.ovr;
        return acc + base * (idx === 0 ? 1 : idx === 1 ? 0.88 : 0.72);
      }, 0);
      // Slight preference for spending stars efficiently; small cash value for 1 leftover star
      totalScore += unusedStars * 6;
      if (strategy === 'spread_talent' && combo.length >= 2) {
        totalScore += 18;
      }
      if (totalScore > bestComboScore) {
        bestComboScore = totalScore;
        bestCombo = combo;
      }
    };

    for (let i = 0; i < topPool.length; i++) {
      evalCombo([topPool[i].pr]);
      for (let j = i + 1; j < topPool.length; j++) {
        if (topPool[i].pr.cost + topPool[j].pr.cost <= starsLeft) {
          evalCombo([topPool[i].pr, topPool[j].pr]);
        }
        if (maxPicksThisTurn >= 3) {
          for (let k = j + 1; k < Math.min(topPool.length, 10); k++) {
            if (topPool[i].pr.cost + topPool[j].pr.cost + topPool[k].pr.cost <= starsLeft) {
              evalCombo([topPool[i].pr, topPool[j].pr, topPool[k].pr]);
            }
          }
        }
      }
    }

    if (bestCombo.length > 0) {
      return bestCombo.map((c) => c.id);
    }
  }

  // Greedy pick loop for remaining slots
  while (chosenIds.length < maxPicksThisTurn && starsLeft > 0) {
    const candidates = available.filter((p) => !pickedSet.has(p.id) && p.cost <= starsLeft);
    if (candidates.length === 0) break;
    candidates.sort(
      (a, b) =>
        scoreProspectForClubNeed(b, club, workingSquad, strategy) -
        scoreProspectForClubNeed(a, club, workingSquad, strategy)
    );
    const best = candidates[0];
    chosenIds.push(best.id);
    pickedSet.add(best.id);
    starsLeft -= best.cost;
    workingSquad = [...workingSquad, best.player];
  }

  return chosenIds;
}

/**
 * Credits leftover stars to a club's budget (`remainingStars * CASH_PER_UNUSED_STAR`)
 * and zeros out their remaining draft stars, marking the club done.
 */
function cashOutClubUnusedStars(
  draft: DraftState,
  clubs: Club[],
  clubId: string
): { draft: DraftState; clubs: Club[]; cashAwarded: number } {
  const remainingStars = Math.max(0, draft.clubBudgets[clubId] ?? 0);
  const cashAwarded = remainingStars * CASH_PER_UNUSED_STAR;
  const doneSet = new Set(draft.doneClubIds);
  doneSet.add(clubId);

  const nextBudgets = { ...draft.clubBudgets, [clubId]: 0 };
  const prevAwarded = draft.cashAwardedByClubId?.[clubId] ?? 0;
  const nextCashMap = {
    ...(draft.cashAwardedByClubId ?? {}),
    ...(cashAwarded > 0 ? { [clubId]: prevAwarded + cashAwarded } : {}),
  };

  const nextClubs =
    cashAwarded > 0
      ? clubs.map((c) => (c.id === clubId ? { ...c, budget: c.budget + cashAwarded } : c))
      : clubs;

  return {
    draft: {
      ...draft,
      clubBudgets: nextBudgets,
      doneClubIds: Array.from(doneSet),
      cashAwardedByClubId: nextCashMap,
    },
    clubs: nextClubs,
    cashAwarded,
  };
}

/**
 * Advances `turnCursor`, `round`, `direction`, and `activeClubId`, automatically skipping and
 * cashing out any clubs that cannot pick anymore (`0★`, `MAX_PICKS_PER_CLUB`, or no affordable prospect).
 * Returns `isDraftComplete: true` when no club remains eligible.
 */
function advanceDraftCursor(
  draft: DraftState,
  clubs: Club[],
  nowMs: number
): { draft: DraftState; clubs: Club[]; isDraftComplete: boolean } {
  let workingDraft = draft;
  let workingClubs = clubs;
  const n = workingDraft.turnOrder.length;
  if (n === 0) {
    return { draft: workingDraft, clubs: workingClubs, isDraftComplete: true };
  }

  // First, cash out any club that is not yet in doneClubIds but can no longer pick
  for (const cid of workingDraft.turnOrder) {
    if (!workingDraft.doneClubIds.includes(cid) && !canClubStillPick(workingDraft, cid)) {
      const res = cashOutClubUnusedStars(workingDraft, workingClubs, cid);
      workingDraft = res.draft;
      workingClubs = res.clubs;
    }
  }

  // Check if any club can still pick
  const anyEligible = workingDraft.turnOrder.some((cid) => canClubStillPick(workingDraft, cid));
  if (!anyEligible) {
    return { draft: workingDraft, clubs: workingClubs, isDraftComplete: true };
  }

  let round = workingDraft.round;
  let direction = workingDraft.direction;
  let cursor = workingDraft.turnCursor;

  // Step forward in current format until we hit an eligible club
  const maxSteps = n * (MAX_PICKS_PER_CLUB + 2) + 4;
  for (let step = 0; step < maxSteps; step++) {
    if (workingDraft.format === 'single_turn') {
      cursor += 1;
      if (cursor >= n) {
        return { draft: workingDraft, clubs: workingClubs, isDraftComplete: true };
      }
    } else {
      // snake_rounds: bounce cleanly at ends (R1: 0..N-1, R2: N-1..0, R3: 0..N-1, ...)
      const nextCursor = cursor + direction;
      if (nextCursor >= n) {
        round += 1;
        direction = -1;
        cursor = n - 1;
      } else if (nextCursor < 0) {
        round += 1;
        direction = 1;
        cursor = 0;
      } else {
        cursor = nextCursor;
      }
    }

    const candidateClubId = workingDraft.turnOrder[cursor];
    if (canClubStillPick(workingDraft, candidateClubId)) {
      return {
        draft: {
          ...workingDraft,
          round,
          direction,
          turnCursor: cursor,
          activeClubId: candidateClubId,
          turnDeadline: nowMs + workingDraft.turnDurationHours * HOUR_MS,
        },
        clubs: workingClubs,
        isDraftComplete: false,
      };
    }
  }

  return { draft: workingDraft, clubs: workingClubs, isDraftComplete: true };
}

/**
 * Applies `BOT_LOWER_TABLE_BOOST` upon Draft closure:
 * - Targets lower-table AI Bots (~bottom 45%) whose XI average lags behind the average human XI.
 * - Boosts 2–3 young (`<= 25`) or weakest-starter players by +1..+2 in key stats.
 * - STRICTLY excludes newly drafted Rookies (`isPlayerProtectedRookie(p)`).
 * - STRICTLY enforces a ceiling below the best human club's starting XI average.
 */
export function applyBotLowerTableBoost(
  clubs: Club[],
  players: Player[],
  turnOrder: string[],
  seed: string
): { clubs: Club[]; players: Player[]; boostedClubCount: number } {
  const approvedClubs = clubs.filter((c) => c.status === 'approved');
  const humanClubs = approvedClubs.filter((c) => !c.isBot);
  if (humanClubs.length === 0) {
    return { clubs, players, boostedClubCount: 0 };
  }

  const humanXiAvgs = humanClubs.map((c) => computeClubAvgXiOvr(c, players));
  const avgHumanXi = humanXiAvgs.reduce((a, b) => a + b, 0) / humanXiAvgs.length;
  const bestHumanXi = Math.max(...humanXiAvgs);
  const strictCeiling = bestHumanXi - BOT_LOWER_TABLE_BOOST.capMarginBelowBestHumanXi;

  const lowerCount = Math.max(
    1,
    Math.round(approvedClubs.length * BOT_LOWER_TABLE_BOOST.lowerTableFraction)
  );
  // First `lowerCount` entries in `turnOrder` correspond to the bottom 45% (lottery 6★ + lower 5★)
  const lowerClubIdSet = new Set(turnOrder.slice(0, lowerCount));

  const rng = createSeededRng(`bot_draft_boost_${seed}`);
  let nextPlayers = [...players];
  let nextClubs = [...clubs];
  let boostedClubCount = 0;

  for (const club of approvedClubs) {
    if (!club.isBot || !lowerClubIdSet.has(club.id)) continue;

    let botXiAvg = computeClubAvgXiOvr(club, nextPlayers);
    if (
      botXiAvg >= avgHumanXi - BOT_LOWER_TABLE_BOOST.minLagBelowHumanAvgOvr ||
      botXiAvg >= strictCeiling
    ) {
      continue;
    }

    const botSquad = nextPlayers.filter((p) => p.ownerClubId === club.id);
    const starterSet = new Set(club.tactics.starterIds);

    // STRICTLY exclude newly drafted Rookies!
    const eligible = botSquad.filter((p) => !isPlayerProtectedRookie(p));
    if (eligible.length === 0) continue;

    // Prioritize young players (<= 25) and weakest starters
    eligible.sort((a, b) => {
      const aYoung = a.age <= BOT_LOWER_TABLE_BOOST.preferredMaxAge ? 0 : 1;
      const bYoung = b.age <= BOT_LOWER_TABLE_BOOST.preferredMaxAge ? 0 : 1;
      if (aYoung !== bYoung) return aYoung - bYoung;
      const aStarter = starterSet.has(a.id) ? 0 : 1;
      const bStarter = starterSet.has(b.id) ? 0 : 1;
      if (aStarter !== bStarter) return aStarter - bStarter;
      return a.ovr - b.ovr;
    });

    const targetCount = Math.min(
      eligible.length,
      BOT_LOWER_TABLE_BOOST.minPlayersPerBot +
        Math.floor(
          rng() *
            (BOT_LOWER_TABLE_BOOST.maxPlayersPerBot - BOT_LOWER_TABLE_BOOST.minPlayersPerBot + 1)
        )
    );

    let botGotBoost = false;
    for (let i = 0; i < targetCount; i++) {
      const target = eligible[i];
      const priorityStats = getStatPriorityForPosition(target.position);
      const gain =
        BOT_LOWER_TABLE_BOOST.minStatGain +
        Math.floor(
          rng() * (BOT_LOWER_TABLE_BOOST.maxStatGain - BOT_LOWER_TABLE_BOOST.minStatGain + 1)
        );
      const updatedStats: PlayerStats = { ...target.stats };
      const key1 = priorityStats[0];
      const key2 = priorityStats[1] ?? priorityStats[0];
      updatedStats[key1] = clampStat(updatedStats[key1] + gain);
      if (gain >= 2 && key2 !== key1) {
        updatedStats[key2] = clampStat(updatedStats[key2] + 1);
      }
      const nextOvr = calculatePlayerOvr(target.position, updatedStats);
      const candidatePlayer: Player = {
        ...target,
        stats: updatedStats,
        ovr: nextOvr,
        tier: calculatePlayerTier(nextOvr),
        marketValue: calculateMarketValue(nextOvr),
        seasonSalary: calculateSeasonSalary(nextOvr),
      };

      const trialPlayers = nextPlayers.map((p) => (p.id === target.id ? candidatePlayer : p));
      const trialBotSquad = trialPlayers.filter((p) => p.ownerClubId === club.id);
      const trialLineup = buildAutoLineup(trialBotSquad, club.tactics.formation);
      const trialClub: Club = {
        ...club,
        tactics: {
          ...club.tactics,
          starterIds: trialLineup.starterIds,
          benchIds: trialLineup.benchIds,
        },
      };
      const trialXi = computeClubAvgXiOvr(trialClub, trialPlayers);

      // Strict ceiling check: never allow a boosted Bot to reach or exceed `strictCeiling`
      if (trialXi < strictCeiling) {
        nextPlayers = trialPlayers;
        nextClubs = nextClubs.map((c) => (c.id === club.id ? trialClub : c));
        botXiAvg = trialXi;
        botGotBoost = true;
      } else {
        break;
      }
    }

    if (botGotBoost) {
      boostedClubCount += 1;
    }
  }

  return { clubs: nextClubs, players: nextPlayers, boostedClubCount };
}

/**
 * Callback interface so `draftActions.ts` can trigger `ensureMinimumSquadsWithYouth`
 * without circular import issues with `leagueActions.ts`.
 */
export interface DraftFinalizeHooks {
  ensureYouthRefill: (
    clubs: Club[],
    players: Player[],
    leagueId: string,
    newSeason: number,
    round?: number
  ) => { clubs: Club[]; players: Player[]; promotedCount: number };
}

/**
 * Finalizes the Draft atomically:
 * 1) Ensures any leftover stars are cashed out.
 * 2) Applies `BOT_LOWER_TABLE_BOOST` (excluding Rookies, capped below best human XI).
 * 3) Persists `lastDraftFirstPickClubId`.
 * 4) Deletes `draftState` from LeagueState.
 * 5) Sends 1 single consolidated `Acta del Draft · Temporada T{X}` mail to each human club.
 * 6) Opens `preseasonMarketState` (`1 / K` with fresh free agents) if `postDraftMarketRotations > 0`,
 *    or runs Youth Academy `< 11` refill immediately if `postDraftMarketRotations === 0`.
 */
function finalizeDraft(
  league: LeagueState,
  draft: DraftState,
  clubsInput: Club[],
  playersInput: Player[],
  hooks: DraftFinalizeHooks,
  nowMs: number
): LeagueState {
  let workingDraft = draft;
  let clubs = clubsInput;
  let players = playersInput;

  // 1. Safety cash-out of any remaining unspent stars
  for (const cid of workingDraft.turnOrder) {
    if ((workingDraft.clubBudgets[cid] ?? 0) > 0) {
      const res = cashOutClubUnusedStars(workingDraft, clubs, cid);
      workingDraft = res.draft;
      clubs = res.clubs;
    }
  }

  // 2. Unified Automatic AI Bot Scaling ("Mercado de Verano de Bots") — replaces legacy applyBotLowerTableBoost.
  // Runs AFTER Draft picks so newly drafted Rookies & Franchise Stars are strictly protected!
  const draftRankByClubId = new Map<string, number>();
  const totalInDraft = workingDraft.turnOrder.length;
  workingDraft.turnOrder.forEach((cid, idx) => {
    // turnOrder starts from bottom (6★ lottery) -> reverse approximates finish rank (1 = best)
    draftRankByClubId.set(cid, Math.max(1, totalInDraft - idx));
  });
  const boostRes = runOffseasonBotSummerMarket({
    clubs,
    players,
    league,
    completedSeason: Math.max(1, workingDraft.season - 1),
    rankByClubId: draftRankByClubId,
    seedSuffix: '_post_draft',
  });
  clubs = boostRes.clubs;
  players = boostRes.players;

  // 3. Persist Pick #1 winner for anti-consecutive-#1 lottery rule next season
  const pickOneClubId =
    workingDraft.lotteryResult.entries.find((e) => e.drawnPick === 1)?.clubId ??
    workingDraft.turnOrder[0];

  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const postDraftRotations: PostDraftMarketRotations =
    league.postDraftMarketRotations === 2 || league.postDraftMarketRotations === 3
      ? league.postDraftMarketRotations
      : 0;

  // Build shared Acta summary sections
  const lotteryLines = [...workingDraft.lotteryResult.entries]
    .sort((a, b) => a.drawnPick - b.drawnPick)
    .map((entry) => {
      const cl = clubMap.get(entry.clubId);
      const name = cl?.clubName ?? entry.clubId;
      const blockedNote = entry.blockedFirstPick ? ' · Sin #1 por repetir' : '';
      return `Pick #${entry.drawnPick}: ${name} (${entry.finishPos}º · ${entry.oddsFirstPickPct}%${blockedNote})`;
    });

  const topStarLines = workingDraft.picksLog
    .filter((entry) => entry.cost >= 4)
    .map((entry) => {
      const cl = clubMap.get(entry.clubId);
      return `#${entry.pickNumber} · ${entry.playerName} (${entry.position} · ${entry.ovr} OVR · ${entry.cost}★) → ${cl?.clubName ?? entry.clubId}`;
    });

  // 4. Send 1 single consolidated mail ("Acta del Draft · Temporada T{X}") to each human club
  clubs = clubs.map((club, idx) => {
    if (club.isBot || club.status !== 'approved') return club;
    const myPicks = workingDraft.picksLog.filter((l) => l.clubId === club.id);
    const myPickLines = myPicks.map(
      (l) =>
        `Pick #${l.pickNumber}: ${l.playerName} (${l.position} · ${l.ovr} OVR · ${l.cost}★${l.isAutoPick ? ' · Auto-pick' : ''})`
    );
    const myCash = workingDraft.cashAwardedByClubId?.[club.id] ?? 0;
    const mailDraft = buildDraftActaMail({
      club,
      season: workingDraft.season,
      lotteryLines,
      topStarLines,
      myPickLines,
      myCashBonusFormatted: myCash > 0 ? formatExactMoney(myCash) : null,
      aiBoostedClubCount: boostRes.scaledClubCount,
      postDraftRotations,
    });
    const mail: ClubMailMessage = {
      id: `mail_draft_acta_s${workingDraft.season}_${club.id}`,
      category: 'system',
      season: workingDraft.season,
      round: 0,
      senderName: 'Comisión del Draft',
      senderRole: `Temporada ${workingDraft.season} · Footbito`,
      subject: mailDraft.subject,
      body: mailDraft.body,
      createdAt: nowMs + idx,
    };
    return appendMailToClub(club, mail);
  });

  // 5. Open Post-Draft Market Window OR execute Youth `< 11` refill immediately
  let preseasonMarketState: PreseasonMarketState | undefined;
  if (postDraftRotations > 0) {
    const ownedPlayers = players.filter((p) => p.ownerClubId !== null);
    const usedNames = collectUsedNames(ownedPlayers);
    const freshMarket = generateDailyMarketPlayers(
      league.marketSize,
      `${league.id}_postdraft_s${workingDraft.season}_rot1`,
      usedNames
    );
    players = [...ownedPlayers, ...freshMarket];
    preseasonMarketState = {
      totalRotations: postDraftRotations,
      currentRotation: 1,
      readyClubIds: [],
    };
  } else {
    const youthRes = hooks.ensureYouthRefill(clubs, players, league.id, workingDraft.season, 0);
    clubs = youthRes.clubs;
    players = youthRes.players;
  }

  const firstPickClubName = pickOneClubId ? clubMap.get(pickOneClubId)?.clubName : undefined;
  const totalPicked = workingDraft.picksLog.length;
  const closingFeed = makeDraftFeed(
    postDraftRotations > 0
      ? `Draft Temporada ${workingDraft.season} completado (${totalPicked} rookies elegidos${firstPickClubName ? `, #1 para ${firstPickClubName}` : ''}). Abierta Ventana de Mercado Post-Draft (Rotación 1/${postDraftRotations}).`
      : `Draft Temporada ${workingDraft.season} completado (${totalPicked} rookies elegidos). Liga lista para iniciar la Jornada 1.`,
    `_draft_done_s${workingDraft.season}`,
    nowMs
  );

  const nextLeague: LeagueState = {
    ...league,
    clubs,
    players,
    marketBids: [],
    ...(pickOneClubId ? { lastDraftFirstPickClubId: pickOneClubId } : {}),
    ...(preseasonMarketState ? { preseasonMarketState } : {}),
    feed: [closingFeed, ...league.feed].slice(0, 45),
  };
  delete nextLeague.draftState;
  if (!preseasonMarketState) {
    delete nextLeague.preseasonMarketState;
  }
  return nextLeague;
}

/**
 * Applies a single club's turn (picks or pass) and then resolves ALL consecutive AI Bot turns
 * synchronously in the same atomic state transition until reaching a human turn or closing the Draft.
 */
function executeTurnAndResolveBots(params: {
  league: LeagueState;
  draft: DraftState;
  clubs: Club[];
  players: Player[];
  clubId: string;
  prospectIds: string[];
  isAutoPick: boolean;
  hooks: DraftFinalizeHooks;
  nowMs: number;
}): LeagueState {
  const { league, hooks, nowMs } = params;
  let workingDraft = params.draft;
  let workingClubs = params.clubs;
  let workingPlayers = params.players;

  const applyOneClubAction = (
    actorClubId: string,
    chosenProspectIds: string[],
    autoFlag: boolean
  ) => {
    const club = workingClubs.find((c) => c.id === actorClubId);
    if (!club) return;

    const currentBudget = workingDraft.clubBudgets[actorClubId] ?? 0;
    const currentPickCount = workingDraft.clubPickCounts[actorClubId] ?? 0;
    const pickedProspects: DraftProspect[] = [];
    const availMap = new Map(
      workingDraft.pool.filter((p) => !p.pickedByClubId).map((p) => [p.id, p])
    );

    let spentStars = 0;
    for (const pid of chosenProspectIds) {
      const pr = availMap.get(pid);
      if (!pr) continue;
      if (pickedProspects.some((x) => x.id === pr.id)) continue;
      if (spentStars + pr.cost > currentBudget) continue;
      if (currentPickCount + pickedProspects.length >= MAX_PICKS_PER_CLUB) break;
      pickedProspects.push(pr);
      spentStars += pr.cost;
    }

    let nextPickNumber = workingDraft.picksLog.length;
    const newLogEntries: DraftPickLogEntry[] = [];
    const addedPlayers: Player[] = [];
    const pickNumberByProspectId = new Map<string, number>();

    for (const pr of pickedProspects) {
      nextPickNumber += 1;
      pickNumberByProspectId.set(pr.id, nextPickNumber);
      const signedRookie: Player = {
        ...pr.player,
        ownerClubId: actorClubId,
        isForSale: false,
        cpuOfferAmount: null,
        stamina: 100,
        isRookie: true,
        rookieSeasonsLeft: ROOKIE_PROTECTED_SEASONS,
        draftPickNumber: nextPickNumber,
        seasonSalary: calculateRookieSeasonSalary(pr.player.ovr),
      };
      addedPlayers.push(signedRookie);
      newLogEntries.push({
        pickNumber: nextPickNumber,
        round: workingDraft.round,
        clubId: actorClubId,
        prospectId: pr.id,
        playerName: signedRookie.name,
        position: signedRookie.position,
        ovr: signedRookie.ovr,
        cost: pr.cost,
        ...(autoFlag ? { isAutoPick: true } : {}),
      });
    }

    if (addedPlayers.length > 0) {
      workingPlayers = [...workingPlayers, ...addedPlayers];
      workingClubs = workingClubs.map((c) => {
        if (c.id !== actorClubId) return c;
        if (c.isBot) {
          const fullSquad = workingPlayers.filter((p) => p.ownerClubId === c.id);
          const autoLineup = buildAutoLineup(fullSquad, c.tactics.formation);
          return {
            ...c,
            tactics: {
              ...c.tactics,
              starterIds: autoLineup.starterIds,
              benchIds: autoLineup.benchIds,
            },
          };
        }
        return {
          ...c,
          tactics: {
            ...c.tactics,
            benchIds: [...c.tactics.benchIds, ...addedPlayers.map((p) => p.id)],
          },
        };
      });
    }

    const updatedPool = workingDraft.pool.map((pr) => {
      const assignedPick = pickNumberByProspectId.get(pr.id);
      if (!assignedPick) return pr;
      return {
        ...pr,
        pickedByClubId: actorClubId,
        pickNumber: assignedPick,
      };
    });

    const nextStars = Math.max(0, currentBudget - spentStars);
    const nextCount = currentPickCount + addedPlayers.length;

    workingDraft = {
      ...workingDraft,
      pool: updatedPool,
      clubBudgets: { ...workingDraft.clubBudgets, [actorClubId]: nextStars },
      clubPickCounts: { ...workingDraft.clubPickCounts, [actorClubId]: nextCount },
      picksLog: [...workingDraft.picksLog, ...newLogEntries],
    };

    const clubFinishedNow =
      workingDraft.format === 'single_turn' ||
      pickedProspects.length === 0 ||
      nextStars <= 0 ||
      nextCount >= MAX_PICKS_PER_CLUB ||
      !workingDraft.pool.some((p) => !p.pickedByClubId && p.cost <= nextStars);

    if (clubFinishedNow) {
      const cashed = cashOutClubUnusedStars(workingDraft, workingClubs, actorClubId);
      workingDraft = cashed.draft;
      workingClubs = cashed.clubs;
      if (cashed.cashAwarded > 0 && newLogEntries.length > 0) {
        const lastIdx = workingDraft.picksLog.length - 1;
        workingDraft = {
          ...workingDraft,
          picksLog: workingDraft.picksLog.map((entry, idx) =>
            idx === lastIdx ? { ...entry, unusedStarsCash: cashed.cashAwarded } : entry
          ),
        };
      }
    }
  };

  // Apply the initiating turn
  applyOneClubAction(params.clubId, params.prospectIds, params.isAutoPick);

  // Advance cursor and immediately resolve ALL consecutive AI Bot turns in bulk
  let stepGuard = 0;
  const maxLoop = workingDraft.turnOrder.length * (MAX_PICKS_PER_CLUB + 2) + 6;
  while (stepGuard < maxLoop) {
    stepGuard += 1;
    const advanced = advanceDraftCursor(workingDraft, workingClubs, nowMs);
    workingDraft = advanced.draft;
    workingClubs = advanced.clubs;

    if (advanced.isDraftComplete) {
      return finalizeDraft(league, workingDraft, workingClubs, workingPlayers, hooks, nowMs);
    }

    const nextClub = workingClubs.find((c) => c.id === workingDraft.activeClubId);
    if (!nextClub || (!nextClub.isBot && !nextClub.isSimulatedFriend)) {
      break;
    }

    const botRng = createSeededRng(
      `bot_pick_${league.id}_s${workingDraft.season}_r${workingDraft.round}_${nextClub.id}_${workingDraft.picksLog.length}`
    );
    const botPicks = selectAutoPickProspects({
      draft: workingDraft,
      club: nextClub,
      allPlayers: workingPlayers,
      rng: botRng,
    });
    applyOneClubAction(nextClub.id, botPicks, false);
  }

  return {
    ...league,
    clubs: workingClubs,
    players: workingPlayers,
    draftState: workingDraft,
  };
}

/**
 * Opens the Season `nextSeason` Draft atomically during offseason rollover:
 * - Runs the 6★ tail-club lottery (persisted in `lotteryResult` to prevent rerolls).
 * - Generates the global `61–85` OVR (`17–20`y) pool with mathematical `2★–5★` guarantee.
 * - Immediately resolves any leading consecutive AI Bot turns in the same transaction.
 */
export function openSeasonDraft(params: {
  league: LeagueState;
  finalStandings: Club[];
  nextSeason: number;
  hooks: DraftFinalizeHooks;
  nowMs?: number;
  weightModeOverride?: DraftLotteryWeightMode;
}): LeagueState {
  const { league, finalStandings, nextSeason, hooks, nowMs = getTrustedNow(), weightModeOverride } =
    params;

  const approvedStandings = finalStandings.filter((c) => c.status === 'approved');
  if (approvedStandings.length === 0) return league;

  const format: DraftFormat = league.draftFormat === 'snake_rounds' ? 'snake_rounds' : 'single_turn';
  const turnDurationHours: DraftTurnDurationHours =
    league.draftTurnDurationHours === 12 || league.draftTurnDurationHours === 24
      ? league.draftTurnDurationHours
      : 1;

  const rng = createSeededRng(`draft_open_${league.id}_s${nextSeason}_${approvedStandings.length}`);

  const { lotteryResult, turnOrder, clubBudgets } = runDraftLottery({
    standings: approvedStandings,
    lastDraftFirstPickClubId: league.lastDraftFirstPickClubId,
    weightMode: weightModeOverride ?? DRAFT_LOTTERY_WEIGHT_MODE,
    preventConsecutiveFirstPick: DRAFT_PREVENT_CONSECUTIVE_FIRST_PICK,
    rng,
  });

  const totalLeagueStars = Object.values(clubBudgets).reduce((acc, s) => acc + s, 0);
  const usedNames = collectUsedNames(league.players);

  const pool = generateDraftPool({
    totalTeams: approvedStandings.length,
    totalLeagueStars,
    season: nextSeason,
    leagueId: league.id,
    usedNames,
    rng,
  });

  const clubPickCounts: Record<string, number> = {};
  for (const cid of turnOrder) {
    clubPickCounts[cid] = 0;
  }

  const firstClubId = turnOrder[0];
  const initialDraft: DraftState = {
    status: 'active',
    season: nextSeason,
    format,
    turnDurationHours,
    round: 1,
    direction: 1,
    turnOrder,
    turnCursor: 0,
    activeClubId: firstClubId,
    turnDeadline: nowMs + turnDurationHours * HOUR_MS,
    lotteryResult,
    pool,
    clubBudgets: { ...clubBudgets },
    clubInitialBudgets: { ...clubBudgets },
    clubPickCounts,
    doneClubIds: [],
    queues: {},
    picksLog: [],
    cashAwardedByClubId: {},
  };

  const firstWinner = approvedStandings.find((c) => c.id === firstClubId);
  const openFeed = makeDraftFeed(
    `🎲 ¡Sala del Draft T${nextSeason} abierta! El sorteo 6★ otorga el Pick #1 a ${firstWinner?.clubName ?? '—'}.`,
    `_draft_open_s${nextSeason}`,
    nowMs
  );

  const baseLeague: LeagueState = {
    ...league,
    draftState: initialDraft,
    feed: [openFeed, ...league.feed].slice(0, 45),
  };

  // If the leading turn(s) belong to AI Bots (or Demo simulated friends), resolve them immediately in bulk!
  const firstClub = baseLeague.clubs.find((c) => c.id === firstClubId);
  if (firstClub && (firstClub.isBot || firstClub.isSimulatedFriend)) {
    const botRng = createSeededRng(`bot_pick_${league.id}_s${nextSeason}_r1_${firstClub.id}_0`);
    const botPicks = selectAutoPickProspects({
      draft: initialDraft,
      club: firstClub,
      allPlayers: baseLeague.players,
      rng: botRng,
    });
    return executeTurnAndResolveBots({
      league: baseLeague,
      draft: initialDraft,
      clubs: baseLeague.clubs,
      players: baseLeague.players,
      clubId: firstClub.id,
      prospectIds: botPicks,
      isAutoPick: false,
      hooks,
      nowMs,
    });
  }

  return baseLeague;
}

/**
 * Saves or updates a human club's Priority Queue & Auto-pick strategy (editable from minute 0).
 */
export function saveDraftPriorityQueue(
  league: LeagueState,
  clubId: string,
  prospectIds: string[],
  strategy: DraftAutoPickStrategy
): LeagueState {
  const draft = league.draftState;
  if (!draft || draft.status !== 'active') return league;
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot && c.status === 'approved');
  if (!club) return league;

  const validPoolIds = new Set(draft.pool.filter((p) => !p.pickedByClubId).map((p) => p.id));
  const cleanIds: string[] = [];
  for (const id of prospectIds) {
    if (validPoolIds.has(id) && !cleanIds.includes(id)) {
      cleanIds.push(id);
    }
    if (cleanIds.length >= 15) break;
  }

  const prev = draft.queues[clubId];
  const sameStrategy = prev?.strategy === strategy;
  const sameIds =
    prev &&
    prev.prospectIds.length === cleanIds.length &&
    prev.prospectIds.every((id, i) => id === cleanIds[i]);
  if (sameStrategy && sameIds) return league;

  return {
    ...league,
    draftState: {
      ...draft,
      queues: {
        ...draft.queues,
        [clubId]: {
          prospectIds: cleanIds,
          strategy,
        },
      },
    },
  };
}

/**
 * Submits the active human club's Draft turn atomically:
 * - `single_turn`: accepts `0..MAX_PICKS_PER_CLUB` prospects with `sum(cost) <= remainingStars`.
 *   (`0` prospects = pass & cash out all remaining stars).
 * - `snake_rounds`: accepts `1` prospect OR `passAndTakeCash: true` (0 prospects).
 */
export function submitDraftTurn(
  league: LeagueState,
  clubId: string,
  prospectIds: string[],
  hooks: DraftFinalizeHooks,
  options?: { passAndTakeCash?: boolean; nowMs?: number }
): LeagueState {
  const draft = league.draftState;
  if (!draft || draft.status !== 'active') return league;
  if (draft.activeClubId !== clubId) return league;
  if (!canClubStillPick(draft, clubId)) return league;

  const nowMs = options?.nowMs ?? getTrustedNow();
  const passAndTakeCash = Boolean(options?.passAndTakeCash) || prospectIds.length === 0;

  if (passAndTakeCash) {
    return executeTurnAndResolveBots({
      league,
      draft,
      clubs: league.clubs,
      players: league.players,
      clubId,
      prospectIds: [],
      isAutoPick: false,
      hooks,
      nowMs,
    });
  }

  const uniqueIds = Array.from(new Set(prospectIds));
  const currentCount = draft.clubPickCounts[clubId] ?? 0;
  const remainingStars = draft.clubBudgets[clubId] ?? 0;

  if (draft.format === 'snake_rounds' && uniqueIds.length !== 1) {
    return league;
  }
  if (currentCount + uniqueIds.length > MAX_PICKS_PER_CLUB) {
    return league;
  }

  const availMap = new Map(draft.pool.filter((p) => !p.pickedByClubId).map((p) => [p.id, p]));
  let totalCost = 0;
  for (const pid of uniqueIds) {
    const pr = availMap.get(pid);
    if (!pr) return league;
    totalCost += pr.cost;
  }
  if (totalCost > remainingStars) {
    return league;
  }

  return executeTurnAndResolveBots({
    league,
    draft,
    clubs: league.clubs,
    players: league.players,
    clubId,
    prospectIds: uniqueIds,
    isAutoPick: false,
    hooks,
    nowMs,
  });
}

/**
 * Lazy idempotent turn-expiration evaluator:
 * - Safe to invoke concurrently from multiple clients when `Date.now() >= draftState.turnDeadline`.
 * - Strictly validates `status === 'active'`, optional `expectedActiveClubId`, and `nowMs >= turnDeadline`.
 * - Returns the exact same `league` reference (no-op, 0 writes) if already resolved or not expired.
 */
export function advanceExpiredDraftTurn(
  league: LeagueState,
  hooks: DraftFinalizeHooks,
  nowMs = getTrustedNow(),
  expectedActiveClubId?: string
): LeagueState {
  const draft = league.draftState;
  if (!draft || draft.status !== 'active') return league;
  if (expectedActiveClubId && draft.activeClubId !== expectedActiveClubId) return league;
  if (nowMs < draft.turnDeadline) return league;

  const activeClub = league.clubs.find((c) => c.id === draft.activeClubId);
  if (!activeClub) return league;

  const autoRng = createSeededRng(
    `auto_pick_${league.id}_s${draft.season}_r${draft.round}_${activeClub.id}_${draft.picksLog.length}`
  );
  const autoPicks = selectAutoPickProspects({
    draft,
    club: activeClub,
    allPlayers: league.players,
    rng: autoRng,
  });

  return executeTurnAndResolveBots({
    league,
    draft,
    clubs: league.clubs,
    players: league.players,
    clubId: activeClub.id,
    prospectIds: autoPicks,
    isAutoPick: true,
    hooks,
    nowMs,
  });
}

/**
 * League Admin override: forces an immediate Auto-pick for the currently active human turn.
 */
export function forceAdminDraftAutoPick(
  league: LeagueState,
  actorUserId: string,
  hooks: DraftFinalizeHooks,
  nowMs = getTrustedNow()
): LeagueState {
  const draft = league.draftState;
  if (!draft || draft.status !== 'active') return league;
  if (league.adminId !== actorUserId) return league;

  const activeClub = league.clubs.find((c) => c.id === draft.activeClubId);
  if (!activeClub) return league;

  const autoRng = createSeededRng(
    `admin_force_${league.id}_s${draft.season}_r${draft.round}_${activeClub.id}_${draft.picksLog.length}`
  );
  const autoPicks = selectAutoPickProspects({
    draft,
    club: activeClub,
    allPlayers: league.players,
    rng: autoRng,
  });

  return executeTurnAndResolveBots({
    league,
    draft,
    clubs: league.clubs,
    players: league.players,
    clubId: activeClub.id,
    prospectIds: autoPicks,
    isAutoPick: true,
    hooks,
    nowMs,
  });
}

/**
 * Resolves the active Draft turn immediately when the active human club leaves the league
 * and is converted into an AI Bot (plus any consecutive Bot turns), preventing Draft deadlocks.
 */
export function resolveDraftTurnForConvertedBot(
  league: LeagueState,
  convertedClubId: string,
  hooks: DraftFinalizeHooks,
  nowMs = getTrustedNow()
): LeagueState {
  const draft = league.draftState;
  if (!draft || draft.status !== 'active' || draft.activeClubId !== convertedClubId) {
    return league;
  }
  const botClub = league.clubs.find((c) => c.id === convertedClubId && c.isBot);
  if (!botClub) return league;

  const botRng = createSeededRng(
    `bot_leave_pick_${league.id}_s${draft.season}_r${draft.round}_${botClub.id}_${draft.picksLog.length}`
  );
  const botPicks = selectAutoPickProspects({
    draft,
    club: botClub,
    allPlayers: league.players,
    rng: botRng,
  });

  return executeTurnAndResolveBots({
    league,
    draft,
    clubs: league.clubs,
    players: league.players,
    clubId: botClub.id,
    prospectIds: botPicks,
    isAutoPick: false,
    hooks,
    nowMs,
  });
}

export interface PostDraftMarketHooks extends DraftFinalizeHooks {
  resolveMarketRotation: (
    league: LeagueState,
    options?: { skipFreshMarket?: boolean; rotationLabel?: string }
  ) => LeagueState;
  getRequiredReadyClubs: (league: LeagueState) => Club[];
}

/**
 * Closes the current Post-Draft Market rotation (`1 / K` -> `K / K`):
 * - Settles blind bids, Bot direct offers, and generates deferred CPU offers attributed to `T+1`.
 * - Strictly ZERO matchday side-effects (no salaries, sponsors, gate, stamina, injuries, suspensions, or consumables).
 * - Rotates free agents EXCEPT after closing `K / K`.
 * - Upon closing `K / K`, removes `preseasonMarketState` and runs Youth Academy `< 11` refill.
 */
export function closePostDraftMarketRotation(
  league: LeagueState,
  hooks: PostDraftMarketHooks,
  forcedByAdmin = false
): LeagueState {
  const pm = league.preseasonMarketState;
  if (league.status !== 'offseason' || !pm) return league;

  const isLastRotation = pm.currentRotation >= pm.totalRotations;
  const settled = hooks.resolveMarketRotation(league, {
    skipFreshMarket: isLastRotation,
    rotationLabel: `Mercado Post-Draft · Rotación ${pm.currentRotation}/${pm.totalRotations}`,
  });

  if (isLastRotation) {
    const youthRes = hooks.ensureYouthRefill(
      settled.clubs,
      settled.players,
      settled.id,
      settled.currentSeason,
      0
    );
    const doneFeed = makeDraftFeed(
      forcedByAdmin
        ? `Mercado Post-Draft finalizado por el administrador (${pm.totalRotations}/${pm.totalRotations}). Liga lista en previa de Jornada 1 · T${settled.currentSeason}.`
        : `Mercado Post-Draft completado (${pm.totalRotations}/${pm.totalRotations}). Liga lista en previa de Jornada 1 · T${settled.currentSeason}.`,
      `_postdraft_end_s${settled.currentSeason}`
    );
    const next: LeagueState = {
      ...settled,
      clubs: youthRes.clubs,
      players: youthRes.players,
      feed: [doneFeed, ...settled.feed].slice(0, 45),
    };
    delete next.preseasonMarketState;
    return next;
  }

  const nextRotation = pm.currentRotation + 1;
  const stepFeed = makeDraftFeed(
    forcedByAdmin
      ? `Mercado Post-Draft: el administrador cerró la rotación ${pm.currentRotation}/${pm.totalRotations}. Escaparate renovado (${nextRotation}/${pm.totalRotations}).`
      : `Mercado Post-Draft: rotación ${pm.currentRotation}/${pm.totalRotations} cerrada por Ready-Check. Abierta rotación ${nextRotation}/${pm.totalRotations}.`,
    `_postdraft_s${settled.currentSeason}_rot_${nextRotation}`
  );

  return {
    ...settled,
    preseasonMarketState: {
      totalRotations: pm.totalRotations,
      currentRotation: nextRotation,
      readyClubIds: [],
    },
    feed: [stepFeed, ...settled.feed].slice(0, 45),
  };
}

/**
 * Unified Ready-Check toggle during Post-Draft Market Window (works identically in Classic & Arcade).
 * When all active human managers confirm Ready (instant in 1-human leagues), closes the rotation atomically.
 */
export function togglePostDraftMarketReady(
  league: LeagueState,
  clubId: string,
  hooks: PostDraftMarketHooks
): LeagueState {
  const pm = league.preseasonMarketState;
  if (league.status !== 'offseason' || !pm) return league;

  const requiredClubs = hooks.getRequiredReadyClubs(league);
  if (requiredClubs.length === 0) return league;
  const requiredSet = new Set(requiredClubs.map((c) => c.id));
  if (!requiredSet.has(clubId)) return league;

  const validCurrent = (pm.readyClubIds ?? []).filter((id) => requiredSet.has(id));
  const alreadyReady = validCurrent.includes(clubId);
  const nextReady = alreadyReady
    ? validCurrent.filter((id) => id !== clubId)
    : [...validCurrent, clubId];

  const updated: LeagueState = {
    ...league,
    preseasonMarketState: {
      ...pm,
      readyClubIds: nextReady,
    },
  };

  if (nextReady.length >= requiredClubs.length) {
    return closePostDraftMarketRotation(updated, hooks, false);
  }

  return updated;
}

/**
 * Helper to start a Demo Draft immediately for testing/previewing the Draft Room in Demo Mode.
 */
export function startDemoDraftNow(league: LeagueState, hooks: DraftFinalizeHooks): LeagueState {
  const standings = sortStandings(league.clubs);
  const nextSeason = league.currentSeason + 1;
  const base: LeagueState = {
    ...league,
    status: 'offseason',
    draftEnabled: true,
    draftFormat: league.draftFormat ?? 'single_turn',
    draftTurnDurationHours: league.draftTurnDurationHours ?? 1,
    postDraftMarketRotations: league.postDraftMarketRotations ?? 2,
    currentSeason: nextSeason,
  };
  return openSeasonDraft({
    league: base,
    finalStandings: standings,
    nextSeason,
    hooks,
    nowMs: getTrustedNow(),
  });
}
