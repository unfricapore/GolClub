import type {
  ActiveConsumableEffect,
  ArcadeRoundPhase,
  Club,
  ClubCrestConfig,
  ClubDivision,
  ClubMailMessage,
  ConsumableItem,
  ConsumableResultContext,
  CrestPattern,
  CrestShape,
  DivisionSize,
  DraftAutoPickStrategy,
  DraftFormat,
  DraftTurnDurationHours,
  FeedEvent,
  FormationId,
  HumanStartDivision,
  LeagueEconomyModules,
  LeagueGameMode,
  LeagueState,
  LeagueStructure,
  MarketBid,
  MatchRecord,
  MatchVisualMode,
  Mentality,
  MinigameType,
  PackRewardItem,
  PackType,
  PendingConsumablePack,
  PendingPack,
  Player,
  Position,
  PostDraftMarketRotations,
  SecondDivisionChampionRecord,
  SponsorContract,
  StatKey,
  TicketPriceLevel,
  TransferBidSummary,
  TransferHistoryEntry,
  TransferKind,
} from '../types/game';
import {
  agePlayerForNewSeason,
  applyBalancedOvrJump,
  applyStatDeltaWithSpillover,
  applyTrainingDeltaToPlayer,
  calculateAttendanceAndGateReceipts,
  calculateDailyTrainingRanking,
  calculateMarketValue,
  calculateMaxSponsorSlots,
  calculatePlayerEffectiveSeasonSalary,
  calculatePlayerOvr,
  calculatePlayerTier,
  calculateProratedSalaryExpense,
  calculateProratedSponsorIncome,
  calculateSeasonSalary,
  calculateStadiumUpgradeCost,
  calculateTopScorers,
  clearPlayerMedicalAndDisciplineForNewSeason,
  DEFAULT_INITIAL_BUDGET,
  formatExactMoney,
  formatMoney,
  generateCpuOffer,
  getClubAvailableBidBudget,
  getClubMinBidAmount,
  getEffectiveOvr,
  getPlayerHealthStatus,
  getPlayerInjuryRounds,
  getPlayerSuspensionRounds,
  getPlayerYellowCards,
  getPositionLine,
  getTierFromOvr,
  getTrainingRoundKey,
  hasActiveDoubleProgression,
  hasActiveMasterPlan,
  hasActivePerformanceBoost,
  hasActiveRoleFit,
  isClubCrestConfigEqual,
  isPlayerProtectedRookie,
  LINE_SUBPOSITIONS,
  MINIGAME_META,
  normalizeClubShortName,
  pruneClubMailbox,
  recordPlayerProgression,
  resolveClubCrestConfig,
  sanitizeClubCrestConfig,
  selectFeaturedMatchId,
  sortStandings,
  sortStandingsByDivision,
  SPONSOR_CATALOG,
  STAT_SHORT_LABELS,
} from './calculations';
import {
  applyOffseasonLoanRetention,
  applyScoutNegotiatedSalary,
  autoResolveUnansweredDilemmas,
  chooseYouthTrialPlayer,
  createYouthTrialForClub,
  deliverDilemmaToClub,
  processRoundDynamicSponsors,
  refreshScoutPrivateOffersForRound,
  repayBankLoanEarly,
  resolveClubDilemma,
  rollNextRoundDilemmas,
  setLeagueEconomyModules,
  settleDilemmaBetsAndTickEffects,
  signDynamicSponsor,
  signPrivateScoutPlayer,
  takeBankLoan,
  terminateDynamicSponsor,
  triggerDemoDilemma,
  triggerDemoScoutPrivateOffer,
  triggerDemoYouthTrial,
  triggerYouthTrialsForRound,
  upgradeClubStaff,
} from './economyActions';
import { DEFAULT_NEW_LEAGUE_ECONOMY_MODULES } from '../config/economyBalance';
import { DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS } from '../config/draftBalance';
import { getClubStaffLevel, STAFF_EFFECT_TABLES } from '../config/staffBalance';
import {
  advanceExpiredDraftTurn as advanceExpiredDraftTurnRaw,
  applyBotLowerTableBoost,
  closePostDraftMarketRotation as closePostDraftMarketRotationRaw,
  forceAdminDraftAutoPick as forceAdminDraftAutoPickRaw,
  generateDraftPool,
  openSeasonDraft as openSeasonDraftRaw,
  resolveDraftTurnForConvertedBot as resolveDraftTurnForConvertedBotRaw,
  runDraftLottery,
  saveDraftPriorityQueue,
  setLeagueDraftSettings,
  startDemoDraftNow as startDemoDraftNowRaw,
  submitDraftTurn as submitDraftTurnRaw,
  togglePostDraftMarketReady as togglePostDraftMarketReadyRaw,
} from './draftActions';
import { getTrustedNow } from '../utils/trustedClock';
import { DIVISIONS_CONFIG } from '../config/botScalingBalance';
import {
  buildSeasonLeagueSlots,
  getClubDivision,
  getDivisionPromoRelegCount,
  getDivisionSize,
  getHumanStartDivision,
  isDivisionsLeague,
} from './calendarSlots';
import { runOffseasonBotSummerMarket } from './botScaling';

export {
  applyBotLowerTableBoost,
  generateDraftPool,
  runDraftLottery,
  runOffseasonBotSummerMarket,
  saveDraftPriorityQueue,
  setLeagueDraftSettings,
};

export {
  applyOffseasonLoanRetention,
  applyScoutNegotiatedSalary,
  autoResolveUnansweredDilemmas,
  chooseYouthTrialPlayer,
  createYouthTrialForClub,
  deliverDilemmaToClub,
  processRoundDynamicSponsors,
  refreshScoutPrivateOffersForRound,
  repayBankLoanEarly,
  resolveClubDilemma,
  rollNextRoundDilemmas,
  setLeagueEconomyModules,
  settleDilemmaBetsAndTickEffects,
  signDynamicSponsor,
  signPrivateScoutPlayer,
  takeBankLoan,
  terminateDynamicSponsor,
  triggerDemoDilemma,
  triggerDemoScoutPrivateOffer,
  triggerDemoYouthTrial,
  triggerYouthTrialsForRound,
  upgradeClubStaff,
};
import {
  buildAutoLineup,
  createSeededRng,
  generateBotClubsAndPlayers,
  generateDailyMarketPlayers,
  generateInitialSquad,
  generateInviteCode,
  generatePackRewardPlayer,
  generatePackRewards,
  generateRoundRobinSchedule,
  generateYouthAcademyPlayer,
  getTodayIso,
} from './generators';
import {
  applyAgeWeightedStatGain,
  ENERGY_BALANCE,
  getRetirementNoticeProbability,
  YOUTH_ACADEMY_CONFIG,
} from '../config/careerBalance';
import {
  CONSUMABLE_DEF_MAP,
  CONSUMABLE_LOCKER_LIMIT,
  getConsumableEnergyGainPct,
  getPermanentConversionTargets,
  MASTER_PLAN_BALANCED_ERROR,
  MAX_TEMP_CONSUMABLES_PER_MATCH,
  rollConsumablePackChoices,
} from '../config/consumableBalance';
import {
  PACK_DEFINITIONS,
  PACK_FEED_MIN_GOLD_OVR,
  SEASON_PODIUM_PACK_REWARDS,
} from '../config/packBalance';
import {
  buildConsumablePackMail,
  buildDivisionMovementMail,
  buildFranchisePackMail,
  buildRetirementNoticeMail,
  buildSeasonPodiumPackMail,
  buildSecondDivisionChampionMail,
  buildYouthPromotionMail,
} from '../config/clubMailTemplates';
import {
  applyMatchSettlement,
  getClubStartingXISlots,
  getMatchDurationMinutesLabel,
  getMatchVisualMode,
  getSynchronizedMatchMinute,
  REAL_MATCH_DURATION_MS,
  simulateDeterministicMatch,
  type MatchPerformanceChange,
  type MatchSettlementIncident,
} from './matchSimulator';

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

function makeTransferEntry(params: {
  kind: TransferKind;
  season: number;
  round: number;
  amount: number;
  player: Player;
  fromClub?: Club | null;
  toClub?: Club | null;
  bids?: TransferBidSummary[];
  createdAt?: number;
  suffix?: string;
}): TransferHistoryEntry {
  const {
    kind,
    season,
    round,
    amount,
    player,
    fromClub,
    toClub,
    bids,
    createdAt = Date.now(),
    suffix = '',
  } = params;
  return {
    id: `tr_${createdAt}_${Math.floor(Math.random() * 100000)}${suffix}`,
    kind,
    season,
    round,
    createdAt,
    amount: Math.round(amount),
    playerId: player.id,
    playerName: player.name,
    playerNationality: player.nationality,
    playerAge: player.age,
    playerPosition: player.position,
    playerOvr: player.ovr,
    playerTier: getTierFromOvr(player.ovr),
    playerAvatarSeed: player.avatarSeed,
    fromClubId: fromClub?.id ?? null,
    fromClubName: fromClub?.clubName ?? 'Mercado Libre',
    fromShortName: fromClub?.shortName,
    fromPrimaryColor: fromClub?.primaryColor,
    fromSecondaryColor: fromClub?.secondaryColor,
    toClubId: toClub?.id ?? null,
    toClubName: toClub?.clubName ?? 'CPU / Mercado',
    toShortName: toClub?.shortName,
    toPrimaryColor: toClub?.primaryColor,
    toSecondaryColor: toClub?.secondaryColor,
    ...(bids && bids.length >= 2 ? { bids } : {}),
  };
}

/**
 * Organic Bot training aligned with the top-half human training pace:
 * - Each Bot has a ~50% chance per discipline (average ~2.5 disciplines) to earn +1 base
 *   EXCLUSIVELY for players in that discipline's main positions.
 * - Every positive gain passes through `applyAgeWeightedStatGain` so Bots follow the exact same age curve.
 */
function applyOrganicBotTraining(
  clubs: Club[],
  players: Player[],
  seed: string
): Player[] {
  const botClubIds = clubs.filter((c) => c.isBot && c.status === 'approved').map((c) => c.id);
  if (botClubIds.length === 0) return players;

  const rng = createSeededRng(`bot_train_${seed}`);
  const allTypes: MinigameType[] = ['regate', 'ataque', 'defensa', 'pases', 'porteria'];
  const botDisciplines = new Map<string, MinigameType[]>();

  for (const botId of botClubIds) {
    const picked = allTypes.filter(() => rng() < 0.5);
    if (picked.length > 0) {
      botDisciplines.set(botId, picked);
    }
  }

  if (botDisciplines.size === 0) return players;

  return players.map((p) => {
    if (!p.ownerClubId) return p;
    const picked = botDisciplines.get(p.ownerClubId);
    if (!picked) return p;
    let updated = p;
    for (const type of picked) {
      const meta = MINIGAME_META[type];
      if (!meta.mainPositions.includes(getPositionLine(updated.position))) continue;
      const weighted = applyAgeWeightedStatGain(1, updated.age, rng);
      if (weighted > 0) {
        updated = applyTrainingDeltaToPlayer(updated, type, weighted, 0);
      }
    }
    return updated;
  });
}

function appendClubMail(club: Club, messages: ClubMailMessage[]): Club {
  if (messages.length === 0) return club;
  const existing = Array.isArray(club.mailbox) ? club.mailbox : [];
  return {
    ...club,
    mailbox: pruneClubMailbox([...messages, ...existing]),
  };
}

function stripPlayerConsumableEffects(club: Club, playerId: string): Club {
  if (!club.activeConsumableEffects || club.activeConsumableEffects.length === 0) return club;
  const filtered = club.activeConsumableEffects.filter(
    (eff) => eff.kind === 'master_plan' || eff.playerId !== playerId
  );
  if (filtered.length === club.activeConsumableEffects.length) return club;
  const next: Club = { ...club };
  if (filtered.length > 0) next.activeConsumableEffects = filtered;
  else delete next.activeConsumableEffects;
  return next;
}

function clearClubConsumablesForBot(club: Club): Club {
  const next: Club = {
    ...club,
    mailbox: (club.mailbox ?? []).filter(
      (m) => !m.consumablePackId && m.category !== 'dilemma'
    ),
  };
  delete next.consumables;
  delete next.pendingConsumablePacks;
  delete next.activeConsumableEffects;
  delete next.staff;
  delete next.loan;
  delete next.dynamicSponsors;
  delete next.youthTrial;
  delete next.youthTrialTriggersDone;
  delete next.nextYouthTrialOvrBonus;
  delete next.scoutPrivateOffer;
  delete next.seenDilemmaIds;
  delete next.roundsSinceLastDilemma;
  delete next.activeDilemmaEffects;
  delete next.pendingDilemmaBets;
  if (next.sponsors.length === 0) {
    next.sponsors = [{ ...SPONSOR_CATALOG[0], signedSeason: 1 }];
  }
  return next;
}

function pickNeededYouthPosition(squad: Player[], rng: () => number): Position {
  const gkCount = squad.filter((p) => p.position === 'POR').length;
  if (gkCount === 0) return 'POR';

  const lineCounts: { line: 'DEF' | 'MED' | 'DEL'; count: number }[] = [
    { line: 'DEF', count: squad.filter((p) => getPositionLine(p.position) === 'DEF').length },
    { line: 'MED', count: squad.filter((p) => getPositionLine(p.position) === 'MED').length },
    { line: 'DEL', count: squad.filter((p) => getPositionLine(p.position) === 'DEL').length },
  ];
  lineCounts.sort((a, b) => a.count - b.count);
  const targetLine = lineCounts[0].line;
  const candidates = LINE_SUBPOSITIONS[targetLine];
  return candidates[Math.floor(rng() * candidates.length)];
}

/**
 * Ensures every approved club (human & Bot IA) has at least `YOUTH_ACADEMY_CONFIG.minSquadSize` (11)
 * players by promoting deterministic 17-19 year Bronze academy graduates.
 * For human clubs, appends a personalized Youth Academy Director letter to `club.mailbox`.
 */
export function ensureMinimumSquadsWithYouth(
  clubs: Club[],
  players: Player[],
  leagueId: string,
  newSeason: number,
  round = 0
): { clubs: Club[]; players: Player[]; promotedCount: number } {
  const usedNames = collectUsedPlayerNames(players);
  const rng = createSeededRng(`youth_fill_${leagueId}_s${newSeason}_r${round}`);
  let nextPlayers = [...players];
  let promotedCount = 0;
  const now = Date.now();

  const nextClubs = clubs.map((club) => {
    if (club.status !== 'approved') return club;
    const clubSquad = nextPlayers.filter((p) => p.ownerClubId === club.id);
    if (clubSquad.length >= YOUTH_ACADEMY_CONFIG.minSquadSize) return club;

    const needed = YOUTH_ACADEMY_CONFIG.minSquadSize - clubSquad.length;
    const added: Player[] = [];
    const mails: ClubMailMessage[] = [];

    for (let i = 0; i < needed; i++) {
      const currentCombined = [...clubSquad, ...added];
      const pos = pickNeededYouthPosition(currentCombined, rng);
      const youth = generateYouthAcademyPlayer(
        club.id,
        pos,
        `s${newSeason}_${i + 1}_${Math.floor(rng() * 9999)}`,
        rng,
        usedNames
      );
      added.push(youth);
      promotedCount += 1;

      if (!club.isBot) {
        const draft = buildYouthPromotionMail(youth, club, newSeason);
        mails.push({
          id: `mail_yth_${club.id}_s${newSeason}_${i + 1}_${youth.id.slice(-4)}`,
          category: 'youth_promotion',
          season: newSeason,
          round,
          senderName: 'Director de Cantera',
          senderRole: `Equipo B · ${club.clubName}`,
          senderPlayerId: youth.id,
          subject: draft.subject,
          body: draft.body,
          createdAt: now + i,
        });
      }
    }

    nextPlayers = [...nextPlayers, ...added];
    const fullSquad = [...clubSquad, ...added];
    const refreshed = buildAutoLineup(fullSquad, club.tactics.formation);
    const updatedClub: Club = {
      ...club,
      tactics: {
        ...club.tactics,
        starterIds: refreshed.starterIds,
        benchIds: refreshed.benchIds,
      },
    };
    return appendClubMail(updatedClub, mails);
  });

  return { clubs: nextClubs, players: nextPlayers, promotedCount };
}

/**
 * Full season-change career lifecycle applied when Season `completedSeason` finishes and
 * the league enters Season `newSeason` offseason:
 * 1. Execute pending retirements (`retiringAfterSeason === true`).
 * 2. Age remaining owned players (+1 year), apply steep veteran decline / prospect gain, and clear medical/disciplinary state.
 * 3. Promote Youth Academy graduates for any club (human or Bot IA) below 11 players (+ mailbox letter for humans).
 * 4. Evaluate new "Última temporada" announcements (`retiringAfterSeason = true`) (+ personal letter for humans).
 */
export function processSeasonRolloverCareerCycle(
  clubs: Club[],
  players: Player[],
  leagueId: string,
  completedSeason: number,
  newSeason: number,
  options?: { skipYouthRefill?: boolean }
): {
  clubs: Club[];
  players: Player[];
  retiredIds: Set<string>;
  humanRetirementsSummary: string[];
} {
  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const retiredIds = new Set<string>();
  const humanRetirementsSummary: string[] = [];

  // 1. Execute pending retirements from the completed season
  const survivingPlayers = players.filter((p) => {
    if (p.ownerClubId && p.retiringAfterSeason) {
      retiredIds.add(p.id);
      const owner = clubById.get(p.ownerClubId);
      if (owner && !owner.isBot) {
        humanRetirementsSummary.push(`${p.name} (${owner.shortName}, ${p.age}a)`);
      }
      return false;
    }
    return true;
  });

  // Clean tactics of clubs that lost retiring players
  let nextClubs = clubs.map((c) => {
    if (c.status !== 'approved') return c;
    const lostAny =
      c.tactics.starterIds.some((id) => retiredIds.has(id)) ||
      c.tactics.benchIds.some((id) => retiredIds.has(id));
    if (!lostAny) return c;
    const remainingSquad = survivingPlayers.filter((p) => p.ownerClubId === c.id);
    const rebuilt = buildAutoLineup(remainingSquad, c.tactics.formation);
    return {
      ...c,
      tactics: {
        ...c.tactics,
        starterIds: rebuilt.starterIds,
        benchIds: rebuilt.benchIds,
      },
    };
  });

  // 2. Age remaining owned players (+1 year), apply career curves, and clear medical/disciplinary status
  let agedPlayers = survivingPlayers.map((p) =>
    p.ownerClubId
      ? clearPlayerMedicalAndDisciplineForNewSeason(agePlayerForNewSeason(p, completedSeason))
      : p
  );

  // 3. Refill any club (< 11 players) automatically with Youth Academy graduates
  // (deferred until after Draft + Post-Draft Market Window when Draft is enabled)
  if (!options?.skipYouthRefill) {
    const youthResult = ensureMinimumSquadsWithYouth(
      nextClubs,
      agedPlayers,
      leagueId,
      newSeason,
      0
    );
    nextClubs = youthResult.clubs;
    agedPlayers = youthResult.players;
  }

  // 4. Evaluate new "Última temporada" retirement notices for the upcoming season
  const retRng = createSeededRng(`ret_notice_${leagueId}_s${newSeason}`);
  const approvedClubMap = new Map(
    nextClubs.filter((c) => c.status === 'approved').map((c) => [c.id, c])
  );
  const newMailsByClubId = new Map<string, ClubMailMessage[]>();
  const now = Date.now();

  const finalPlayers = agedPlayers.map((p, idx) => {
    if (!p.ownerClubId) return p;
    const owner = approvedClubMap.get(p.ownerClubId);
    if (!owner) return p;
    const prob = getRetirementNoticeProbability(p.age, p.position);
    if (prob <= 0 || retRng() >= prob) return p;

    const updatedPlayer: Player = {
      ...p,
      retiringAfterSeason: true,
      isForSale: false,
      cpuOfferAmount: null,
    };

    if (!owner.isBot) {
      const draft = buildRetirementNoticeMail(updatedPlayer, owner, newSeason);
      const list = newMailsByClubId.get(owner.id) ?? [];
      list.push({
        id: `mail_ret_${owner.id}_s${newSeason}_${p.id.slice(-6)}`,
        category: 'retirement_notice',
        season: newSeason,
        round: 0,
        senderName: updatedPlayer.name,
        senderRole: `${updatedPlayer.position} · ${updatedPlayer.age} años`,
        senderAvatarSeed: updatedPlayer.avatarSeed,
        senderPlayerId: updatedPlayer.id,
        subject: draft.subject,
        body: draft.body,
        createdAt: now + 100 + idx,
      });
      newMailsByClubId.set(owner.id, list);
    }

    return updatedPlayer;
  });

  nextClubs = nextClubs.map((c) => {
    const newMails = newMailsByClubId.get(c.id);
    return newMails ? appendClubMail(c, newMails) : c;
  });

  return {
    clubs: nextClubs,
    players: finalPlayers,
    retiredIds,
    humanRetirementsSummary,
  };
}

