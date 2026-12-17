import type {
  ActiveDilemmaEffect,
  BankId,
  Club,
  ClubDilemmaMailData,
  ClubLoan,
  ClubMailMessage,
  ClubStaffState,
  DynamicSponsorContract,
  FeedEvent,
  LeagueEconomyModules,
  LeagueState,
  MatchRecord,
  PendingDilemmaBet,
  Player,
  PlayerStats,
  ScoutPrivateOffer,
  StaffRole,
  TransferHistoryEntry,
  YouthTrialState,
} from '../types/game';
import {
  applyStatDeltaWithSpillover,
  calculateDynamicSponsorDuration,
  calculateEarlyRepaymentAmount,
  calculateMarketValue,
  calculateMaxSponsorSlots,
  calculatePlayerOvr,
  calculatePlayerTier,
  calculatePlayerEffectiveSeasonSalary,
  calculateSeasonSalary,
  calculateSponsorTerminationPenalty,
  evaluateLoanOffer,
  formatExactMoney,
  formatMoney,
  getClubRecentStreak,
  getPrimaryStatKeyForPosition,
  getTierFromOvr,
  isPlayerAvailableForMatch,
  isPlayerKnocked,
  pruneClubMailbox,
  recordPlayerProgression,
  sortStandings,
  SPONSOR_CATALOG,
} from './calculations';
import {
  createSeededRng,
  generateProspectPlayer,
  generateScoutPrivatePlayer,
  generateYouthTrialCandidates,
} from './generators';
import {
  BANK_CONSTRAINTS,
  BANK_MAP,
  DYNAMIC_SPONSOR_MAP,
} from '../config/economyBalance';
import {
  DEFAULT_CLUB_STAFF,
  getClubStaffLevel,
  getStaffNextUpgradeCost,
  STAFF_EFFECT_TABLES,
  STAFF_MAP,
} from '../config/staffBalance';
import {
  DILEMMA_CATEGORY_META,
  DILEMMA_MAP,
  DILEMMAS_CATALOG,
  getDilemmaTriggerProbability,
  type DilemmaDefinition,
  type DilemmaEffectBundle,
} from '../config/dilemmasCatalog';
import {
  buildSponsorExpiredMail,
  buildYouthTrialAvailableMail,
} from '../config/clubMailTemplates';
import { ENERGY_BALANCE } from '../config/careerBalance';

function makeFeed(
  category: FeedEvent['category'],
  message: string,
  suffix = ''
): FeedEvent {
  return {
    id: `fd_${Date.now()}_${Math.floor(Math.random() * 100000)}${suffix}`,
    category,
    message,
    createdAt: Date.now(),
  };
}

function appendMail(club: Club, messages: ClubMailMessage[]): Club {
  if (messages.length === 0) return club;
  return {
    ...club,
    mailbox: pruneClubMailbox([...messages, ...(club.mailbox ?? [])]),
  };
}

function collectUsedNames(players: readonly Player[]): Set<string> {
  return new Set(players.map((p) => p.name.toLowerCase()));
}

/**
 * Helper to apply Chief Scout Lv2 (-12% annual salary) on newly signed players.
 */
export function applyScoutNegotiatedSalary(
  player: Player,
  buyerClub: Club,
  clubStaffEnabled: boolean
): Player {
  if (buyerClub.isBot || !clubStaffEnabled) return player;
  const scoutLvl = getClubStaffLevel(buyerClub.staff, 'chiefScout', true);
  if (scoutLvl < STAFF_EFFECT_TABLES.scout.salaryNegotiatorMinLevel) return player;
  const discounted = Math.max(
    20_000,
    Math.round((player.seasonSalary * STAFF_EFFECT_TABLES.scout.salaryDiscountMultiplier) / 1_000) *
      1_000
  );
  return { ...player, seasonSalary: discounted };
}

// ============================================================================
// 1. LEAGUE ECONOMY MODULES CONFIGURATION (LOBBY T1 ONLY)
// ============================================================================

export function setLeagueEconomyModules(
  league: LeagueState,
  patch: Partial<LeagueEconomyModules>
): LeagueState {
  if (league.status !== 'lobby' || league.currentSeason !== 1) return league;

  const nextDynSponsors =
    typeof patch.dynamicSponsorsEnabled === 'boolean'
      ? patch.dynamicSponsorsEnabled
      : Boolean(league.dynamicSponsorsEnabled);

  let nextClubs = league.clubs;
  if (nextDynSponsors !== Boolean(league.dynamicSponsorsEnabled)) {
    nextClubs = league.clubs.map((c) => {
      if (c.isBot) return c;
      if (nextDynSponsors) {
        // Free sponsor slot in T1 when dynamic sponsors are ON
        return { ...c, sponsors: [], dynamicSponsors: [] };
      }
      // Restore default classic Lv1 sponsor when switching dynamic sponsors OFF in lobby
      return {
        ...c,
        sponsors: c.sponsors.length > 0 ? c.sponsors : [{ ...SPONSOR_CATALOG[0], signedSeason: 1 }],
        dynamicSponsors: undefined,
      };
    });
  }

  return {
    ...league,
    dynamicTicketingEnabled:
      typeof patch.dynamicTicketingEnabled === 'boolean'
        ? patch.dynamicTicketingEnabled
        : Boolean(league.dynamicTicketingEnabled),
    dynamicSponsorsEnabled: nextDynSponsors,
    extraRevenueEnabled:
      typeof patch.extraRevenueEnabled === 'boolean'
        ? patch.extraRevenueEnabled
        : Boolean(league.extraRevenueEnabled),
    bankLoansEnabled:
      typeof patch.bankLoansEnabled === 'boolean'
        ? patch.bankLoansEnabled
        : Boolean(league.bankLoansEnabled),
    clubStaffEnabled:
      typeof patch.clubStaffEnabled === 'boolean'
        ? patch.clubStaffEnabled
        : Boolean(league.clubStaffEnabled),
    randomDilemmasEnabled:
      typeof patch.randomDilemmasEnabled === 'boolean'
        ? patch.randomDilemmasEnabled
        : Boolean(league.randomDilemmasEnabled),
    clubs: nextClubs,
  };
}

// ============================================================================
// 2. DYNAMIC SPONSORS & 18 MINI-MISSIONS
// ============================================================================