export function createNewLeagueLobby(params: {
  leagueName: string;
  gameMode?: LeagueGameMode;
  matchVisualMode?: MatchVisualMode;
  leagueStructure?: LeagueStructure;
  divisionSize?: DivisionSize;
  humanStartDivision?: HumanStartDivision;
  maxTeams: number;
  matchesPerDay: 1 | 2;
  matchHours?: string[];
  marketSize: number;
  initialBudget?: number;
  franchisePlayerEnabled?: boolean;
  draftEnabled?: boolean;
  draftFormat?: DraftFormat;
  draftTurnDurationHours?: DraftTurnDurationHours;
  postDraftMarketRotations?: PostDraftMarketRotations;
  economyModules?: Partial<LeagueEconomyModules>;
  adminId: string;
  managerName: string;
  clubName: string;
  shortName?: string;
  primaryColor: string;
  secondaryColor: string;
  crest?: Partial<ClubCrestConfig>;
  crestShape?: CrestShape;
  crestPattern?: CrestPattern;
}): LeagueState {
  const gameMode: LeagueGameMode = params.gameMode === 'arcade' ? 'arcade' : 'classic';
  const matchVisualMode: MatchVisualMode = params.matchVisualMode === '2d' ? '2d' : '25d';
  const leagueStructure: LeagueStructure =
    params.leagueStructure === 'divisions' ? 'divisions' : 'draft';
  const divisionSize: DivisionSize = params.divisionSize === 12 ? 12 : 10;
  const humanStartDivision: HumanStartDivision =
    params.humanStartDivision === 'second' ? 'second' : 'first';
  const maxTeams =
    leagueStructure === 'divisions'
      ? divisionSize * 2
      : Math.max(10, Math.min(20, Math.round(params.maxTeams)));
  const marketSize = Math.max(10, Math.min(50, Math.round(params.marketSize)));
  const initialBudget =
    params.initialBudget && params.initialBudget > 0
      ? Math.round(params.initialBudget)
      : DEFAULT_INITIAL_BUDGET;
  const franchisePlayerEnabled = params.franchisePlayerEnabled ?? true;
  const draftEnabled =
    leagueStructure === 'divisions'
      ? false
      : (params.draftEnabled ?? DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.draftEnabled);
  const draftFormat: DraftFormat =
    params.draftFormat === 'snake_rounds'
      ? 'snake_rounds'
      : DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.draftFormat;
  const draftTurnDurationHours: DraftTurnDurationHours =
    params.draftTurnDurationHours === 12 || params.draftTurnDurationHours === 24
      ? params.draftTurnDurationHours
      : DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.draftTurnDurationHours;
  const postDraftMarketRotations: PostDraftMarketRotations =
    params.postDraftMarketRotations === 0 ||
    params.postDraftMarketRotations === 2 ||
    params.postDraftMarketRotations === 3
      ? params.postDraftMarketRotations
      : DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.postDraftMarketRotations;
  const economyModules: LeagueEconomyModules = {
    ...DEFAULT_NEW_LEAGUE_ECONOMY_MODULES,
    ...(params.economyModules ?? {}),
  };
  const leagueId = `lg_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
  const inviteCode = generateInviteCode(leagueId);
  const clubId = `club_${params.adminId}_${Date.now().toString(36)}`;
  const squad = generateInitialSquad(clubId, leagueId);
  const lineup = buildAutoLineup(squad, '4-4-2');
  const shortName = normalizeClubShortName(params.shortName || params.clubName, 'CLB');
  const crest = sanitizeClubCrestConfig(params.crest, params.crestShape, params.crestPattern);
  const adminDivision: ClubDivision =
    leagueStructure === 'divisions' && humanStartDivision === 'second' ? 2 : 1;

  const adminClub: Club = {
    id: clubId,
    userId: params.adminId,
    managerName: params.managerName,
    isBot: false,
    status: 'approved',
    division: adminDivision,
    joinedSeason: 1,
    clubName: params.clubName.trim(),
    shortName,
    primaryColor: params.primaryColor,
    secondaryColor: params.secondaryColor,
    crest,
    crestShape: crest.shape,
    crestPattern: crest.pattern,
    budget: initialBudget,
    stadiumLevel: 1,
    ticketPrice: 'normal',
    fanHappiness: 70,
    sponsors: economyModules.dynamicSponsorsEnabled
      ? []
      : [{ ...SPONSOR_CATALOG[0], signedSeason: 1 }],
    tactics: {
      formation: '4-4-2',
      mentality: 'balanced',
      starterIds: lineup.starterIds,
      benchIds: lineup.benchIds,
    },
    standing: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
    mailbox: [],
    pendingPacks: [],
  };

  return {
    id: leagueId,
    name: params.leagueName.trim(),
    inviteCode,
    adminId: params.adminId,
    status: 'lobby',
    gameMode,
    matchVisualMode,
    leagueStructure,
    divisionSize,
    humanStartDivision,
    nationalCupEnabled: false,
    europeanCupEnabled: false,
    seasonSlots: [],
    currentSlotIndex: 0,
    arcadeReadyClubIds: [],
    maxTeams,
    matchesPerDay: params.matchesPerDay,
    matchHours:
      params.matchHours && params.matchHours.length >= params.matchesPerDay
        ? params.matchHours.slice(0, params.matchesPerDay)
        : params.matchesPerDay === 2
          ? ['13:00', '20:00']
          : ['20:00'],
    marketSize,
    initialBudget,
    franchisePlayerEnabled,
    draftEnabled,
    draftFormat,
    draftTurnDurationHours,
    postDraftMarketRotations,
    ...economyModules,
    stateVersion: 1,
    currentSeason: 1,
    totalRounds: 0,
    currentRound: 0,
    activeDate: getTodayIso(),
    clubs: [adminClub],
    players: squad,
    minigameScores: [],
    marketBids: [],
    transferOffers: [],
    transferHistory: [],
    matches: [],
    feed: [
      makeFeed(
        'league',
        `${params.managerName} creó la liga "${params.leagueName.trim()}" (${
          leagueStructure === 'divisions'
            ? `Divisiones 1ª y 2ª · ${divisionSize} eq./div.`
            : 'Franquicias'
        } · ${
          gameMode === 'arcade' ? 'Modo Arcade · Ready-Check' : 'Modo Clásico'
        }, presupuesto inicial ${formatExactMoney(initialBudget)}). Código: ${inviteCode}.`
      ),
    ],
    champions: [],
    secondDivisionChampions: [],
  };
}

/**
 * Updates League Structure settings (Franquicias/Draft vs Divisiones 1ª y 2ª).
 * Strictly editable ONLY during Season 1 Preseason Lobby (`status === 'lobby' && currentSeason === 1`).
 */
export function setLeagueStructureSettings(
  league: LeagueState,
  patch: {
    leagueStructure?: LeagueStructure;
    divisionSize?: DivisionSize;
    humanStartDivision?: HumanStartDivision;
    maxTeams?: number;
  }
): LeagueState {
  if (league.status !== 'lobby' || league.currentSeason !== 1) return league;

  const nextStructure: LeagueStructure =
    patch.leagueStructure === 'divisions'
      ? 'divisions'
      : patch.leagueStructure === 'draft'
        ? 'draft'
        : isDivisionsLeague(league)
          ? 'divisions'
          : 'draft';
  const nextDivisionSize: DivisionSize =
    patch.divisionSize === 12
      ? 12
      : patch.divisionSize === 10
        ? 10
        : getDivisionSize(league);
  const nextHumanStartDivision: HumanStartDivision =
    patch.humanStartDivision === 'second'
      ? 'second'
      : patch.humanStartDivision === 'first'
        ? 'first'
        : getHumanStartDivision(league);

  const nextMaxTeams =
    nextStructure === 'divisions'
      ? nextDivisionSize * 2
      : Math.max(
          10,
          Math.min(
            20,
            Math.round(
              typeof patch.maxTeams === 'number'
                ? patch.maxTeams
                : league.maxTeams > 20
                  ? 10
                  : league.maxTeams
            )
          )
        );
  const nextDraftEnabled =
    nextStructure === 'divisions'
      ? false
      : league.leagueStructure === 'divisions'
        ? DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.draftEnabled
        : Boolean(league.draftEnabled);

  let assignedPrimaryCount = 0;
  const reassignedClubs = league.clubs.map((club) => {
    if (nextStructure !== 'divisions') {
      return { ...club, division: 1 as ClubDivision };
    }
    if (club.status !== 'approved') {
      return { ...club, division: (nextHumanStartDivision === 'second' ? 2 : 1) as ClubDivision };
    }
    const primaryDiv: ClubDivision = nextHumanStartDivision === 'second' ? 2 : 1;
    const overflowDiv: ClubDivision = primaryDiv === 1 ? 2 : 1;
    const assignedDiv: ClubDivision =
      assignedPrimaryCount < nextDivisionSize ? primaryDiv : overflowDiv;
    if (assignedDiv === primaryDiv) assignedPrimaryCount += 1;
    return { ...club, division: assignedDiv };
  });

  const unchanged =
    (league.leagueStructure ?? 'draft') === nextStructure &&
    getDivisionSize(league) === nextDivisionSize &&
    getHumanStartDivision(league) === nextHumanStartDivision &&
    league.maxTeams === nextMaxTeams &&
    Boolean(league.draftEnabled) === nextDraftEnabled &&
    reassignedClubs.every((c, idx) => getClubDivision(c) === getClubDivision(league.clubs[idx]));
  if (unchanged) return league;

  return {
    ...league,
    leagueStructure: nextStructure,
    divisionSize: nextDivisionSize,
    humanStartDivision: nextHumanStartDivision,
    maxTeams: nextMaxTeams,
    draftEnabled: nextDraftEnabled,
    clubs: reassignedClubs,
  };
}

export function requestJoinLeague(
  league: LeagueState,
  userId: string,
  managerName: string,
  clubName: string,
  primaryColor: string,
  secondaryColor: string,
  options?: {
    shortName?: string;
    crest?: Partial<ClubCrestConfig>;
    crestShape?: CrestShape;
    crestPattern?: CrestPattern;
  }
): LeagueState {
  if (league.status === 'active') return league;
  if (league.clubs.some((c) => c.userId === userId)) return league;

  const clubId = `club_${userId}_${Date.now().toString(36)}`;
  const shortName = normalizeClubShortName(options?.shortName || clubName, 'MFC');
  const crest = sanitizeClubCrestConfig(options?.crest, options?.crestShape, options?.crestPattern);

  const pendingDivision: ClubDivision = isDivisionsLeague(league)
    ? league.status === 'lobby' &&
      league.currentSeason === 1 &&
      getHumanStartDivision(league) === 'first'
      ? 1
      : 2
    : 1;

  const pendingClub: Club = {
    id: clubId,
    userId,
    managerName,
    isBot: false,
    status: 'pending',
    division: pendingDivision,
    joinedSeason: league.currentSeason,
    clubName: clubName.trim(),
    shortName,
    primaryColor,
    secondaryColor,
    crest,
    crestShape: crest.shape,
    crestPattern: crest.pattern,
    budget: league.initialBudget ?? DEFAULT_INITIAL_BUDGET,
    stadiumLevel: 1,
    ticketPrice: 'normal',
    fanHappiness: 70,
    sponsors: league.dynamicSponsorsEnabled
      ? []
      : [{ ...SPONSOR_CATALOG[0], signedSeason: league.currentSeason }],
    tactics: { formation: '4-4-2', mentality: 'balanced', starterIds: [], benchIds: [] },
    standing: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
  };

  return {
    ...league,
    clubs: [...league.clubs, pendingClub],
    feed: [
      makeFeed('league', `${managerName} (${clubName.trim()}) solicitó unirse a la liga.`),
      ...league.feed,
    ].slice(0, 40),
  };
}

function collectUsedPlayerNames(players: Player[]): Set<string> {
  return new Set(players.map((p) => p.name.toLowerCase()));
}

export function approvePendingMember(league: LeagueState, clubId: string): LeagueState {
  const target = league.clubs.find((c) => c.id === clubId && c.status === 'pending');
  if (!target) return league;

  const usedNames = collectUsedPlayerNames(league.players);
  const squad = generateInitialSquad(clubId, `${league.id}_${league.currentSeason}`, usedNames);
  const lineup = buildAutoLineup(squad, '4-4-2');

  const divisionsMode = isDivisionsLeague(league);
  const divSize = getDivisionSize(league);
  let assignedDivision: ClubDivision = 1;

  if (divisionsMode) {
    if (league.status === 'lobby' && league.currentSeason === 1) {
      const startDiv = getHumanStartDivision(league);
      const primaryDiv: ClubDivision = startDiv === 'second' ? 2 : 1;
      const overflowDiv: ClubDivision = primaryDiv === 1 ? 2 : 1;
      const primaryApprovedCount = league.clubs.filter(
        (c) => c.status === 'approved' && getClubDivision(c) === primaryDiv
      ).length;
      assignedDivision = primaryApprovedCount < divSize ? primaryDiv : overflowDiv;
    } else {
      // Offseason T2+: any new human manager ALWAYS starts in 2ª División
      assignedDivision = 2;
    }
  }

  let clubs = league.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          status: 'approved' as const,
          division: assignedDivision,
          joinedSeason: c.joinedSeason ?? league.currentSeason,
          tactics: { ...c.tactics, starterIds: lineup.starterIds, benchIds: lineup.benchIds },
        }
      : c
  );
  let players = [...league.players, ...squad];

  if (divisionsMode) {
    // In offseason (or if 2ª/1ª exceeds divisionSize), replace a Bot from the newcomer's division
    const approvedInAssigned = clubs.filter(
      (c) => c.status === 'approved' && getClubDivision(c) === assignedDivision
    );
    const totalApproved = clubs.filter((c) => c.status === 'approved').length;
    if (approvedInAssigned.length > divSize || totalApproved > divSize * 2) {
      const botToReplace =
        clubs.find((c) => c.isBot && getClubDivision(c) === assignedDivision) ??
        clubs.find((c) => c.isBot);
      if (botToReplace) {
        clubs = clubs.filter((c) => c.id !== botToReplace.id);
        players = players.filter((p) => p.ownerClubId !== botToReplace.id);
      }
    }
  } else {
    // In offseason, if league already reached maxTeams with bots, replace one bot automatically
    const approvedClubs = clubs.filter((c) => c.status === 'approved');
    if (approvedClubs.length > league.maxTeams) {
      const botToReplace = clubs.find((c) => c.isBot);
      if (botToReplace) {
        clubs = clubs.filter((c) => c.id !== botToReplace.id);
        players = players.filter((p) => p.ownerClubId !== botToReplace.id);
      }
    }
  }

  return {
    ...league,
    clubs,
    players,
    feed: [
      makeFeed(
        'league',
        divisionsMode
          ? `${target.managerName} fue aceptado con su club ${target.clubName} (${assignedDivision}ª División).`
          : `${target.managerName} fue aceptado con su club ${target.clubName}.`
      ),
      ...league.feed,
    ].slice(0, 40),
  };
}

export function rejectOrRemoveMember(league: LeagueState, clubId: string): LeagueState {
  const target = league.clubs.find((c) => c.id === clubId);
  if (!target || target.userId === league.adminId) return league;

  // If season is active and club is approved, convert to Bot IA instead of breaking the schedule
  if (league.status === 'active' && target.status === 'approved' && !target.isBot) {
    return {
      ...league,
      clubs: league.clubs.map((c) =>
        c.id === clubId
          ? clearClubConsumablesForBot({
              ...c,
              isBot: true,
              userId: null,
              managerName: 'IA Bot',
            })
          : c
      ),
      arcadeReadyClubIds: (league.arcadeReadyClubIds ?? []).filter((id) => id !== clubId),
      transferOffers: league.transferOffers.map((o) =>
        o.status === 'pending' && (o.fromClubId === clubId || o.toClubId === clubId)
          ? { ...o, status: 'rejected' as const }
          : o
      ),
      feed: [
        makeFeed(
          'league',
          `${target.managerName} dejó de dirigir a ${target.clubName}. El club pasa a ser controlado por un Bot IA.`
        ),
        ...league.feed,
      ].slice(0, 40),
    };
  }

  return {
    ...league,
    clubs: league.clubs.filter((c) => c.id !== clubId),
    players: league.players.filter((p) => p.ownerClubId !== clubId),
    arcadeReadyClubIds: (league.arcadeReadyClubIds ?? []).filter((id) => id !== clubId),
    marketBids: league.marketBids.filter((b) => b.clubId !== clubId),
    transferOffers: league.transferOffers.filter(
      (o) => o.fromClubId !== clubId && o.toClubId !== clubId
    ),
    feed: [
      makeFeed('league', `${target.clubName} salió de la liga.`),
      ...league.feed,
    ].slice(0, 40),
  };
}

/**
 * Counts active approved real human managers (excludes AI Bots and demo simulated friends).
 */
export function countHumanManagers(league: LeagueState): number {
  return league.clubs.filter(
    (c) => c.status === 'approved' && !c.isBot && !c.isSimulatedFriend && Boolean(c.userId)
  ).length;
}

/**
 * Lists approved real human clubs other than the specified userId (eligible Admin successors).
 */
export function getOtherHumanClubs(league: LeagueState, excludeUserId: string): Club[] {
  return league.clubs.filter(
    (c) =>
      c.status === 'approved' &&
      !c.isBot &&
      !c.isSimulatedFriend &&
      Boolean(c.userId) &&
      c.userId !== excludeUserId
  );
}

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Allows any human manager to customize their own club identity ONLY during
 * preseason ('lobby') or between seasons ('offseason'). Strictly blocked in 'active'.
 */
export function updateClubIdentity(
  league: LeagueState,
  userId: string,
  updates: {
    clubName: string;
    shortName?: string;
    primaryColor: string;
    secondaryColor: string;
    crest?: Partial<ClubCrestConfig>;
    crestShape?: CrestShape;
    crestPattern?: CrestPattern;
  }
): LeagueState {
  if (league.status !== 'lobby' && league.status !== 'offseason') return league;

  const target = league.clubs.find((c) => c.userId === userId && !c.isBot);
  if (!target) return league;

  const cleanedName = updates.clubName.trim().slice(0, 32);
  if (cleanedName.length < 2) return league;

  const currentCrest = resolveClubCrestConfig(target);
  const nextShort = normalizeClubShortName(updates.shortName || cleanedName, target.shortName);
  const nextPrimary = HEX_COLOR_REGEX.test(updates.primaryColor)
    ? updates.primaryColor
    : target.primaryColor;
  const nextSecondary = HEX_COLOR_REGEX.test(updates.secondaryColor)
    ? updates.secondaryColor
    : target.secondaryColor;
  const nextCrest = sanitizeClubCrestConfig(
    updates.crest ? { ...currentCrest, ...updates.crest } : currentCrest,
    updates.crestShape ?? currentCrest.shape,
    updates.crestPattern ?? currentCrest.pattern
  );

  const unchanged =
    target.clubName === cleanedName &&
    target.shortName === nextShort &&
    target.primaryColor === nextPrimary &&
    target.secondaryColor === nextSecondary &&
  isClubCrestConfigEqual(currentCrest, nextCrest);
  if (unchanged) return league;

  const renamed = target.clubName !== cleanedName;
  const feedMsg = renamed
    ? `${target.managerName} renombró ${target.clubName} a ${cleanedName} (${nextShort}) y actualizó su escudo.`
    : `${target.managerName} actualizó el escudo e identidad visual de ${cleanedName} (${nextShort}).`;

  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === target.id
        ? {
          ...c,
          clubName: cleanedName,
          shortName: nextShort,
          primaryColor: nextPrimary,
          secondaryColor: nextSecondary,
          crest: nextCrest,
          crestShape: nextCrest.shape,
          crestPattern: nextCrest.pattern,
        }
        : c
    ),
    feed: [makeFeed('league', feedMsg), ...league.feed].slice(0, 40),
  };
}

/**
 * Atomically transfers the League Admin role from the current admin to another approved human club.
 */
export function transferLeagueAdmin(
  league: LeagueState,
  actorUserId: string,
  targetClubId: string
): LeagueState {
  if (league.adminId !== actorUserId) return league;
  const target = league.clubs.find(
    (c) =>
      c.id === targetClubId &&
      c.status === 'approved' &&
      !c.isBot &&
      !c.isSimulatedFriend &&
      Boolean(c.userId) &&
      c.userId !== actorUserId
  );
  if (!target || !target.userId) return league;

  const actorClub = league.clubs.find((c) => c.userId === actorUserId);
  return {
    ...league,
    adminId: target.userId,
    feed: [
      makeFeed(
        'league',
        `${actorClub?.managerName ?? 'El administrador'} transfirió la administración de la liga a ${target.managerName} (${target.clubName}).`
      ),
      ...league.feed,
    ].slice(0, 40),
  };
}

export interface LeaveLeagueResult {
  league: LeagueState;
  changed: boolean;
  shouldDeleteLeague: boolean;
  wasPending: boolean;
  convertedToBot: boolean;
  newAdminId: string | null;
}

/**
 * Safely removes a user from a league:
 * - Pending request: removes pending club entry.
 * - Lobby (pre-season): removes club & its players completely.
 * - Active / Offseason: converts club into an AI Bot (preserving squad, points, standings & calendar).
 * - Admin with other human managers: requires `transferAdminToClubId` to hand over Admin atomically first.
 * - Zero-human safeguard: flags `shouldDeleteLeague: true` if 0 real human managers remain.
 */
export function leaveLeague(
  league: LeagueState,
  userId: string,
  transferAdminToClubId?: string
): LeaveLeagueResult {
  const userClub = league.clubs.find((c) => c.userId === userId && !c.isBot);
  if (!userClub) {
    return {
      league,
      changed: false,
      shouldDeleteLeague: false,
      wasPending: false,
      convertedToBot: false,
      newAdminId: null,
    };
  }

  // Case 1: User only had a pending join request
  if (userClub.status === 'pending') {
    return {
      league: {
        ...league,
        clubs: league.clubs.filter((c) => c.id !== userClub.id),
      },
      changed: true,
      shouldDeleteLeague: false,
      wasPending: true,
      convertedToBot: false,
      newAdminId: null,
    };
  }

  // Case 2: Approved human member
  const otherHumans = getOtherHumanClubs(league, userId);
  let workingLeague = league;
  let newAdminId: string | null = null;

  if (league.adminId === userId && otherHumans.length > 0) {
    const successor = otherHumans.find((c) => c.id === transferAdminToClubId);
    if (!successor || !successor.userId) {
      // Admin MUST pick a human successor when other human managers exist
      return {
        league,
        changed: false,
        shouldDeleteLeague: false,
        wasPending: false,
        convertedToBot: false,
        newAdminId: null,
      };
    }
    workingLeague = transferLeagueAdmin(workingLeague, userId, successor.id);
    newAdminId = successor.userId;
  }

  const shouldDeleteLeague = otherHumans.length === 0;
  let convertedToBot = false;

  if (workingLeague.status === 'lobby') {
    workingLeague = {
      ...workingLeague,
      clubs: workingLeague.clubs.filter((c) => c.id !== userClub.id),
      players: workingLeague.players.filter((p) => p.ownerClubId !== userClub.id),
      arcadeReadyClubIds: (workingLeague.arcadeReadyClubIds ?? []).filter(
        (id) => id !== userClub.id
      ),
      ...(workingLeague.preseasonMarketState
        ? {
            preseasonMarketState: {
              ...workingLeague.preseasonMarketState,
              readyClubIds: workingLeague.preseasonMarketState.readyClubIds.filter(
                (id) => id !== userClub.id
              ),
            },
          }
        : {}),
      marketBids: workingLeague.marketBids.filter((b) => b.clubId !== userClub.id),
      transferOffers: workingLeague.transferOffers.filter(
        (o) => o.fromClubId !== userClub.id && o.toClubId !== userClub.id
      ),
      feed: [
        makeFeed('league', `${userClub.managerName} (${userClub.clubName}) salió de la liga.`),
        ...workingLeague.feed,
      ].slice(0, 40),
    };
  } else {
    // Active season or offseason: convert club to AI Bot to keep calendar & standings intact
    convertedToBot = true;
    workingLeague = {
      ...workingLeague,
      clubs: workingLeague.clubs.map((c) =>
        c.id === userClub.id
          ? clearClubConsumablesForBot({
              ...c,
              isBot: true,
              userId: null,
              managerName: 'IA Bot',
            })
          : c
      ),
      arcadeReadyClubIds: (workingLeague.arcadeReadyClubIds ?? []).filter(
        (id) => id !== userClub.id
      ),
      ...(workingLeague.preseasonMarketState
        ? {
            preseasonMarketState: {
              ...workingLeague.preseasonMarketState,
              readyClubIds: workingLeague.preseasonMarketState.readyClubIds.filter(
                (id) => id !== userClub.id
              ),
            },
          }
        : {}),
      transferOffers: workingLeague.transferOffers.map((o) =>
        o.status === 'pending' && (o.fromClubId === userClub.id || o.toClubId === userClub.id)
          ? { ...o, status: 'rejected' as const }
          : o
      ),
      feed: [
        makeFeed(
          'league',
          `${userClub.managerName} abandonó la liga. ${userClub.clubName} pasa a ser gestionado por un Bot IA para conservar el calendario.`
        ),
        ...workingLeague.feed,
      ].slice(0, 40),
    };

    if (!shouldDeleteLeague && countHumanManagers(workingLeague) > 0) {
      if (
        workingLeague.draftState?.status === 'active' &&
        workingLeague.draftState.activeClubId === userClub.id
      ) {
        workingLeague = resolveDraftTurnForConvertedBotRaw(
          workingLeague,
          userClub.id,
          DRAFT_FINALIZE_HOOKS,
          getTrustedNow()
        );
      } else if (workingLeague.status === 'offseason' && workingLeague.preseasonMarketState) {
        const remainingRequired = getArcadeRequiredReadyClubs(workingLeague);
        const readySet = new Set(workingLeague.preseasonMarketState.readyClubIds);
        if (
          remainingRequired.length > 0 &&
          remainingRequired.every((c) => readySet.has(c.id))
        ) {
          workingLeague = closePostDraftMarketRotation(workingLeague, false);
        }
      }
    }
  }

  return {
    league: workingLeague,
    changed: true,
    shouldDeleteLeague: shouldDeleteLeague || countHumanManagers(workingLeague) === 0,
    wasPending: false,
    convertedToBot,
    newAdminId,
  };
}

/**
 * Starts the season from 'lobby' or 'offseason':
 * - Keeps approved clubs, discards unapproved pending requests
 * - Fills with AI bots up to at least 10 teams (and ensures an even count up to maxTeams)
 * - Generates double round-robin calendar & fresh daily market
 */
export function startLeagueSeason(league: LeagueState): LeagueState {
  // Block launching the next season while Draft Room or Post-Draft Market Window is still open
  if (league.draftState || league.preseasonMarketState) {
    return league;
  }

  // Run Automatic AI Bot Summer Market ("Mercado de Verano de Bots") on the offseason -> active transition
  // for Divisions Mode and any league without Draft (Draft leagues run it in `finalizeDraft`).
  // Doing it here keeps Bot rosters 100% intact while watching the final round (J18/J22) and during offseason!
  const divisionsMode = isDivisionsLeague(league);
  let preStartClubs = league.clubs;
  let preStartPlayers = league.players;
  const shouldRunSummerMarketNow =
    league.status === 'offseason' &&
    league.currentSeason > 1 &&
    (divisionsMode || !league.draftEnabled);

  if (shouldRunSummerMarketNow) {
    const completedSeason = league.currentSeason - 1;
    const rankByClubId = new Map<string, number>();
    const divisionClubCountById = new Map<string, number>();
    const promotedClubIds = new Set<string>();

    if (divisionsMode) {
      const latestDiv2Rec = (league.secondDivisionChampions ?? []).find(
        (rec) => rec.season === completedSeason
      );
      const promotedNamesSet = new Set(
        (latestDiv2Rec?.promotedClubNames ?? []).map((n) => n.toLowerCase())
      );
      const relegatedNamesSet = new Set(
        (latestDiv2Rec?.relegatedClubNames ?? []).map((n) => n.toLowerCase())
      );
      for (const c of preStartClubs) {
        if (promotedNamesSet.has(c.clubName.toLowerCase())) {
          promotedClubIds.add(c.id);
        }
      }
      // Rank clubs within the division they played in `completedSeason` using their final standings
      const prevDiv1 = preStartClubs.filter(
        (c) =>
          c.status === 'approved' &&
          ((getClubDivision(c) === 1 && !promotedClubIds.has(c.id)) ||
            relegatedNamesSet.has(c.clubName.toLowerCase()))
      );
      const prevDiv2 = preStartClubs.filter(
        (c) =>
          c.status === 'approved' &&
          ((getClubDivision(c) === 2 && !relegatedNamesSet.has(c.clubName.toLowerCase())) ||
            promotedClubIds.has(c.id))
      );
      sortStandings(prevDiv1).forEach((c, idx) => {
        rankByClubId.set(c.id, idx + 1);
        divisionClubCountById.set(c.id, prevDiv1.length);
      });
      sortStandings(prevDiv2).forEach((c, idx) => {
        rankByClubId.set(c.id, idx + 1);
        divisionClubCountById.set(c.id, prevDiv2.length);
      });
    } else {
      const prevStandings = sortStandings(preStartClubs);
      prevStandings.forEach((c, idx) => {
        rankByClubId.set(c.id, idx + 1);
        divisionClubCountById.set(c.id, prevStandings.length);
      });
    }

    const summerMarket = runOffseasonBotSummerMarket({
      clubs: preStartClubs,
      players: preStartPlayers,
      league,
      completedSeason,
      rankByClubId,
      divisionClubCountById,
      ...(promotedClubIds.size > 0 ? { promotedClubIds } : {}),
    });
    preStartClubs = summerMarket.clubs;
    preStartPlayers = summerMarket.players;
  }

  const approved = preStartClubs
    .filter((c) => c.status === 'approved')
    .map((c) => ({
      ...c,
      standing: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
    }));

  // Ensure every approved club has a squad
  let players = preStartPlayers.filter((p) => p.ownerClubId !== null);
  const usedNames = collectUsedPlayerNames(players);
  const ensuredApproved = approved.map((c) => {
    const owned = players.filter((p) => p.ownerClubId === c.id);
    if (owned.length === 0) {
      const sq = generateInitialSquad(c.id, `s${league.currentSeason}`, usedNames);
      players = [...players, ...sq];
      const ln = buildAutoLineup(sq, c.tactics.formation);
      return {
        ...c,
        tactics: { ...c.tactics, starterIds: ln.starterIds, benchIds: ln.benchIds },
      };
    }
    return c;
  });

  let finalClubs: Club[] = [];
  let botPlayers: Player[] = [];
  let botsNeeded = 0;

  if (divisionsMode) {
    const divSize = getDivisionSize(league);
    const div1Existing: Club[] = [];
    const div2Existing: Club[] = [];

    for (const club of ensuredApproved) {
      const preferred = getClubDivision(club);
      if (preferred === 1) {
        if (div1Existing.length < divSize) {
          div1Existing.push({ ...club, division: 1 });
        } else if (div2Existing.length < divSize) {
          div2Existing.push({ ...club, division: 2 });
        }
      } else {
        if (div2Existing.length < divSize) {
          div2Existing.push({ ...club, division: 2 });
        } else if (div1Existing.length < divSize) {
          div1Existing.push({ ...club, division: 1 });
        }
      }
    }

    const botsNeededDiv1 = Math.max(0, divSize - div1Existing.length);
    const botPack1 = generateBotClubsAndPlayers(
      botsNeededDiv1,
      [...div1Existing, ...div2Existing].map((c) => c.clubName),
      league.currentSeason,
      `${league.id}_s${league.currentSeason}_d1`,
      usedNames,
      league.initialBudget ?? DEFAULT_INITIAL_BUDGET,
      [...div1Existing, ...div2Existing].map((c) => c.shortName),
      { division: 1, joinedSeason: league.currentSeason }
    );

    const botsNeededDiv2 = Math.max(0, divSize - div2Existing.length);
    const botPack2 = generateBotClubsAndPlayers(
      botsNeededDiv2,
      [...div1Existing, ...div2Existing, ...botPack1.clubs].map((c) => c.clubName),
      league.currentSeason,
      `${league.id}_s${league.currentSeason}_d2`,
      usedNames,
      league.initialBudget ?? DEFAULT_INITIAL_BUDGET,
      [...div1Existing, ...div2Existing, ...botPack1.clubs].map((c) => c.shortName),
      { division: 2, joinedSeason: league.currentSeason }
    );

    botsNeeded = botPack1.clubs.length + botPack2.clubs.length;
    finalClubs = [...div1Existing, ...botPack1.clubs, ...div2Existing, ...botPack2.clubs];
    botPlayers = [...botPack1.players, ...botPack2.players];
  } else {
    // Always fill with AI bots up to the exact configured league size (`league.maxTeams`, even count 10..20)
    const configuredTarget = Math.max(10, Math.min(20, Math.round(league.maxTeams || 10)));
    const evenConfigured =
      configuredTarget % 2 === 0 ? configuredTarget : Math.min(20, configuredTarget + 1);
    const evenApproved =
      ensuredApproved.length % 2 === 0 ? ensuredApproved.length : ensuredApproved.length + 1;
    const targetCount = Math.max(evenConfigured, evenApproved);
    botsNeeded = Math.max(0, targetCount - ensuredApproved.length);
    const botPack = generateBotClubsAndPlayers(
      botsNeeded,
      ensuredApproved.map((c) => c.clubName),
      league.currentSeason,
      `${league.id}_s${league.currentSeason}`,
      usedNames,
      league.initialBudget ?? DEFAULT_INITIAL_BUDGET,
      ensuredApproved.map((c) => c.shortName),
      { division: 1, joinedSeason: league.currentSeason }
    );
    finalClubs = [...ensuredApproved.map((c) => ({ ...c, division: 1 as ClubDivision })), ...botPack.clubs];
    botPlayers = botPack.players;
  }

  const marketPlayers = generateDailyMarketPlayers(
    league.marketSize,
    `${league.id}_s${league.currentSeason}_${league.activeDate}`,
    usedNames
  );
  let finalPlayers = [...players, ...botPlayers, ...marketPlayers].map((p) => ({
    ...clearPlayerMedicalAndDisciplineForNewSeason(p),
    stamina: 100,
  }));

  // Safeguard: ensure every approved club starts the season with >= 11 players via Youth Academy
  const ensuredYouth = ensureMinimumSquadsWithYouth(
    finalClubs,
    finalPlayers,
    league.id,
    league.currentSeason,
    1
  );
  finalClubs = ensuredYouth.clubs;
  finalPlayers = ensuredYouth.players;

  // Franchise Star ("Jugador Insignia") kickoff on Season 1 when enabled
  const franchiseFeedNotes: FeedEvent[] = [];
  if (league.currentSeason === 1 && league.franchisePlayerEnabled) {
    const now = Date.now();
    const addedBotFranchise: Player[] = [];
    finalClubs = finalClubs.map((club, idx) => {
      const clubSquad = finalPlayers.filter((p) => p.ownerClubId === club.id);
      const alreadyHasFranchise = clubSquad.some((p) => p.isFranchisePlayer);
      if (alreadyHasFranchise) return club;

      if (club.isBot) {
        const star = generatePackRewardPlayer(
          club.id,
          'franchise',
          `${league.id}_s1_bot_${idx + 1}`,
          usedNames
        );
        addedBotFranchise.push(star);
        const refreshed = buildAutoLineup([...clubSquad, star], club.tactics.formation);
        return {
          ...club,
          tactics: {
            ...club.tactics,
            starterIds: refreshed.starterIds,
            benchIds: refreshed.benchIds,
          },
        };
      }

      const existingPacks = club.pendingPacks ?? [];
      if (existingPacks.some((pk) => pk.source === 'franchise_start')) return club;

      const packId = `pk_fr_${club.id}_s1`;
      const pendingPack: PendingPack = {
        id: packId,
        type: 'franchise',
        source: 'franchise_start',
        season: 1,
        label: 'Inicio de proyecto · Jugador Insignia',
        createdAt: now + idx,
      };
      const draft = buildFranchisePackMail(club, 1);
      const mail: ClubMailMessage = {
        id: `mail_fr_${club.id}_s1`,
        category: 'system',
        season: 1,
        round: 1,
        senderName: 'Presidente del Club',
        senderRole: `Presidencia · ${club.clubName}`,
        subject: draft.subject,
        body: draft.body,
        createdAt: now + idx,
        packId,
        packType: 'franchise',
      };
      return appendClubMail(
        {
          ...club,
          pendingPacks: [pendingPack, ...existingPacks],
        },
        [mail]
      );
    });
    if (addedBotFranchise.length > 0) {
      finalPlayers = [...finalPlayers, ...addedBotFranchise];
    }
    franchiseFeedNotes.push(
      makeFeed(
        'league',
        '★ Opción Jugador Insignia activa: cada club recibe 1 Sobre Insignia con una joven estrella intransferible. ¡Ábrelo en el Buzón o en Mercado → Sobres!',
        '_franchise'
      )
    );
  }

  const firstMatchMs = Date.now() + 30 * 60 * 1000;
  let matches: MatchRecord[] = [];
  let totalRounds = 0;

  if (divisionsMode) {
    const div1Ids = finalClubs.filter((c) => getClubDivision(c) === 1).map((c) => c.id);
    const div2Ids = finalClubs.filter((c) => getClubDivision(c) === 2).map((c) => c.id);
    const matchesDiv1 = generateRoundRobinSchedule(
      div1Ids,
      league.currentSeason,
      league.matchesPerDay,
      firstMatchMs,
      league.matchHours,
      `${league.id}_d1`,
      1
    );
    const matchesDiv2 = generateRoundRobinSchedule(
      div2Ids,
      league.currentSeason,
      league.matchesPerDay,
      firstMatchMs,
      league.matchHours,
      `${league.id}_d2`,
      2
    );
    matches = [...matchesDiv1, ...matchesDiv2];
    totalRounds = (Math.max(div1Ids.length, div2Ids.length) - 1) * 2;
  } else {
    matches = generateRoundRobinSchedule(
      finalClubs.map((c) => c.id),
      league.currentSeason,
      league.matchesPerDay,
      firstMatchMs,
      league.matchHours,
      league.id,
      1
    );
    totalRounds = (finalClubs.length - 1) * 2;
  }

  const scheduledByRound = new Map<number, number>();
  for (const m of matches) {
    const prev = scheduledByRound.get(m.round);
    if (prev === undefined || m.scheduledAt < prev) {
      scheduledByRound.set(m.round, m.scheduledAt);
    }
  }
  const seasonSlots = buildSeasonLeagueSlots(totalRounds, scheduledByRound);
  const firstRoundKey = getTrainingRoundKey(league.currentSeason, 1);

  // When dynamicSponsorsEnabled is ON in Season 1, human clubs start with free Lv1 sponsor slot (no forced sponsor)
  if (league.dynamicSponsorsEnabled && league.currentSeason === 1) {
    finalClubs = finalClubs.map((c) => {
      if (c.isBot) return c;
      if (c.sponsors.length > 0 && (!c.dynamicSponsors || c.dynamicSponsors.length === 0)) {
        return { ...c, sponsors: [] };
      }
      return c;
    });
  }

  let startedLeague: LeagueState = {
    ...league,
    status: 'active',
    arcadeReadyClubIds: [],
    clubs: finalClubs,
    players: finalPlayers,
    matches,
    totalRounds,
    currentRound: 1,
    seasonSlots,
    currentSlotIndex: 0,
    minigameScores: (league.minigameScores ?? []).filter((s) => s.date !== firstRoundKey),
    marketBids: [],
    transferOffers: [],
    feed: [
      ...franchiseFeedNotes,
      makeFeed(
        'league',
        divisionsMode
          ? `¡Temporada ${league.currentSeason} en marcha! 1ª y 2ª División (${finalClubs.length / 2} eq./div., ${botsNeeded} Bots IA añadidos) · ${totalRounds} jornadas.`
          : `¡Temporada ${league.currentSeason} en marcha! ${finalClubs.length} clubes (${botsNeeded} Bots IA añadidos) · ${totalRounds} jornadas.`
      ),
      ...league.feed,
    ].slice(0, 45),
  };

  if (startedLeague.extraRevenueEnabled) {
    startedLeague = {
      ...startedLeague,
      featuredMatchId: selectFeaturedMatchId(startedLeague, 1),
    };
  }
  startedLeague = triggerYouthTrialsForRound(startedLeague, 1);
  startedLeague = refreshScoutPrivateOffersForRound(startedLeague, 1);

  return startedLeague;
}

/**
 * Toggles the "Jugador Insignia" league rule — strictly editable ONLY in Season 1 Preseason Lobby.
 */
export function setLeagueFranchisePlayerEnabled(
  league: LeagueState,
  enabled: boolean
): LeagueState {
  if (league.status !== 'lobby' || league.currentSeason !== 1) return league;
  if (Boolean(league.franchisePlayerEnabled) === enabled) return league;
  return {
    ...league,
    franchisePlayerEnabled: enabled,
  };
}

/**
 * Atomically opens a pending pack for `clubId`:
 * - Anti-reroll: validates `packId` still exists in `club.pendingPacks`, removes it immediately,
 *   deterministically generates the reward player(s), appends to squad & bench, marks any linked
 *   mailbox letter as claimed (`claimedSummary`), and posts a League Feed highlight for Gold >= 80,
 *   Diamond, or Franchise pulls.
 */
export function openPendingClubPack(
  league: LeagueState,
  clubId: string,
  packId: string
): { league: LeagueState; pack: PendingPack | null; rewards: PackRewardItem[] } {
  const club = league.clubs.find((c) => c.id === clubId);
  if (!club) return { league, pack: null, rewards: [] };
  const pendingPacks = club.pendingPacks ?? [];
  const targetPack = pendingPacks.find((pk) => pk.id === packId);
  if (!targetPack) return { league, pack: null, rewards: [] };

  const usedNames = collectUsedPlayerNames(league.players);
  const rewards = generatePackRewards(
    club.id,
    targetPack.type,
    `${league.id}_${club.id}_${targetPack.id}`,
    usedNames
  );
  const addedPlayers = rewards
    .filter((r): r is Extract<PackRewardItem, { kind: 'player' }> => r.kind === 'player')
    .map((r) => r.player);
  const leadPlayer = addedPlayers[0];
  if (!leadPlayer) return { league, pack: null, rewards: [] };

  const updatedClubs = league.clubs.map((c) => {
    if (c.id !== club.id) return c;
    const remainingPacks = (c.pendingPacks ?? []).filter((pk) => pk.id !== packId);
    const updatedMailbox = (c.mailbox ?? []).map((mail) =>
      mail.packId === packId
        ? {
            ...mail,
            claimedSummary: {
              playerName: leadPlayer.name,
              ovr: leadPlayer.ovr,
              position: leadPlayer.position,
              tier: leadPlayer.tier,
            },
          }
        : mail
    );
    return {
      ...c,
      pendingPacks: remainingPacks,
      mailbox: updatedMailbox,
      tactics: {
        ...c.tactics,
        benchIds: [...c.tactics.benchIds, ...addedPlayers.map((p) => p.id)],
      },
    };
  });

  const shouldAnnounce =
    leadPlayer.tier === 'diamond' ||
    Boolean(leadPlayer.isFranchisePlayer) ||
    (leadPlayer.tier === 'gold' && leadPlayer.ovr >= PACK_FEED_MIN_GOLD_OVR);

  const packName = PACK_DEFINITIONS[targetPack.type].name;
  const feedAddon: FeedEvent[] = shouldAnnounce
    ? [
        makeFeed(
          'transfer',
          leadPlayer.isFranchisePlayer
            ? `★ ${club.clubName} presentó a su Jugador Insignia: ${leadPlayer.name} (${leadPlayer.position} · ${leadPlayer.ovr} OVR · ${leadPlayer.age} años).`
            : leadPlayer.tier === 'diamond'
              ? `💎 ¡BOMBAZO DE SOBRE! ${club.clubName} sacó a ${leadPlayer.name} (${leadPlayer.position} · ${leadPlayer.ovr} OVR Diamante) en un ${packName}.`
              : `✨ ${club.clubName} fichó desde ${packName} a ${leadPlayer.name} (${leadPlayer.position} · ${leadPlayer.ovr} OVR Oro).`,
          `_pack_${packId}`
        ),
      ]
    : [];

  return {
    league: {
      ...league,
      clubs: updatedClubs,
      players: [...league.players, ...addedPlayers],
      feed: [...feedAddon, ...league.feed].slice(0, 45),
    },
    pack: targetPack,
    rewards,
  };
}

export function updateClubTactics(
  league: LeagueState,
  clubId: string,
  formation: FormationId,
  mentality: Mentality,
  starterIds: string[],
  benchIds: string[]
): LeagueState {
  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === clubId
        ? {
          ...c,
          tactics: { formation, mentality, starterIds, benchIds },
        }
        : c
    ),
  };
}

export function upgradeClubStadium(league: LeagueState, clubId: string): LeagueState {
  const club = league.clubs.find((c) => c.id === clubId);
  if (!club || club.stadiumLevel >= 10) return league;
  const cost = calculateStadiumUpgradeCost(club.stadiumLevel);
  if (club.budget < cost) return league;

  const nextLevel = club.stadiumLevel + 1;
  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === clubId ? { ...c, budget: c.budget - cost, stadiumLevel: nextLevel } : c
    ),
    feed: [
      makeFeed(
        'stadium',
        `${club.clubName} amplió su estadio al Nivel ${nextLevel} por ${formatMoney(cost)}.`
      ),
      ...league.feed,
    ].slice(0, 40),
  };
}

export function setClubTicketPrice(
  league: LeagueState,
  clubId: string,
  ticketPrice: TicketPriceLevel
): LeagueState {
  return {
    ...league,
    clubs: league.clubs.map((c) => (c.id === clubId ? { ...c, ticketPrice } : c)),
  };
}

export function signClubSponsor(
  league: LeagueState,
  clubId: string,
  sponsorId: string
): LeagueState {
  const club = league.clubs.find((c) => c.id === clubId);
  const catalogItem = SPONSOR_CATALOG.find((s) => s.id === sponsorId);
  if (!club || !catalogItem) return league;
  if (club.stadiumLevel < catalogItem.minStadiumLevel) return league;
  if (club.sponsors.some((s) => s.id === sponsorId)) return league;
  if (club.sponsors.length >= calculateMaxSponsorSlots(club.stadiumLevel)) return league;

  const marketingLvl = club.isBot
    ? 0
    : getClubStaffLevel(club.staff, 'marketingDirector', Boolean(league.clubStaffEnabled));
  const marketingMult = 1 + marketingLvl * STAFF_EFFECT_TABLES.marketingSponsorFixedBonusPerLevel;
  const adjustedPayout =
    marketingLvl > 0
      ? Math.round((catalogItem.seasonPayout * marketingMult) / 10_000) * 10_000
      : catalogItem.seasonPayout;

  const contract: SponsorContract = {
    ...catalogItem,
    seasonPayout: adjustedPayout,
    signedSeason: league.currentSeason,
  };

  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === clubId ? { ...c, sponsors: [...c.sponsors, contract] } : c
    ),
    feed: [
      makeFeed(
        'stadium',
        `${club.clubName} firmó con ${contract.name} (${formatMoney(contract.seasonPayout)} por temporada).`
      ),
      ...league.feed,
    ].slice(0, 40),
  };
}

export function recordMinigameAttempt(
  league: LeagueState,
  clubId: string,
  type: MinigameType,
  score: number
): LeagueState {
  // Outside active seasons ('lobby' / 'offseason'), minigames run in Practice Mode only.
  if (league.status !== 'active') return league;

  const cleanScore = Math.max(0, Math.min(100_000, Math.round(score)));
  const roundKey = getTrainingRoundKey(league.currentSeason, league.currentRound);
  const existingIdx = league.minigameScores.findIndex(
    (s) => s.clubId === clubId && s.date === roundKey && s.type === type
  );

  if (existingIdx >= 0) {
    const prev = league.minigameScores[existingIdx];
    if (prev.attemptsUsed >= 3) return league;
    const updated = {
      ...prev,
      bestScore: Math.max(prev.bestScore, cleanScore),
      attemptsUsed: prev.attemptsUsed + 1,
    };
    const nextScores = [...league.minigameScores];
    nextScores[existingIdx] = updated;
    return { ...league, minigameScores: nextScores };
  }

  return {
    ...league,
    minigameScores: [
      ...league.minigameScores,
      { clubId, date: roundKey, type, bestScore: cleanScore, attemptsUsed: 1 },
    ],
  };
}

/**
 * Resolves and applies the round training ranking for all 5 disciplines among human clubs only,
 * synchronized 1:1 with round settlement:
 * - Strictly idempotent per (season, round) via `lastSettledTrainingKey`.
 * - No-op outside active seasons ('lobby' / 'offseason').
 * - Applies top-half (floor(n/2)) +1 base reward to main positions only, age-weighted, with zero -1 penalties (single-human safeguard: score > 0 gets +1 base).
 * - Applies organic Bot training progression once (Classic Mode).
 * - Publishes a consolidated round training summary in the League Feed and prepares next round attempts (0/3).
 */
export function resolveRoundTraining(
  league: LeagueState,
  season = league.currentSeason,
  round = league.currentRound,
  nextCycle?: { season: number; round: number } | null
): LeagueState {
  if (league.status !== 'active') return league;

  const roundKey = getTrainingRoundKey(season, round);
  if (league.lastSettledTrainingKey === roundKey) {
    return league;
  }

  const arcadeMode = league.gameMode === 'arcade';
  const humanClubs = league.clubs.filter((c) => !c.isBot && c.status === 'approved');
  const humanIds = humanClubs.map((c) => c.id);
  const clubById = new Map(humanClubs.map((c) => [c.id, c]));

  const hasRecordedScoresForRound = league.minigameScores.some((s) => s.date === roundKey);
  // In Arcade Mode, minigames are disabled in favor of match-performance progression; only resolve
  // training rankings if competitive minigame scores were explicitly recorded for this round.
  if (arcadeMode && !hasRecordedScoresForRound) {
    return {
      ...league,
      lastSettledTrainingKey: roundKey,
    };
  }

  let players = [...league.players];
  const types: MinigameType[] = ['regate', 'ataque', 'defensa', 'pases', 'porteria'];
  const winnerDisciplinesByManager = new Map<string, string[]>();
  const doubleProgTriggeredIds = new Set<string>();

  for (const type of types) {
    const ranking = calculateDailyTrainingRanking(humanIds, league.minigameScores, roundKey, type);
    const meta = MINIGAME_META[type];

    for (const entry of ranking) {
      if (entry.mainDelta > 0) {
        const ownerClub = clubById.get(entry.clubId);
        const assistantLvl =
          ownerClub && !ownerClub.isBot
            ? getClubStaffLevel(ownerClub.staff, 'assistantCoach', Boolean(league.clubStaffEnabled))
            : 0;
        const u23BonusProb = STAFF_EFFECT_TABLES.assistantU23BonusProb[assistantLvl];
        players = players.map((p) => {
          if (p.ownerClubId !== entry.clubId) return p;
          if (!meta.mainPositions.includes(getPositionLine(p.position))) return p;
          const ageRng = createSeededRng(`trn_age_${league.id}_${roundKey}_${type}_${p.id}`);
          const useDoubleProg =
            !doubleProgTriggeredIds.has(p.id) &&
            hasActiveDoubleProgression(p.id, ownerClub?.activeConsumableEffects);
          const hasDilemmaProg = Boolean(
            ownerClub?.activeDilemmaEffects?.some(
              (e) => e.kind === 'bonus_progression' && e.playerId === p.id && e.remainingMatches > 0
            )
          );

          let weightedDelta: number;
          if (useDoubleProg) {
            doubleProgTriggeredIds.add(p.id);
            const baseWeighted =
              p.age >= 30
                ? entry.mainDelta
                : applyAgeWeightedStatGain(entry.mainDelta, p.age, ageRng, u23BonusProb);
            weightedDelta = baseWeighted + 1;
          } else {
            weightedDelta = applyAgeWeightedStatGain(entry.mainDelta, p.age, ageRng, u23BonusProb);
          }
          if (hasDilemmaProg && weightedDelta > 0) {
            weightedDelta += 1;
          }
          if (weightedDelta <= 0) return p;
          const updated = applyTrainingDeltaToPlayer(p, type, weightedDelta, 0);
          return recordPlayerProgression(p, updated, {
            season,
            round: round || 1,
            source: 'training',
            statKey: meta.statKey,
          });
        });
      }
      const club = clubById.get(entry.clubId);
      if (!club) continue;
      if (entry.mainDelta > 0) {
        const list = winnerDisciplinesByManager.get(club.managerName) ?? [];
        list.push(meta.name);
        winnerDisciplinesByManager.set(club.managerName, list);
      }
    }
  }

  // Organic Bot training progression once per settled round in Classic Mode (age-weighted, moderated pace)
  if (!arcadeMode) {
    players = applyOrganicBotTraining(
      league.clubs,
      players,
      `${league.id}_${roundKey}`
    );
  }

  // Build concise consolidated feed announcement for this round's training
  const trainingFeed: FeedEvent[] =
    winnerDisciplinesByManager.size > 0
      ? [
          makeFeed(
            'training',
            `Entreno Jornada ${round} aplicado · Mitad superior (+1 base): ${Array.from(
              winnerDisciplinesByManager.entries()
            )
              .map(([mgr, discs]) => `${mgr} (${discs.join(', ')})`)
              .join(', ')}.`,
            `_trn_${roundKey}`
          ),
        ]
      : [];

  // Seed fresh simulated friend scores for the upcoming round in Demo mode
  let nextScores = league.minigameScores;
  if (nextCycle) {
    const nextRoundKey = getTrainingRoundKey(nextCycle.season, nextCycle.round);
    const rng = createSeededRng(`sim_friends_${league.id}_${nextRoundKey}`);
    const simFriendScores = humanClubs
      .filter((c) => c.isSimulatedFriend)
      .flatMap((c) =>
        types
          .filter(() => rng() > 0.3)
          .map((t) => ({
            clubId: c.id,
            date: nextRoundKey,
            type: t,
            bestScore: Math.round(180 + rng() * 260),
            attemptsUsed: Math.min(3, Math.max(1, Math.round(1 + rng() * 2))),
          }))
      );
    if (simFriendScores.length > 0) {
      nextScores = [
        ...league.minigameScores.filter(
          (s) => !(s.date === nextRoundKey && humanClubs.some((hc) => hc.isSimulatedFriend && hc.id === s.clubId))
        ),
        ...simFriendScores,
      ];
    }
  }

  return {
    ...league,
    players,
    lastSettledTrainingKey: roundKey,
    minigameScores: nextScores,
    feed: [...trainingFeed, ...league.feed].slice(0, 45),
  };
}

/**
 * Legacy-named wrapper delegating to `resolveRoundTraining` for the current active round.
 */
export function resolveDailyTrainingCutoff(league: LeagueState): LeagueState {
  return resolveRoundTraining(league, league.currentSeason, league.currentRound, {
    season: league.currentSeason,
    round: league.currentRound + 1,
  });
}

/**
 * Manual Admin market close/rotation — strictly restricted to Preseason ('lobby') and Offseason ('offseason').
 * During an active season ('active'), market close runs exclusively alongside round settlement.
 */
export function resolveManualMarketAndRotate(league: LeagueState): LeagueState {
  if (league.status === 'active') return league;
  if (league.draftState?.status === 'active') return league;
  if (league.preseasonMarketState) {
    return closePostDraftMarketRotation(league, true);
  }
  return resolveDailyMarketAndRotate(league);
}

export function placeBlindMarketBid(
  league: LeagueState,
  clubId: string,
  playerId: string,
  amount: number
): LeagueState {
  if (league.draftState?.status === 'active') return league;
  const club = league.clubs.find((c) => c.id === clubId);
  const player = league.players.find((p) => p.id === playerId && p.ownerClubId === null);
  if (!club || !player || club.budget < 0) return league;
  const cleanAmount = Math.round(amount);
  const availableBudget = getClubAvailableBidBudget(
    club,
    league.marketBids,
    playerId,
    league.transferOffers
  );
  const minValidBid = getClubMinBidAmount(player, club, Boolean(league.clubStaffEnabled));
  // Minimum valid blind bid is >= player.marketValue (or >= 95% with Chief Scout Lv3+)
  if (cleanAmount < minValidBid || cleanAmount > availableBudget) return league;

  const filtered = league.marketBids.filter(
    (b) => !(b.clubId === clubId && b.playerId === playerId)
  );

  return {
    ...league,
    marketBids: [
      ...filtered,
      {
        id: `bid_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
        playerId,
        clubId,
        amount: cleanAmount,
        createdAt: Date.now(),
      },
    ],
  };
}

export function cancelMarketBid(league: LeagueState, bidId: string, clubId: string): LeagueState {
  return {
    ...league,
    marketBids: league.marketBids.filter((b) => !(b.id === bidId && b.clubId === clubId)),
  };
}

/**
 * Generates realistic competitive blind bids from 2 to 4 AI Bot clubs before daily market close.
 * Bots target weakest or out-of-position starting XI slots (+4 OVR min upgrade), bid 100%-118%
 * of market value, respect their available budget and per-round wage sustainability.
 */
function generateBotMarketBids(
  league: LeagueState,
  clubs: Club[],
  players: Player[],
  existingBids: MarketBid[],
  rng: () => number
): MarketBid[] {
  const botClubs = clubs.filter((c) => c.isBot && c.status === 'approved');
  const freeAgents = players.filter((p) => p.ownerClubId === null);
  if (botClubs.length === 0 || freeAgents.length === 0) return [];

  // Shuffle bot clubs and pick 2..4 active bidders
  const shuffledBots = [...botClubs];
  for (let i = shuffledBots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledBots[i], shuffledBots[j]] = [shuffledBots[j], shuffledBots[i]];
  }
  const activeBotCount = Math.min(shuffledBots.length, 2 + Math.floor(rng() * 3));
  const chosenBots = shuffledBots.slice(0, activeBotCount);

  const totalRounds = Math.max(1, league.totalRounds || 18);
  const generatedBids: MarketBid[] = [];
  const now = Date.now();

  for (let bIdx = 0; bIdx < chosenBots.length; bIdx++) {
    const bot = chosenBots[bIdx];
    const botPlayers = players.filter((p) => p.ownerClubId === bot.id);
    const xiSlots = getClubStartingXISlots(bot, botPlayers);
    if (xiSlots.length === 0) continue;

    let availableBudget = getClubAvailableBidBudget(bot, [...existingBids, ...generatedBids]);
    const sponsorPerRound = calculateProratedSponsorIncome(bot.sponsors, totalRounds);
    const homeGate = calculateAttendanceAndGateReceipts(
      bot.stadiumLevel,
      bot.ticketPrice,
      bot.fanHappiness
    ).gateReceipts;
    const avgIncomePerRound = sponsorPerRound + Math.round(homeGate * 0.5);
    let currentSalaryPerRound = calculateProratedSalaryExpense(botPlayers, totalRounds);

    // Evaluate all free agents and find the best affordable +4 OVR upgrade
    const candidates: {
      player: Player;
      gain: number;
      coversOop: boolean;
      bidAmount: number;
      salaryDeltaPerRound: number;
      priority: number;
    }[] = [];

    for (const fa of freeAgents) {
      if (fa.marketValue >= availableBudget) continue;

      let bestGain = -Infinity;
      let bestCoversOop = false;
      for (const slot of xiSlots) {
        const eff = getEffectiveOvr(fa, slot.slotPosition);
        const gain = eff - slot.effectiveOvr;
        const improvesMore =
          gain > bestGain || (gain === bestGain && slot.compatibility.isOutOfPosition && !bestCoversOop);
        if (improvesMore) {
          bestGain = gain;
          bestCoversOop = slot.compatibility.isOutOfPosition;
        }
      }

      if (bestGain < 4) continue;

      const salaryDeltaPerRound = Math.round(fa.seasonSalary / totalRounds);
      // Avoid ruining per-round cashflow balance
      const maxSustainableSalary = Math.max(avgIncomePerRound * 1.15, avgIncomePerRound + 35_000);
      if (currentSalaryPerRound + salaryDeltaPerRound > maxSustainableSalary) continue;

      // Bid between 100% and 118% of market value (more aggressive for bigger upgrades or OOP holes)
      const factor =
        bestGain >= 8 || bestCoversOop
          ? 1.07 + rng() * 0.11
          : 1.01 + rng() * 0.11;
      const rawBid = Math.round((fa.marketValue * factor) / 10_000) * 10_000;
      const bidAmount = Math.max(fa.marketValue + 10_000, Math.min(availableBudget, rawBid));
      if (bidAmount <= fa.marketValue || bidAmount > availableBudget) continue;

      candidates.push({
        player: fa,
        gain: bestGain,
        coversOop: bestCoversOop,
        bidAmount,
        salaryDeltaPerRound,
        priority: bestGain * 10 + (bestCoversOop ? 25 : 0) + rng() * 4,
      });
    }

    candidates.sort((a, b) => b.priority - a.priority);
    const maxBidsForBot = availableBudget >= 2_000_000 ? 2 : 1;
    let placed = 0;

    for (const cand of candidates) {
      if (placed >= maxBidsForBot) break;
      if (cand.bidAmount > availableBudget) continue;
      generatedBids.push({
        id: `botbid_${now}_${bIdx}_${placed}_${Math.floor(rng() * 10000)}`,
        playerId: cand.player.id,
        clubId: bot.id,
        amount: cand.bidAmount,
        createdAt: now + bIdx * 10 + placed,
      });
      availableBudget -= cand.bidAmount;
      currentSalaryPerRound += cand.salaryDeltaPerRound;
      placed++;
    }
  }

  return generatedBids;
}