export function signDynamicSponsor(
  league: LeagueState,
  clubId: string,
  sponsorId: string
): LeagueState {
  if (!league.dynamicSponsorsEnabled) return league;
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  const def = DYNAMIC_SPONSOR_MAP[sponsorId];
  if (!club || !def) return league;
  if (club.stadiumLevel < def.minStadiumLevel) return league;

  const active = club.dynamicSponsors ?? [];
  if (active.some((s) => s.id === sponsorId)) return league;
  if (active.length >= calculateMaxSponsorSlots(club.stadiumLevel)) return league;

  const totalRounds = league.totalRounds || 18;
  const currentRound = Math.max(1, league.currentRound || 1);
  const durationRounds = calculateDynamicSponsorDuration(
    def.durationTier,
    totalRounds,
    currentRound
  );
  const marketingLvl = getClubStaffLevel(
    club.staff,
    'marketingDirector',
    Boolean(league.clubStaffEnabled)
  );
  const marketingMult = 1 + marketingLvl * STAFF_EFFECT_TABLES.marketingSponsorFixedBonusPerLevel;
  const boostedSeasonPayout = Math.round((def.seasonPayout * marketingMult) / 10_000) * 10_000;
  const perRoundPayout = Math.round(boostedSeasonPayout / totalRounds);
  const isShortLeague = totalRounds <= 22;

  const contract: DynamicSponsorContract = {
    id: def.id,
    name: def.name,
    sector: def.sector,
    minStadiumLevel: def.minStadiumLevel,
    durationTier: def.durationTier,
    seasonPayout: boostedSeasonPayout,
    perRoundPayout,
    bonusPayout: def.bonusPayout,
    signedSeason: league.currentSeason,
    signedRound: currentRound,
    durationRounds,
    roundsRemaining: durationRounds,
    missionKind: def.missionKind,
    missionDescription: def.missionDescription,
    missionTarget: isShortLeague ? def.missionTargetShort : def.missionTargetLong,
    ...(typeof def.missionSecondaryTarget === 'number'
      ? { missionSecondaryTarget: def.missionSecondaryTarget, missionSecondaryProgress: 0 }
      : {}),
    missionProgress: 0,
    missionRoundsTracked: 0,
  };

  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === club.id ? { ...c, dynamicSponsors: [...active, contract] } : c
    ),
    feed: [
      makeFeed(
        'stadium',
        `${club.clubName} firmó con ${contract.name} (${formatExactMoney(perRoundPayout)}/jor. · ${durationRounds} jor. + prima ${formatMoney(contract.bonusPayout)}).`,
        `_dsp_${sponsorId}`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

export function terminateDynamicSponsor(
  league: LeagueState,
  clubId: string,
  sponsorId: string
): LeagueState {
  if (!league.dynamicSponsorsEnabled) return league;
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return league;
  const active = club.dynamicSponsors ?? [];
  const target = active.find((s) => s.id === sponsorId);
  if (!target) return league;

  const penalty = calculateSponsorTerminationPenalty(target);
  if (club.budget < 0 || club.budget < penalty) return league;

  const remaining = active.filter((s) => s.id !== sponsorId);
  return {
    ...league,
    clubs: league.clubs.map((c) => {
      if (c.id !== club.id) return c;
      const nextClub: Club = { ...c, budget: c.budget - penalty };
      if (remaining.length > 0) nextClub.dynamicSponsors = remaining;
      else delete nextClub.dynamicSponsors;
      return nextClub;
    }),
    feed: [
      makeFeed(
        'stadium',
        `${club.clubName} rescindió anticipadamente con ${target.name} (penalización: ${formatExactMoney(penalty)}).`,
        `_dsp_term_${sponsorId}`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

const IMMEDIATE_PAYOUT_MISSIONS = new Set<DynamicSponsorContract['missionKind']>([
  'home_wins',
  'goals_scored_stretch',
  'clean_sheets',
  'unbeaten_streak',
  'points_vs_top3_or_human',
  'win_streak',
  'wins_by_2plus',
  'away_wins',
  'wins_vs_human_or_tv',
  'wins_and_clean_sheets',
]);

/**
 * Updates all active Dynamic Sponsor contracts & 18 mini-missions after a round settles,
 * pays earned bonuses (immediately for cumulative stretch targets or at contract/season end),
 * expires finished contracts (and all contracts on season end), and sends mailbox notices.
 */
export function processRoundDynamicSponsors(
  league: LeagueState,
  settledMatches: MatchRecord[],
  preRoundRankById: ReadonlyMap<string, number>,
  postRoundRankById: ReadonlyMap<string, number>,
  isFinalRound: boolean
): LeagueState {
  if (!league.dynamicSponsorsEnabled) return league;

  const totalTeams = Math.max(1, league.clubs.filter((c) => c.status === 'approved').length);
  const clubById = new Map(league.clubs.map((c) => [c.id, c]));
  const playerById = new Map(league.players.map((p) => [p.id, p]));
  const matchByClubId = new Map<string, MatchRecord>();
  for (const m of settledMatches) {
    matchByClubId.set(m.homeClubId, m);
    matchByClubId.set(m.awayClubId, m);
  }

  const newFeeds: FeedEvent[] = [];
  const bonusByClubId = new Map<string, number>();
  const now = Date.now();

  const updatedClubs = league.clubs.map((club, cIdx) => {
    if (club.isBot || !club.dynamicSponsors || club.dynamicSponsors.length === 0) return club;
    const match = matchByClubId.get(club.id);
    if (!match) return club;

    const isHome = match.homeClubId === club.id;
    const oppId = isHome ? match.awayClubId : match.homeClubId;
    const oppClub = clubById.get(oppId);
    const doubleForfeit = Boolean(match.forfeit?.homeForfeit && match.forfeit?.awayForfeit);
    const gf = isHome ? match.homeScore : match.awayScore;
    const ga = isHome ? match.awayScore : match.homeScore;
    const won = !doubleForfeit && gf > ga;
    const draw = !doubleForfeit && gf === ga;
    const lost = doubleForfeit || gf < ga;
    const gotPoints = won || draw;
    const cleanSheet = !doubleForfeit && ga === 0;
    const oppPreRank = preRoundRankById.get(oppId) ?? 99;
    const myPostRank = postRoundRankById.get(club.id) ?? 99;
    const isFeaturedTv = Boolean(league.featuredMatchId && match.id === league.featuredMatchId);

    const sideKey = isHome ? 'home' : 'away';
    const gotRedCard = match.timeline.some(
      (ev) => ev.kind === 'red_card' && ev.team === sideKey
    );

    const lineupIds = (isHome ? match.lineups?.home : match.lineups?.away) ?? club.tactics.starterIds;
    const starterPlayers = lineupIds
      .filter((id): id is string => Boolean(id))
      .map((id) => playerById.get(id))
      .filter((p): p is Player => Boolean(p));
    const u23StartersCount = starterPlayers.filter((p) => p.age < 23).length;
    const hasGoldOrDiamondStarter = starterPlayers.some((p) => {
      const t = getTierFromOvr(p.ovr);
      return t === 'gold' || t === 'diamond';
    });

    let clubBonusEarned = 0;
    const newMails: ClubMailMessage[] = [];
    const keptContracts: DynamicSponsorContract[] = [];

    for (let sIdx = 0; sIdx < club.dynamicSponsors.length; sIdx++) {
      const sp: DynamicSponsorContract = { ...club.dynamicSponsors[sIdx] };
      sp.missionRoundsTracked = (sp.missionRoundsTracked ?? 0) + 1;
      sp.roundsRemaining = Math.max(0, sp.roundsRemaining - 1);
      const expiringNow = sp.roundsRemaining <= 0 || isFinalRound;

      switch (sp.missionKind) {
        case 'end_happiness_min':
          sp.missionProgress = club.fanHappiness;
          if (expiringNow && club.fanHappiness >= sp.missionTarget) {
            sp.missionCompleted = true;
          }
          break;
        case 'home_wins':
          if (isHome && won) sp.missionProgress += 1;
          if (sp.missionProgress >= sp.missionTarget) sp.missionCompleted = true;
          break;
        case 'goals_scored_stretch':
          sp.missionProgress += gf;
          if (sp.missionProgress >= sp.missionTarget) sp.missionCompleted = true;
          break;
        case 'u23_starters_ratio':
          if (u23StartersCount >= (sp.missionSecondaryTarget ?? 2)) {
            sp.missionProgress += 1;
          }
          if (
            expiringNow &&
            sp.missionRoundsTracked > 0 &&
            (sp.missionProgress / sp.missionRoundsTracked) * 100 >= sp.missionTarget
          ) {
            sp.missionCompleted = true;
          }
          break;
        case 'clean_sheets':
          if (cleanSheet) sp.missionProgress += 1;
          if (sp.missionProgress >= sp.missionTarget) sp.missionCompleted = true;
          break;
        case 'zero_red_cards':
          if (gotRedCard) {
            sp.missionFailed = true;
            sp.missionProgress += 1;
          }
          if (expiringNow && !sp.missionFailed && sp.missionRoundsTracked > 0) {
            sp.missionCompleted = true;
          }
          break;
        case 'unbeaten_streak':
          if (!lost) {
            sp.missionCurrentStreak = (sp.missionCurrentStreak ?? 0) + 1;
            sp.missionBestStreak = Math.max(sp.missionBestStreak ?? 0, sp.missionCurrentStreak);
            sp.missionProgress = sp.missionBestStreak;
          } else {
            sp.missionCurrentStreak = 0;
          }
          if ((sp.missionBestStreak ?? 0) >= sp.missionTarget) sp.missionCompleted = true;
          break;
        case 'points_vs_top3_or_human':
          if (gotPoints && ((oppClub && !oppClub.isBot) || oppPreRank <= 3)) {
            sp.missionProgress += 1;
          }
          if (sp.missionProgress >= sp.missionTarget) sp.missionCompleted = true;
          break;
        case 'win_streak':
          if (won) {
            sp.missionCurrentStreak = (sp.missionCurrentStreak ?? 0) + 1;
            sp.missionBestStreak = Math.max(sp.missionBestStreak ?? 0, sp.missionCurrentStreak);
            sp.missionProgress = sp.missionBestStreak;
          } else {
            sp.missionCurrentStreak = 0;
          }
          if ((sp.missionBestStreak ?? 0) >= sp.missionTarget) sp.missionCompleted = true;
          break;
        case 'wins_by_2plus':
          if (won && gf - ga >= 2) sp.missionProgress += 1;
          if (sp.missionProgress >= sp.missionTarget) sp.missionCompleted = true;
          break;
        case 'finish_top_half':
          sp.missionProgress = myPostRank <= Math.ceil(totalTeams / 2) ? 1 : 0;
          if (expiringNow && myPostRank <= Math.ceil(totalTeams / 2)) {
            sp.missionCompleted = true;
          }
          break;
        case 'away_wins':
          if (!isHome && won) sp.missionProgress += 1;
          if (sp.missionProgress >= sp.missionTarget) sp.missionCompleted = true;
          break;
        case 'finish_podium':
          sp.missionProgress = myPostRank;
          if (expiringNow && myPostRank <= 3) {
            sp.missionCompleted = true;
          }
          break;
        case 'wins_vs_human_or_tv':
          if (won && ((oppClub && !oppClub.isBot) || isFeaturedTv)) {
            sp.missionProgress += 1;
          }
          if (sp.missionProgress >= sp.missionTarget) sp.missionCompleted = true;
          break;
        case 'avg_goals_per_match':
          sp.missionProgress += gf;
          if (
            expiringNow &&
            sp.missionRoundsTracked > 0 &&
            (sp.missionProgress / sp.missionRoundsTracked) * 10 >= sp.missionTarget
          ) {
            sp.missionCompleted = true;
          }
          break;
        case 'wins_and_clean_sheets':
          if (won) sp.missionProgress += 1;
          if (cleanSheet) sp.missionSecondaryProgress = (sp.missionSecondaryProgress ?? 0) + 1;
          if (
            sp.missionProgress >= sp.missionTarget &&
            (sp.missionSecondaryProgress ?? 0) >= (sp.missionSecondaryTarget ?? 3)
          ) {
            sp.missionCompleted = true;
          }
          break;
        case 'lead_rounds_and_top2':
          if (myPostRank === 1) sp.missionProgress += 1;
          if (expiringNow && sp.missionProgress >= sp.missionTarget && myPostRank <= 2) {
            sp.missionCompleted = true;
          }
          break;
        case 'podium_happiness_and_star':
          sp.missionHappinessSum = (sp.missionHappinessSum ?? 0) + club.fanHappiness;
          sp.missionProgress = Math.round(sp.missionHappinessSum / sp.missionRoundsTracked);
          if (hasGoldOrDiamondStarter) sp.missionSecondaryProgress = 1;
          if (
            expiringNow &&
            myPostRank <= 3 &&
            sp.missionHappinessSum / sp.missionRoundsTracked >= (sp.missionSecondaryTarget ?? 75) &&
            hasGoldOrDiamondStarter
          ) {
            sp.missionCompleted = true;
          }
          break;
      }

      // Pay immediate stretch missions as soon as reached, or end-of-term missions upon expiration
      const shouldPayNow =
        sp.missionCompleted &&
        !sp.bonusPaid &&
        (IMMEDIATE_PAYOUT_MISSIONS.has(sp.missionKind) || expiringNow);
      if (shouldPayNow) {
        sp.bonusPaid = true;
        clubBonusEarned += sp.bonusPayout;
        newFeeds.push(
          makeFeed(
            'stadium',
            `🎯 ${club.clubName} completó la misión de ${sp.name} y cobró una prima de +${formatExactMoney(sp.bonusPayout)}.`,
            `_sp_bonus_${club.id}_${sp.id}`
          )
        );
      }

      if (expiringNow) {
        const draft = buildSponsorExpiredMail(
          club,
          sp.name,
          sp.missionDescription,
          Boolean(sp.missionCompleted),
          sp.bonusPaid ? sp.bonusPayout : 0,
          formatExactMoney(sp.bonusPayout),
          league.currentRound
        );
        newMails.push({
          id: `mail_sp_exp_${club.id}_s${league.currentSeason}_r${league.currentRound}_${sIdx}_${sp.id}`,
          category: 'sponsor',
          season: league.currentSeason,
          round: league.currentRound,
          senderName: sp.name,
          senderRole: `Patrocinador · ${sp.sector}`,
          subject: draft.subject,
          body: draft.body,
          createdAt: now + cIdx * 10 + sIdx,
        });
      } else {
        keptContracts.push(sp);
      }
    }

    if (clubBonusEarned > 0) {
      bonusByClubId.set(club.id, clubBonusEarned);
    }

    let nextClub: Club = {
      ...club,
      budget: Math.round(club.budget + clubBonusEarned),
    };
    if (keptContracts.length > 0) nextClub.dynamicSponsors = keptContracts;
    else delete nextClub.dynamicSponsors;

    return appendMail(nextClub, newMails);
  });

  // Reflect earned sponsor mission bonuses in settled match economics breakdown
  const updatedMatches =
    bonusByClubId.size === 0
      ? league.matches
      : league.matches.map((m) => {
          if (m.season !== league.currentSeason || m.round !== league.currentRound || !m.economics) {
            return m;
          }
          const hBonus = bonusByClubId.get(m.homeClubId) ?? 0;
          const aBonus = bonusByClubId.get(m.awayClubId) ?? 0;
          if (hBonus === 0 && aBonus === 0) return m;
          return {
            ...m,
            economics: {
              home:
                hBonus > 0
                  ? {
                      ...m.economics.home,
                      sponsorMissionBonus: (m.economics.home.sponsorMissionBonus ?? 0) + hBonus,
                      netBalance: m.economics.home.netBalance + hBonus,
                    }
                  : m.economics.home,
              away:
                aBonus > 0
                  ? {
                      ...m.economics.away,
                      sponsorMissionBonus: (m.economics.away.sponsorMissionBonus ?? 0) + aBonus,
                      netBalance: m.economics.away.netBalance + aBonus,
                    }
                  : m.economics.away,
            },
          };
        });

  return {
    ...league,
    clubs: updatedClubs,
    matches: updatedMatches,
    feed: [...newFeeds, ...league.feed].slice(0, 45),
  };
}

// ============================================================================
// 3. BANK LOANS & 5 EQUILIBRIUM LOCKS
// ============================================================================

export function takeBankLoan(
  league: LeagueState,
  clubId: string,
  bankId: BankId,
  principal: number
): LeagueState {
  if (!league.bankLoansEnabled) return league;
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return league;
  const clubPlayers = league.players.filter((p) => p.ownerClubId === club.id);
  const evaluation = evaluateLoanOffer(league, club, clubPlayers, bankId, principal);
  if (!evaluation.eligible) return league;

  const bank = BANK_MAP[bankId];
  const loan: ClubLoan = {
    id: `ln_${club.id}_s${league.currentSeason}_r${league.currentRound || 1}_${Date.now().toString(36)}`,
    bankId,
    bankName: bank.name,
    principal: evaluation.principal,
    interestRatePct: evaluation.interestRatePct,
    totalRepayable: evaluation.totalRepayable,
    totalInstallments: evaluation.installments,
    remainingInstallments: evaluation.installments,
    installmentAmount: evaluation.installmentAmount,
    remainingPrincipal: evaluation.principal,
    remainingInterest: evaluation.totalInterest,
    takenSeason: league.currentSeason,
    takenRound: league.currentRound || 1,
  };

  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === club.id ? { ...c, budget: c.budget + loan.principal, loan } : c
    ),
    feed: [
      makeFeed(
        'league',
        `🏦 ${club.clubName} firmó un crédito de ${formatExactMoney(loan.principal)} con ${bank.name} (${loan.interestRatePct}% · ${loan.totalInstallments} jor.).`,
        `_loan_${club.id}`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

export function repayBankLoanEarly(league: LeagueState, clubId: string): LeagueState {
  if (!league.bankLoansEnabled) return league;
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club || !club.loan) return league;

  const { payoffAmount, interestSaved } = calculateEarlyRepaymentAmount(club.loan);
  if (club.budget < payoffAmount) return league;

  const bankName = club.loan.bankName;
  return {
    ...league,
    clubs: league.clubs.map((c) => {
      if (c.id !== club.id) return c;
      const next: Club = { ...c, budget: c.budget - payoffAmount };
      delete next.loan;
      return next;
    }),
    feed: [
      makeFeed(
        'league',
        `🏦 ${club.clubName} amortizó anticipadamente su crédito con ${bankName} por ${formatExactMoney(payoffAmount)} (ahorró ${formatExactMoney(interestSaved)} en intereses).`,
        `_loan_repay_${club.id}`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

/**
 * Lock #2 (Anti-exploit offseason carryover):
 * Debts are NEVER forgiven on season rollover. The bank retains up to 65% of the end-of-season
 * standing prize to pay down the remaining debt, and any remaining installments roll over intact.
 */
export function applyOffseasonLoanRetention(
  club: Club,
  prizeAmount: number,
  bankLoansEnabled: boolean
): { updatedClub: Club; retained: number; netPrize: number } {
  if (!bankLoansEnabled || club.isBot || !club.loan || club.loan.remainingInstallments <= 0) {
    return {
      updatedClub: { ...club, budget: club.budget + prizeAmount },
      retained: 0,
      netPrize: prizeAmount,
    };
  }

  const loan = club.loan;
  const totalDebt = loan.remainingPrincipal + loan.remainingInterest;
  const maxRetention = Math.floor(prizeAmount * BANK_CONSTRAINTS.offseasonPrizeRetentionCap);
  const retained = Math.max(0, Math.min(totalDebt, maxRetention));
  const netPrize = prizeAmount - retained;

  const remainingDebtAfter = Math.max(0, totalDebt - retained);
  if (remainingDebtAfter <= 0) {
    const nextClub: Club = { ...club, budget: club.budget + netPrize };
    delete nextClub.loan;
    return { updatedClub: nextClub, retained, netPrize };
  }

  const interestRatio = totalDebt > 0 ? loan.remainingInterest / totalDebt : 0;
  const interestPaid = Math.min(loan.remainingInterest, Math.round(retained * interestRatio));
  const principalPaid = Math.min(loan.remainingPrincipal, Math.max(0, retained - interestPaid));
  const nextRemPrincipal = Math.max(0, loan.remainingPrincipal - principalPaid);
  const nextRemInterest = Math.max(0, loan.remainingInterest - interestPaid);
  const nextRemInstallments = Math.max(
    1,
    Math.min(loan.remainingInstallments, Math.ceil((nextRemPrincipal + nextRemInterest) / Math.max(1, loan.installmentAmount)))
  );

  return {
    updatedClub: {
      ...club,
      budget: club.budget + netPrize,
      loan: {
        ...loan,
        remainingPrincipal: nextRemPrincipal,
        remainingInterest: nextRemInterest,
        remainingInstallments: nextRemInstallments,
      },
    },
    retained,
    netPrize,
  };
}

// ============================================================================
// 4. CLUB STAFF (6 PERMANENT EMPLOYEES), YOUTH TRIALS & SCOUT PRIVATE AGENDA
// ============================================================================

export function upgradeClubStaff(
  league: LeagueState,
  clubId: string,
  role: StaffRole
): LeagueState {
  if (!league.clubStaffEnabled) return league;
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return league;

  const cost = getStaffNextUpgradeCost(club.staff, role);
  if (cost === null || club.budget < 0 || club.budget < cost) return league;

  const currentStaff: ClubStaffState = { ...DEFAULT_CLUB_STAFF, ...(club.staff ?? {}) };
  const nextLevel = currentStaff[role] + 1;
  const nextStaff: ClubStaffState = { ...currentStaff, [role]: nextLevel };
  const def = STAFF_MAP[role];

  let nextLeague: LeagueState = {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === club.id ? { ...c, budget: c.budget - cost, staff: nextStaff } : c
    ),
    feed: [
      makeFeed(
        'league',
        `📋 ${club.clubName} mejoró a ${def.name} al Nivel ${nextLevel}/${def.maxLevel} (${formatExactMoney(cost)}).`,
        `_staff_${role}_${nextLevel}`
      ),
      ...league.feed,
    ].slice(0, 45),
  };

  // Youth Director: hiring Lv1 for the first time during an active season immediately unlocks the 1st Youth Trial
  if (role === 'youthDirector' && nextLevel === 1 && league.status === 'active') {
    const triggerKey = `s${league.currentSeason}_start`;
    const updatedClub = nextLeague.clubs.find((c) => c.id === club.id)!;
    const alreadyDone = (updatedClub.youthTrialTriggersDone ?? []).includes(triggerKey);
    if (!alreadyDone && !updatedClub.youthTrial) {
      nextLeague = createYouthTrialForClub(nextLeague, club.id, 'hire', triggerKey);
    }
  }

  return nextLeague;
}

export function createYouthTrialForClub(
  league: LeagueState,
  clubId: string,
  trigger: YouthTrialState['trigger'],
  triggerKey?: string
): LeagueState {
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return league;
  const youthLvl = Math.max(
    1,
    getClubStaffLevel(club.staff, 'youthDirector', Boolean(league.clubStaffEnabled))
  );
  const usedNames = collectUsedNames(league.players);
  const extraMinOvr = club.nextYouthTrialOvrBonus ?? 0;
  const seed = `${league.id}_s${league.currentSeason}_r${league.currentRound}_${trigger}_${Date.now().toString(36).slice(-4)}`;
  const candidates = generateYouthTrialCandidates(
    club.id,
    youthLvl,
    seed,
    usedNames,
    extraMinOvr
  );

  const trial: YouthTrialState = {
    id: `yt_${club.id}_s${league.currentSeason}_r${league.currentRound}_${trigger}`,
    season: league.currentSeason,
    round: league.currentRound || 1,
    trigger,
    candidates,
  };

  const reasonLabel =
    trigger === 'midseason'
      ? 'Ecuador de temporada'
      : trigger === 'hire'
        ? 'Incorporación Director de Cantera'
        : trigger === 'demo'
          ? 'Prueba Demo'
          : `Inicio Temporada ${league.currentSeason}`;
  const draft = buildYouthTrialAvailableMail(club, youthLvl, reasonLabel);
  const mail: ClubMailMessage = {
    id: `mail_${trial.id}_${Date.now().toString(36).slice(-3)}`,
    category: 'youth_promotion',
    season: league.currentSeason,
    round: league.currentRound || 1,
    senderName: 'Director de Cantera',
    senderRole: `Equipo B · ${club.clubName}`,
    subject: draft.subject,
    body: draft.body,
    createdAt: Date.now(),
  };

  return {
    ...league,
    clubs: league.clubs.map((c) => {
      if (c.id !== club.id) return c;
      const done = new Set(c.youthTrialTriggersDone ?? []);
      if (triggerKey) done.add(triggerKey);
      const nextClub: Club = {
        ...c,
        youthTrial: trial,
        ...(done.size > 0 ? { youthTrialTriggersDone: Array.from(done) } : {}),
      };
      delete nextClub.nextYouthTrialOvrBonus;
      return appendMail(nextClub, [mail]);
    }),
  };
}

export function triggerYouthTrialsForRound(
  league: LeagueState,
  targetRound: number
): LeagueState {
  if (!league.clubStaffEnabled || league.status !== 'active') return league;
  const midRound = Math.max(2, Math.ceil((league.totalRounds || 18) / 2));
  const trigger: 'season_start' | 'midseason' | null =
    targetRound === 1 ? 'season_start' : targetRound === midRound ? 'midseason' : null;
  if (!trigger) return league;

  const triggerKey =
    trigger === 'season_start'
      ? `s${league.currentSeason}_start`
      : `s${league.currentSeason}_mid`;

  let next = league;
  for (const club of next.clubs) {
    if (club.isBot || club.status !== 'approved') continue;
    const lvl = getClubStaffLevel(club.staff, 'youthDirector', true);
    if (lvl <= 0) continue;
    if ((club.youthTrialTriggersDone ?? []).includes(triggerKey)) continue;
    if (club.youthTrial) continue;
    next = createYouthTrialForClub(next, club.id, trigger, triggerKey);
  }
  return next;
}

export function chooseYouthTrialPlayer(
  league: LeagueState,
  clubId: string,
  candidateId: string
): LeagueState {
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club || !club.youthTrial) return league;
  const chosen = club.youthTrial.candidates.find((p) => p.id === candidateId);
  if (!chosen) return league;

  const signed: Player = {
    ...chosen,
    ownerClubId: club.id,
    isForSale: false,
    cpuOfferAmount: null,
  };

  return {
    ...league,
    clubs: league.clubs.map((c) => {
      if (c.id !== club.id) return c;
      const nextClub: Club = {
        ...c,
        tactics: {
          ...c.tactics,
          benchIds: [...c.tactics.benchIds, signed.id],
        },
      };
      delete nextClub.youthTrial;
      return nextClub;
    }),
    players: [...league.players, signed],
    feed: [
      makeFeed(
        'league',
        `🌱 ${club.clubName} subió del Equipo B a ${signed.name} (${signed.position} · ${signed.age}a · ${signed.ovr} OVR) tras las Pruebas de Cantera.`,
        `_yt_pick_${signed.id}`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

export function refreshScoutPrivateOffersForRound(
  league: LeagueState,
  targetRound: number
): LeagueState {
  const staffEnabled = Boolean(league.clubStaffEnabled);
  const usedNames = collectUsedNames(league.players);
  const interval = STAFF_EFFECT_TABLES.scout.privateAgendaIntervalRounds;

  const updatedClubs = league.clubs.map((club) => {
    if (club.isBot || club.status !== 'approved') return club;
    let nextClub: Club = club;
    // Expire previous round's private offer if still unpurchased
    if (club.scoutPrivateOffer && club.scoutPrivateOffer.expiresAfterRound < targetRound) {
      nextClub = { ...club };
      delete nextClub.scoutPrivateOffer;
    }
    if (!staffEnabled || league.status !== 'active') return nextClub;

    const scoutLvl = getClubStaffLevel(nextClub.staff, 'chiefScout', true);
    if (scoutLvl < STAFF_EFFECT_TABLES.scout.privateAgendaMinLevel) return nextClub;

    // Trigger every 3 rounds: rounds 1, 4, 7, 10...
    if ((targetRound - 1) % interval !== 0) return nextClub;
    if (nextClub.scoutPrivateOffer && nextClub.scoutPrivateOffer.round === targetRound) {
      return nextClub;
    }

    const rawPlayer = generateScoutPrivatePlayer(
      nextClub.id,
      `${league.id}_s${league.currentSeason}_r${targetRound}`,
      usedNames
    );
    const discountedPrice = Math.round(
      rawPlayer.marketValue * STAFF_EFFECT_TABLES.scout.transferPriceMultiplier
    );
    const offer: ScoutPrivateOffer = {
      id: `spo_${nextClub.id}_s${league.currentSeason}_r${targetRound}`,
      season: league.currentSeason,
      round: targetRound,
      player: rawPlayer,
      price: discountedPrice,
      expiresAfterRound: targetRound,
    };
    return {
      ...nextClub,
      scoutPrivateOffer: offer,
    };
  });

  return {
    ...league,
    clubs: updatedClubs,
  };
}

export function signPrivateScoutPlayer(league: LeagueState, clubId: string): LeagueState {
  if (!league.clubStaffEnabled) return league;
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club || !club.scoutPrivateOffer) return league;

  const offer = club.scoutPrivateOffer;
  if (club.budget < 0 || club.budget < offer.price) return league;

  const signedBase: Player = {
    ...offer.player,
    ownerClubId: club.id,
    isForSale: false,
    cpuOfferAmount: null,
  };
  const signed = applyScoutNegotiatedSalary(signedBase, club, true);

  const historyEntry: TransferHistoryEntry = {
    id: `tr_spo_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
    kind: 'market_buy',
    season: league.currentSeason,
    round: league.currentRound || 1,
    createdAt: Date.now(),
    amount: offer.price,
    playerId: signed.id,
    playerName: signed.name,
    playerNationality: signed.nationality,
    playerAge: signed.age,
    playerPosition: signed.position,
    playerOvr: signed.ovr,
    playerTier: getTierFromOvr(signed.ovr),
    playerAvatarSeed: signed.avatarSeed,
    fromClubId: null,
    fromClubName: 'Agenda Privada',
    toClubId: club.id,
    toClubName: club.clubName,
  };

  return {
    ...league,
    clubs: league.clubs.map((c) => {
      if (c.id !== club.id) return c;
      const nextClub: Club = {
        ...c,
        budget: c.budget - offer.price,
        tactics: {
          ...c.tactics,
          benchIds: [...c.tactics.benchIds, signed.id],
        },
      };
      delete nextClub.scoutPrivateOffer;
      return nextClub;
    }),
    players: [...league.players, signed],
    transferHistory: [historyEntry, ...(league.transferHistory ?? [])].slice(0, 250),
    feed: [
      makeFeed(
        'transfer',
        `🕵️ ${club.clubName} cerró un fichaje secreto de Agenda Privada: ${signed.name} (${signed.position} · ${signed.ovr} OVR) por ${formatExactMoney(offer.price)}.`,
        `_spo_${signed.id}`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

// ============================================================================
// 5. RANDOM DILEMMAS ENGINE (ALL 58 EVENTS + ORGANIC CADENCE + ANTI-REPEAT)
// ============================================================================

interface ClubDilemmaContext {
  isHome: boolean;
  isAway: boolean;
  rivalClub: Club | null;
  rivalHumanOrTop3: boolean;
  lossStreak: number;
  starPlayer: Player | null;
  youngPlayer: Player | null;
  veteranPlayer: Player | null;
  veteran32Player: Player | null;
  subPlayer: Player | null;
  injuredKnockPlayer: Player | null;
}

function buildDilemmaContext(
  league: LeagueState,
  club: Club,
  targetRound: number
): ClubDilemmaContext {
  const clubPlayers = league.players.filter((p) => p.ownerClubId === club.id);
  const starterSet = new Set(club.tactics.starterIds);
  const standings = sortStandings(league.clubs);
  const rankById = new Map<string, number>();
  standings.forEach((c, idx) => rankById.set(c.id, idx + 1));

  const nextMatch = league.matches.find(
    (m) =>
      m.season === league.currentSeason &&
      m.round === targetRound &&
      (m.homeClubId === club.id || m.awayClubId === club.id)
  );
  const isHome = Boolean(nextMatch && nextMatch.homeClubId === club.id);
  const isAway = Boolean(nextMatch && nextMatch.awayClubId === club.id);
  const rivalId = nextMatch ? (isHome ? nextMatch.awayClubId : nextMatch.homeClubId) : null;
  const rivalClub = rivalId ? league.clubs.find((c) => c.id === rivalId) ?? null : null;
  const rivalRank = rivalClub ? (rankById.get(rivalClub.id) ?? 99) : 99;
  const rivalHumanOrTop3 = Boolean(rivalClub && (!rivalClub.isBot || rivalRank <= 3));
  const { lossStreak } = getClubRecentStreak(league, club.id);

  const sortedByOvr = [...clubPlayers].sort((a, b) => b.ovr - a.ovr);
  const starPlayer = sortedByOvr[0] ?? null;
  const youngPlayer =
    clubPlayers
      .filter((p) => p.age <= 22)
      .sort((a, b) => b.ovr - a.ovr)[0] ?? null;
  const veteranPlayer =
    clubPlayers
      .filter((p) => p.age >= 31)
      .sort((a, b) => b.age - a.age || b.ovr - a.ovr)[0] ?? null;
  const veteran32Player =
    clubPlayers
      .filter((p) => p.age >= 32)
      .sort((a, b) => b.age - a.age || b.ovr - a.ovr)[0] ?? null;
  const subPlayer =
    clubPlayers
      .filter((p) => !starterSet.has(p.id) && isPlayerAvailableForMatch(p))
      .sort((a, b) => b.ovr - a.ovr)[0] ?? null;
  const injuredKnockPlayer =
    clubPlayers.find((p) => isPlayerKnocked(p)) ?? null;

  return {
    isHome,
    isAway,
    rivalClub,
    rivalHumanOrTop3,
    lossStreak,
    starPlayer,
    youngPlayer,
    veteranPlayer,
    veteran32Player,
    subPlayer,
    injuredKnockPlayer,
  };
}

export function isDilemmaEligibleForClub(
  def: DilemmaDefinition,
  league: LeagueState,
  club: Club,
  ctx: ClubDilemmaContext
): boolean {
  const c = def.conditions;
  if (!c) return true;
  if (c.isHome && !ctx.isHome) return false;
  if (c.isAway && !ctx.isAway) return false;
  if (c.rivalHumanOrTop3 && !ctx.rivalHumanOrTop3) return false;
  if (c.minLossStreak && ctx.lossStreak < c.minLossStreak) return false;
  if (c.hasKnock && !ctx.injuredKnockPlayer) return false;
  if (c.hasEligibleSub && !ctx.subPlayer) return false;
  if (c.hasVeteranAndYoung && (!ctx.veteranPlayer || !ctx.youngPlayer)) return false;
  if (c.minVeteranAge && !ctx.veteran32Player) return false;
  if (c.hasUnder23 && !ctx.youngPlayer) return false;
  if (c.requiresExtraRevenue && !league.extraRevenueEnabled) return false;
  if (c.requiresStaffRole) {
    if (!league.clubStaffEnabled) return false;
    const lvl = getClubStaffLevel(club.staff, c.requiresStaffRole.role, true);
    if (lvl < c.requiresStaffRole.minLevel) return false;
  }
  return true;
}

function interpolateDilemmaText(
  text: string,
  ctx: ClubDilemmaContext
): string {
  return text
    .replace(/\{starName\}/g, ctx.starPlayer?.name ?? 'tu estrella')
    .replace(/\{youngName\}/g, ctx.youngPlayer?.name ?? 'tu joven promesa')
    .replace(/\{veteranName\}/g, (ctx.veteran32Player ?? ctx.veteranPlayer)?.name ?? 'tu capitán')
    .replace(/\{subName\}/g, ctx.subPlayer?.name ?? 'tu suplente')
    .replace(/\{injuredName\}/g, ctx.injuredKnockPlayer?.name ?? 'tu jugador tocado')
    .replace(/\{rivalName\}/g, ctx.rivalClub?.clubName ?? 'el próximo rival');
}

export function deliverDilemmaToClub(
  league: LeagueState,
  clubId: string,
  targetRound: number,
  options?: { forceDilemmaId?: string; seedSalt?: string }
): { league: LeagueState; deliveredMail: ClubMailMessage | null } {
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return { league, deliveredMail: null };

  const ctx = buildDilemmaContext(league, club, targetRound);
  const eligible = DILEMMAS_CATALOG.filter((d) => isDilemmaEligibleForClub(d, league, club, ctx));
  if (eligible.length === 0) return { league, deliveredMail: null };

  let chosen: DilemmaDefinition | undefined;
  let nextSeen = [...(club.seenDilemmaIds ?? [])];

  if (options?.forceDilemmaId) {
    chosen = DILEMMA_MAP[options.forceDilemmaId];
  }

  if (!chosen) {
    const seenSet = new Set(nextSeen);
    let pool = eligible.filter((d) => !seenSet.has(d.id));
    if (pool.length === 0) {
      // Exhausted all eligible dilemmas for this club -> reset seen pool cleanly
      nextSeen = [];
      pool = eligible;
    }
    const rng = createSeededRng(
      `dil_pick_${league.id}_${club.id}_s${league.currentSeason}_r${targetRound}_${options?.seedSalt ?? ''}`
    );
    chosen = pool[Math.floor(rng() * pool.length)];
  }

  if (!nextSeen.includes(chosen.id)) {
    nextSeen.push(chosen.id);
  }

  const extraRevOn = Boolean(league.extraRevenueEnabled);
  const catMeta = DILEMMA_CATEGORY_META[chosen.category];
  const veteranForCtx = ctx.veteran32Player ?? ctx.veteranPlayer;

  const dilemmaPayload: ClubDilemmaMailData = {
    dilemmaId: chosen.id,
    category: chosen.category,
    season: league.currentSeason,
    round: targetRound,
    defaultOptionId: chosen.defaultOptionId,
    options: chosen.options.map((opt) => ({
      id: opt.id,
      label: interpolateDilemmaText(opt.label, ctx),
      summary: interpolateDilemmaText(
        !extraRevOn && opt.summaryNoMerch ? opt.summaryNoMerch : opt.summary,
        ctx
      ),
      ...(typeof opt.cost === 'number' && opt.cost > 0 ? { cost: opt.cost } : {}),
    })),
    context: {
      ...(ctx.starPlayer ? { starPlayerId: ctx.starPlayer.id } : {}),
      ...(ctx.youngPlayer ? { youngPlayerId: ctx.youngPlayer.id } : {}),
      ...(veteranForCtx ? { veteranPlayerId: veteranForCtx.id } : {}),
      ...(ctx.subPlayer ? { subPlayerId: ctx.subPlayer.id } : {}),
      ...(ctx.injuredKnockPlayer ? { injuredPlayerId: ctx.injuredKnockPlayer.id } : {}),
      ...(ctx.rivalClub ? { rivalClubId: ctx.rivalClub.id, rivalName: ctx.rivalClub.clubName } : {}),
    },
  };

  const mail: ClubMailMessage = {
    id: `mail_dil_${club.id}_s${league.currentSeason}_r${targetRound}_${chosen.number}_${Date.now().toString(36).slice(-3)}`,
    category: 'dilemma',
    season: league.currentSeason,
    round: targetRound,
    senderName: catMeta.senderName,
    senderRole: `${catMeta.label} · ${club.clubName}`,
    subject: interpolateDilemmaText(chosen.title, ctx),
    body: interpolateDilemmaText(chosen.bodyTemplate, ctx),
    createdAt: Date.now(),
    dilemma: dilemmaPayload,
  };

  const nextLeague: LeagueState = {
    ...league,
    clubs: league.clubs.map((c) => {
      if (c.id !== club.id) return c;
      return appendMail(
        {
          ...c,
          seenDilemmaIds: nextSeen,
          roundsSinceLastDilemma: 0,
        },
        [mail]
      );
    }),
  };

  return { league: nextLeague, deliveredMail: mail };
}

function applyDilemmaEffectBundle(
  league: LeagueState,
  club: Club,
  mail: ClubMailMessage,
  bundle: DilemmaEffectBundle,
  rng: () => number
): { club: Club; players: Player[]; summaryText: string } {
  let nextClub: Club = { ...club };
  let nextPlayers = [...league.players];
  const ctxIds = mail.dilemma?.context;
  const clubPlayers = nextPlayers.filter((p) => p.ownerClubId === club.id);
  const starterSet = new Set(club.tactics.starterIds);
  const starters = clubPlayers.filter((p) => starterSet.has(p.id));
  const subs = clubPlayers.filter((p) => !starterSet.has(p.id));
  const extraRevOn = Boolean(league.extraRevenueEnabled);

  const playerById = new Map(clubPlayers.map((p) => [p.id, p]));
  const pickTargetPlayerId = (
    ref: NonNullable<NonNullable<DilemmaEffectBundle['tempEffects']>[number]['targetPlayer']>
  ): string[] => {
    switch (ref) {
      case 'star':
        return ctxIds?.starPlayerId ? [ctxIds.starPlayerId] : starters[0] ? [starters[0].id] : [];
      case 'young':
        return ctxIds?.youngPlayerId ? [ctxIds.youngPlayerId] : [];
      case 'veteran':
        return ctxIds?.veteranPlayerId ? [ctxIds.veteranPlayerId] : [];
      case 'sub':
        return ctxIds?.subPlayerId ? [ctxIds.subPlayerId] : subs[0] ? [subs[0].id] : [];
      case 'injured':
        return ctxIds?.injuredPlayerId ? [ctxIds.injuredPlayerId] : [];
      case 'randomStarter': {
        const pool = starters.length > 0 ? starters : clubPlayers;
        return pool.length > 0 ? [pool[Math.floor(rng() * pool.length)].id] : [];
      }
      case 'random2Players': {
        const pool = [...clubPlayers];
        const picked: string[] = [];
        for (let i = 0; i < 2 && pool.length > 0; i++) {
          const idx = Math.floor(rng() * pool.length);
          picked.push(pool[idx].id);
          pool.splice(idx, 1);
        }
        return picked;
      }
    }
  };

  if (bundle.budgetDelta) {
    nextClub.budget = Math.round(nextClub.budget + bundle.budgetDelta);
  }
  if (!extraRevOn && bundle.noMerchBudgetFallback) {
    nextClub.budget = Math.round(nextClub.budget + bundle.noMerchBudgetFallback);
  }
  if (bundle.happinessDelta) {
    nextClub.fanHappiness = Math.max(0, Math.min(100, nextClub.fanHappiness + bundle.happinessDelta));
  }

  // Energy changes
  if (bundle.energyDelta && bundle.energyDelta.length > 0) {
    const energyDeltaById = new Map<string, number>();
    const addEnergy = (ids: string[], amt: number) => {
      for (const id of ids) {
        energyDeltaById.set(id, (energyDeltaById.get(id) ?? 0) + amt);
      }
    };
    for (const item of bundle.energyDelta) {
      if (item.target === 'all') {
        addEnergy(clubPlayers.map((p) => p.id), item.amount);
      } else if (item.target === 'starters') {
        addEnergy(starters.map((p) => p.id), item.amount);
      } else if (item.target === 'subs') {
        addEnergy(subs.map((p) => p.id), item.amount);
      } else if (item.target === 'star') {
        addEnergy(pickTargetPlayerId('star'), item.amount);
      } else if (item.target === 'veteran') {
        addEnergy(pickTargetPlayerId('veteran'), item.amount);
      } else if (item.target === 'randomStarter') {
        addEnergy(pickTargetPlayerId('randomStarter'), item.amount);
      } else if (item.target === 'random2Starters') {
        const pool = [...(starters.length >= 2 ? starters : clubPlayers)];
        const ids: string[] = [];
        for (let i = 0; i < 2 && pool.length > 0; i++) {
          const idx = Math.floor(rng() * pool.length);
          ids.push(pool[idx].id);
          pool.splice(idx, 1);
        }
        addEnergy(ids, item.amount);
      } else if (item.target === 'random3') {
        const pool = [...clubPlayers];
        const ids: string[] = [];
        for (let i = 0; i < 3 && pool.length > 0; i++) {
          const idx = Math.floor(rng() * pool.length);
          ids.push(pool[idx].id);
          pool.splice(idx, 1);
        }
        addEnergy(ids, item.amount);
      }
    }

    if (energyDeltaById.size > 0) {
      nextPlayers = nextPlayers.map((p) => {
        const d = energyDeltaById.get(p.id);
        if (!d) return p;
        return {
          ...p,
          stamina: Math.max(
            ENERGY_BALANCE.minStamina,
            Math.min(ENERGY_BALANCE.maxStamina, Math.round((p.stamina + d) * 2) / 2)
          ),
        };
      });
    }
  }

  // Immediate stat boost (#18 mentoría, #33 torneo juvenil)
  if (bundle.statBoostImmediate) {
    const { target, mode, amount } = bundle.statBoostImmediate;
    const targetIds = new Set<string>();
    if (target === 'young' && ctxIds?.youngPlayerId) {
      targetIds.add(ctxIds.youngPlayerId);
    } else if (target === 'allUnder23') {
      clubPlayers.filter((p) => p.age < 23).forEach((p) => targetIds.add(p.id));
    }
    const statKeys: (keyof PlayerStats)[] = ['atk', 'def', 'pas', 'dri', 'gk'];
    if (targetIds.size > 0) {
      nextPlayers = nextPlayers.map((p) => {
        if (!targetIds.has(p.id)) return p;
        const chosenStat: keyof PlayerStats =
          mode === 'primary'
            ? getPrimaryStatKeyForPosition(p.position)
            : p.position === 'POR'
              ? 'gk'
              : statKeys[Math.floor(rng() * 4)];
        const { updatedStats, appliedChanges } = applyStatDeltaWithSpillover(
          p.stats,
          p.position,
          chosenStat,
          amount
        );
        if (appliedChanges.length === 0) return p;
        const ovr = calculatePlayerOvr(p.position, updatedStats);
        const upgraded: Player = {
          ...p,
          stats: updatedStats,
          ovr,
          tier: calculatePlayerTier(ovr),
          marketValue: calculateMarketValue(ovr),
          seasonSalary: calculatePlayerEffectiveSeasonSalary(ovr, p),
        };
        return recordPlayerProgression(p, upgraded, {
          season: league.currentSeason,
          round: league.currentRound || 1,
          source: 'dilemma',
          statKey: appliedChanges[0].statKey,
        });
      });
    }
  }

  // Youth player signing (#32 Chollo clandestino, #37 Promesa libre)
  let signedNote = '';
  if (bundle.signYouthPlayer) {
    const spec = bundle.signYouthPlayer;
    const usedNames = collectUsedNames(nextPlayers);
    const prospect = generateProspectPlayer({
      id: `dilp_${club.id}_s${league.currentSeason}_r${league.currentRound}_${Math.floor(rng() * 9999)}`,
      ownerClubId: club.id,
      minAge: spec.age,
      maxAge: spec.age,
      minOvr: spec.minOvr,
      maxOvr: spec.maxOvr,
      rng,
      usedNames,
    });
    const negotiated = applyScoutNegotiatedSalary(
      prospect,
      nextClub,
      Boolean(league.clubStaffEnabled)
    );
    nextPlayers.push(negotiated);
    nextClub = {
      ...nextClub,
      tactics: {
        ...nextClub.tactics,
        benchIds: [...nextClub.tactics.benchIds, negotiated.id],
      },
    };
    signedNote = `${spec.label}: se incorpora ${negotiated.name} (${negotiated.position} · ${negotiated.age}a · ${negotiated.ovr} OVR).`;
  }

  // Next Youth Trial OVR bonus (#38)
  if (bundle.nextYouthTrialOvrBonus) {
    nextClub.nextYouthTrialOvrBonus =
      (nextClub.nextYouthTrialOvrBonus ?? 0) + bundle.nextYouthTrialOvrBonus;
  }

  // Temporary match effects
  if (bundle.tempEffects && bundle.tempEffects.length > 0) {
    const existing = [...(nextClub.activeDilemmaEffects ?? [])];
    for (let i = 0; i < bundle.tempEffects.length; i++) {
      const eff = bundle.tempEffects[i];
      if (eff.requiresExtraRevenue && !extraRevOn) continue;
      if (eff.targetPlayer) {
        const ids = pickTargetPlayerId(eff.targetPlayer);
        for (const pid of ids) {
          existing.push({
            id: `deff_${mail.dilemma!.dilemmaId}_${i}_${pid}_${Date.now().toString(36).slice(-3)}`,
            dilemmaId: mail.dilemma!.dilemmaId,
            kind: eff.kind,
            amount: eff.amount,
            remainingMatches: eff.durationMatches,
            playerId: pid,
            ...(eff.homeOnly ? { homeOnly: true } : {}),
            ...(eff.awayOnly ? { awayOnly: true } : {}),
          });
        }
      } else {
        existing.push({
          id: `deff_${mail.dilemma!.dilemmaId}_${i}_${Date.now().toString(36).slice(-3)}`,
          dilemmaId: mail.dilemma!.dilemmaId,
          kind: eff.kind,
          amount: eff.amount,
          remainingMatches: eff.durationMatches,
          ...(eff.homeOnly ? { homeOnly: true } : {}),
          ...(eff.awayOnly ? { awayOnly: true } : {}),
        });
      }
    }
    if (existing.length > 0) {
      nextClub.activeDilemmaEffects = existing;
    }
  }

  // Pending post-match conditional bet (#1, #2, #7, #16, #24)
  if (bundle.bet) {
    const bets = [...(nextClub.pendingDilemmaBets ?? [])];
    const subP = ctxIds?.subPlayerId ? playerById.get(ctxIds.subPlayerId) : undefined;
    bets.push({
      id: `dbet_${mail.dilemma!.dilemmaId}_r${league.currentRound || 1}`,
      dilemmaId: mail.dilemma!.dilemmaId,
      kind: bundle.bet,
      season: league.currentSeason,
      round: league.currentRound || 1,
      ...(bundle.bet === 'sub_starts_promise' && subP
        ? { playerId: subP.id, playerName: subP.name }
        : {}),
      ...(ctxIds?.rivalName ? { rivalName: ctxIds.rivalName } : {}),
    });
    nextClub.pendingDilemmaBets = bets;
  }

  const rawText = signedNote || bundle.outcomeText || 'Decisión ejecutada.';
  const starName = ctxIds?.starPlayerId ? playerById.get(ctxIds.starPlayerId)?.name : undefined;
  const youngName = ctxIds?.youngPlayerId ? playerById.get(ctxIds.youngPlayerId)?.name : undefined;
  const vetName = ctxIds?.veteranPlayerId ? playerById.get(ctxIds.veteranPlayerId)?.name : undefined;
  const subName = ctxIds?.subPlayerId ? playerById.get(ctxIds.subPlayerId)?.name : undefined;
  const injName = ctxIds?.injuredPlayerId ? playerById.get(ctxIds.injuredPlayerId)?.name : undefined;
  const summaryText = rawText
    .replace(/\{starName\}/g, starName ?? 'tu estrella')
    .replace(/\{youngName\}/g, youngName ?? 'tu promesa')
    .replace(/\{veteranName\}/g, vetName ?? 'tu veterano')
    .replace(/\{subName\}/g, subName ?? 'tu suplente')
    .replace(/\{injuredName\}/g, injName ?? 'tu jugador')
    .replace(/\{rivalName\}/g, ctxIds?.rivalName ?? 'el rival');

  return { club: nextClub, players: nextPlayers, summaryText };
}

export function resolveClubDilemma(
  league: LeagueState,
  clubId: string,
  mailId: string,
  optionId: string,
  isAutoResolve = false
): { league: LeagueState; ok: boolean; summary?: string; errorMessage?: string } {
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return { league, ok: false, errorMessage: 'Club no válido.' };

  const mail = (club.mailbox ?? []).find((m) => m.id === mailId && m.category === 'dilemma' && m.dilemma);
  if (!mail || !mail.dilemma) {
    return { league, ok: false, errorMessage: 'Dilema no encontrado.' };
  }
  if (mail.dilemma.resolvedOptionId) {
    return { league, ok: false, errorMessage: 'Este dilema ya fue resuelto.' };
  }

  const def = DILEMMA_MAP[mail.dilemma.dilemmaId];
  if (!def) {
    return { league, ok: false, errorMessage: 'Definición de dilema desconocida.' };
  }

  let opt = def.options.find((o) => o.id === optionId);
  if (!opt) {
    return { league, ok: false, errorMessage: 'Opción no válida.' };
  }

  const cost = opt.cost ?? 0;
  if (cost > 0 && (club.budget < 0 || club.budget < cost)) {
    if (isAutoResolve) {
      // Fallback to a zero-cost option if auto-resolving with low budget
      const freeFallback = def.options.find((o) => !o.cost) ?? def.options[def.options.length - 1];
      opt = freeFallback;
    } else {
      return {
        league,
        ok: false,
        errorMessage:
          club.budget < 0
            ? 'Saldo negativo: recupera saldo positivo antes de asumir gastos en dilemas.'
            : `Presupuesto insuficiente (requiere ${formatExactMoney(cost)}).`,
      };
    }
  }

  const effectiveCost = opt.cost ?? 0;
  let workingClub: Club =
    effectiveCost > 0 ? { ...club, budget: Math.round(club.budget - effectiveCost) } : { ...club };

  const rng = createSeededRng(
    `dil_res_${league.id}_${club.id}_${mail.id}_${opt.id}_${league.currentRound}`
  );
  let bundle: DilemmaEffectBundle | undefined = opt.immediate;
  if (opt.roll) {
    bundle = rng() < opt.roll.chance ? opt.roll.success : opt.roll.failure;
  }

  let nextPlayers = league.players;
  let summaryText = 'Decisión registrada.';
  if (bundle) {
    const applied = applyDilemmaEffectBundle(league, workingClub, mail, bundle, rng);
    workingClub = applied.club;
    nextPlayers = applied.players;
    summaryText = applied.summaryText;
  }

  const updatedMailbox = (workingClub.mailbox ?? []).map((m) =>
    m.id === mail.id && m.dilemma
      ? {
          ...m,
          dilemma: {
            ...m.dilemma,
            resolvedOptionId: opt!.id,
            resolvedSummary: summaryText,
            ...(isAutoResolve ? { autoResolved: true } : {}),
          },
        }
      : m
  );

  workingClub = {
    ...workingClub,
    mailbox: pruneClubMailbox(updatedMailbox),
  };

  return {
    ok: true,
    summary: summaryText,
    league: {
      ...league,
      clubs: league.clubs.map((c) => (c.id === club.id ? workingClub : c)),
      players: nextPlayers,
    },
  };
}

/**
 * Auto-resolves any unanswered dilemmas using their neutral/conservative `defaultOptionId`
 * right before settling a round so unresolved dilemmas never block league progression.
 */
export function autoResolveUnansweredDilemmas(league: LeagueState): LeagueState {
  if (!league.randomDilemmasEnabled) return league;
  let next = league;
  for (const club of league.clubs) {
    if (club.isBot || !club.mailbox) continue;
    const pending = club.mailbox.filter(
      (m) => m.category === 'dilemma' && m.dilemma && !m.dilemma.resolvedOptionId
    );
    for (const mail of pending) {
      const res = resolveClubDilemma(next, club.id, mail.id, mail.dilemma!.defaultOptionId, true);
      if (res.ok) next = res.league;
    }
  }
  return next;
}

/**
 * Evaluates post-match conditional dilemma bets (#1, #2, #7, #16, #24) and decrements/expires
 * temporary dilemma effects after a round settles.
 */
export function settleDilemmaBetsAndTickEffects(
  league: LeagueState,
  settledMatches: MatchRecord[],
  isFinalRound: boolean
): LeagueState {
  const matchByClubId = new Map<string, MatchRecord>();
  for (const m of settledMatches) {
    matchByClubId.set(m.homeClubId, m);
    matchByClubId.set(m.awayClubId, m);
  }

  const newFeeds: FeedEvent[] = [];

  const updatedClubs = league.clubs.map((club) => {
    if (club.isBot) return club;
    const match = matchByClubId.get(club.id);
    const isHome = Boolean(match && match.homeClubId === club.id);
    let nextClub: Club = { ...club };
    let mutated = false;

    // 1. Evaluate pending post-match bets
    if (match && nextClub.pendingDilemmaBets && nextClub.pendingDilemmaBets.length > 0) {
      mutated = true;
      const doubleForfeit = Boolean(match.forfeit?.homeForfeit && match.forfeit?.awayForfeit);
      const gf = isHome ? match.homeScore : match.awayScore;
      const ga = isHome ? match.awayScore : match.homeScore;
      const won = !doubleForfeit && gf > ga;
      const lost = doubleForfeit || gf < ga;
      const lineupIds = (isHome ? match.lineups?.home : match.lineups?.away) ?? [];
      const remainingBets: PendingDilemmaBet[] = [];
      const extraEffects: ActiveDilemmaEffect[] = [];

      for (const bet of nextClub.pendingDilemmaBets) {
        if (bet.season !== league.currentSeason || bet.round > league.currentRound) {
          remainingBets.push(bet);
          continue;
        }
        switch (bet.kind) {
          case 'win_bonus_loss_happy':
            if (won) {
              nextClub.budget += 350_000;
              nextClub.fanHappiness = Math.min(100, nextClub.fanHappiness + 8);
              newFeeds.push(
                makeFeed(
                  'league',
                  `💰 Prima del Presidente cobrada: ${club.clubName} ganó el partido clave (+€350.000 y +8 felicidad).`,
                  `_dbet1_${club.id}`
                )
              );
            } else if (lost) {
              nextClub.fanHappiness = Math.max(0, nextClub.fanHappiness - 4);
            }
            break;
          case 'goals_2plus_vs_0':
            if (gf >= 2) {
              nextClub.budget += 250_000;
              nextClub.fanHappiness = Math.min(100, nextClub.fanHappiness + 5);
            } else if (gf === 0) {
              nextClub.fanHappiness = Math.max(0, nextClub.fanHappiness - 5);
            }
            break;
          case 'clean_sheet_vs_concede2':
            if (!doubleForfeit && ga === 0) {
              nextClub.budget += 300_000;
            } else if (ga >= 2) {
              nextClub.fanHappiness = Math.max(0, nextClub.fanHappiness - 4);
            }
            break;
          case 'sub_starts_promise':
            if (bet.playerId && !lineupIds.includes(bet.playerId)) {
              // Manager broke promise -> -5% personal performance for 2 rounds
              extraEffects.push({
                id: `deff_broken_prom_${bet.playerId}_r${league.currentRound}`,
                dilemmaId: bet.dilemmaId,
                kind: 'player_perf_pct',
                amount: -5,
                remainingMatches: 2,
                playerId: bet.playerId,
              });
            }
            break;
          case 'heated_press_conference':
            if (won) {
              nextClub.budget += 200_000;
              nextClub.fanHappiness = Math.min(100, nextClub.fanHappiness + 10);
              newFeeds.push(
                makeFeed(
                  'league',
                  `🎙️ ¡Habló en el campo! ${club.managerName} (${club.clubName}) calentó la previa ante ${bet.rivalName ?? 'su rival'} y ganó (+€200K, +10 felicidad).`,
                  `_dbet24_w_${club.id}`
                )
              );
            } else if (lost) {
              nextClub.fanHappiness = Math.max(0, nextClub.fanHappiness - 9);
              newFeeds.push(
                makeFeed(
                  'league',
                  `🎙️ ¡Zasca en el Muro! ${club.clubName} calentó el duelo frente a ${bet.rivalName ?? 'su rival'} y cayó derrotado (-9 felicidad).`,
                  `_dbet24_l_${club.id}`
                )
              );
            }
            break;
        }
      }

      if (remainingBets.length > 0 && !isFinalRound) nextClub.pendingDilemmaBets = remainingBets;
      else delete nextClub.pendingDilemmaBets;

      if (extraEffects.length > 0 && !isFinalRound) {
        nextClub.activeDilemmaEffects = [...(nextClub.activeDilemmaEffects ?? []), ...extraEffects];
      }
    }

    // 2. Tick down temporary dilemma effects (homeOnly only ticks on home matches; awayOnly on away matches)
    if (nextClub.activeDilemmaEffects && nextClub.activeDilemmaEffects.length > 0) {
      mutated = true;
      if (isFinalRound) {
        delete nextClub.activeDilemmaEffects;
      } else if (match) {
        const remaining = nextClub.activeDilemmaEffects
          .map((eff) => {
            if (eff.homeOnly && !isHome) return eff;
            if (eff.awayOnly && isHome) return eff;
            return { ...eff, remainingMatches: eff.remainingMatches - 1 };
          })
          .filter((eff) => eff.remainingMatches > 0);
        if (remaining.length > 0) nextClub.activeDilemmaEffects = remaining;
        else delete nextClub.activeDilemmaEffects;
      }
    }

    return mutated ? nextClub : club;
  });

  return {
    ...league,
    clubs: updatedClubs,
    feed: [...newFeeds, ...league.feed].slice(0, 45),
  };
}

/**
 * Rolls organic progressive dilemma cadence (`0 / 18 / 42 / 72 / 100%`) independently for each
 * approved human club when advancing into `nextRound` (Bots IA never receive dilemmas).
 */
export function rollNextRoundDilemmas(league: LeagueState, nextRound: number): LeagueState {
  if (!league.randomDilemmasEnabled || league.status !== 'active') return league;

  let working = league;
  const humanClubs = working.clubs.filter((c) => !c.isBot && c.status === 'approved');

  for (const hc of humanClubs) {
    const liveClub = working.clubs.find((c) => c.id === hc.id);
    if (!liveClub) continue;
    const nextSince = (liveClub.roundsSinceLastDilemma ?? 0) + 1;
    const prob = getDilemmaTriggerProbability(nextSince);
    const rng = createSeededRng(
      `dil_cad_${working.id}_${liveClub.id}_s${working.currentSeason}_r${nextRound}`
    );

    if (prob > 0 && rng() < prob) {
      const res = deliverDilemmaToClub(working, liveClub.id, nextRound);
      if (res.deliveredMail) {
        working = res.league;
        continue;
      }
    }

    working = {
      ...working,
      clubs: working.clubs.map((c) =>
        c.id === liveClub.id ? { ...c, roundsSinceLastDilemma: nextSince } : c
      ),
    };
  }

  return working;
}

// ============================================================================
// 6. DEMO TESTING UTILITIES (ONLY INVOKED IN DEMO MODE)
// ============================================================================

export function triggerDemoDilemma(league: LeagueState, clubId: string): LeagueState {
  if (!league.randomDilemmasEnabled) return league;
  const res = deliverDilemmaToClub(league, clubId, Math.max(1, league.currentRound || 1), {
    seedSalt: `demo_${Date.now()}`,
  });
  return res.league;
}

export function triggerDemoYouthTrial(league: LeagueState, clubId: string): LeagueState {
  if (!league.clubStaffEnabled) return league;
  return createYouthTrialForClub(league, clubId, 'demo');
}

export function triggerDemoScoutPrivateOffer(league: LeagueState, clubId: string): LeagueState {
  if (!league.clubStaffEnabled) return league;
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return league;
  const usedNames = collectUsedNames(league.players);
  const rawPlayer = generateScoutPrivatePlayer(
    club.id,
    `demo_${Date.now().toString(36)}`,
    usedNames
  );
  const discountedPrice = Math.round(
    rawPlayer.marketValue * STAFF_EFFECT_TABLES.scout.transferPriceMultiplier
  );
  const offer: ScoutPrivateOffer = {
    id: `spo_demo_${club.id}_${Date.now().toString(36)}`,
    season: league.currentSeason,
    round: Math.max(1, league.currentRound || 1),
    player: rawPlayer,
    price: discountedPrice,
    expiresAfterRound: Math.max(1, league.currentRound || 1),
  };
  return {
    ...league,
    clubs: league.clubs.map((c) => (c.id === club.id ? { ...c, scoutPrivateOffer: offer } : c)),
  };
}