/**
 * Computes a compact, deterministic base36 hash token from a seed string (FNV-1a 32-bit).
 * Ensures market rotation outputs are identical if the same state is evaluated more than once
 * (e.g. optimistic preview vs Firestore transaction or transaction retry), while still producing
 * a fresh rotation whenever the current free-agent pool, round, season, or status changes.
 */
function hashRotationSeed(input: string): string {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36);
}

export function resolveDailyMarketAndRotate(
  league: LeagueState,
  options?: { skipFreshMarket?: boolean; rotationLabel?: string }
): LeagueState {
  let clubs = [...league.clubs];
  let players = [...league.players];
  const newFeeds: FeedEvent[] = [];
  const newTransfers: TransferHistoryEntry[] = [];
  const currentFreeIdsSig = players
    .filter((p) => p.ownerClubId === null)
    .map((p) => p.id)
    .sort()
    .join(',');
  const rotationToken = hashRotationSeed(
    `market_rot_${league.id}_s${league.currentSeason}_r${league.currentRound}_${league.status}_${options?.rotationLabel ?? ''}_${currentFreeIdsSig}`
  );
  const rng = createSeededRng(
    `market_close_${league.id}_s${league.currentSeason}_r${league.currentRound}_${rotationToken}`
  );

  // Inject competitive AI Bot bids before resolving blind bids
  const botBids = generateBotMarketBids(league, clubs, players, league.marketBids, rng);
  const allBids = [...league.marketBids, ...botBids];

  // Group bids by playerId
  const bidsByPlayer = new Map<string, MarketBid[]>();
  for (const bid of allBids) {
    const arr = bidsByPlayer.get(bid.playerId) ?? [];
    arr.push(bid);
    bidsByPlayer.set(bid.playerId, arr);
  }

  const botsToTrim = new Set<string>();

  for (const [playerId, bids] of bidsByPlayer.entries()) {
    const player = players.find((p) => p.id === playerId && p.ownerClubId === null);
    if (!player) continue;
    const sortedBids = [...bids].sort((a, b) => b.amount - a.amount || a.createdAt - b.createdAt);
    const failedFundsBidIds = new Set<string>();

    for (const bid of sortedBids) {
      const club = clubs.find((c) => c.id === bid.clubId);
      if (club && club.budget < bid.amount) {
        failedFundsBidIds.add(bid.id);
        continue;
      }
      if (club && club.budget >= bid.amount) {
        const scoutLvl = club.isBot
          ? 0
          : getClubStaffLevel(club.staff, 'chiefScout', Boolean(league.clubStaffEnabled));
        // Chief Scout Lv3+ applies 5% final cost discount on winning market bids (refunding 5% vs committed bid)
        const finalPaidAmount =
          scoutLvl >= STAFF_EFFECT_TABLES.scout.transferDiscountMinLevel
            ? Math.round(bid.amount * STAFF_EFFECT_TABLES.scout.transferPriceMultiplier)
            : bid.amount;
        const signedPlayer = applyScoutNegotiatedSalary(
          { ...player, ownerClubId: club.id, isForSale: false, cpuOfferAmount: null },
          club,
          Boolean(league.clubStaffEnabled)
        );
        players = players.map((p) => (p.id === player.id ? signedPlayer : p));
        const clubSquad = players.filter((p) => p.ownerClubId === club.id);
        const refreshedLineup = club.isBot
          ? buildAutoLineup(clubSquad, club.tactics.formation)
          : {
            starterIds: club.tactics.starterIds,
            benchIds: [...club.tactics.benchIds, player.id],
          };

        const updatedClub: Club = {
          ...club,
          budget: club.budget - finalPaidAmount,
          tactics: {
            ...club.tactics,
            starterIds: refreshedLineup.starterIds,
            benchIds: refreshedLineup.benchIds,
          },
        };

        clubs = clubs.map((c) => (c.id === club.id ? updatedClub : c));

        const bidBreakdown: TransferBidSummary[] | undefined =
          sortedBids.length >= 2
            ? sortedBids.map((b) => {
              const bidderClub = clubs.find((c) => c.id === b.clubId);
              return {
                clubId: b.clubId,
                clubName: bidderClub?.clubName ?? 'Club',
                ...(bidderClub && !bidderClub.isBot
                  ? { managerName: bidderClub.managerName }
                  : {}),
                ...(bidderClub?.isBot ? { isBot: true } : {}),
                amount: Math.round(b.amount),
                won: b.id === bid.id,
                ...(failedFundsBidIds.has(b.id) ? { insufficientFunds: true } : {}),
              };
            })
            : undefined;

        newTransfers.push(
          makeTransferEntry({
            kind: 'market_buy',
            season: league.currentSeason,
            round: league.currentRound || 1,
            amount: finalPaidAmount,
            player: signedPlayer,
            fromClub: null,
            toClub: updatedClub,
            bids: bidBreakdown,
            suffix: `_${player.id}`,
          })
        );
        const rivalCount = sortedBids.length - 1;
        newFeeds.push(
          makeFeed(
            'transfer',
            `${club.isBot ? club.clubName : `${club.managerName} (${club.clubName})`} fichó a ${player.name} (${player.position} · ${player.ovr} OVR) por ${formatExactMoney(finalPaidAmount)}${rivalCount > 0 ? ` (ganó subasta de ${sortedBids.length} pujas)` : ''
            }.`,
            `_${player.id}`
          )
        );
        if (club.isBot) {
          botsToTrim.add(club.id);
        }
        break;
      }
    }
  }

  // Bots with > 18 players sell their worst bench discard to CPU to free wages & budget
  for (const botId of botsToTrim) {
    let bot = clubs.find((c) => c.id === botId);
    if (!bot) continue;
    let botSquad = players.filter((p) => p.ownerClubId === botId);
    while (botSquad.length > 18) {
      const starterSet = new Set(bot.tactics.starterIds);
      const benchCandidates = botSquad
        .filter(
          (p) =>
            !starterSet.has(p.id) &&
            !p.isFranchisePlayer &&
            !p.retiringAfterSeason &&
            !isPlayerProtectedRookie(p)
        )
        .sort((a, b) => a.ovr - b.ovr || a.marketValue - b.marketValue);
      const discard = benchCandidates[0];
      if (!discard) break;

      const salePrice = generateCpuOffer(discard.marketValue, rng(), discard);
      players = players.filter((p) => p.id !== discard.id);
      botSquad = players.filter((p) => p.ownerClubId === botId);
      const autoLineup = buildAutoLineup(botSquad, bot.tactics.formation);
      bot = {
        ...bot,
        budget: bot.budget + salePrice,
        tactics: {
          ...bot.tactics,
          starterIds: autoLineup.starterIds,
          benchIds: autoLineup.benchIds,
        },
      };
      clubs = clubs.map((c) => (c.id === botId ? bot! : c));
      newTransfers.push(
        makeTransferEntry({
          kind: 'cpu_sale',
          season: league.currentSeason,
          round: league.currentRound || 1,
          amount: salePrice,
          player: discard,
          fromClub: bot,
          toClub: null,
          suffix: `_trim_${discard.id}`,
        })
      );
      newFeeds.push(
        makeFeed(
          'transfer',
          `${bot.clubName} vendió a ${discard.name} (${discard.position}) a la CPU por ${formatExactMoney(salePrice)} para aligerar plantilla.`,
          `_trim_${discard.id}`
        )
      );
    }
  }

  // 2. Evaluate pending direct transfer offers targeting AI Bots (or demo simulated friends)
  let updatedOffers = [...(league.transferOffers ?? [])];
  const botTargetIds = new Set(
    clubs.filter((c) => c.isBot || c.isSimulatedFriend).map((c) => c.id)
  );
  const pendingBotOffers = updatedOffers
    .filter((o) => o.status === 'pending' && botTargetIds.has(o.toClubId))
    .sort((a, b) => b.amount - a.amount || a.createdAt - b.createdAt);

  const settledOfferStatus = new Map<string, 'accepted' | 'rejected'>();
  const soldPlayerIds = new Set<string>();

  for (const offer of pendingBotOffers) {
    if (soldPlayerIds.has(offer.playerId)) {
      settledOfferStatus.set(offer.id, 'rejected');
      continue;
    }

    const fromClub = clubs.find((c) => c.id === offer.fromClubId);
    const toClub = clubs.find((c) => c.id === offer.toClubId);
    const player = players.find(
      (p) => p.id === offer.playerId && p.ownerClubId === offer.toClubId
    );
    const sellerSquad = players.filter((p) => p.ownerClubId === offer.toClubId);

    if (!fromClub || !toClub || !player) {
      settledOfferStatus.set(offer.id, 'rejected');
      continue;
    }

    const canSell =
      sellerSquad.length > 11 &&
      fromClub.budget >= offer.amount &&
      !player.isFranchisePlayer &&
      !player.retiringAfterSeason &&
      !isPlayerProtectedRookie(player);
    // Smart Bot valuation threshold: higher for irreplaceable starters, fairer for bench/surplus
    const isStarter = toClub.tactics.starterIds.includes(player.id);
    const samePosCount = sellerSquad.filter((p) => p.position === player.position).length;
    const minFactor = isStarter ? (samePosCount <= 1 ? 1.22 : 1.15) : 1.08;
    const minAcceptedAmount = Math.round(player.marketValue * minFactor);

    if (canSell && offer.amount >= minAcceptedAmount) {
      soldPlayerIds.add(player.id);
      settledOfferStatus.set(offer.id, 'accepted');

      const buyerScoutLvl = fromClub.isBot
        ? 0
        : getClubStaffLevel(fromClub.staff, 'chiefScout', Boolean(league.clubStaffEnabled));
      // Chief Scout Lv3+ grants 5% final cost discount on direct transfers from AI Bots
      const buyerPaid =
        toClub.isBot && buyerScoutLvl >= STAFF_EFFECT_TABLES.scout.transferDiscountMinLevel
          ? Math.round(offer.amount * STAFF_EFFECT_TABLES.scout.transferPriceMultiplier)
          : offer.amount;
      const signedPlayer = applyScoutNegotiatedSalary(
        { ...player, ownerClubId: fromClub.id, isForSale: false, cpuOfferAmount: null },
        fromClub,
        Boolean(league.clubStaffEnabled)
      );

      players = players.map((p) => (p.id === player.id ? signedPlayer : p));

      const sellerRemaining = players.filter((p) => p.ownerClubId === toClub.id);
      const sellerLineup = buildAutoLineup(sellerRemaining, toClub.tactics.formation);

      const nextBuyer: Club = {
        ...fromClub,
        budget: fromClub.budget - buyerPaid,
        tactics: {
          ...fromClub.tactics,
          benchIds: [...fromClub.tactics.benchIds, player.id],
        },
      };
      const nextSeller: Club = {
        ...toClub,
        budget: toClub.budget + offer.amount,
        tactics: {
          ...toClub.tactics,
          starterIds: sellerLineup.starterIds,
          benchIds: sellerLineup.benchIds,
        },
      };

      clubs = clubs.map((c) =>
        c.id === nextBuyer.id ? nextBuyer : c.id === nextSeller.id ? nextSeller : c
      );

      newTransfers.push(
        makeTransferEntry({
          kind: 'direct_transfer',
          season: league.currentSeason,
          round: league.currentRound || 1,
          amount: buyerPaid,
          player: signedPlayer,
          fromClub: nextSeller,
          toClub: nextBuyer,
          suffix: `_botdir_${offer.id}`,
        })
      );
      newFeeds.push(
        makeFeed(
          'transfer',
          `¡Traspaso cerrado! ${nextBuyer.clubName} fichó a ${player.name} (${player.position}) de ${nextSeller.clubName} por ${formatExactMoney(buyerPaid)}.`,
          `_botdir_${offer.id}`
        )
      );
    } else {
      settledOfferStatus.set(offer.id, 'rejected');
      newFeeds.push(
        makeFeed(
          'transfer',
          `${toClub.clubName} rechazó la oferta de ${formatExactMoney(offer.amount)} de ${fromClub.clubName} por ${player.name}.`,
          `_botrej_${offer.id}`
        )
      );
    }
  }

  if (settledOfferStatus.size > 0 || soldPlayerIds.size > 0) {
    updatedOffers = updatedOffers.map((o) => {
      const nextStatus = settledOfferStatus.get(o.id);
      if (nextStatus) return { ...o, status: nextStatus };
      if (o.status === 'pending' && soldPlayerIds.has(o.playerId)) {
        return { ...o, status: 'rejected' as const };
      }
      return o;
    });
  }

  // 3. Generate deferred CPU offers for owned players marked isForSale without an active offer
  players = players.map((p) => {
    if (
      p.ownerClubId &&
      p.isForSale &&
      p.cpuOfferAmount === null &&
      !p.isFranchisePlayer &&
      !p.retiringAfterSeason &&
      !isPlayerProtectedRookie(p)
    ) {
      return { ...p, cpuOfferAmount: generateCpuOffer(p.marketValue, rng(), p) };
    }
    return p;
  });

  // 4. Remove unsold free agents and spawn fresh market rotation (skipped after final Post-Draft rotation K/K)
  const ownedPlayers = players.filter((p) => p.ownerClubId !== null);
  let nextPlayers: Player[];
  if (options?.skipFreshMarket) {
    nextPlayers = ownedPlayers;
    newFeeds.push(
      makeFeed(
        'transfer',
        `${options.rotationLabel ?? 'Cierre de mercado'} completado: pujas y ofertas liquidadas.`
      )
    );
  } else {
    const usedNames = collectUsedPlayerNames(ownedPlayers);
    const freshMarket = generateDailyMarketPlayers(
      league.marketSize,
      `${league.id}_s${league.currentSeason}r${league.currentRound}_${rotationToken}`,
      usedNames
    );
    nextPlayers = [...ownedPlayers, ...freshMarket];
    newFeeds.push(
      makeFeed(
        'transfer',
        `${options?.rotationLabel ? `${options.rotationLabel} · ` : ''}Cierre y rotación de mercado completados: ${freshMarket.length} nuevos futbolistas disponibles.`
      )
    );
  }

  return {
    ...league,
    clubs,
    players: nextPlayers,
    marketBids: [],
    transferOffers: updatedOffers,
    transferHistory: [...newTransfers, ...(league.transferHistory ?? [])].slice(0, 250),
    feed: [...newFeeds, ...league.feed].slice(0, 45),
  };
}

/**
 * Toggles a player's "En Venta" status.
 * Deferred CPU Offer rule: marking a player for sale NEVER generates an instant CPU offer;
 * the CPU generates its offer on the next market close/rotation.
 */
export function togglePlayerForSale(
  league: LeagueState,
  clubId: string,
  playerId: string
): LeagueState {
  const clubPlayers = league.players.filter((p) => p.ownerClubId === clubId);
  const target = clubPlayers.find((p) => p.id === playerId);
  if (!target) return league;
  // Players in their final season, Franchise Stars, or protected Draft Rookies cannot be listed for sale
  if (target.retiringAfterSeason || target.isFranchisePlayer || isPlayerProtectedRookie(target)) {
    return league;
  }

  const nextForSale = !target.isForSale;

  return {
    ...league,
    players: league.players.map((p) =>
      p.id === playerId ? { ...p, isForSale: nextForSale, cpuOfferAmount: null } : p
    ),
  };
}

export function respondCpuOffer(
  league: LeagueState,
  clubId: string,
  playerId: string,
  accept: boolean
): LeagueState {
  const clubPlayers = league.players.filter((p) => p.ownerClubId === clubId);
  const player = clubPlayers.find((p) => p.id === playerId);
  const club = league.clubs.find((c) => c.id === clubId);
  if (!player || !club || player.cpuOfferAmount === null) return league;

  if (!accept) {
    // Anti-exploit: clear the current CPU offer and leave the player waiting for the next market close
    return {
      ...league,
      players: league.players.map((p) =>
        p.id === playerId ? { ...p, isForSale: true, cpuOfferAmount: null } : p
      ),
    };
  }

  // Must maintain minimum 11 players in squad; Franchise / retiring / protected Rookie players can never be sold to CPU
  if (
    clubPlayers.length <= 11 ||
    player.isFranchisePlayer ||
    player.retiringAfterSeason ||
    isPlayerProtectedRookie(player)
  ) {
    return league;
  }

  const salePrice = player.cpuOfferAmount;
  const remainingPlayers = clubPlayers.filter((p) => p.id !== playerId);
  const autoLineup = buildAutoLineup(remainingPlayers, club.tactics.formation);

  const transferEntry = makeTransferEntry({
    kind: 'cpu_sale',
    season: league.currentSeason,
    round: league.currentRound || 1,
    amount: salePrice,
    player,
    fromClub: club,
    toClub: null,
    suffix: `_cpu_${player.id}`,
  });

  return {
    ...league,
    clubs: league.clubs.map((c) =>
      c.id === clubId
        ? stripPlayerConsumableEffects(
            {
              ...c,
              budget: c.budget + salePrice,
              tactics: {
                ...c.tactics,
                starterIds: autoLineup.starterIds,
                benchIds: autoLineup.benchIds,
              },
            },
            playerId
          )
        : c
    ),
    players: league.players.filter((p) => p.id !== playerId),
    transferOffers: league.transferOffers.map((o) =>
      o.status === 'pending' && o.playerId === playerId ? { ...o, status: 'rejected' as const } : o
    ),
    transferHistory: [transferEntry, ...(league.transferHistory ?? [])].slice(0, 250),
    feed: [
      makeFeed(
        'transfer',
        `${club.clubName} vendió a ${player.name} (${player.position}) a la CPU por ${formatExactMoney(salePrice)}.`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

/**
 * Sends or updates a pending direct transfer offer for a rival club's player.
 * - Strictly 1 active pending offer per (fromClubId, playerId): updating replaces amount in place.
 * - Committed funds exclude the previous offer for the same player so updating checks only the delta.
 * - Offers to AI Bots remain 'pending' and are evaluated on the next market close/rotation.
 */
export function sendDirectTransferOffer(
  league: LeagueState,
  fromClubId: string,
  toClubId: string,
  playerId: string,
  amount: number
): LeagueState {
  if (fromClubId === toClubId) return league;
  const fromClub = league.clubs.find((c) => c.id === fromClubId);
  const toClub = league.clubs.find((c) => c.id === toClubId);
  const player = league.players.find((p) => p.id === playerId && p.ownerClubId === toClubId);
  if (!fromClub || !toClub || !player || fromClub.budget < 0) return league;
  // Players retiring at season end, Franchise Stars, or protected Draft Rookies cannot receive direct transfer offers
  if (player.retiringAfterSeason || player.isFranchisePlayer || isPlayerProtectedRookie(player)) {
    return league;
  }

  const cleanAmount = Math.round(amount);
  const availableBudget = getClubAvailableBidBudget(
    fromClub,
    league.marketBids,
    undefined,
    league.transferOffers,
    playerId
  );
  if (cleanAmount <= 0 || cleanAmount > availableBudget) return league;

  const existingPending = league.transferOffers.find(
    (o) => o.fromClubId === fromClubId && o.playerId === playerId && o.status === 'pending'
  );

  if (existingPending) {
    if (existingPending.amount === cleanAmount) return league;
    return {
      ...league,
      transferOffers: league.transferOffers.map((o) =>
        o.id === existingPending.id ? { ...o, amount: cleanAmount, createdAt: Date.now() } : o
      ),
    };
  }

  const offer = {
    id: `off_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
    playerId,
    fromClubId,
    toClubId,
    amount: cleanAmount,
    status: 'pending' as const,
    createdAt: Date.now(),
  };

  return {
    ...league,
    transferOffers: [offer, ...league.transferOffers],
    feed: [
      makeFeed(
        'transfer',
        `${fromClub.clubName} envió una oferta de ${formatExactMoney(cleanAmount)} a ${toClub.clubName} por ${player.name}.`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

/**
 * Withdraws an active pending outgoing direct transfer offer, immediately releasing its committed funds.
 */
export function cancelDirectTransferOffer(
  league: LeagueState,
  offerId: string,
  fromClubId: string
): LeagueState {
  const exists = league.transferOffers.some(
    (o) => o.id === offerId && o.fromClubId === fromClubId && o.status === 'pending'
  );
  if (!exists) return league;
  return {
    ...league,
    transferOffers: league.transferOffers.filter(
      (o) => !(o.id === offerId && o.fromClubId === fromClubId && o.status === 'pending')
    ),
  };
}

export function respondDirectTransferOffer(
  league: LeagueState,
  offerId: string,
  accept: boolean
): LeagueState {
  const offer = league.transferOffers.find((o) => o.id === offerId && o.status === 'pending');
  if (!offer) return league;

  if (!accept) {
    return {
      ...league,
      transferOffers: league.transferOffers.map((o) =>
        o.id === offerId ? { ...o, status: 'rejected' } : o
      ),
    };
  }

  const fromClub = league.clubs.find((c) => c.id === offer.fromClubId);
  const toClub = league.clubs.find((c) => c.id === offer.toClubId);
  const player = league.players.find((p) => p.id === offer.playerId && p.ownerClubId === offer.toClubId);
  const sellerSquad = league.players.filter((p) => p.ownerClubId === offer.toClubId);
  if (
    !fromClub ||
    !toClub ||
    !player ||
    player.isFranchisePlayer ||
    player.retiringAfterSeason ||
    isPlayerProtectedRookie(player) ||
    fromClub.budget < offer.amount ||
    sellerSquad.length <= 11
  ) {
    return {
      ...league,
      transferOffers: league.transferOffers.map((o) =>
        o.id === offerId ? { ...o, status: 'rejected' } : o
      ),
    };
  }

  const sellerRemaining = sellerSquad.filter((p) => p.id !== player.id);
  const sellerLineup = buildAutoLineup(sellerRemaining, toClub.tactics.formation);

  const transferEntry = makeTransferEntry({
    kind: 'direct_transfer',
    season: league.currentSeason,
    round: league.currentRound || 1,
    amount: offer.amount,
    player,
    fromClub: toClub, // Seller is origin
    toClub: fromClub, // Buyer is destination
    suffix: `_dir_${offer.id}`,
  });

  return {
    ...league,
    clubs: league.clubs.map((c) => {
      if (c.id === fromClub.id) {
        return {
          ...c,
          budget: c.budget - offer.amount,
          tactics: { ...c.tactics, benchIds: [...c.tactics.benchIds, player.id] },
        };
      }
      if (c.id === toClub.id) {
        return stripPlayerConsumableEffects(
          {
            ...c,
            budget: c.budget + offer.amount,
            tactics: {
              ...c.tactics,
              starterIds: sellerLineup.starterIds,
              benchIds: sellerLineup.benchIds,
            },
          },
          player.id
        );
      }
      return c;
    }),
    players: league.players.map((p) =>
      p.id === player.id
        ? applyScoutNegotiatedSalary(
            { ...p, ownerClubId: fromClub.id, isForSale: false, cpuOfferAmount: null },
            fromClub,
            Boolean(league.clubStaffEnabled)
          )
        : p
    ),
    transferOffers: league.transferOffers.map((o) =>
      o.id === offerId ? { ...o, status: 'accepted' } : o
    ),
    transferHistory: [transferEntry, ...(league.transferHistory ?? [])].slice(0, 250),
    feed: [
      makeFeed(
        'transfer',
        `¡Traspaso cerrado! ${fromClub.clubName} fichó a ${player.name} (${player.position}) de ${toClub.clubName} por ${formatExactMoney(offer.amount)}.`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

/**
 * Prepares (simulates deterministically) all matches of the current round if not yet simulated,
 * marking the round live with a synchronized start timestamp.
 */
export function startCurrentRoundMatches(league: LeagueState, nowMs = Date.now()): LeagueState {
  const round = league.currentRound;
  const roundMatches = league.matches.filter((m) => m.season === league.currentSeason && m.round === round);
  if (roundMatches.length === 0) return league;

  const updatedMatches = league.matches.map((m) => {
    if (m.season !== league.currentSeason || m.round !== round) return m;
    if (m.status !== 'scheduled') return m;
    const home = league.clubs.find((c) => c.id === m.homeClubId);
    const away = league.clubs.find((c) => c.id === m.awayClubId);
    if (!home || !away) return m;
    const homePlayers = league.players.filter((p) => p.ownerClubId === home.id);
    const awayPlayers = league.players.filter((p) => p.ownerClubId === away.id);
    const simulated = simulateDeterministicMatch(
      m,
      home,
      away,
      homePlayers,
      awayPlayers,
      league.totalRounds,
      {
        dynamicTicketingEnabled: league.dynamicTicketingEnabled,
        clubStaffEnabled: league.clubStaffEnabled,
      }
    );
    return {
      ...simulated,
      scheduledAt: nowMs,
      status: 'live' as const,
    };
  });

  return {
    ...league,
    arcadeReadyClubIds: [],
    matches: updatedMatches,
  };
}

/**
 * Arcade Mode helpers & atomic Ready-Check state machine:
 * - 'prep': current round matches are scheduled -> N/N ready rotates Market AND kicks off the 1-min matches.
 * - 'live': current round matches are live -> N/N ready settles the round (standings, economics, match-performance stats) and advances to round + 1.
 */
export function isArcadeLeague(league: LeagueState): boolean {
  return league.gameMode === 'arcade';
}

export type ClassicRoundWindow = 'idle' | 'preview' | 'live' | 'due_settle';

export interface ClassicRoundWindowInfo {
  window: ClassicRoundWindow;
  kickoffAt: number | null;
  settleAt: number | null;
  liveMinute: number;
  dueRoundsCount: number;
}

/**
 * Computes the earliest scheduled settle timestamp (`kickoffAt + 6 min`) of the current active
 * Classic round, or `null` in Arcade / Lobby / Offseason. Stored top-level in Firestore as
 * `nextClassicSettleAt` so `firestore.rules` can enforce server-side time checks against `request.time`.
 */
export function computeNextClassicSettleAtMs(league: LeagueState): number | null {
  if (league.status !== 'active' || isArcadeLeague(league)) return null;
  const roundMatches = league.matches.filter(
    (m) =>
      m.season === league.currentSeason &&
      m.round === league.currentRound &&
      m.status !== 'finished'
  );
  if (roundMatches.length === 0) return null;
  const kickoffAt = Math.min(...roundMatches.map((m) => m.scheduledAt));
  if (!Number.isFinite(kickoffAt) || kickoffAt <= 0) return null;
  return kickoffAt + REAL_MATCH_DURATION_MS;
}

/**
 * Evaluates the current Classic Mode real-clock window using `nowMs` (trusted server clock):
 * - `preview`: `now < kickoffAt` (all pre-match actions allowed)
 * - `live`: `kickoffAt <= now < kickoffAt + 6 min` (live broadcast synced to real elapsed second, pre-match edits locked)
 * - `due_settle`: `now >= kickoffAt + 6 min` (1+ rounds overdue and ready for silent atomic catch-up)
 */
export function getClassicRoundWindow(
  league: LeagueState,
  nowMs: number
): ClassicRoundWindowInfo {
  if (league.status !== 'active' || isArcadeLeague(league)) {
    return { window: 'idle', kickoffAt: null, settleAt: null, liveMinute: 0, dueRoundsCount: 0 };
  }

  const seasonMatches = league.matches.filter(
    (m) => m.season === league.currentSeason && m.status !== 'finished'
  );
  const currentRoundMatches = seasonMatches.filter((m) => m.round === league.currentRound);
  if (currentRoundMatches.length === 0) {
    return { window: 'idle', kickoffAt: null, settleAt: null, liveMinute: 0, dueRoundsCount: 0 };
  }

  const kickoffAt = Math.min(...currentRoundMatches.map((m) => m.scheduledAt));
  const settleAt = kickoffAt + REAL_MATCH_DURATION_MS;
  const hasExplicitLive = currentRoundMatches.some((m) => m.status === 'live');

  // Count how many consecutive rounds starting from currentRound are already past kickoff + 6 min
  let dueRoundsCount = 0;
  for (let r = league.currentRound; r <= (league.totalRounds || league.currentRound); r++) {
    const rMatches = seasonMatches.filter((m) => m.round === r);
    if (rMatches.length === 0) break;
    const rKickoff = Math.min(...rMatches.map((m) => m.scheduledAt));
    if (nowMs >= rKickoff + REAL_MATCH_DURATION_MS) {
      dueRoundsCount += 1;
    } else {
      break;
    }
  }

  if (nowMs >= settleAt) {
    return {
      window: 'due_settle',
      kickoffAt,
      settleAt,
      liveMinute: 94,
      dueRoundsCount: Math.max(1, dueRoundsCount),
    };
  }

  if (hasExplicitLive || nowMs >= kickoffAt) {
    const liveMinute = getSynchronizedMatchMinute(kickoffAt, nowMs, 1, REAL_MATCH_DURATION_MS);
    return {
      window: 'live',
      kickoffAt,
      settleAt,
      liveMinute,
      dueRoundsCount: 0,
    };
  }

  return {
    window: 'preview',
    kickoffAt,
    settleAt,
    liveMinute: 0,
    dueRoundsCount: 0,
  };
}

/**
 * Returns `true` when pre-match mutations (lineup, mentality, market bids/offers, consumables,
 * training) must be locked because a Classic Mode online match is currently live or settling.
 * Demo leagues remain manual for testing.
 */
export function isClassicLiveLocked(
  league: LeagueState,
  nowMs: number,
  isDemo = false
): boolean {
  if (isDemo || league.status !== 'active' || isArcadeLeague(league)) return false;
  const info = getClassicRoundWindow(league, nowMs);
  return info.window === 'live' || info.window === 'due_settle';
}

/**
 * Produces a deterministic live `MatchRecord` for viewing a Classic match during its 6-min
 * real-clock window (`kickoffAt <= now < kickoffAt + 6 min`) without needing any extra Firestore
 * write before settlement. Because `simulateDeterministicMatch` is 100% seeded from the locked
 * pre-kickoff squads and match ID, every friend sees the exact same match and events that
 * `catchUpClassicLeagueRounds` will settle at `kickoffAt + 6 min`.
 */
export function prepareClassicLiveMatchForView(
  league: LeagueState,
  matchId: string
): MatchRecord | null {
  const m = league.matches.find((item) => item.id === matchId);
  if (!m) return null;
  if (m.status === 'live' && m.timeline.length > 0) return m;
  if (m.status === 'finished') return m;

  const home = league.clubs.find((c) => c.id === m.homeClubId);
  const away = league.clubs.find((c) => c.id === m.awayClubId);
  if (!home || !away) return m;

  const simulated = simulateDeterministicMatch(
    m,
    home,
    away,
    league.players.filter((p) => p.ownerClubId === home.id),
    league.players.filter((p) => p.ownerClubId === away.id),
    league.totalRounds,
    {
      dynamicTicketingEnabled: league.dynamicTicketingEnabled,
      clubStaffEnabled: league.clubStaffEnabled,
    }
  );
  return {
    ...simulated,
    scheduledAt: m.scheduledAt,
    status: 'live',
  };
}

/**
 * Deterministic chained auto-settlement for Classic Mode:
 * - Settles 1 or multiple consecutive overdue rounds (`kickoffAt + 6 min <= nowMs`) in strict
 *   chronological order inside ONE atomic state transition (matches, market, training, economy,
 *   consumable packs, neutral dilemma auto-resolution, and clean offseason closure if the final
 *   round expired).
 * - Returns `{ league, settledRounds: 0 }` (no-op) when nothing is overdue or in Arcade/Preseason.
 */
export function catchUpClassicLeagueRounds(
  league: LeagueState,
  nowMs: number,
  maxRoundsPerPass = 40
): { league: LeagueState; settledRounds: number } {
  if (league.status !== 'active' || isArcadeLeague(league)) {
    return { league, settledRounds: 0 };
  }

  let current = league;
  let settledRounds = 0;

  while (current.status === 'active' && settledRounds < maxRoundsPerPass) {
    const info = getClassicRoundWindow(current, nowMs);
    if (info.window !== 'due_settle') break;

    const prevRound = current.currentRound;
    const prevSeason = current.currentSeason;
    const prevStatus = current.status;
    const next = completeCurrentRound(current);
    // Safety guard against infinite loops if a malformed state couldn't advance
    if (
      next.currentRound === prevRound &&
      next.currentSeason === prevSeason &&
      next.status === prevStatus
    ) {
      break;
    }
    current = next;
    settledRounds += 1;
  }

  return { league: current, settledRounds };
}

export function getArcadeRequiredReadyClubs(league: LeagueState): Club[] {
  const realHumans = league.clubs.filter(
    (c) => c.status === 'approved' && !c.isBot && !c.isSimulatedFriend
  );
  if (realHumans.length > 0) return realHumans;
  return league.clubs.filter((c) => c.status === 'approved' && !c.isBot);
}

export function getArcadeRoundPhase(league: LeagueState): ArcadeRoundPhase {
  if (league.status !== 'active') return 'idle';
  const roundMatches = league.matches.filter(
    (m) => m.season === league.currentSeason && m.round === league.currentRound
  );
  if (roundMatches.some((m) => m.status === 'live')) return 'live';
  if (roundMatches.some((m) => m.status === 'scheduled')) return 'prep';
  return 'idle';
}

export function setLeagueGameMode(
  league: LeagueState,
  gameMode: LeagueGameMode
): LeagueState {
  // Game mode can only be changed during pretemporada ('lobby' before Season 1 or 'offseason' between seasons)
  if (league.status === 'active') return league;
  const normalized: LeagueGameMode = gameMode === 'arcade' ? 'arcade' : 'classic';
  if ((league.gameMode ?? 'classic') === normalized) return league;
  const durationLabel = getMatchDurationMinutesLabel({
    gameMode: normalized,
    matchVisualMode: getMatchVisualMode(league),
  });
  return {
    ...league,
    gameMode: normalized,
    arcadeReadyClubIds: [],
    feed: [
      makeFeed(
        'league',
        normalized === 'arcade'
          ? `Modo Arcade activado: Ready-Check entre amigos, partidos de ${durationLabel} y progresión de stats por rendimiento (sin minijuegos).`
          : 'Modo Clásico activado: calendario por horario diario y centro de entrenamiento habilitado.'
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

export function setLeagueMatchVisualMode(
  league: LeagueState,
  matchVisualMode: MatchVisualMode
): LeagueState {
  // Editable in 'lobby' (preseason) and 'offseason' (between seasons); locked while season is 'active'
  if (league.status === 'active') return league;
  const normalized: MatchVisualMode = matchVisualMode === '25d' ? '25d' : '2d';
  if (getMatchVisualMode(league) === normalized) return league;
  const arcadeDurationLabel = getMatchDurationMinutesLabel({
    gameMode: 'arcade',
    matchVisualMode: normalized,
  });
  return {
    ...league,
    matchVisualMode: normalized,
    feed: [
      makeFeed(
        'league',
        normalized === '25d'
          ? `Simulación visual cambiada a 2.5D Pixel-Art (6 min Clásico · ${arcadeDurationLabel} Arcade).`
          : `Simulación visual cambiada a Básica 2D de fichas (6 min Clásico · ${arcadeDurationLabel} Arcade).`
      ),
      ...league.feed,
    ].slice(0, 45),
  };
}

export function advanceArcadePhase(
  league: LeagueState,
  expectedPhase: 'prep' | 'live',
  expectedRound: number,
  _nowMs = Date.now(),
  forcedByAdmin = false
): LeagueState {
  if (league.status !== 'active') return league;
  if (league.currentRound !== expectedRound) return league;
  const currentPhase = getArcadeRoundPhase(league);
  if (currentPhase !== expectedPhase) return league;

  // Single-Ready-Check Arcade flow:
  // 1) Simulate & settle Round N using strictly pre-market squads (`completeCurrentRound`)
  // 2) Rotate market EXACTLY ONCE after settlement on non-final rounds (0 rotations on season close -> offseason)
  // 3) Advance directly to Round N+1 with cleared `arcadeReadyClubIds`
  const settled = completeCurrentRound(league);
  const feedMsg =
    settled.status === 'offseason'
      ? forcedByAdmin
        ? `Modo Arcade: el administrador cerró la Jornada ${expectedRound} y la Temporada ${league.currentSeason}.`
        : `Modo Arcade: ¡todos listos! Jornada ${expectedRound} disputada y Temporada ${league.currentSeason} finalizada.`
      : forcedByAdmin
        ? `Modo Arcade: el administrador avanzó la Jornada ${expectedRound} y rotó el mercado para la Jornada ${settled.currentRound}.`
        : `Modo Arcade: ¡todos listos! Jornada ${expectedRound} disputada y mercado actualizado para la Jornada ${settled.currentRound}.`;

  return {
    ...settled,
    arcadeReadyClubIds: [],
    feed: [makeFeed('league', feedMsg, '_arcade_go'), ...settled.feed].slice(0, 45),
  };
}

export function toggleArcadeReady(
  league: LeagueState,
  clubId: string,
  expectedPhase: 'prep' | 'live',
  expectedRound: number,
  nowMs = Date.now()
): LeagueState {
  if (league.gameMode !== 'arcade' || league.status !== 'active') return league;
  if (league.currentRound !== expectedRound) return league;
  if (getArcadeRoundPhase(league) !== expectedPhase) return league;

  const requiredClubs = getArcadeRequiredReadyClubs(league);
  if (requiredClubs.length === 0) return league;
  const requiredIdSet = new Set(requiredClubs.map((c) => c.id));
  if (!requiredIdSet.has(clubId)) return league;

  const currentValidReady = (league.arcadeReadyClubIds ?? []).filter((id) => requiredIdSet.has(id));
  const alreadyReady = currentValidReady.includes(clubId);
  const nextReady = alreadyReady
    ? currentValidReady.filter((id) => id !== clubId)
    : [...currentValidReady, clubId];

  // On the final round of a multi-human season, settling transitions the league to 'offseason' and increments currentSeason.
  // Keep multi-human final season closure under explicit Admin confirmation (after N/N confirm Ready)
  // so Firestore top-level status/currentSeason and inviteCodes stay 100% synchronized under firestore.rules.
  const isFinalRound =
    league.totalRounds > 0 && expectedRound >= league.totalRounds;
  const requiresAdminFinalClose = isFinalRound && requiredClubs.length > 1;

  if (nextReady.length >= requiredClubs.length && !requiresAdminFinalClose) {
    return advanceArcadePhase(
      { ...league, arcadeReadyClubIds: nextReady },
      expectedPhase,
      expectedRound,
      nowMs,
      false
    );
  }

  return {
    ...league,
    arcadeReadyClubIds: nextReady,
  };
}

/**
 * Settles all matches in the current round (applying economics, standings, happiness, stamina),
 * advances currentRound, or finishes the season into 'offseason' with prize payouts and champion record.
 */
export function completeCurrentRound(leagueInput: LeagueState): LeagueState {
  // 0. Auto-resolve any unanswered dilemmas with their neutral/conservative option before settling
  const league = autoResolveUnansweredDilemmas(leagueInput);
  const round = league.currentRound;
  const arcadeMode = league.gameMode === 'arcade';
  const divisionsMode = isDivisionsLeague(league);
  const preRoundRankById = new Map<string, number>();
  if (divisionsMode) {
    sortStandingsByDivision(league.clubs, 1).forEach((c, idx) => preRoundRankById.set(c.id, idx + 1));
    sortStandingsByDivision(league.clubs, 2).forEach((c, idx) => preRoundRankById.set(c.id, idx + 1));
  } else {
    sortStandings(league.clubs).forEach((c, idx) => preRoundRankById.set(c.id, idx + 1));
  }

  let clubs = [...league.clubs];
  let players = [...league.players];
  const newFeeds: FeedEvent[] = [];
  const allPerfChanges: MatchPerformanceChange[] = [];
  const allIncidents: MatchSettlementIncident[] = [];
  const settledClubsMeta = new Map<
    string,
    { resultContext: ConsumableResultContext; scoreSummary: string }
  >();
  const clubIsBotById = new Map(clubs.map((c) => [c.id, c.isBot]));
  const clubShortById = new Map(clubs.map((c) => [c.id, c.shortName]));

  const updatedMatches = league.matches.map((m) => {
    if (m.season !== league.currentSeason || m.round !== round || m.status === 'finished') {
      return m;
    }
    let simMatch = m;
    if (m.timeline.length === 0) {
      const home = clubs.find((c) => c.id === m.homeClubId);
      const away = clubs.find((c) => c.id === m.awayClubId);
      if (home && away) {
        simMatch = simulateDeterministicMatch(
          m,
          home,
          away,
          players.filter((p) => p.ownerClubId === home.id),
          players.filter((p) => p.ownerClubId === away.id),
          league.totalRounds,
          {
            dynamicTicketingEnabled: league.dynamicTicketingEnabled,
            clubStaffEnabled: league.clubStaffEnabled,
          }
        );
      }
    }
    const settled = applyMatchSettlement(simMatch, clubs, players, league.totalRounds, {
      applyPerformanceStats: arcadeMode,
      leagueContext: league,
    });
    clubs = settled.updatedClubs;
    players = settled.updatedPlayers;
    if (settled.performanceChanges.length > 0) {
      allPerfChanges.push(...settled.performanceChanges);
    }
    if (settled.incidents.length > 0) {
      allIncidents.push(...settled.incidents);
    }

    // Record matchday result context for human post-match consumable pack delivery
    const fm = settled.updatedMatch;
    const doubleForfeit = Boolean(fm.forfeit?.homeForfeit && fm.forfeit?.awayForfeit);
    const homeShort = clubShortById.get(fm.homeClubId) ?? 'LOC';
    const awayShort = clubShortById.get(fm.awayClubId) ?? 'VIS';
    const scoreSummary = `${homeShort} ${fm.homeScore}-${fm.awayScore} ${awayShort}`;
    const resolveContext = (
      gf: number,
      ga: number,
      oppIsBot: boolean
    ): ConsumableResultContext => {
      if (doubleForfeit || gf < ga) return 'loss';
      if (gf === ga) return 'draw';
      return oppIsBot ? 'win_bot' : 'win_human';
    };
    settledClubsMeta.set(fm.homeClubId, {
      resultContext: resolveContext(fm.homeScore, fm.awayScore, Boolean(clubIsBotById.get(fm.awayClubId))),
      scoreSummary,
    });
    settledClubsMeta.set(fm.awayClubId, {
      resultContext: resolveContext(fm.awayScore, fm.homeScore, Boolean(clubIsBotById.get(fm.homeClubId))),
      scoreSummary,
    });

    return settled.updatedMatch;
  });

  // Auto-refresh Bot AI lineups after settlement so injured/suspended Bot players are rotated out cleanly
  clubs = clubs.map((c) => {
    if (!c.isBot || c.status !== 'approved') return c;
    const botSquad = players.filter((p) => p.ownerClubId === c.id);
    const refreshed = buildAutoLineup(botSquad, c.tactics.formation);
    return {
      ...c,
      tactics: {
        ...c.tactics,
        starterIds: refreshed.starterIds,
        benchIds: refreshed.benchIds,
      },
    };
  });

  const finishedRoundMatches = updatedMatches.filter(
    (m) => m.season === league.currentSeason && m.round === round
  );
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const summaryScores = finishedRoundMatches
    .slice(0, 3)
    .map((m) => {
      const h = clubMap.get(m.homeClubId)?.shortName ?? 'LOC';
      const a = clubMap.get(m.awayClubId)?.shortName ?? 'VIS';
      return `${h} ${m.homeScore}-${m.awayScore} ${a}`;
    })
    .join(' · ');

  newFeeds.push(
    makeFeed(
      'match',
      `Jornada ${round} liquidada (taquilla, patrocinadores y salarios aplicados). ${summaryScores}`
    )
  );

  // Publish concise notable medical / disciplinary / forfeit incidents (capped at 3 to avoid feed spam)
  if (allIncidents.length > 0) {
    const priorityOrder: Record<MatchSettlementIncident['kind'], number> = {
      forfeit: 0,
      suspension: 1,
      injury: 2,
    };
    const notable = [...allIncidents]
      .sort((a, b) => priorityOrder[a.kind] - priorityOrder[b.kind])
      .slice(0, 3);
    notable.forEach((inc, idx) => {
      newFeeds.push(makeFeed('match', inc.message, `_inc_${round}_${idx}`));
    });
  }

  if (arcadeMode) {
    // Highlight notable human-club (or overall) performance-based stat changes in the League Feed
    const humanClubIds = new Set(clubs.filter((c) => !c.isBot).map((c) => c.id));
    const humanChanges = allPerfChanges.filter((ch) => humanClubIds.has(ch.clubId));
    const pool = humanChanges.length > 0 ? humanChanges : allPerfChanges;
    const risers = pool
      .filter((ch) => ch.delta > 0)
      .sort((a, b) => b.delta - a.delta || b.ovrAfter - a.ovrAfter)
      .slice(0, 3);
    const fallers = pool
      .filter((ch) => ch.delta < 0)
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 2);

    const parts: string[] = [];
    if (risers.length > 0) {
      parts.push(
        `Suben: ${risers
          .map((r) => `${r.playerName} (+${r.delta} ${STAT_SHORT_LABELS[r.statKey]})`)
          .join(', ')}`
      );
    }
    if (fallers.length > 0) {
      parts.push(
        `Bajan: ${fallers
          .map((f) => `${f.playerName} (${f.delta} ${STAT_SHORT_LABELS[f.statKey]})`)
          .join(', ')}`
      );
    }
    if (parts.length > 0) {
      newFeeds.push(
        makeFeed('training', `Evolución por rendimiento J${round}: ${parts.join(' · ')}.`, '_perf')
      );
    }
  }

  // Apply Round Training atomically (idempotent via lastSettledTrainingKey; includes organic Bot progression once)
  const isFinalRound = round >= league.totalRounds;
  const preTrainingState: LeagueState = {
    ...league,
    clubs,
    players,
    matches: updatedMatches,
    feed: [...newFeeds, ...league.feed].slice(0, 45),
  };
  const afterTraining = resolveRoundTraining(
    preTrainingState,
    league.currentSeason,
    round,
    isFinalRound ? null : { season: league.currentSeason, round: round + 1 }
  );
  clubs = afterTraining.clubs;
  players = afterTraining.players;
  const feedAfterTraining = afterTraining.feed;

  // Post-match consumables lifecycle (AFTER match simulation & round training):
  // 1) Decrement remainingMatches on activeConsumableEffects (-1) and remove expired (<= 0).
  // 2) Deliver 1 PendingConsumablePack + 1 mailbox letter strictly to human clubs that played (NEVER AI Bots).
  const packDeliverNow = Date.now();
  clubs = clubs.map((club, cIdx) => {
    const matchMeta = settledClubsMeta.get(club.id);
    let nextClub: Club = club;

    if (matchMeta && club.activeConsumableEffects && club.activeConsumableEffects.length > 0) {
      const remaining = club.activeConsumableEffects
        .map((eff) => ({ ...eff, remainingMatches: eff.remainingMatches - 1 }))
        .filter((eff) => eff.remainingMatches > 0);
      nextClub = { ...nextClub };
      if (remaining.length > 0) nextClub.activeConsumableEffects = remaining;
      else delete nextClub.activeConsumableEffects;
    }

    if (matchMeta && !club.isBot && club.status === 'approved') {
      const packId = `cpk_s${league.currentSeason}_r${round}_${club.id}`;
      const existingPacks = nextClub.pendingConsumablePacks ?? [];
      if (!existingPacks.some((pk) => pk.id === packId)) {
        const pendingPack: PendingConsumablePack = {
          id: packId,
          season: league.currentSeason,
          matchday: round,
          resultContext: matchMeta.resultContext,
        };
        const draft = buildConsumablePackMail(
          nextClub,
          round,
          matchMeta.resultContext,
          matchMeta.scoreSummary
        );
        const mail: ClubMailMessage = {
          id: `mail_${packId}`,
          category: 'consumable_pack',
          season: league.currentSeason,
          round,
          senderName: 'Cuerpo Técnico',
          senderRole: `Preparación · ${nextClub.clubName}`,
          subject: draft.subject,
          body: draft.body,
          createdAt: packDeliverNow + cIdx,
          consumablePackId: packId,
        };
        nextClub = appendClubMail(
          {
            ...nextClub,
            pendingConsumablePacks: [pendingPack, ...existingPacks],
          },
          [mail]
        );
      }
    }

    return nextClub;
  });

  // Dynamic Sponsors mini-mission tracking, bonus payouts & expiration + Dilemma bets/effects tick
  const postRoundRankById = new Map<string, number>();
  if (divisionsMode) {
    sortStandingsByDivision(clubs, 1).forEach((c, idx) => postRoundRankById.set(c.id, idx + 1));
    sortStandingsByDivision(clubs, 2).forEach((c, idx) => postRoundRankById.set(c.id, idx + 1));
  } else {
    sortStandings(clubs).forEach((c, idx) => postRoundRankById.set(c.id, idx + 1));
  }

  let postEconState: LeagueState = {
    ...afterTraining,
    clubs,
    players,
    matches: updatedMatches,
    feed: feedAfterTraining,
  };
  postEconState = processRoundDynamicSponsors(
    postEconState,
    finishedRoundMatches,
    preRoundRankById,
    postRoundRankById,
    isFinalRound
  );
  postEconState = settleDilemmaBetsAndTickEffects(
    postEconState,
    finishedRoundMatches,
    isFinalRound
  );
  clubs = postEconState.clubs;
  players = postEconState.players;
  const matchesAfterEcon = postEconState.matches;
  const feedAfterEcon = postEconState.feed;

  // Check if Season Completed
  if (isFinalRound) {
    // In offseason, Locker consumables and pending packs are preserved intact, while any active temporary match effects expire.
    clubs = clubs.map((club) => {
      const next: Club = { ...club };
      delete next.activeConsumableEffects;
      delete next.scoutPrivateOffer;
      delete next.activeDilemmaEffects;
      delete next.pendingDilemmaBets;
      return next;
    });

    const nextSeasonNumber = league.currentSeason + 1;
    const draftActiveForOffseason = !divisionsMode && Boolean(league.draftEnabled);

    if (divisionsMode) {
      const divSize = getDivisionSize(league);
      const promoRelegCount = getDivisionPromoRelegCount(divSize);
      const standingsDiv1 = sortStandingsByDivision(clubs, 1);
      const standingsDiv2 = sortStandingsByDivision(clubs, 2);
      const champion = standingsDiv1[0];
      const championDiv2 = standingsDiv2[0];

      const relegatedClubs = standingsDiv1.slice(-promoRelegCount);
      const promotedClubs = standingsDiv2.slice(0, promoRelegCount);
      const relegatedIds = new Set(relegatedClubs.map((c) => c.id));
      const promotedIds = new Set(promotedClubs.map((c) => c.id));

      const prizeMap = new Map<string, number>();
      standingsDiv1.forEach((c, idx) => {
        const prize = Math.max(
          DIVISIONS_CONFIG.firstDivisionMinPrize,
          Math.round((5_000_000 - idx * 450_000) / 100_000) * 100_000
        );
        prizeMap.set(c.id, prize);
      });
      standingsDiv2.forEach((c, idx) => {
        const baseDiv2 = Math.max(
          DIVISIONS_CONFIG.secondDivisionMinPrize,
          Math.round(((5_000_000 - idx * 450_000) * DIVISIONS_CONFIG.secondDivisionPrizeRatio) / 50_000) *
            50_000
        );
        const promoBonus = promotedIds.has(c.id) ? DIVISIONS_CONFIG.promotionBonusPrize : 0;
        prizeMap.set(c.id, baseDiv2 + promoBonus);
      });

      const loanRetentionFeeds: FeedEvent[] = [];
      clubs = clubs.map((c) => {
        const prize = prizeMap.get(c.id) ?? 0;
        const ret = applyOffseasonLoanRetention(c, prize, Boolean(league.bankLoansEnabled));
        if (ret.retained > 0) {
          loanRetentionFeeds.push(
            makeFeed(
              'league',
              `🏦 Retención de cierre de temporada: el banco retuvo ${formatExactMoney(ret.retained)} del premio de ${c.clubName} para amortizar deuda.`,
              `_loan_ret_${c.id}`
            )
          );
        }
        return ret.updatedClub;
      });

      const pichichiDiv1 = calculateTopScorers(matchesAfterEcon, clubs, players, league.currentSeason, 1)[0];

      const champions = champion
        ? [
            {
              season: league.currentSeason,
              clubId: champion.id,
              clubName: champion.clubName,
              shortName: champion.shortName,
              primaryColor: champion.primaryColor,
              secondaryColor: champion.secondaryColor,
              managerName: champion.managerName,
              points: champion.standing.points,
              topScorerName: pichichiDiv1?.playerName,
              topScorerGoals: pichichiDiv1?.goals,
            },
            ...league.champions,
          ]
        : league.champions;

      const secondDivisionChampions: SecondDivisionChampionRecord[] = championDiv2
        ? [
            {
              season: league.currentSeason,
              clubId: championDiv2.id,
              clubName: championDiv2.clubName,
              shortName: championDiv2.shortName,
              primaryColor: championDiv2.primaryColor,
              secondaryColor: championDiv2.secondaryColor,
              managerName: championDiv2.managerName,
              points: championDiv2.standing.points,
              promotedClubNames: promotedClubs.map((pc) => pc.clubName),
              relegatedClubNames: relegatedClubs.map((rc) => rc.clubName),
            },
            ...(league.secondDivisionChampions ?? []),
          ]
        : (league.secondDivisionChampions ?? []);

      // Apply direct promotions & relegations for next season BEFORE Bot Summer Market
      clubs = clubs.map((c) => {
        if (promotedIds.has(c.id)) return { ...c, division: 1 as ClubDivision };
        if (relegatedIds.has(c.id)) return { ...c, division: 2 as ClubDivision };
        return c;
      });

      const rollover = processSeasonRolloverCareerCycle(
        clubs,
        players,
        league.id,
        league.currentSeason,
        nextSeasonNumber,
        { skipYouthRefill: false }
      );
      clubs = rollover.clubs;
      players = rollover.players;

      // Award 1ª División podium packs, 2ª División Champion Elite Pack & official promo/releg mails
      const rankDiv1ById = new Map<string, number>();
      standingsDiv1.forEach((c, idx) => rankDiv1ById.set(c.id, idx + 1));
      const rankDiv2ById = new Map<string, number>();
      standingsDiv2.forEach((c, idx) => rankDiv2ById.set(c.id, idx + 1));
      const podiumNow = Date.now();

      clubs = clubs.map((club) => {
        if (club.isBot) return club;
        const mailsToAdd: ClubMailMessage[] = [];
        let pendingPacks = club.pendingPacks ?? [];

        const rank1 = rankDiv1ById.get(club.id);
        if (rank1 === 1 || rank1 === 2 || rank1 === 3) {
          const rewardPackType: PackType | undefined = SEASON_PODIUM_PACK_REWARDS[rank1];
          const packId = `pk_s${league.currentSeason}_r${rank1}_${club.id}`;
          if (rewardPackType && !pendingPacks.some((pk) => pk.id === packId)) {
            pendingPacks = [
              {
                id: packId,
                type: rewardPackType,
                source: rank1 === 1 ? 'season_champion' : 'season_podium',
                season: league.currentSeason,
                label:
                  rank1 === 1
                    ? `Campeón 1ª División T${league.currentSeason}`
                    : `${rank1}º puesto 1ª División T${league.currentSeason}`,
                createdAt: podiumNow + rank1,
              },
              ...pendingPacks,
            ];
            const draft = buildSeasonPodiumPackMail(club, league.currentSeason, rank1);
            mailsToAdd.push({
              id: `mail_pod_s${league.currentSeason}_r${rank1}_${club.id}`,
              category: 'system',
              season: nextSeasonNumber,
              round: 0,
              senderName: 'Presidente del Club',
              senderRole: `Presidencia · ${club.clubName}`,
              subject: draft.subject,
              body: draft.body,
              createdAt: podiumNow + 10 + rank1,
              packId,
              packType: rewardPackType,
            });
          }
        } else if (rank1 && relegatedIds.has(club.id)) {
          const draft = buildDivisionMovementMail({
            club,
            completedSeason: league.currentSeason,
            kind: 'relegated',
            finalRank: rank1,
          });
          mailsToAdd.push({
            id: `mail_rel_s${league.currentSeason}_${club.id}`,
            category: 'system',
            season: nextSeasonNumber,
            round: 0,
            senderName: 'Presidente del Club',
            senderRole: `Presidencia · ${club.clubName}`,
            subject: draft.subject,
            body: draft.body,
            createdAt: podiumNow + 20,
          });
        }

        const rank2 = rankDiv2ById.get(club.id);
        if (rank2 === 1) {
          const packId = `pk_s${league.currentSeason}_d2c_${club.id}`;
          const rewardPackType: PackType = DIVISIONS_CONFIG.secondDivisionChampionPack;
          if (!pendingPacks.some((pk) => pk.id === packId)) {
            pendingPacks = [
              {
                id: packId,
                type: rewardPackType,
                source: 'season_podium',
                season: league.currentSeason,
                label: `Campeón 2ª División T${league.currentSeason}`,
                createdAt: podiumNow + 5,
              },
              ...pendingPacks,
            ];
            const draft = buildSecondDivisionChampionMail(
              club,
              league.currentSeason,
              formatExactMoney(DIVISIONS_CONFIG.promotionBonusPrize)
            );
            mailsToAdd.push({
              id: `mail_d2c_s${league.currentSeason}_${club.id}`,
              category: 'system',
              season: nextSeasonNumber,
              round: 0,
              senderName: 'Presidente del Club',
              senderRole: `Presidencia · ${club.clubName}`,
              subject: draft.subject,
              body: draft.body,
              createdAt: podiumNow + 15,
              packId,
              packType: rewardPackType,
            });
          }
        } else if (rank2 && promotedIds.has(club.id)) {
          const draft = buildDivisionMovementMail({
            club,
            completedSeason: league.currentSeason,
            kind: 'promoted',
            finalRank: rank2,
            promotionBonusFormatted: formatExactMoney(DIVISIONS_CONFIG.promotionBonusPrize),
          });
          mailsToAdd.push({
            id: `mail_pro_s${league.currentSeason}_${club.id}`,
            category: 'system',
            season: nextSeasonNumber,
            round: 0,
            senderName: 'Presidente del Club',
            senderRole: `Presidencia · ${club.clubName}`,
            subject: draft.subject,
            body: draft.body,
            createdAt: podiumNow + 25,
          });
        }

        if (mailsToAdd.length === 0) return club;
        return appendClubMail({ ...club, pendingPacks }, mailsToAdd);
      });

      // NOTE: Automatic Bot Summer Market ("Mercado de Verano de Bots") runs cleanly on `startLeagueSeason`
      // (offseason -> T+1 transition) so Bot rosters remain 100% intact during J18/J22 playback & offseason!

      const retirementFeed: FeedEvent[] =
        rollover.humanRetirementsSummary.length > 0
          ? [
              makeFeed(
                'league',
                `Retiros al cierre de T${league.currentSeason}: ${rollover.humanRetirementsSummary
                  .slice(0, 5)
                  .join(', ')}${rollover.humanRetirementsSummary.length > 5 ? ` y ${rollover.humanRetirementsSummary.length - 5} más` : ''}.`,
                `_ret_s${league.currentSeason}`
              ),
            ]
          : [];

      const promoNames = promotedClubs.map((c) => c.clubName).join(', ');
      const relegNames = relegatedClubs.map((c) => c.clubName).join(', ');
      const movementFeed = makeFeed(
        'league',
        `Ascensos y Descensos T${league.currentSeason}: ↑ Suben a 1ª (${promoNames}) · ↓ Bajan a 2ª (${relegNames}).`,
        `_mov_s${league.currentSeason}`
      );

      const seasonEndFeed = [
        makeFeed(
          'league',
          `¡Fin de la Temporada ${league.currentSeason}! Campeón 1ª Div.: ${champion?.clubName ?? '—'} (${champion?.standing.points ?? 0} pts) · Campeón 2ª Div.: ${championDiv2?.clubName ?? '—'} (${championDiv2?.standing.points ?? 0} pts).`
        ),
        movementFeed,
        ...loanRetentionFeeds,
        ...retirementFeed,
        ...feedAfterEcon,
      ].slice(0, 45);

      const seasonClosedState: LeagueState = {
        ...postEconState,
        status: 'offseason',
        arcadeReadyClubIds: [],
        featuredMatchId: undefined,
        currentSeason: nextSeasonNumber,
        clubs,
        players,
        matches: matchesAfterEcon,
        champions,
        secondDivisionChampions,
        marketBids: afterTraining.marketBids.filter((b) => !rollover.retiredIds.has(b.playerId)),
        transferOffers: afterTraining.transferOffers.filter(
          (o) => !rollover.retiredIds.has(o.playerId)
        ),
        feed: seasonEndFeed,
      };
      return arcadeMode
        ? seasonClosedState
        : resolveDailyMarketAndRotate(seasonClosedState, { skipFreshMarket: false });
    }

    const standings = sortStandings(clubs);
    const champion = standings[0];
    const prizeMap = new Map<string, number>();
    standings.forEach((c, idx) => {
      const prize = Math.max(500_000, Math.round((5_000_000 - idx * 450_000) / 100_000) * 100_000);
      prizeMap.set(c.id, prize);
    });

    // Apply standing prizes + Lock #2: bank retains up to 65% of prize to cover remaining loan debt
    const loanRetentionFeeds: FeedEvent[] = [];
    clubs = clubs.map((c) => {
      const prize = prizeMap.get(c.id) ?? 0;
      const ret = applyOffseasonLoanRetention(c, prize, Boolean(league.bankLoansEnabled));
      if (ret.retained > 0) {
        loanRetentionFeeds.push(
          makeFeed(
            'league',
            `🏦 Retención de cierre de temporada: el banco retuvo ${formatExactMoney(ret.retained)} del premio de ${c.clubName} para amortizar deuda.`,
            `_loan_ret_${c.id}`
          )
        );
      }
      return ret.updatedClub;
    });

    const topScorers = calculateTopScorers(matchesAfterEcon, clubs, players, league.currentSeason);
    const pichichi = topScorers[0];

    const champions = champion
      ? [
        {
          season: league.currentSeason,
          clubId: champion.id,
          clubName: champion.clubName,
          shortName: champion.shortName,
          primaryColor: champion.primaryColor,
          secondaryColor: champion.secondaryColor,
          managerName: champion.managerName,
          points: champion.standing.points,
          topScorerName: pichichi?.playerName,
          topScorerGoals: pichichi?.goals,
        },
        ...league.champions,
      ]
      : league.champions;

    // Season rollover career lifecycle:
    // 1) Execute pending retirements, 2) Age + steep veteran decline + Rookie expiry + clear medical/discipline,
    // 3) Auto-promote Youth Academy (<11) (deferred until post-Draft/Market when Draft is enabled),
    // 4) Roll new 'Última temporada' notices + mails
    const rollover = processSeasonRolloverCareerCycle(
      clubs,
      players,
      league.id,
      league.currentSeason,
      nextSeasonNumber,
      { skipYouthRefill: draftActiveForOffseason }
    );
    clubs = rollover.clubs;
    players = rollover.players;

    // Award end-of-season podium packs (1st Legendary, 2nd & 3rd Elite) to human clubs + President mail
    const rankByClubId = new Map<string, number>();
    standings.forEach((c, idx) => rankByClubId.set(c.id, idx + 1));
    const podiumNow = Date.now();
    clubs = clubs.map((club) => {
      if (club.isBot) return club;
      const finalRank = rankByClubId.get(club.id);
      if (finalRank !== 1 && finalRank !== 2 && finalRank !== 3) return club;
      const rewardPackType: PackType | undefined = SEASON_PODIUM_PACK_REWARDS[finalRank];
      if (!rewardPackType) return club;

      const packId = `pk_s${league.currentSeason}_r${finalRank}_${club.id}`;
      const existingPacks = club.pendingPacks ?? [];
      if (existingPacks.some((pk) => pk.id === packId)) return club;

      const pendingPack: PendingPack = {
        id: packId,
        type: rewardPackType,
        source: finalRank === 1 ? 'season_champion' : 'season_podium',
        season: league.currentSeason,
        label:
          finalRank === 1
            ? `Campeón Temporada ${league.currentSeason}`
            : `${finalRank}º puesto Temporada ${league.currentSeason}`,
        createdAt: podiumNow + finalRank,
      };
      const draft = buildSeasonPodiumPackMail(club, league.currentSeason, finalRank);
      const mail: ClubMailMessage = {
        id: `mail_pod_s${league.currentSeason}_r${finalRank}_${club.id}`,
        category: 'system',
        season: nextSeasonNumber,
        round: 0,
        senderName: 'Presidente del Club',
        senderRole: `Presidencia · ${club.clubName}`,
        subject: draft.subject,
        body: draft.body,
        createdAt: podiumNow + 10 + finalRank,
        packId,
        packType: rewardPackType,
      };
      return appendClubMail(
        {
          ...club,
          pendingPacks: [pendingPack, ...existingPacks],
        },
        [mail]
      );
    });

    // NOTE: For non-Draft leagues, Automatic Bot Summer Market runs cleanly in `startLeagueSeason`
    // (offseason -> T+1 transition) so Bot rosters remain 100% intact during final-round playback & offseason.
    // For Draft leagues, `finalizeDraft` runs it after Rookie picks complete.

    const retirementFeed: FeedEvent[] =
      rollover.humanRetirementsSummary.length > 0
        ? [
            makeFeed(
              'league',
              `Retiros al cierre de T${league.currentSeason}: ${rollover.humanRetirementsSummary
                .slice(0, 5)
                .join(', ')}${rollover.humanRetirementsSummary.length > 5 ? ` y ${rollover.humanRetirementsSummary.length - 5} más` : ''}.`,
              `_ret_s${league.currentSeason}`
            ),
          ]
        : [];

    const seasonEndFeed = [
      makeFeed(
        'league',
        `¡Fin de la Temporada ${league.currentSeason}! Campeón: ${champion?.clubName ?? '—'} (${champion?.standing.points ?? 0} pts). Premios repartidos y pretemporada abierta.`
      ),
      ...loanRetentionFeeds,
      ...retirementFeed,
      ...feedAfterEcon,
    ].slice(0, 45);

    const seasonClosedState: LeagueState = {
      ...postEconState,
      status: 'offseason',
      arcadeReadyClubIds: [],
      featuredMatchId: undefined,
      currentSeason: nextSeasonNumber,
      clubs,
      players,
      matches: matchesAfterEcon,
      champions,
      marketBids: afterTraining.marketBids.filter((b) => !rollover.retiredIds.has(b.playerId)),
      transferOffers: afterTraining.transferOffers.filter(
        (o) => !rollover.retiredIds.has(o.playerId)
      ),
      feed: seasonEndFeed,
    };
    // Classic Mode: 1 round settled = 1 market close & rotation in the same atomic transaction
    // When Draft opens, skip spawning 16 useless free agents so Draft Room stays clean & compact (< 90 KiB)
    const settledOffseason = arcadeMode
      ? seasonClosedState
      : resolveDailyMarketAndRotate(seasonClosedState, {
          skipFreshMarket: draftActiveForOffseason,
        });

    if (draftActiveForOffseason) {
      const cleanForDraft: LeagueState = arcadeMode
        ? {
            ...settledOffseason,
            players: settledOffseason.players.filter((p) => p.ownerClubId !== null),
            marketBids: [],
          }
        : settledOffseason;
      return openSeasonDraftRaw({
        league: cleanForDraft,
        finalStandings: standings,
        nextSeason: nextSeasonNumber,
        hooks: { ensureYouthRefill: ensureMinimumSquadsWithYouth },
        nowMs: getTrustedNow(),
      });
    }
    return settledOffseason;
  }

  const upcomingRound = round + 1;
  let nextRoundState: LeagueState = {
    ...postEconState,
    arcadeReadyClubIds: [],
    currentRound: upcomingRound,
    currentSlotIndex: upcomingRound - 1,
    clubs,
    players,
    matches: matchesAfterEcon,
    feed: feedAfterEcon,
  };
  if (nextRoundState.extraRevenueEnabled) {
    nextRoundState = {
      ...nextRoundState,
      featuredMatchId: selectFeaturedMatchId(nextRoundState, upcomingRound),
    };
  }
  nextRoundState = triggerYouthTrialsForRound(nextRoundState, upcomingRound);
  nextRoundState = refreshScoutPrivateOffersForRound(nextRoundState, upcomingRound);
  nextRoundState = rollNextRoundDilemmas(nextRoundState, upcomingRound);

  // Both Classic & Arcade: matches of Round N settled FIRST using pre-market squads,
  // then market bids/offers/rotation resolve EXACTLY ONCE for Round N+1 (0 rotations on Arcade offseason close).
  return resolveDailyMarketAndRotate(nextRoundState);
}

// ============================================================================
// POST-MATCH CONSUMABLES — ATOMIC ANTI-REROLL 1-OF-3 FLOW & APPLICATION ENGINE
// ============================================================================

/**
 * Step 1 of Anti-Reroll Consumable Pack opening:
 * - If `pack.revealedChoices` already exists (user closed/reloaded after opening), returns it
 *   immediately with `didMutate: false` (0 Firestore writes, 0 re-rolls!).
 * - Otherwise generates 3 distinct-defId consumables deterministically and persists them in
 *   `pack.revealedChoices` inside a single atomic mutation.
 */
export function revealPendingConsumablePack(
  league: LeagueState,
  clubId: string,
  packId: string
): { league: LeagueState; pack: PendingConsumablePack | null; didMutate: boolean } {
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return { league, pack: null, didMutate: false };
  const packs = club.pendingConsumablePacks ?? [];
  const target = packs.find((pk) => pk.id === packId);
  if (!target) return { league, pack: null, didMutate: false };

  if (Array.isArray(target.revealedChoices) && target.revealedChoices.length === 3) {
    return { league, pack: target, didMutate: false };
  }

  const rng = createSeededRng(
    `cpk_roll_${league.id}_${club.id}_${target.id}_s${target.season}_m${target.matchday}`
  );
  const choices = rollConsumablePackChoices(
    target.resultContext,
    target.id,
    target.matchday,
    rng
  );
  const revealedPack: PendingConsumablePack = {
    ...target,
    revealedChoices: choices,
  };

  const nextLeague: LeagueState = {
    ...league,
    clubs: league.clubs.map((c) => {
      if (c.id !== club.id) return c;
      return {
        ...c,
        pendingConsumablePacks: (c.pendingConsumablePacks ?? []).map((pk) =>
          pk.id === packId ? revealedPack : pk
        ),
      };
    }),
  };

  return { league: nextLeague, pack: revealedPack, didMutate: true };
}

/**
 * Step 2 of Anti-Reroll Consumable Pack flow (1 atomic write):
 * - If `choiceId === null`: discards all 3 choices, deletes the pending pack, and auto-deletes the mailbox letter.
 * - If locker `< CONSUMABLE_LOCKER_LIMIT` (10): validates `choiceId` in `pack.revealedChoices`,
 *   adds chosen card to `club.consumables`, deletes pending pack, and auto-deletes the mailbox letter.
 * - If locker is full (`>= 10`): requires valid `replaceConsumableId` currently in `club.consumables`,
 *   replaces it with the chosen card, deletes pending pack, and auto-deletes the mailbox letter.
 */
export function claimConsumablePackChoice(
  league: LeagueState,
  clubId: string,
  packId: string,
  choiceId: string | null,
  replaceConsumableId?: string
): { league: LeagueState; ok: boolean; errorMessage?: string } {
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return { league, ok: false, errorMessage: 'Club no válido.' };

  const targetPack = (club.pendingConsumablePacks ?? []).find((pk) => pk.id === packId);
  if (!targetPack) {
    return { league, ok: false, errorMessage: 'Este sobre ya fue reclamado.' };
  }
  const choices = targetPack.revealedChoices ?? [];
  if (choices.length === 0) {
    return { league, ok: false, errorMessage: 'Primero debes abrir el sobre.' };
  }

  const currentLocker = club.consumables ?? [];
  let nextLocker: ConsumableItem[];

  if (choiceId === null) {
    nextLocker = currentLocker;
  } else {
    const chosen = choices.find((c) => c.id === choiceId);
    if (!chosen) {
      return { league, ok: false, errorMessage: 'La carta elegida no pertenece a este sobre.' };
    }
    if (currentLocker.length < CONSUMABLE_LOCKER_LIMIT) {
      nextLocker = [...currentLocker, chosen];
    } else {
      if (!replaceConsumableId) {
        return {
          league,
          ok: false,
          errorMessage: 'Taquilla llena (10/10): selecciona qué consumible quieres sustituir.',
        };
      }
      const idx = currentLocker.findIndex((c) => c.id === replaceConsumableId);
      if (idx < 0) {
        return {
          league,
          ok: false,
          errorMessage: 'El consumible seleccionado para sustituir ya no está en tu taquilla.',
        };
      }
      nextLocker = currentLocker.map((c, i) => (i === idx ? chosen : c));
    }
  }

  const nextLeague: LeagueState = {
    ...league,
    clubs: league.clubs.map((c) => {
      if (c.id !== club.id) return c;
      const remainingPacks = (c.pendingConsumablePacks ?? []).filter((pk) => pk.id !== packId);
      const cleanedMailbox = (c.mailbox ?? []).filter((m) => m.consumablePackId !== packId);
      const updatedClub: Club = {
        ...c,
        mailbox: cleanedMailbox,
      };
      if (nextLocker.length > 0) updatedClub.consumables = nextLocker;
      else delete updatedClub.consumables;
      if (remainingPacks.length > 0) updatedClub.pendingConsumablePacks = remainingPacks;
      else delete updatedClub.pendingConsumablePacks;
      return updatedClub;
    }),
  };

  return { league: nextLeague, ok: true };
}

/**
 * Discards a consumable item directly from the club's Locker (`Plantilla -> Consumibles`).
 */
export function discardClubConsumable(
  league: LeagueState,
  clubId: string,
  consumableId: string
): { league: LeagueState; ok: boolean } {
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return { league, ok: false };
  const current = club.consumables ?? [];
  if (!current.some((c) => c.id === consumableId)) {
    return { league, ok: false };
  }
  const remaining = current.filter((c) => c.id !== consumableId);
  return {
    ok: true,
    league: {
      ...league,
      clubs: league.clubs.map((c) => {
        if (c.id !== club.id) return c;
        const nextClub: Club = { ...c };
        if (remaining.length > 0) nextClub.consumables = remaining;
        else delete nextClub.consumables;
        return nextClub;
      }),
    },
  };
}

function areAllStatsMaxed(player: Pick<Player, 'stats'>): boolean {
  return (
    player.stats.atk >= 99 &&
    player.stats.def >= 99 &&
    player.stats.gk >= 99 &&
    player.stats.pas >= 99 &&
    player.stats.dri >= 99
  );
}

/**
 * Pure filter returning ONLY the eligible players in `clubPlayers` for a player-targeted consumable.
 * Ordered logically for the UI selector (e.g. lowest energy first for energy, longest injury first for medical,
 * suspended ahead of yellow-carded for Indulto Total, OVR descending otherwise).
 */
export function getEligiblePlayersForConsumable(
  club: Club,
  clubPlayers: Player[],
  item: ConsumableItem
): Player[] {
  const def = CONSUMABLE_DEF_MAP[item.defId];
  if (!def || def.targetScope !== 'player') return [];
  const activeEffects = club.activeConsumableEffects ?? [];

  let eligible: Player[] = [];

  switch (item.defId) {
    case 'perf_stat_bronze': {
      const stat = item.targetStat ?? 'atk';
      eligible = clubPlayers.filter((p) => {
        if (stat === 'gk' ? p.position !== 'POR' : p.position === 'POR') return false;
        return !hasActivePerformanceBoost(p.id, activeEffects);
      });
      return eligible.sort((a, b) => b.ovr - a.ovr);
    }
    case 'perf_ovr_silver':
    case 'spec_double_prog_gold': {
      eligible = clubPlayers.filter((p) => !hasActivePerformanceBoost(p.id, activeEffects));
      return eligible.sort((a, b) => b.ovr - a.ovr);
    }
    case 'perf_perm_stat_gold': {
      const stat = item.targetStat ?? 'atk';
      eligible = clubPlayers.filter((p) => {
        if (stat === 'gk' ? p.position !== 'POR' : p.position === 'POR') return false;
        return !areAllStatsMaxed(p);
      });
      return eligible.sort((a, b) => b.ovr - a.ovr);
    }
    case 'perf_perm_ovr_diamond': {
      eligible = clubPlayers.filter((p) => p.ovr < 99 && !areAllStatsMaxed(p));
      return eligible.sort((a, b) => b.ovr - a.ovr);
    }
    case 'ene1_bronze':
    case 'ene1_silver':
    case 'ene1_gold': {
      eligible = clubPlayers.filter((p) => p.stamina < ENERGY_BALANCE.maxStamina);
      return eligible.sort((a, b) => a.stamina - b.stamina || b.ovr - a.ovr);
    }
    case 'med_knock_bronze': {
      eligible = clubPlayers.filter((p) => getPlayerHealthStatus(p) === 'knock');
      return eligible.sort((a, b) => b.ovr - a.ovr);
    }
    case 'med_physio_silver':
    case 'med_specialist_gold':
    case 'med_miracle_diamond': {
      eligible = clubPlayers.filter((p) => getPlayerHealthStatus(p) === 'injured');
      return eligible.sort(
        (a, b) => getPlayerInjuryRounds(b) - getPlayerInjuryRounds(a) || b.ovr - a.ovr
      );
    }
    case 'disc_yellows_bronze': {
      eligible = clubPlayers.filter((p) => getPlayerYellowCards(p) > 0);
      return eligible.sort(
        (a, b) => getPlayerYellowCards(b) - getPlayerYellowCards(a) || b.ovr - a.ovr
      );
    }
    case 'disc_appeal_silver':
    case 'disc_partial_pardon_gold': {
      eligible = clubPlayers.filter((p) => getPlayerSuspensionRounds(p) > 0);
      return eligible.sort(
        (a, b) => getPlayerSuspensionRounds(b) - getPlayerSuspensionRounds(a) || b.ovr - a.ovr
      );
    }
    case 'disc_full_pardon_diamond': {
      eligible = clubPlayers.filter(
        (p) => getPlayerSuspensionRounds(p) > 0 || getPlayerYellowCards(p) > 0
      );
      return eligible.sort(
        (a, b) =>
          getPlayerSuspensionRounds(b) - getPlayerSuspensionRounds(a) ||
          getPlayerYellowCards(b) - getPlayerYellowCards(a) ||
          b.ovr - a.ovr
      );
    }
    case 'pos_role_1p_bronze':
    case 'pos_role_3p_silver': {
      eligible = clubPlayers.filter(
        (p) => p.position !== 'POR' && !hasActiveRoleFit(p.id, activeEffects)
      );
      return eligible.sort((a, b) => b.ovr - a.ovr);
    }
    case 'pos_perm_diamond': {
      eligible = clubPlayers.filter((p) => getPermanentConversionTargets(p.position).length > 0);
      return eligible.sort((a, b) => b.ovr - a.ovr);
    }
    default:
      return [];
  }
}

const RARITY_SORT_RANK: Record<ConsumableItem['rarity'], number> = {
  diamond: 4,
  gold: 3,
  silver: 2,
  bronze: 1,
};

/**
 * Pure filter returning ONLY the Locker consumables currently eligible for a specific `player`,
 * ordered by contextual urgency (medical for injured/knocked, discipline for suspended/carded,
 * energy for fatigued, then highest rarity first).
 */
export function getEligibleConsumablesForPlayer(
  club: Club,
  player: Player
): ConsumableItem[] {
  const locker = club.consumables ?? [];
  if (locker.length === 0) return [];
  const eligible = locker.filter(
    (item) => getEligiblePlayersForConsumable(club, [player], item).length > 0
  );
  if (eligible.length <= 1) return eligible;

  const isInjuredOrKnocked = getPlayerHealthStatus(player) !== 'healthy';
  const hasDisciplineIssue =
    getPlayerSuspensionRounds(player) > 0 || getPlayerYellowCards(player) > 0;
  const isLowEnergy = player.stamina < 75;

  const priorityOf = (item: ConsumableItem): number => {
    if (isInjuredOrKnocked && item.category === 'medical') return 40;
    if (hasDisciplineIssue && item.category === 'discipline') return 35;
    if (isLowEnergy && item.category === 'energy_single') return 30;
    if (item.category === 'performance') return 20;
    if (item.category === 'special') return 18;
    if (item.category === 'position') return 15;
    return 10;
  };

  return [...eligible].sort(
    (a, b) =>
      priorityOf(b) - priorityOf(a) ||
      RARITY_SORT_RANK[b.rarity] - RARITY_SORT_RANK[a.rarity]
  );
}

export interface ConsumableApplicationPreview {
  valid: boolean;
  errorMessage?: string;
  beforeAfterLines: string[];
  spilloverNotice?: string;
  affectedCount?: number;
}

/**
 * Pure Before -> After preview generator shared between `ApplyConsumableModal` and validation tests.
 */
export function previewConsumableApplication(
  club: Club,
  clubPlayers: Player[],
  item: ConsumableItem,
  target?: { playerId?: string; targetPosition?: Position }
): ConsumableApplicationPreview {
  const def = CONSUMABLE_DEF_MAP[item.defId];
  if (!def) {
    return { valid: false, errorMessage: 'Consumible no reconocido.', beforeAfterLines: [] };
  }

  const activeEffects = club.activeConsumableEffects ?? [];

  if (def.isTemporary && activeEffects.length >= MAX_TEMP_CONSUMABLES_PER_MATCH) {
    return {
      valid: false,
      errorMessage: `Ya tienes el máximo de ${MAX_TEMP_CONSUMABLES_PER_MATCH} potenciadores activos para el próximo partido.`,
      beforeAfterLines: [],
    };
  }

  // Team-scope consumables
  if (def.targetScope === 'team') {
    if (item.defId === 'spec_tactic_silver') {
      if (hasActiveMasterPlan(activeEffects)) {
        return {
          valid: false,
          errorMessage: 'Ya tienes un Plan Maestro activo para el próximo partido.',
          beforeAfterLines: [],
        };
      }
      if (club.tactics.mentality === 'balanced') {
        return {
          valid: false,
          errorMessage: MASTER_PLAN_BALANCED_ERROR,
          beforeAfterLines: [],
        };
      }
      const line =
        club.tactics.mentality === 'offensive'
          ? 'Mentalidad Ofensiva: +9% ATQ / -8% DEF → +9% ATQ / 0% DEF (1 partido)'
          : 'Mentalidad Defensiva: +9% DEF / -9% ATQ → +9% DEF / 0% ATQ (1 partido)';
      return { valid: true, beforeAfterLines: [line], affectedCount: clubPlayers.length };
    }

    const needingEnergy = clubPlayers.filter((p) => p.stamina < ENERGY_BALANCE.maxStamina);
    if (needingEnergy.length === 0) {
      return {
        valid: false,
        errorMessage: 'Toda tu plantilla ya está al 100% de energía.',
        beforeAfterLines: [],
      };
    }

    if (item.defId === 'enesq_full_diamond') {
      const minStamina = Math.round(Math.min(...needingEnergy.map((p) => p.stamina)));
      return {
        valid: true,
        affectedCount: needingEnergy.length,
        beforeAfterLines: [
          `${needingEnergy.length} jugadores restauran su energía al 100% (mínimo actual: ${minStamina}% → 100%)`,
          'Restauración instantánea al 100% (no otorga 0% desgaste en el próximo partido).',
        ],
      };
    }

    const gain = getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 1);
    const avgBefore = Math.round(
      clubPlayers.reduce((acc, p) => acc + p.stamina, 0) / Math.max(1, clubPlayers.length)
    );
    const avgAfter = Math.round(
      clubPlayers.reduce(
        (acc, p) => acc + Math.min(ENERGY_BALANCE.maxStamina, p.stamina + gain),
        0
      ) / Math.max(1, clubPlayers.length)
    );
    return {
      valid: true,
      affectedCount: needingEnergy.length,
      beforeAfterLines: [
        `+${gain}% energía a ${needingEnergy.length} jugadores (media plantilla: ${avgBefore}% → ${avgAfter}%)`,
      ],
    };
  }

  // Player-scope consumables
  const player = clubPlayers.find((p) => p.id === target?.playerId);
  if (!player) {
    return { valid: false, errorMessage: 'Selecciona un futbolista elegible.', beforeAfterLines: [] };
  }

  const eligibleIds = new Set(getEligiblePlayersForConsumable(club, clubPlayers, item).map((p) => p.id));
  if (!eligibleIds.has(player.id)) {
    return {
      valid: false,
      errorMessage: `${player.name} no es elegible para este consumible.`,
      beforeAfterLines: [],
    };
  }

  switch (item.defId) {
    case 'perf_stat_bronze': {
      const stat: StatKey = item.targetStat ?? 'atk';
      const curVal = player.stats[stat];
      const nextVal = Math.min(99, curVal + 3);
      const nextStats = { ...player.stats, [stat]: nextVal };
      const nextOvr = Math.max(player.ovr, calculatePlayerOvr(player.position, nextStats));
      const lines = [`${STAT_SHORT_LABELS[stat]}: ${curVal} → ${nextVal} (1 partido)`];
      if (nextOvr > player.ovr) {
        lines.push(`OVR efectivo base: ${player.ovr} → ${nextOvr}`);
      }
      return { valid: true, beforeAfterLines: lines };
    }
    case 'perf_ovr_silver': {
      const nextOvr = Math.min(99, player.ovr + 2);
      return {
        valid: true,
        beforeAfterLines: [
          `OVR base: ${player.ovr} → ${nextOvr} (+2 en todas las stats · 1 partido)`,
        ],
      };
    }
    case 'perf_perm_stat_gold': {
      const stat: StatKey = item.targetStat ?? 'atk';
      const { updatedStats, appliedChanges } = applyStatDeltaWithSpillover(
        player.stats,
        player.position,
        stat,
        1
      );
      if (appliedChanges.length === 0) {
        return {
          valid: false,
          errorMessage: `${player.name} ya tiene todas las estadísticas al máximo (99).`,
          beforeAfterLines: [],
        };
      }
      const applied = appliedChanges[0];
      const nextOvr = calculatePlayerOvr(player.position, updatedStats);
      const spilloverNotice =
        applied.statKey !== stat
          ? `Desbordamiento >99: ${STAT_SHORT_LABELS[stat]} ya está en 99, el +1 pasa a ${STAT_SHORT_LABELS[applied.statKey]}.`
          : undefined;
      const lines = [
        `${STAT_SHORT_LABELS[applied.statKey]}: ${player.stats[applied.statKey]} → ${updatedStats[applied.statKey]} (Permanente)`,
      ];
      if (nextOvr !== player.ovr) {
        lines.push(`OVR: ${player.ovr} → ${nextOvr}`);
      }
      return { valid: true, beforeAfterLines: lines, spilloverNotice };
    }
    case 'perf_perm_ovr_diamond': {
      const jump = applyBalancedOvrJump(player);
      if (jump.appliedChanges.length === 0 || jump.ovrAfter <= player.ovr) {
        return {
          valid: false,
          errorMessage: `${player.name} ya está en 99 OVR.`,
          beforeAfterLines: [],
        };
      }
      const statSummary = jump.appliedChanges
        .map((ch) => `${STAT_SHORT_LABELS[ch.statKey]} +${ch.delta}`)
        .join(', ');
      return {
        valid: true,
        beforeAfterLines: [
          `OVR: ${player.ovr} → ${jump.ovrAfter} (Permanente)`,
          `Reparto de stats clave: ${statSummary}`,
        ],
      };
    }
    case 'ene1_bronze':
    case 'ene1_silver':
    case 'ene1_gold': {
      const gain = getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 1);
      const nextStamina = Math.min(
        ENERGY_BALANCE.maxStamina,
        Math.round((player.stamina + gain) * 2) / 2
      );
      return {
        valid: true,
        beforeAfterLines: [
          `Energía: ${Math.round(player.stamina)}% → ${Math.round(nextStamina)}% (+${gain}% máx.)`,
        ],
      };
    }
    case 'med_knock_bronze': {
      return {
        valid: true,
        beforeAfterLines: ['Estado físico: Tocado (-12% OVR) → Sano'],
      };
    }
    case 'med_physio_silver':
    case 'med_specialist_gold':
    case 'med_miracle_diamond': {
      const curRounds = getPlayerInjuryRounds(player);
      const nextRounds =
        item.defId === 'med_miracle_diamond' ? 0 : Math.max(0, curRounds - (def.amount ?? 1));
      return {
        valid: true,
        beforeAfterLines: [
          `Lesión: ${curRounds} jor. → ${
            nextRounds === 0 ? 'Sano (disponible)' : `${nextRounds} jor.`
          }`,
        ],
      };
    }
    case 'disc_yellows_bronze': {
      const curYellows = getPlayerYellowCards(player);
      const nextYellows = Math.max(0, curYellows - 2);
      return {
        valid: true,
        beforeAfterLines: [`Amarillas: ${curYellows} → ${nextYellows}`],
      };
    }
    case 'disc_appeal_silver':
    case 'disc_partial_pardon_gold': {
      const curSusp = getPlayerSuspensionRounds(player);
      const nextSusp = Math.max(0, curSusp - (def.amount ?? 1));
      return {
        valid: true,
        beforeAfterLines: [
          `Sanción: ${curSusp} jor. → ${nextSusp === 0 ? 'Disponible' : `${nextSusp} jor.`}`,
        ],
      };
    }
    case 'disc_full_pardon_diamond': {
      const curSusp = getPlayerSuspensionRounds(player);
      const curYellows = getPlayerYellowCards(player);
      const lines: string[] = [];
      if (curSusp > 0) lines.push(`Sanción: ${curSusp} jor. → Disponible (0 jor.)`);
      if (curYellows > 0) lines.push(`Amarillas: ${curYellows} → 0`);
      return { valid: true, beforeAfterLines: lines };
    }
    case 'pos_role_1p_bronze':
    case 'pos_role_3p_silver': {
      const dur = def.durationMatches ?? 1;
      return {
        valid: true,
        beforeAfterLines: [
          `Anula la penalización -5% (misma línea ${getPositionLine(player.position)}) durante ${dur} ${
            dur === 1 ? 'partido' : 'partidos'
          }`,
        ],
      };
    }
    case 'pos_perm_diamond': {
      const targets = getPermanentConversionTargets(player.position);
      const resolvedTarget =
        target?.targetPosition ?? (targets.length === 1 ? targets[0] : undefined);
      if (!resolvedTarget || !targets.includes(resolvedTarget)) {
        return {
          valid: false,
          errorMessage: `Elige una posición destino válida (${targets.join(' / ')}).`,
          beforeAfterLines: [],
        };
      }
      const nextOvr = calculatePlayerOvr(resolvedTarget, player.stats);
      const lines = [`Posición natural: ${player.position} → ${resolvedTarget} (Permanente)`];
      if (nextOvr !== player.ovr) {
        lines.push(`OVR recalculado por rol: ${player.ovr} → ${nextOvr}`);
      }
      return { valid: true, beforeAfterLines: lines };
    }
    case 'spec_double_prog_gold': {
      return {
        valid: true,
        beforeAfterLines: [
          'Próxima jornada: si sube stat (partido o entreno), ignora penalización 30+ y suma +1 adicional garantizado.',
        ],
      };
    }
    default:
      return { valid: false, errorMessage: 'Consumible no soportado.', beforeAfterLines: [] };
  }
}

/**
 * Applies a consumable from `club.consumables` in 1 atomic state transition,
 * enforcing every eligibility, cap (3 temporary per match, 1 performance/progression per player),
 * and edge-case rule.
 */
export function applyClubConsumable(
  league: LeagueState,
  clubId: string,
  consumableId: string,
  target?: { playerId?: string; targetPosition?: Position }
): { league: LeagueState; ok: boolean; errorMessage?: string; summary?: string } {
  const club = league.clubs.find((c) => c.id === clubId && !c.isBot);
  if (!club) return { league, ok: false, errorMessage: 'Club no válido.' };

  const locker = club.consumables ?? [];
  const item = locker.find((c) => c.id === consumableId);
  if (!item) {
    return { league, ok: false, errorMessage: 'Este consumible ya no está en tu taquilla.' };
  }

  const def = CONSUMABLE_DEF_MAP[item.defId];
  const clubPlayers = league.players.filter((p) => p.ownerClubId === club.id);
  const preview = previewConsumableApplication(club, clubPlayers, item, target);
  if (!preview.valid) {
    return { league, ok: false, errorMessage: preview.errorMessage ?? 'No se puede aplicar.' };
  }

  const remainingLocker = locker.filter((c) => c.id !== consumableId);
  const existingEffects = club.activeConsumableEffects ?? [];
  let nextEffects: ActiveConsumableEffect[] = [...existingEffects];
  let nextPlayers: Player[] = league.players;
  let summary = `${def.name} aplicado.`;

  const effectId = `eff_${item.id}_${Date.now().toString(36)}`;

  if (def.targetScope === 'team') {
    if (item.defId === 'spec_tactic_silver') {
      nextEffects = [
        ...existingEffects,
        {
          id: effectId,
          defId: item.defId,
          kind: 'master_plan',
          remainingMatches: 1,
        },
      ];
      summary = 'Plan Maestro activado para el próximo partido.';
    } else if (item.defId === 'enesq_full_diamond') {
      nextPlayers = league.players.map((p) =>
        p.ownerClubId === club.id ? { ...p, stamina: ENERGY_BALANCE.maxStamina } : p
      );
      summary = 'Puesta a Punto Total aplicada: toda la plantilla al 100% de energía.';
    } else {
      const gain = getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 1);
      nextPlayers = league.players.map((p) =>
        p.ownerClubId === club.id
          ? {
              ...p,
              stamina: Math.min(
                ENERGY_BALANCE.maxStamina,
                Math.round((p.stamina + gain) * 2) / 2
              ),
            }
          : p
      );
      summary = `${def.name} aplicado (+${gain}% energía a toda la plantilla).`;
    }
  } else {
    const player = clubPlayers.find((p) => p.id === target?.playerId)!;
    switch (item.defId) {
      case 'perf_stat_bronze': {
        const stat: StatKey = item.targetStat ?? 'atk';
        nextEffects = [
          ...existingEffects,
          {
            id: effectId,
            defId: item.defId,
            kind: 'stat_boost',
            playerId: player.id,
            targetStat: stat,
            amount: 3,
            remainingMatches: 1,
          },
        ];
        summary = `Chispa de Stat (+3 ${STAT_SHORT_LABELS[stat]}) activada en ${player.name}.`;
        break;
      }
      case 'perf_ovr_silver': {
        nextEffects = [
          ...existingEffects,
          {
            id: effectId,
            defId: item.defId,
            kind: 'ovr_boost',
            playerId: player.id,
            amount: 2,
            remainingMatches: 1,
          },
        ];
        summary = `Estado de Gracia (+2 OVR) activado en ${player.name}.`;
        break;
      }
      case 'pos_role_1p_bronze':
      case 'pos_role_3p_silver': {
        const dur = def.durationMatches ?? 1;
        nextEffects = [
          ...existingEffects,
          {
            id: effectId,
            defId: item.defId,
            kind: 'role_fit',
            playerId: player.id,
            remainingMatches: dur,
          },
        ];
        summary = `Ajuste de Rol (${dur}p) activado en ${player.name}.`;
        break;
      }
      case 'spec_double_prog_gold': {
        nextEffects = [
          ...existingEffects,
          {
            id: effectId,
            defId: item.defId,
            kind: 'double_progression',
            playerId: player.id,
            remainingMatches: 1,
          },
        ];
        summary = `Doble Progresión activada en ${player.name} para la próxima jornada.`;
        break;
      }
      case 'perf_perm_stat_gold': {
        const stat: StatKey = item.targetStat ?? 'atk';
        const { updatedStats, appliedChanges } = applyStatDeltaWithSpillover(
          player.stats,
          player.position,
          stat,
          1
        );
        const appliedKey = appliedChanges[0]?.statKey ?? stat;
        const ovr = calculatePlayerOvr(player.position, updatedStats);
        const upgradedRaw: Player = {
          ...player,
          stats: updatedStats,
          ovr,
          tier: calculatePlayerTier(ovr),
          marketValue: calculateMarketValue(ovr),
          seasonSalary: calculatePlayerEffectiveSeasonSalary(ovr, player),
        };
        const upgraded = recordPlayerProgression(player, upgradedRaw, {
          season: league.currentSeason,
          round: league.currentRound || 1,
          source: 'consumable',
          statKey: appliedKey,
        });
        nextPlayers = league.players.map((p) => (p.id === player.id ? upgraded : p));
        summary = `Sesión Magistral aplicada: ${player.name} +1 ${STAT_SHORT_LABELS[appliedKey]} permanente.`;
        break;
      }
      case 'perf_perm_ovr_diamond': {
        const jump = applyBalancedOvrJump(player);
        const upgradedRaw: Player = {
          ...player,
          stats: jump.updatedStats,
          ovr: jump.ovrAfter,
          tier: calculatePlayerTier(jump.ovrAfter),
          marketValue: calculateMarketValue(jump.ovrAfter),
          seasonSalary: calculatePlayerEffectiveSeasonSalary(jump.ovrAfter, player),
        };
        const upgraded = recordPlayerProgression(player, upgradedRaw, {
          season: league.currentSeason,
          round: league.currentRound || 1,
          source: 'consumable',
        });
        nextPlayers = league.players.map((p) => (p.id === player.id ? upgraded : p));
        summary = `Salto de Calidad aplicado: ${player.name} sube permanentemente a ${jump.ovrAfter} OVR.`;
        break;
      }
      case 'ene1_bronze':
      case 'ene1_silver':
      case 'ene1_gold': {
        const gain = getConsumableEnergyGainPct(def.energyDrainMultiplier ?? 1);
        const nextStamina = Math.min(
          ENERGY_BALANCE.maxStamina,
          Math.round((player.stamina + gain) * 2) / 2
        );
        nextPlayers = league.players.map((p) =>
          p.id === player.id ? { ...p, stamina: nextStamina } : p
        );
        summary = `${def.name} aplicada en ${player.name} (${Math.round(nextStamina)}% energía).`;
        break;
      }
      case 'med_knock_bronze': {
        nextPlayers = league.players.map((p) => {
          if (p.id !== player.id) return p;
          const nextP: Player = { ...p, healthStatus: 'healthy', injuryRoundsRemaining: 0 };
          delete nextP.injuryType;
          return nextP;
        });
        summary = `Vendaje Rápido aplicado: ${player.name} ya está sano.`;
        break;
      }
      case 'med_physio_silver':
      case 'med_specialist_gold':
      case 'med_miracle_diamond': {
        const curRounds = getPlayerInjuryRounds(player);
        const nextRounds =
          item.defId === 'med_miracle_diamond' ? 0 : Math.max(0, curRounds - (def.amount ?? 1));
        nextPlayers = league.players.map((p) => {
          if (p.id !== player.id) return p;
          if (nextRounds <= 0) {
            const nextP: Player = { ...p, healthStatus: 'healthy', injuryRoundsRemaining: 0 };
            delete nextP.injuryType;
            return nextP;
          }
          return { ...p, healthStatus: 'injured', injuryRoundsRemaining: nextRounds };
        });
        summary =
          nextRounds <= 0
            ? `${def.name} aplicada: ${player.name} ha recibido el alta médica.`
            : `${def.name} aplicada: ${player.name} queda en ${nextRounds} jor. de lesión.`;
        break;
      }
      case 'disc_yellows_bronze': {
        const nextYellows = Math.max(0, getPlayerYellowCards(player) - 2);
        nextPlayers = league.players.map((p) =>
          p.id === player.id ? { ...p, yellowCardsSeason: nextYellows } : p
        );
        summary = `Recurso Menor aplicado: ${player.name} queda con ${nextYellows} amarillas.`;
        break;
      }
      case 'disc_appeal_silver':
      case 'disc_partial_pardon_gold': {
        const curSusp = getPlayerSuspensionRounds(player);
        const nextSusp = Math.max(0, curSusp - (def.amount ?? 1));
        nextPlayers = league.players.map((p) => {
          if (p.id !== player.id) return p;
          const nextP: Player = { ...p, suspensionRoundsRemaining: nextSusp };
          if (nextSusp <= 0) delete nextP.suspensionReason;
          return nextP;
        });
        summary =
          nextSusp <= 0
            ? `${def.name} aplicada: ${player.name} queda disponible.`
            : `${def.name} aplicada: ${player.name} queda con ${nextSusp} jor. de sanción.`;
        break;
      }
      case 'disc_full_pardon_diamond': {
        nextPlayers = league.players.map((p) => {
          if (p.id !== player.id) return p;
          const nextP: Player = {
            ...p,
            suspensionRoundsRemaining: 0,
            yellowCardsSeason: 0,
          };
          delete nextP.suspensionReason;
          return nextP;
        });
        summary = `Indulto Total aplicado: ${player.name} sin sanción y con 0 amarillas.`;
        break;
      }
      case 'pos_perm_diamond': {
        const targets = getPermanentConversionTargets(player.position);
        const resolvedPos = target?.targetPosition ?? targets[0];
        const nextOvr = calculatePlayerOvr(resolvedPos, player.stats);
        nextPlayers = league.players.map((p) =>
          p.id === player.id
            ? {
                ...p,
                position: resolvedPos,
                ovr: nextOvr,
                tier: calculatePlayerTier(nextOvr),
                marketValue: calculateMarketValue(nextOvr),
                seasonSalary: calculatePlayerEffectiveSeasonSalary(nextOvr, p),
              }
            : p
        );
        summary = `Reconversión Permanente: ${player.name} ahora es ${resolvedPos} (${nextOvr} OVR).`;
        break;
      }
    }
  }

  const nextClubs = league.clubs.map((c) => {
    if (c.id !== club.id) return c;
    const nextClub: Club = { ...c };
    if (remainingLocker.length > 0) nextClub.consumables = remainingLocker;
    else delete nextClub.consumables;
    if (nextEffects.length > 0) nextClub.activeConsumableEffects = nextEffects;
    else delete nextClub.activeConsumableEffects;
    return nextClub;
  });

  return {
    ok: true,
    summary,
    league: {
      ...league,
      clubs: nextClubs,
      players: nextPlayers,
    },
  };
}

// ============================================================================
// END-OF-SEASON DRAFT & POST-DRAFT MARKET BOUND WRAPPERS
// ============================================================================

const DRAFT_FINALIZE_HOOKS = {
  ensureYouthRefill: ensureMinimumSquadsWithYouth,
};

const POST_DRAFT_MARKET_HOOKS = {
  ensureYouthRefill: ensureMinimumSquadsWithYouth,
  resolveMarketRotation: (
    league: LeagueState,
    options?: { skipFreshMarket?: boolean; rotationLabel?: string }
  ) => resolveDailyMarketAndRotate(league, options),
  getRequiredReadyClubs: getArcadeRequiredReadyClubs,
};

export function openSeasonDraft(
  league: LeagueState,
  finalStandings: Club[],
  nextSeason: number,
  options?: { nowMs?: number }
): LeagueState {
  return openSeasonDraftRaw({
    league,
    finalStandings,
    nextSeason,
    hooks: DRAFT_FINALIZE_HOOKS,
    nowMs: options?.nowMs,
  });
}

export function submitDraftTurn(
  league: LeagueState,
  clubId: string,
  prospectIds: string[],
  options?: { passAndTakeCash?: boolean; nowMs?: number }
): LeagueState {
  return submitDraftTurnRaw(league, clubId, prospectIds, DRAFT_FINALIZE_HOOKS, options);
}

export function advanceExpiredDraftTurn(
  league: LeagueState,
  nowMs = getTrustedNow(),
  expectedActiveClubId?: string
): LeagueState {
  return advanceExpiredDraftTurnRaw(league, DRAFT_FINALIZE_HOOKS, nowMs, expectedActiveClubId);
}

export function forceAdminDraftAutoPick(
  league: LeagueState,
  actorUserId: string,
  nowMs = getTrustedNow()
): LeagueState {
  return forceAdminDraftAutoPickRaw(league, actorUserId, DRAFT_FINALIZE_HOOKS, nowMs);
}

export function togglePostDraftMarketReady(league: LeagueState, clubId: string): LeagueState {
  return togglePostDraftMarketReadyRaw(league, clubId, POST_DRAFT_MARKET_HOOKS);
}

export function closePostDraftMarketRotation(
  league: LeagueState,
  forcedByAdmin = false
): LeagueState {
  return closePostDraftMarketRotationRaw(league, POST_DRAFT_MARKET_HOOKS, forcedByAdmin);
}

export function startDemoDraftNow(league: LeagueState): LeagueState {
  return startDemoDraftNowRaw(league, DRAFT_FINALIZE_HOOKS);
}

/**
 * Demo-mode fast-forward helper: simulates all remaining rounds of the active season
 * cleanly through the real match, standings, podium-pack, retirement & aging pipeline
 * so the league reaches end-of-season closure and opens the Draft Room immediately.
 */
export function simulateRemainingDemoSeason(league: LeagueState): LeagueState {
  const divisionsMode = isDivisionsLeague(league);
  let working: LeagueState = {
    ...league,
    draftEnabled: divisionsMode ? false : true,
    draftFormat: league.draftFormat ?? DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.draftFormat,
    draftTurnDurationHours:
      league.draftTurnDurationHours ?? DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.draftTurnDurationHours,
    postDraftMarketRotations:
      league.draftEnabled
        ? (league.postDraftMarketRotations ?? DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.postDraftMarketRotations)
        : DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.postDraftMarketRotations,
  };

  if (working.status === 'lobby') {
    working = startLeagueSeason(working);
  }
  if (working.status !== 'active') {
    return working;
  }

  const maxRounds = Math.max(40, (working.totalRounds || 18) + 2);
  let guard = 0;
  let now = getTrustedNow();
  while (working.status === 'active' && guard < maxRounds) {
    guard += 1;
    now += 1000;
    if (!isArcadeLeague(working)) {
      working = startCurrentRoundMatches(working, now);
    }
    working = completeCurrentRound(working);
  }

  return working;
}
