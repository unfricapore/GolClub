import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ClubCrest } from '../components/ClubCrest';
import { ClubMailboxModal } from '../components/ClubMailboxModal';
import { RetirementStayModal } from '../components/RetirementStayModal';
import { FranchiseStayModal } from '../components/FranchiseStayModal';
import {
  getOrderedBenchSubstitutesForSlot,
  StarterSubstituteModal,
} from '../components/StarterSubstituteModal';
import { filterAndSortBenchPlayers, SquadTab } from '../views/SquadTab';
import { EnergyBar } from '../components/EnergyBar';
import { EffectiveOvrBreakdownCard } from '../components/EffectiveOvrBadge';
import { SquadDetailedView } from '../components/SquadDetailedView';
import { ClosedPackVisual, RevealedPlayerCard } from '../components/packs/PackVisual';
import { PackOpeningModal } from '../components/packs/PackOpeningModal';
import {
  ClosedConsumablePackVisual,
  ConsumableCard,
  ConsumableEffectMicroBadge,
} from '../components/consumables/ConsumableVisual';
import { ConsumablePackModal } from '../components/consumables/ConsumablePackModal';
import { ApplyConsumableModal } from '../components/consumables/ApplyConsumableModal';
import { PlayerConsumableModal } from '../components/consumables/PlayerConsumableModal';
import {
  CONSUMABLE_CATALOG,
  CONSUMABLE_LOCKER_LIMIT,
  CONSUMABLE_PACK_CHOICES,
  CONSUMABLE_RARITY_ODDS,
  CONSUMABLES_BY_RARITY,
  getConsumableDisplayLabels,
  getConsumableEnergyGainPct,
  MASTER_PLAN_BALANCED_ERROR,
  MAX_TEMP_CONSUMABLES_PER_MATCH,
  PERMANENT_POSITION_CONVERSION_MAP,
  rollConsumablePackChoices,
} from '../config/consumableBalance';
import { PACK_SFX_SAMPLE_URLS } from '../utils/packAudio';
import { buildPlayerAvatarRenderData } from '../components/PlayerAvatar';
import {
  PACK_DEFINITIONS,
  SEASON_PODIUM_PACK_REWARDS,
  TIER_REVEAL_VISUALS,
} from '../config/packBalance';
import {
  ClosedEnvelopeSprite,
  ClubNoticeScrollSprite,
  EmptyMailboxSprite,
  PostageStampSprite,
  RetirementBootSprite,
  UnreadEnvelopeSprite,
  YouthClipboardSprite,
  YouthDirectorAvatar,
} from '../components/mailbox/MailboxSprites';
import { MatchSummaryView } from '../views/MatchSummaryView';
import {
  computeBroadcastClockTick,
  computeMatchCanvasKey,
  isMatchCanvasReadyForKey,
  MatchSimulatorModal,
} from '../views/MatchSimulatorModal';
import { startPitchAssetLoad } from '../views/MatchPitchCanvas';
import { DashboardTab } from '../views/DashboardTab';
import { LeagueTab } from '../views/LeagueTab';
import { LeagueModal } from '../views/LeagueModal';
import { buildSeasonArchive } from './seasonArchive';
import {
  clearAllDemoSeasonArchives,
  clearLeagueSeasonArchiveCache,
  getCachedSeasonArchive,
  getSeasonArchive,
  saveDemoSeasonArchive,
} from '../services/seasonArchiveStore';
import { ClubTab } from '../views/ClubTab';
import { StadiumTab } from '../views/StadiumTab';
import { DraftRoomView } from '../components/draft/DraftRoomView';
import { PostDraftMarketBanner } from '../components/draft/PostDraftMarketBanner';
import { RookieStayModal } from '../components/draft/RookieStayModal';
import {
  CASH_PER_UNUSED_STAR,
  DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS,
  DRAFT_PROSPECT_MAX_AGE,
  DRAFT_PROSPECT_MAX_OVR,
  DRAFT_PROSPECT_MIN_AGE,
  DRAFT_PROSPECT_MIN_OVR,
  DRAFT_SPRITES,
  getDraftBudgetForPosition,
  getGenerationalFiveStarCount,
  LEGACY_MIGRATED_DRAFT_SETTINGS,
  MAX_PICKS_PER_CLUB,
} from '../config/draftBalance';
import {
  BANK_CATALOG,
  BANK_CONSTRAINTS,
  DYNAMIC_SPONSOR_CATALOG,
  STADIUM_LEVEL_2_UPGRADE_COST,
} from '../config/economyBalance';
import {
  getClubStaffLevel,
  STAFF_CATALOG,
  STAFF_EFFECT_TABLES,
} from '../config/staffBalance';
import {
  DILEMMAS_CATALOG,
  getDilemmaTriggerProbability,
} from '../config/dilemmasCatalog';
import {
  applyAgeWeightedStatGain,
  computeMatchStaminaDelta,
  ENERGY_BALANCE,
  getAgeStatGainWeights,
  getEnergyBandInfo,
  getEnergyFatiguePenaltyPct,
  getRetirementNoticeProbability,
  getSeasonNaturalDecline,
  YOUTH_ACADEMY_CONFIG,
} from '../config/careerBalance';
import {
  agePlayerForNewSeason,
  ALL_POSITIONS,
  applyAgeRecoveryMultiplier,
  applyMatchPerformanceDeltaToPlayer,
  applyTrainingDeltaToPlayer,
  buildBalancedRandomCrest,
  calculateClubMerchandising,
  calculateDailyTrainingRanking,
  calculateDynamicSponsorDuration,
  calculateDynamicTicketing,
  calculateEarlyRepaymentAmount,
  calculateFanHappinessDelta,
  calculateMarketValue,
  calculateMatchAppeal,
  calculatePlayerOvr,
  calculatePlayerTier,
  calculateProratedSalaryExpense,
  calculateProratedSponsorIncome,
  calculateRookieSeasonSalary,
  calculateSeasonSalary,
  calculateSponsorTerminationPenalty,
  calculateStadiumUpgradeCost,
  calculateTopScorers,
  clearPlayerMedicalAndDisciplineForNewSeason,
  compactLeagueForStorage,
  CREST_EMBLEMS,
  CREST_PATTERNS,
  CREST_SHAPES,
  DEFAULT_CLUB_CREST_CONFIG,
  DEFAULT_INITIAL_BUDGET,
  evaluateLoanOffer,
  filterMarketPlayers,
  formatExactMoney,
  formatMoneyInputValue,
  generateCpuOffer,
  generatePlayerAge,
  getAuctionCompetitionThermometer,
  getBankInterestRateForRound,
  getClubAvailableBidBudget,
  getClubCommittedDirectOffers,
  getClubCommittedFunds,
  getClubMinBidAmount,
  getDynamicSponsorMissionDisplay,
  getEffectiveOvr,
  getEffectiveOvrBreakdown,
  getEffectiveTeamOvr,
  getFeaturedMatchTvBonus,
  getMatchPerformanceStatChange,
  getOutOfPositionTooltip,
  getPlayerAgeStage,
  getPlayerSeasonProgressionSummary,
  getPositionCompatibility,
  getPositionLine,
  getSquadSeasonStats,
  getTrainingRoundKey,
  isValidCrestPattern,
  isValidCrestShape,
  isValidPosition,
  MAX_PLAYER_AGE,
  MAX_PLAYER_PROGRESSION_EVENTS,
  migrateLeagueState,
  MIN_PLAYER_AGE,
  normalizeCrestPattern,
  normalizeCrestShape,
  parseFormattedMoneyInput,
  POSITION_TACTICAL_ORDER,
  recordPlayerProgression,
  REFERENCE_CREST_PRESETS,
  resolveLeagueEconomyModules,
  sanitizeClubCrestConfig,
  selectFeaturedMatchId,
  isPlayerProtectedRookie,
  shouldShowClubTab,
  sortStandings,
  sortStandingsByDivision,
} from './calculations';
import { NATIONAL_BOT_CLUBS } from '../config/botClubs';
import {
  BOT_SCALING_CONFIG,
  DIVISIONS_CONFIG,
  LEAGUE_TROPHY_SPRITE_PATH,
} from '../config/botScalingBalance';
import {
  getClubDivision,
  getCurrentSeasonSlot,
  getDivisionPromoRelegCount,
  getDivisionSize,
  getMatchDivision,
  isDivisionsLeague,
  resolveSeasonSlots,
} from './calendarSlots';
import {
  computeClubStartingXiAvgOvr,
  computeFilteredAvgHumanXiOvr,
  runOffseasonBotSummerMarket,
} from './botScaling';
import {
  ALL_COUNTRY_CODES,
  COUNTRY_CATALOG,
  inferCountryFromPlayerName,
  isValidCountryCode,
} from './nationalities';
import {
  BOT_CLUB_CATALOG_SIZE,
  buildAutoLineup,
  createDemoLeagueState,
  createSeededRng,
  generateDailyMarketPlayers,
  generateInitialSquad,
  generatePackRewardPlayer,
  generatePlayerForTargetOvr,
  generateRoundRobinSchedule,
} from './generators';
import {
  advanceArcadePhase,
  advanceExpiredDraftTurn,
  applyBotLowerTableBoost,
  applyClubConsumable,
  applyOffseasonLoanRetention,
  approvePendingMember,
  autoResolveUnansweredDilemmas,
  cancelDirectTransferOffer,
  catchUpClassicLeagueRounds,
  chooseYouthTrialPlayer,
  claimConsumablePackChoice,
  closePostDraftMarketRotation,
  completeCurrentRound,
  computeNextClassicSettleAtMs,
  countHumanManagers,
  createNewLeagueLobby,
  deliverDilemmaToClub,
  discardClubConsumable,
  forceAdminDraftAutoPick,
  generateDraftPool,
  getArcadeRequiredReadyClubs,
  getArcadeRoundPhase,
  getClassicRoundWindow,
  getEligibleConsumablesForPlayer,
  getEligiblePlayersForConsumable,
  isClassicLiveLocked,
  leaveLeague,
  openPendingClubPack,
  openSeasonDraft,
  placeBlindMarketBid,
  prepareClassicLiveMatchForView,
  processRoundDynamicSponsors,
  processSeasonRolloverCareerCycle,
  recordMinigameAttempt,
  repayBankLoanEarly,
  requestJoinLeague,
  resolveClubDilemma,
  resolveDailyMarketAndRotate,
  resolveDailyTrainingCutoff,
  resolveManualMarketAndRotate,
  resolveRoundTraining,
  respondCpuOffer,
  respondDirectTransferOffer,
  revealPendingConsumablePack,
  runDraftLottery,
  saveDraftPriorityQueue,
  sendDirectTransferOffer,
  setLeagueDraftSettings,
  setLeagueEconomyModules,
  setLeagueFranchisePlayerEnabled,
  setLeagueGameMode,
  setLeagueMatchVisualMode,
  setLeagueStructureSettings,
  settleDilemmaBetsAndTickEffects,
  signDynamicSponsor,
  signPrivateScoutPlayer,
  simulateRemainingDemoSeason,
  startCurrentRoundMatches,
  startDemoDraftNow,
  startLeagueSeason,
  submitDraftTurn,
  takeBankLoan,
  terminateDynamicSponsor,
  toggleArcadeReady,
  togglePlayerForSale,
  togglePostDraftMarketReady,
  transferLeagueAdmin,
  triggerDemoDilemma,
  triggerDemoScoutPrivateOffer,
  triggerDemoYouthTrial,
  updateClubIdentity,
  upgradeClubStadium,
  upgradeClubStaff,
} from './leagueActions';
import {
  applyMatchSettlement,
  ARCADE_2D_MATCH_DURATION_SEC,
  ARCADE_25D_MATCH_DURATION_SEC,
  ARCADE_MATCH_DURATION_MS,
  buildReplayTimelineForMatch,
  CLASSIC_MATCH_DURATION_SEC,
  computeTeamRatings,
  getMatchDurationMinutesLabel,
  getMatchDurationSec,
  getMatchVisualMode,
  getMentalityMods,
  getSynchronizedMatchMinute,
  pickBestInjurySubstitute,
  REAL_MATCH_DURATION_MS,
  resolveEffectiveMatchLineup,
  resolveMatchParticipantsForClub,
  rollMedicalIncident,
  rollStraightRedSuspensionRounds,
  simulateDeterministicMatch,
  TOTAL_MATCH_MINUTES,
} from './matchSimulator';
import {
  getSpoilerProtectedRounds,
  getUnseenFinishedClubMatches,
  isFeedEventSpoiler,
  isMailboxMessageSpoilerProtected,
} from '../utils/spoilerShield';
import {
  getTrustedNow,
  setTrustedClockOffsetForTest,
} from '../utils/trustedClock';
import {
  buildEnrichedVisualTimeline,
  getActivePlayersAtMinute,
} from './matchVisualTimeline';
import {
  createInitialMatchSimState,
  FIXED_SIM_DT,
  formatPitchSurname,
  getAttackDir,
  getVisualEventId,
  GOAL_MOUTH_BOTTOM_Y,
  GOAL_MOUTH_TOP_Y,
  GOAL_SAFE_MAX_Y,
  GOAL_SAFE_MIN_Y,
  MAX_BALL_SPEED_U_PER_SEC,
  MAX_SPEED_SPRINT,
  SET_PIECE_CUT_DURATION_SEC,
  stepMatchSimulation,
  stepMatchSimulationFixed,
  triggerPostOverlayKickoff,
  WATCHDOG_BUILDUP_ARCADE_SEC,
  WATCHDOG_BUILDUP_CLASSIC_SEC,
  WATCHDOG_CLIMAX_SEC,
  WATCHDOG_OVERTIME_GOAL_GRACE_SEC,
  WATCHDOG_RESOLUTION_SEC,
  WATCHDOG_SET_PIECE_CUT_SEC,
  WATCHDOG_SET_PIECE_EXECUTE_SEC,
} from './matchPlayDirector';
import {
  computeClampedCameraTransform,
  DEPTH_SCALE_BOTTOM,
  DEPTH_SCALE_TOP,
  PITCH_TRAPEZOID,
  projectToPitch,
  STADIUM_BASE_H,
  STADIUM_BASE_W,
} from '../utils/matchProjection';
import {
  getPlayerSpriteAppearance,
  getPlayerVisualVariant,
  indexSpritePixelData,
  recolorIndexedSpritePixels,
  resolveMatchKitPalette,
  rgbColorDistance,
  SPRITE_BAKE_REF_HEIGHT,
  type RawMatchAssets,
} from '../utils/matchSpritePalette';
import { getPlayerAppearance } from '../utils/playerAppearance';
import { MATCH_SFX_SAMPLE_URLS } from '../utils/matchAudio';
import {
  extractStateVersion,
  isNonRetryableFirestoreError,
  packStateSnapshot,
  resolveOptimisticVersionUpdate,
  unpackStateSnapshot,
  WriteCircuitBreakerError,
  WriteRateCircuitBreaker,
} from './syncCodec';
import type {
  ActiveConsumableEffect,
  ConsumableItem,
  LeagueState,
  MatchRecord,
  Player,
  Position,
} from '../types/game';

test('Player tier classification strictly matches PRD thresholds', () => {
  assert.equal(calculatePlayerTier(0), 'bronze');
  assert.equal(calculatePlayerTier(59), 'bronze');
  assert.equal(calculatePlayerTier(60), 'silver');
  assert.equal(calculatePlayerTier(75), 'silver');
  assert.equal(calculatePlayerTier(76), 'gold');
  assert.equal(calculatePlayerTier(90), 'gold');
  assert.equal(calculatePlayerTier(91), 'diamond');
  assert.equal(calculatePlayerTier(99), 'diamond');
});

test('Currency formatting and parsing handle es-ES thousands dots cleanly', () => {
  assert.equal(formatMoneyInputValue(3_050_000), '3.050.000');
  assert.equal(formatMoneyInputValue('1160000'), '1.160.000');
  assert.equal(formatMoneyInputValue('650.000'), '650.000');
  assert.equal(parseFormattedMoneyInput('3.050.000'), 3_050_000);
  assert.equal(parseFormattedMoneyInput('€1.450.000'), 1_450_000);
  assert.equal(formatExactMoney(1_450_000), '€1.450.000');
  assert.equal(formatExactMoney(-50_000), '-€50.000');
});

test('Exponential market value & salary curve matches tier bands and €2.5M initial budget prevents Day-1 Gold/Diamond signings', () => {
  assert.equal(DEFAULT_INITIAL_BUDGET, 2_500_000);

  // Bronce (40-59): €150.000 - €550.000
  assert.equal(calculateMarketValue(40), 150_000);
  assert.equal(calculateMarketValue(59), 550_000);
  for (let o = 40; o <= 59; o++) {
    const v = calculateMarketValue(o);
    assert.ok(v >= 150_000 && v <= 550_000, `Bronce OVR ${o} value ${v} out of range`);
  }

  // Plata (60-75): €650.000 - €2.400.000
  assert.equal(calculateMarketValue(60), 650_000);
  assert.equal(calculateMarketValue(75), 2_400_000);
  for (let o = 60; o <= 75; o++) {
    const v = calculateMarketValue(o);
    assert.ok(v >= 650_000 && v <= 2_400_000, `Plata OVR ${o} value ${v} out of range`);
  }

  // Oro (76-90): €3.000.000 - €9.500.000 (none affordable with €2.5M Day 1)
  assert.equal(calculateMarketValue(76), 3_000_000);
  assert.equal(calculateMarketValue(90), 9_500_000);
  assert.ok(calculateMarketValue(76) > DEFAULT_INITIAL_BUDGET);

  // Diamante (91-99): €11.000.000 - €24.000.000
  assert.equal(calculateMarketValue(91), 11_000_000);
  assert.equal(calculateMarketValue(99), 24_000_000);
  assert.ok(calculateMarketValue(91) > DEFAULT_INITIAL_BUDGET * 4);

  // Monotonically increasing & salary proportional to tier rate
  for (let o = 41; o <= 99; o++) {
    assert.ok(calculateMarketValue(o) >= calculateMarketValue(o - 1));
  }
  assert.ok(calculateSeasonSalary(95) >= Math.round(calculateMarketValue(95) * 0.24));
});

test('Initial squad generator outputs 16 players covering all 12 specific positions with OVR strictly 40..65', () => {
  const squad = generateInitialSquad('club_test', 'seed_1');
  assert.equal(squad.length, 16);
  const positions = new Set(squad.map((p) => p.position));
  for (const pos of ALL_POSITIONS) {
    assert.ok(positions.has(pos), `Initial squad missing specific position ${pos}`);
  }
  const lines = new Set(squad.map((p) => getPositionLine(p.position)));
  assert.deepEqual(lines, new Set(['POR', 'DEF', 'MED', 'DEL']));
  for (const p of squad) {
    assert.ok(p.ovr >= 40 && p.ovr <= 65, `Player ${p.name} OVR ${p.ovr} out of 40..65`);
    assert.equal(p.healthStatus, 'healthy');
    assert.equal(p.injuryRoundsRemaining, 0);
    assert.equal(p.yellowCardsSeason, 0);
    assert.equal(p.suspensionRoundsRemaining, 0);
  }
});

test('Daily market rotation covers all 12 positions and enforces max 1 Diamond cap', () => {
  for (let i = 0; i < 10; i++) {
    const mkt = generateDailyMarketPlayers(20, `scarcity_${i}`);
    assert.equal(mkt.length, 20);
    const diamonds = mkt.filter((p) => p.tier === 'diamond');
    assert.ok(diamonds.length <= 1, `Expected max 1 diamond, got ${diamonds.length}`);
    const posSet = new Set(mkt.map((p) => p.position));
    for (const pos of ALL_POSITIONS) {
      assert.ok(posSet.has(pos), `Market rotation ${i} missing position ${pos}`);
    }
    const gks = mkt.filter((p) => p.position === 'POR');
    assert.ok(gks.length >= 1 && gks.length <= 3, `Unexpected GK count ${gks.length}`);
  }
});

test('Prorated sponsors and squad salaries divide cleanly by total rounds', () => {
  const income = calculateProratedSponsorIncome(
    [{ id: 's1', name: 'A', tagline: '', seasonPayout: 3_600_000, minStadiumLevel: 1, signedSeason: 1 }],
    18
  );
  assert.equal(income, 200_000);

  const squad = generateInitialSquad('club_sal', 'sal_seed');
  const totalSal = squad.reduce((acc, p) => acc + p.seasonSalary, 0);
  const perRound = calculateProratedSalaryExpense(squad, 18);
  assert.equal(perRound, Math.round(totalSal / 18));
});

test('Round training ranking rewards top half (floor(n/2)) who played with +1 main pos only and zero -1 penalties (bots excluded)', () => {
  const humans = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
  const scores = [
    { clubId: 'c1', date: 'T1-J1', type: 'regate' as const, bestScore: 500, attemptsUsed: 3 },
    { clubId: 'c2', date: 'T1-J1', type: 'regate' as const, bestScore: 400, attemptsUsed: 2 },
    { clubId: 'c3', date: 'T1-J1', type: 'regate' as const, bestScore: 300, attemptsUsed: 1 },
    { clubId: 'c4', date: 'T1-J1', type: 'regate' as const, bestScore: 200, attemptsUsed: 1 },
  ];

  // 6 humans -> Math.floor(6 / 2) = Top 3 rewarded (+1 main, 0 other); bottom half & inactive get 0 (no -1)
  const ranking = calculateDailyTrainingRanking(humans, scores, 'T1-J1', 'regate');
  const byId = new Map(ranking.map((r) => [r.clubId, r]));

  assert.deepEqual({ m: byId.get('c1')?.mainDelta, o: byId.get('c1')?.otherDelta }, { m: 1, o: 0 });
  assert.deepEqual({ m: byId.get('c2')?.mainDelta, o: byId.get('c2')?.otherDelta }, { m: 1, o: 0 });
  assert.deepEqual({ m: byId.get('c3')?.mainDelta, o: byId.get('c3')?.otherDelta }, { m: 1, o: 0 });
  assert.deepEqual({ m: byId.get('c4')?.mainDelta, o: byId.get('c4')?.otherDelta }, { m: 0, o: 0 });
  assert.deepEqual({ m: byId.get('c5')?.mainDelta, o: byId.get('c5')?.otherDelta }, { m: 0, o: 0 });
  assert.deepEqual({ m: byId.get('c6')?.mainDelta, o: byId.get('c6')?.otherDelta }, { m: 0, o: 0 });

  // Verify stat update applies +1 ONLY to MED-line for 'regate' and 0 to DEL-line
  const squad = generateInitialSquad('c1', 'train_test');
  const med = squad.find((p) => getPositionLine(p.position) === 'MED')!;
  const del = squad.find((p) => getPositionLine(p.position) === 'DEL')!;
  const boostedMed = applyTrainingDeltaToPlayer(med, 'regate', 1, 0);
  const untouchedDel = applyTrainingDeltaToPlayer(del, 'regate', 1, 0);
  assert.equal(boostedMed.stats.dri, Math.min(99, med.stats.dri + 1));
  assert.equal(untouchedDel.stats.dri, del.stats.dri);
});

test('CPU offer stays strictly within +/- 5% of market value', () => {
  const mv = 2_000_000;
  const low = generateCpuOffer(mv, 0);
  const high = generateCpuOffer(mv, 1);
  assert.ok(low >= mv * 0.94 && low <= mv * 0.96);
  assert.ok(high >= mv * 1.04 && high <= mv * 1.06);
});

test('League creation defaults to €2.5M budget, supports invite approval, bot fill and double round-robin', () => {
  let league = createNewLeagueLobby({
    leagueName: 'Liga Amigos',
    maxTeams: 12,
    matchesPerDay: 2,
    marketSize: 20,
    adminId: 'u_admin',
    managerName: 'Rubén',
    clubName: 'Real Código',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  assert.equal(league.status, 'lobby');
  assert.equal(league.clubs.length, 1);
  assert.equal(league.clubs[0].budget, 2_500_000);
  assert.deepEqual(league.transferHistory, []);

  league = requestJoinLeague(league, 'u_friend', 'Laura', 'Atlético Café', '#B91C1C', '#FFFFFF');
  const pending = league.clubs.find((c) => c.status === 'pending')!;
  assert.ok(pending);
  assert.equal(pending.budget, 2_500_000);

  league = approvePendingMember(league, pending.id);
  assert.equal(league.clubs.filter((c) => c.status === 'approved').length, 2);

  league = startLeagueSeason(league);
  assert.equal(league.status, 'active');
  assert.equal(league.clubs.length, 12);
  assert.equal(league.clubs.filter((c) => c.isBot).length, 10);
  assert.equal(league.totalRounds, 22);
  assert.equal(league.matches.length, 132);
  assert.equal(league.players.filter((p) => p.ownerClubId === null).length, 20);
  for (const bot of league.clubs.filter((c) => c.isBot)) {
    assert.equal(bot.budget, 2_500_000);
  }
});

test('Deterministic match simulation & 6-minute synchronization clock', () => {
  const demo = createDemoLeagueState('u1', 'Manager');
  const m = demo.matches[0];
  const home = demo.clubs.find((c) => c.id === m.homeClubId)!;
  const away = demo.clubs.find((c) => c.id === m.awayClubId)!;
  const hp = demo.players.filter((p) => p.ownerClubId === home.id);
  const ap = demo.players.filter((p) => p.ownerClubId === away.id);

  assert.equal(REAL_MATCH_DURATION_MS, 6 * 60 * 1000);

  const runA = simulateDeterministicMatch(m, home, away, hp, ap);
  const runB = simulateDeterministicMatch(m, home, away, hp, ap);
  assert.equal(runA.homeScore, runB.homeScore);
  assert.equal(runA.awayScore, runB.awayScore);
  assert.equal(runA.timeline.length, runB.timeline.length);

  const start = 1_000_000;
  assert.equal(
    getSynchronizedMatchMinute(start, start + REAL_MATCH_DURATION_MS / 2, 1),
    Math.floor(TOTAL_MATCH_MINUTES / 2)
  );
  assert.equal(
    getSynchronizedMatchMinute(start, start + REAL_MATCH_DURATION_MS, 1),
    TOTAL_MATCH_MINUTES
  );
});

test('12-position compatibility penalties (0%/-5%/-10%/-30%/-50%), tactical order, Auto-11 optimization and simulation impact', () => {
  // Exact tactical sequence check
  const expectedSeq: Position[] = ['POR', 'DFC', 'LI', 'LD', 'MCD', 'MC', 'MCO', 'MI', 'MD', 'EI', 'ED', 'DC'];
  const sorted = [...ALL_POSITIONS].sort((a, b) => POSITION_TACTICAL_ORDER[a] - POSITION_TACTICAL_ORDER[b]);
  assert.deepEqual(sorted, expectedSeq);

  // 0% exact natural
  assert.equal(getPositionCompatibility('POR', 'POR').multiplier, 1);
  assert.equal(getPositionCompatibility('ED', 'ED').penaltyPct, 0);
  assert.equal(getPositionCompatibility('DFC', 'DFC').isOutOfPosition, false);

  // -5% different role in SAME line
  assert.equal(getPositionCompatibility('MI', 'MD').multiplier, 0.95);
  assert.equal(getPositionCompatibility('ED', 'EI').penaltyPct, 5);
  assert.equal(getPositionCompatibility('DFC', 'LD').severity, 'minor');
  assert.equal(getPositionCompatibility('MC', 'MCO').multiplier, 0.95);
  assert.equal(getPositionCompatibility('DC', 'EI').penaltyPct, 5);
  assert.equal(getEffectiveOvr({ position: 'MI', ovr: 80 }, 'MD'), 76);

  // -10% 1 line distance
  assert.equal(getPositionCompatibility('DFC', 'MCD').multiplier, 0.9);
  assert.equal(getPositionCompatibility('MC', 'DC').penaltyPct, 10);
  assert.equal(getPositionCompatibility('LD', 'MD').severity, 'mild');

  // -30% 2 lines distance
  assert.equal(getPositionCompatibility('DC', 'DFC').multiplier, 0.7);
  assert.equal(getPositionCompatibility('LI', 'ED').penaltyPct, 30);
  assert.equal(getPositionCompatibility('DC', 'DFC').severity, 'severe');
  assert.equal(getEffectiveOvr({ position: 'DC', ovr: 94 }, 'DFC'), 66);
  assert.equal(
    getOutOfPositionTooltip({ position: 'DC', ovr: 94 }, 'DFC'),
    'Fuera de posición (natural: DC) · Media 94 → 66 (-30%)'
  );

  // -50% goalkeeper <-> outfield
  assert.equal(getPositionCompatibility('POR', 'DC').multiplier, 0.5);
  assert.equal(getPositionCompatibility('ED', 'POR').penaltyPct, 50);
  assert.equal(getPositionCompatibility('MC', 'POR').severity, 'critical');
  assert.equal(getEffectiveOvr({ position: 'POR', ovr: 80 }, 'DFC'), 40);

  // Auto-11 prioritizes exact flank/role (avoiding -5% intra-line swaps)
  const rng = createSeededRng('auto11_12pos');
  const squad = [
    generatePlayerForTargetOvr('gk1', 'c1', 'POR', 75, rng),
    generatePlayerForTargetOvr('li1', 'c1', 'LI', 70, rng),
    generatePlayerForTargetOvr('ld1', 'c1', 'LD', 70, rng),
    generatePlayerForTargetOvr('dfc1', 'c1', 'DFC', 70, rng),
    generatePlayerForTargetOvr('dfc2', 'c1', 'DFC', 70, rng),
    generatePlayerForTargetOvr('mc1', 'c1', 'MC', 72, rng),
    generatePlayerForTargetOvr('mc2', 'c1', 'MC', 72, rng),
    generatePlayerForTargetOvr('mc3', 'c1', 'MC', 72, rng),
    generatePlayerForTargetOvr('ei1', 'c1', 'EI', 74, rng),
    generatePlayerForTargetOvr('dc1', 'c1', 'DC', 74, rng),
    generatePlayerForTargetOvr('ed1', 'c1', 'ED', 74, rng),
    generatePlayerForTargetOvr('bench_dc', 'c1', 'DC', 62, rng),
  ];

  // 4-3-3 slots: POR, LI, DFC, DFC, LD, MC, MC, MC, EI, DC, ED
  const auto = buildAutoLineup(squad, '4-3-3');
  const byId = new Map(squad.map((p) => [p.id, p]));
  const starters = auto.starterIds.map((id) => byId.get(id)!);
  assert.equal(starters[0].position, 'POR');
  assert.equal(starters[1].position, 'LI');
  assert.equal(starters[4].position, 'LD');
  assert.equal(starters[8].position, 'EI');
  assert.equal(starters[9].position, 'DC');
  assert.equal(starters[10].position, 'ED');

  // Out-of-position drops team OVR and simulation ratings
  const demo = createDemoLeagueState('u_oop', 'Tester', 'oop_seed');
  const club = demo.clubs[0];
  const clubPlayers = demo.players.filter((p) => p.ownerClubId === club.id);
  const naturalLineup = buildAutoLineup(clubPlayers, '4-3-3');
  const naturalClub = {
    ...club,
    tactics: {
      ...club.tactics,
      formation: '4-3-3' as const,
      starterIds: naturalLineup.starterIds,
      benchIds: naturalLineup.benchIds,
    },
  };
  const swappedIds = [...naturalLineup.starterIds];
  [swappedIds[0], swappedIds[9]] = [swappedIds[9], swappedIds[0]];
  const oopClub = {
    ...naturalClub,
    tactics: { ...naturalClub.tactics, starterIds: swappedIds },
  };
  const pMap = new Map(clubPlayers.map((p) => [p.id, p]));
  const naturalTeamOvr = getEffectiveTeamOvr(naturalLineup.starterIds.map((id) => pMap.get(id)!), '4-3-3');
  const oopTeamOvr = getEffectiveTeamOvr(swappedIds.map((id) => pMap.get(id)!), '4-3-3');
  assert.ok(oopTeamOvr < naturalTeamOvr);

  const naturalRatings = computeTeamRatings(naturalClub, clubPlayers, true);
  const oopRatings = computeTeamRatings(oopClub, clubPlayers, true);
  assert.ok(oopRatings.gk < naturalRatings.gk * 0.5);
});

test('Retrocompatible legacy migration deterministically converts DEF/MED/DEL to 12 specific positions', () => {
  const demo = createDemoLeagueState('u_mig', 'Tester', 'mig_seed');
  const legacyLeague = {
    ...demo,
    transferHistory: undefined as unknown as LeagueState['transferHistory'],
    players: demo.players.map((p, idx) => ({
      ...p,
      position: (idx % 4 === 0 ? 'POR' : idx % 4 === 1 ? 'DEF' : idx % 4 === 2 ? 'MED' : 'DEL') as unknown as Position,
    })),
  };

  const migratedA = migrateLeagueState(legacyLeague);
  const migratedB = migrateLeagueState(legacyLeague);
  assert.ok(Array.isArray(migratedA.transferHistory));
  for (let i = 0; i < migratedA.players.length; i++) {
    assert.ok(isValidPosition(migratedA.players[i].position));
    assert.equal(migratedA.players[i].position, migratedB.players[i].position);
  }
});

test('Accumulated bid locking, Bot AI market bidding, transferHistory logging, organic Bot training and round settlement', () => {
  let league = createDemoLeagueState('u1', 'Rubén', 'e2e_seed_v2');
  const myClub = league.clubs[0];
  assert.equal(myClub.budget, 2_500_000);

  // Max 3 training attempts per round
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 120);
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 350);
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 210);
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 999);
  const round1Key = getTrainingRoundKey(league.currentSeason, league.currentRound);
  const atkScore = league.minigameScores.find(
    (s) => s.clubId === myClub.id && s.type === 'ataque' && s.date === round1Key
  )!;
  assert.equal(atkScore.attemptsUsed, 3);
  assert.equal(atkScore.bestScore, 350);

  // Snapshot bot stats before training resolution -> organic Bot training should improve Bots
  const botClubs = league.clubs.filter((c) => c.isBot);
  const botStatSumBefore = league.players
    .filter((p) => botClubs.some((b) => b.id === p.ownerClubId))
    .reduce((acc, p) => acc + p.stats.atk + p.stats.def + p.stats.gk + p.stats.pas + p.stats.dri, 0);

  league = resolveDailyTrainingCutoff(league);
  assert.equal(league.lastSettledTrainingKey, round1Key);

  const botStatSumAfter = league.players
    .filter((p) => botClubs.some((b) => b.id === p.ownerClubId))
    .reduce((acc, p) => acc + p.stats.atk + p.stats.def + p.stats.gk + p.stats.pas + p.stats.dri, 0);
  assert.ok(botStatSumAfter > botStatSumBefore, 'Organic Bot training must progress Bot stats');

  // Accumulated bid budget locking: place a big bid, verify second bid exceeding remaining balance is rejected
  const affordableFreeAgents = league.players
    .filter((p) => p.ownerClubId === null && p.marketValue <= 1_800_000)
    .sort((a, b) => a.marketValue - b.marketValue);
  assert.ok(affordableFreeAgents.length >= 2);

  const target1 = affordableFreeAgents[0];
  const bid1 = 1_900_000;
  league = placeBlindMarketBid(league, myClub.id, target1.id, bid1);
  assert.equal(getClubAvailableBidBudget(league.clubs[0], league.marketBids), 600_000);

  const target2 = affordableFreeAgents[1];
  const excessiveBid = 1_000_000; // > 600_000 remaining
  league = placeBlindMarketBid(league, myClub.id, target2.id, excessiveBid);
  assert.equal(
    league.marketBids.filter((b) => b.clubId === myClub.id).length,
    1,
    'Second bid exceeding remaining available budget must be rejected'
  );

  // Resolve market: human wins target1 (bid €1.9M) AND Bots actively bid & sign upgrades
  league = resolveDailyMarketAndRotate(league);
  const bought = league.players.find((p) => p.id === target1.id)!;
  assert.equal(bought.ownerClubId, myClub.id);

  const historyAfterMarket = league.transferHistory;
  assert.ok(
    historyAfterMarket.some((t) => t.kind === 'market_buy' && t.toClubId === myClub.id && t.playerId === target1.id),
    'Human market signing must be logged in transferHistory'
  );
  assert.ok(
    historyAfterMarket.some((t) => t.kind === 'market_buy' && botClubs.some((b) => b.id === t.toClubId)),
    'At least one Bot must actively sign a player during market rotation and log it in transferHistory'
  );
  for (const bot of league.clubs.filter((c) => c.isBot)) {
    assert.ok(bot.budget >= 0, `Bot ${bot.clubName} went negative (${bot.budget})`);
  }

  // Sell a player to CPU (deferred to next market close) -> logged in transferHistory as cpu_sale
  const sellable = league.players.find((p) => p.ownerClubId === myClub.id)!;
  league = togglePlayerForSale(league, myClub.id, sellable.id);
  assert.equal(
    league.players.find((p) => p.id === sellable.id)!.cpuOfferAmount,
    null,
    'Marking a player for sale must NOT generate an instant CPU offer'
  );
  league = resolveDailyMarketAndRotate(league);
  const listed = league.players.find((p) => p.id === sellable.id)!;
  assert.ok(listed.cpuOfferAmount && listed.cpuOfferAmount > 0);
  const budgetBeforeSale = league.clubs.find((c) => c.id === myClub.id)!.budget;
  league = respondCpuOffer(league, myClub.id, sellable.id, true);
  assert.equal(
    league.clubs.find((c) => c.id === myClub.id)!.budget,
    budgetBeforeSale + listed.cpuOfferAmount!
  );
  assert.ok(
    league.transferHistory.some((t) => t.kind === 'cpu_sale' && t.fromClubId === myClub.id && t.playerId === sellable.id),
    'CPU sale must be logged in transferHistory'
  );

  // Direct transfer to a rival bot (pending until next market close) -> logged in transferHistory as direct_transfer
  const rivalBot = league.clubs.find((c) => c.isBot)!;
  const rivalPlayer = league.players
    .filter((p) => p.ownerClubId === rivalBot.id)
    .sort((a, b) => a.marketValue - b.marketValue)[0];
  const offerAmt = Math.round((rivalPlayer.marketValue * 1.25) / 10_000) * 10_000;
  league = sendDirectTransferOffer(league, myClub.id, rivalBot.id, rivalPlayer.id, offerAmt);
  assert.ok(
    league.transferOffers.some(
      (o) => o.fromClubId === myClub.id && o.playerId === rivalPlayer.id && o.status === 'pending'
    ),
    'Direct offer to AI Bot must remain pending until market close'
  );
  league = resolveDailyMarketAndRotate(league);
  assert.ok(
    league.transferHistory.some(
      (t) =>
        t.kind === 'direct_transfer' &&
        t.fromClubId === rivalBot.id &&
        t.toClubId === myClub.id &&
        t.playerId === rivalPlayer.id
    ),
    'Direct transfer to AI Bot must resolve on market close and be logged in transferHistory'
  );

  // Upgrade stadium (ensure club has budget or check upgrade)
  const clubBeforeUpg = league.clubs.find((c) => c.id === myClub.id)!;
  if (clubBeforeUpg.budget >= 2_000_000) {
    const lvlBefore = clubBeforeUpg.stadiumLevel;
    league = upgradeClubStadium(league, myClub.id);
    assert.equal(league.clubs.find((c) => c.id === myClub.id)!.stadiumLevel, lvlBefore + 1);
  }

  // Simulate & settle round 1
  league = startCurrentRoundMatches(league);
  league = completeCurrentRound(league);
  assert.equal(league.currentRound, 2);
  const updatedMyClub = league.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(updatedMyClub.standing.played, 1);

  // Double-check daily market count clamping 10..50
  assert.equal(generateDailyMarketPlayers(5, 'c_min').length, 10);
  assert.equal(generateDailyMarketPlayers(80, 'c_max').length, 50);

  // Round-robin schedule uniqueness
  const rr = generateRoundRobinSchedule(['a', 'b', 'c', 'd'], 1, 1, Date.now());
  assert.equal(rr.length, 12);
});

test('Full 18-round season compaction & v4 snapshot packing keeps 10-team payload < 90 KiB, preserves nationality/age and Firestore index entries at 6', () => {
  let league = createDemoLeagueState('u_sync', 'Rubén', 'full_season_pack');

  // Simulate all 18 rounds (90 matches)
  for (let r = 1; r <= 18; r++) {
    league = startCurrentRoundMatches(league);
    league = completeCurrentRound(league);
  }

  const packed = packStateSnapshot(league);
  assert.equal(packed.v, 4);
  assert.equal(Object.keys(packed).length, 3); // v, stateVersion, json => only 6 Firestore index entries!
  const packedBytes = Buffer.byteLength(packed.json, 'utf8');
  assert.ok(
    packedBytes < 92_160,
    `Expected compacted 18-round 10-team league under 90 KiB (92160 bytes), got ${packedBytes} bytes`
  );

  // Round-trip unpack preserves all players (including nationality & aged age), scores, standings, champions and stateVersion
  const unpacked = unpackStateSnapshot(packed)!;
  assert.ok(unpacked);
  assert.equal(unpacked.stateVersion, packed.stateVersion);
  assert.equal(unpacked.status, 'offseason');
  assert.equal(unpacked.champions.length, 1);
  assert.equal(unpacked.players.length, league.players.length);
  assert.equal(unpacked.matches.filter((m) => m.status === 'finished').length, 90);
  // Full player fidelity check across EVERY player (0 age or nationality drift across Firestore serialization!)
  for (const orig of league.players) {
    const restored = unpacked.players.find((p) => p.id === orig.id)!;
    assert.equal(restored.name, orig.name);
    assert.equal(restored.nationality, orig.nationality);
    assert.equal(restored.age, orig.age);
    assert.equal(restored.ovr, orig.ovr);
    assert.equal(restored.marketValue, orig.marketValue);
    assert.equal(restored.seasonSalary, orig.seasonSalary);
  }
  // Old matches retain compact goal events without possession filler
  const round1Match = unpacked.matches.find((m) => m.round === 1)!;
  assert.ok(round1Match.timeline.every((ev) => ev.kind !== 'possession'));

  // Retrocompatible unpack of legacy v3 tuple envelope (without nationality/age), v2 JSON envelope AND legacy v1 raw map
  const parsedWire = JSON.parse(packed.json) as Record<string, unknown> & { _p: unknown[][] };
  const legacyV3Wire = {
    ...parsedWire,
    _p: parsedWire._p.map((row) =>
      row.length > 14 ? [...row.slice(0, 12), row[14], row[15]] : row.slice(0, 12)
    ),
  };
  const v3Envelope = { v: 3, stateVersion: packed.stateVersion, json: JSON.stringify(legacyV3Wire) };
  const unpackedV3 = unpackStateSnapshot(v3Envelope)!;
  assert.equal(unpackedV3.id, league.id);
  assert.equal(unpackedV3.players.length, league.players.length);
  for (const p of unpackedV3.players) {
    assert.ok(isValidCountryCode(p.nationality));
    assert.ok(p.age >= MIN_PLAYER_AGE && p.age <= MAX_PLAYER_AGE);
  }

  const v2Envelope = { v: 2, stateVersion: packed.stateVersion, json: JSON.stringify(league) };
  assert.equal(unpackStateSnapshot(v2Envelope)!.id, league.id);
  const legacyRaw = { ...league };
  const unpackedLegacy = unpackStateSnapshot(legacyRaw)!;
  assert.equal(unpackedLegacy.id, league.id);
  assert.equal(extractStateVersion(packed), packed.stateVersion);
});

test('Optimistic concurrency (stateVersion): merge_retry preserves concurrent bids and strict_conflict aborts stale global writes', () => {
  const base = createDemoLeagueState('u_admin', 'Rubén', 'concurrency_seed');
  assert.equal(base.stateVersion, 1);

  const clubA = base.clubs[0];
  const clubB = base.clubs[1];
  const freeAgents = base.players
    .filter((p) => p.ownerClubId === null && p.marketValue <= 1_500_000)
    .slice(0, 2);
  assert.equal(freeAgents.length, 2);

  // Both Manager A and Manager B start at stateVersion = 1 and bid simultaneously
  const resA = resolveOptimisticVersionUpdate(base, 1, 'merge_retry', (lg) =>
    placeBlindMarketBid(lg, clubA.id, freeAgents[0].id, freeAgents[0].marketValue + 50_000)
  );
  assert.equal(resA.conflict, false);
  if (resA.conflict) throw new Error('Expected resA to succeed');
  assert.equal(resA.nextLeague.stateVersion, 2);

  // Manager B submits with stale expectedVersion = 1 against server stateVersion = 2 (merge_retry)
  const resB = resolveOptimisticVersionUpdate(resA.nextLeague, 1, 'merge_retry', (lg) =>
    placeBlindMarketBid(lg, clubB.id, freeAgents[1].id, freeAgents[1].marketValue + 50_000)
  );
  assert.equal(resB.conflict, false);
  if (resB.conflict) throw new Error('Expected resB to merge cleanly');
  assert.equal(resB.nextLeague.stateVersion, 3);
  // BOTH bids must exist on the converged v3 state!
  assert.equal(resB.nextLeague.marketBids.length, 2);
  assert.ok(resB.nextLeague.marketBids.some((b) => b.clubId === clubA.id && b.playerId === freeAgents[0].id));
  assert.ok(resB.nextLeague.marketBids.some((b) => b.clubId === clubB.id && b.playerId === freeAgents[1].id));

  // Global exclusive action (strict_conflict) with stale expectedVersion = 1 against server v3 MUST abort without overwriting
  const resStaleGlobal = resolveOptimisticVersionUpdate(resB.nextLeague, 1, 'strict_conflict', (lg) =>
    startCurrentRoundMatches(lg)
  );
  assert.equal(resStaleGlobal.conflict, true);
  if (!resStaleGlobal.conflict) throw new Error('Expected strict_conflict on stale version');
  assert.equal(resStaleGlobal.serverLeague.stateVersion, 3);
  assert.equal(resStaleGlobal.serverLeague.marketBids.length, 2);
});

test('Stress test: 20-team × 38-round season (380 matches) + market rotations + Season 2 rollover stays well below Firestore 1 MiB limit', () => {
  // Create maximum-size league (20 teams, 50-player daily market)
  let league = createNewLeagueLobby({
    leagueName: 'Superliga 20 Clubes',
    maxTeams: 20,
    matchesPerDay: 1,
    matchHours: ['20:00'],
    marketSize: 50,
    draftEnabled: false,
    adminId: 'u_admin_20',
    managerName: 'Rubén',
    clubName: 'Real Stress FC',
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
  });
  // Add 19 more human managers so all 20 slots are filled (worst-case multiplayer league)
  for (let i = 2; i <= 20; i++) {
    league = requestJoinLeague(
      league,
      `u_mgr_${i}`,
      `Manager ${i}`,
      `Club Stress ${i} FC`,
      '#1D4ED8',
      '#FDE047'
    );
    const pending = league.clubs.find((c) => c.userId === `u_mgr_${i}`)!;
    league = approvePendingMember(league, pending.id);
  }
  league = startLeagueSeason(league);
  assert.equal(league.clubs.length, 20);
  assert.equal(league.totalRounds, 38);
  assert.equal(league.matches.length, 380);

  // Simulate all 38 rounds (380 matches) + 15 daily market rotations + 10 days of training cutoffs
  for (let r = 1; r <= 38; r++) {
    league = startCurrentRoundMatches(league);
    league = completeCurrentRound(league);
    if (r % 3 === 0) {
      league = resolveDailyMarketAndRotate(league);
    }
    if (r % 4 === 0) {
      league = recordMinigameAttempt(league, league.clubs[0].id, 'ataque', 250 + r);
      league = resolveDailyTrainingCutoff(league);
    }
  }

  const packedSeason1End = packStateSnapshot(league);
  const bytesSeason1End = Buffer.byteLength(packedSeason1End.json, 'utf8');
  const FIRESTORE_1_MIB = 1_048_576;

  assert.equal(packedSeason1End.v, 4);
  assert.equal(Object.keys(packedSeason1End).length, 3);
  assert.ok(
    bytesSeason1End < 220_000,
    `20-team × 38-round league (${bytesSeason1End} bytes) must stay compact (< 220KB, limit ${FIRESTORE_1_MIB} bytes)`
  );

  const unpackedS1 = unpackStateSnapshot(packedSeason1End)!;
  assert.equal(unpackedS1.matches.filter((m) => m.status === 'finished').length, 380);
  assert.ok(unpackedS1.feed.length <= 45, `Feed must be bounded (got ${unpackedS1.feed.length})`);
  assert.ok(
    unpackedS1.transferHistory.length <= 100,
    `transferHistory must be bounded (got ${unpackedS1.transferHistory.length})`
  );
  const distinctScoreDates = new Set(unpackedS1.minigameScores.map((s) => s.date));
  assert.ok(distinctScoreDates.size <= 7, `minigameScores must keep at most 7 dates (got ${distinctScoreDates.size})`);

  // Verify Pichichi (top scorers) still works accurately after compaction of all 380 matches
  const scorers = calculateTopScorers(unpackedS1.matches, unpackedS1.clubs, unpackedS1.players, 1);
  assert.ok(scorers.length > 0 && scorers[0].goals > 0, 'Top scorers must remain accurate after compaction');

  // Roll over into Season 2 and simulate 10 more rounds -> verify no multi-season bloat
  let season2 = startLeagueSeason(unpackedS1);
  assert.equal(season2.currentSeason, 2);
  assert.equal(season2.matches.length, 380);
  for (let r = 1; r <= 10; r++) {
    season2 = startCurrentRoundMatches(season2);
    season2 = completeCurrentRound(season2);
  }
  const packedS2 = packStateSnapshot(season2);
  const bytesS2 = Buffer.byteLength(packedS2.json, 'utf8');
  assert.ok(
    bytesS2 < 220_000,
    `Season 2 (20-team league) must remain bounded under 220KB, got ${bytesS2} bytes`
  );
});

test('Client WriteRateCircuitBreaker blocks bursts > 10 writes / 10s and classifies non-retryable Firestore errors', () => {
  const breaker = new WriteRateCircuitBreaker(10, 10_000, 60_000);
  const traced: string[] = [];
  const t0 = 1_700_000_000_000;

  for (let i = 1; i <= 10; i++) {
    const res = breaker.recordOrThrow(`action_${i}`, t0 + i * 500, (info) =>
      traced.push(`${info.reason}:${info.writesLast10s}`)
    );
    assert.equal(res.writesLast10s, i);
  }
  assert.equal(traced.length, 10);

  // 11th write inside the same 10-second window MUST trip the circuit breaker
  assert.throws(
    () => breaker.recordOrThrow('runaway_loop', t0 + 6_000),
    (err: unknown) => err instanceof WriteCircuitBreakerError && err.reason === 'runaway_loop'
  );

  // After the 10-second sliding window passes, normal writes resume cleanly
  const afterWindow = breaker.recordOrThrow('normal_after_cooldown', t0 + 11_000);
  assert.ok(afterWindow.writesLast10s <= 10);

  // Fatal/non-retryable error detection
  assert.equal(isNonRetryableFirestoreError({ code: 'resource-exhausted', message: 'Quota exceeded' }), true);
  assert.equal(isNonRetryableFirestoreError({ code: 'permission-denied', message: 'Missing permissions' }), true);
  assert.equal(isNonRetryableFirestoreError(new Error('Free daily write units per project quota exceeded')), true);
  assert.equal(isNonRetryableFirestoreError({ code: 'aborted', message: 'Transaction contention' }), false);
});

test('Country catalog, country-matched player names, nationality inference and realistic age logic', () => {
  // Every country in COUNTRY_CATALOG has complete metadata & non-empty name pools
  assert.ok(ALL_COUNTRY_CODES.length >= 20);
  for (const code of ALL_COUNTRY_CODES) {
    const info = COUNTRY_CATALOG[code];
    assert.equal(info.code, code);
    assert.ok(info.name.length > 0);
    assert.ok(info.flag.length > 0);
    assert.ok(info.firstNames.length >= 15, `${code} needs >= 15 firstNames`);
    assert.ok(info.lastNames.length >= 15, `${code} needs >= 15 lastNames`);
    assert.equal(new Set(info.firstNames).size, info.firstNames.length, `${code} has duplicate firstNames`);
    assert.equal(new Set(info.lastNames).size, info.lastNames.length, `${code} has duplicate lastNames`);
    for (const fn of info.firstNames) {
      assert.ok(!fn.includes(' '), `${code} firstName "${fn}" must be a single token`);
    }
  }

  // Every generated player has a valid nationality whose first/last name belongs to that country's object
  const demo = createDemoLeagueState('u_nat', 'Tester', 'nat_age_seed');
  assert.ok(demo.players.length > 100);
  const seenCountries = new Set<string>();
  for (const p of demo.players) {
    assert.ok(isValidCountryCode(p.nationality), `Invalid nationality ${p.nationality}`);
    seenCountries.add(p.nationality);

    const country = COUNTRY_CATALOG[p.nationality];
    const parts = p.name.replace(/\s+Jr\.$/, '').split(' ');
    const firstName = parts[0];
    const lastName = parts.slice(1).join(' ');
    assert.ok(
      country.firstNames.includes(firstName),
      `First name "${firstName}" of "${p.name}" not in ${p.nationality} firstNames`
    );
    assert.ok(
      country.lastNames.includes(lastName),
      `Last name "${lastName}" of "${p.name}" not in ${p.nationality} lastNames`
    );

    const maxExpected = p.position === 'POR' ? 37 : 36;
    assert.ok(
      p.age >= MIN_PLAYER_AGE && p.age <= maxExpected,
      `Player ${p.name} (${p.position}) age ${p.age} out of ${MIN_PLAYER_AGE}..${maxExpected}`
    );
  }
  assert.ok(seenCountries.size >= 8, `Expected diverse nationalities, got ${seenCountries.size}`);

  // Nationality inference resolves distinctive & historic football names accurately from COUNTRY_CATALOG
  assert.equal(inferCountryFromPlayerName('Takefusa Kubo'), 'JP');
  assert.equal(inferCountryFromPlayerName('Daan De Vries'), 'NL');
  assert.equal(inferCountryFromPlayerName('Luka Kovacic'), 'HR');
  assert.equal(inferCountryFromPlayerName('Robert Lewandowski'), 'PL');
  assert.equal(inferCountryFromPlayerName('Matteo Moretti'), 'IT');
  assert.equal(inferCountryFromPlayerName('Jonas Vogel'), 'DE');
  assert.equal(inferCountryFromPlayerName('Finidi George'), 'NG');
  assert.equal(inferCountryFromPlayerName('Robert Jarni'), 'HR');
  assert.equal(inferCountryFromPlayerName('Diego Maradona'), 'AR');
  assert.equal(inferCountryFromPlayerName('Zinedine Zidane'), 'FR');
  assert.equal(inferCountryFromPlayerName('Johan Cruyff'), 'NL');
  assert.equal(inferCountryFromPlayerName('Emilio Butragueño'), 'ES');
  assert.equal(inferCountryFromPlayerName('Ronaldinho Gaúcho'), 'BR');
  assert.equal(inferCountryFromPlayerName('Pep Guardiola'), 'ES');
  assert.equal(inferCountryFromPlayerName('Karl-Heinz Rummenigge'), 'DE');
  assert.equal(inferCountryFromPlayerName('Edinson Cavani'), 'UY');
  assert.equal(inferCountryFromPlayerName('Bobby Charlton'), 'EN');

  // Age generation determinism & stage labels
  const rngA = createSeededRng('age_det_1');
  const rngB = createSeededRng('age_det_1');
  assert.equal(generatePlayerAge('DC', 82, rngA), generatePlayerAge('DC', 82, rngB));
  assert.equal(getPlayerAgeStage(19).stage, 'prospect');
  assert.equal(getPlayerAgeStage(26).stage, 'prime');
  assert.equal(getPlayerAgeStage(31).stage, 'veteran');
  assert.equal(getPlayerAgeStage(36).stage, 'legend');
  assert.equal(getPlayerAgeStage(Number.NaN).stage, 'prime');

  // Season rollover aging: +1 year, prospect grows (+1 primary stat), late veteran declines steeply (36 => -2 on top 2 stats)
  const rngAge = createSeededRng('season_aging');
  const youngDc = { ...generatePlayerForTargetOvr('y1', 'c1', 'DC', 62, rngAge), age: 19 };
  const agedYoung = agePlayerForNewSeason(youngDc);
  assert.equal(agedYoung.age, 20);
  assert.equal(agedYoung.stats.atk, Math.min(99, youngDc.stats.atk + 1));

  const vetDc = { ...generatePlayerForTargetOvr('v1', 'c1', 'DC', 78, rngAge), age: 35 };
  const agedVet = agePlayerForNewSeason(vetDc);
  assert.equal(agedVet.age, 36);
  assert.equal(agedVet.stats.atk, Math.max(40, vetDc.stats.atk - 2));

  // Complete a full season and verify owned players aged by +1 year
  let seasonLeague = createDemoLeagueState('u_age_s', 'Rubén', 'season_age_seed');
  const firstPlayerBefore = seasonLeague.players.find((p) => p.ownerClubId !== null)!;
  const ageBefore = firstPlayerBefore.age;
  for (let r = 1; r <= seasonLeague.totalRounds; r++) {
    seasonLeague = startCurrentRoundMatches(seasonLeague);
    seasonLeague = completeCurrentRound(seasonLeague);
  }
  const firstPlayerAfter = seasonLeague.players.find((p) => p.id === firstPlayerBefore.id)!;
  assert.equal(firstPlayerAfter.age, Math.min(MAX_PLAYER_AGE, ageBefore + 1));

  // Verify Firestore pack/unpack preserves the +1 season aging & exact nationality without drifting back
  const packedAged = packStateSnapshot(seasonLeague);
  const unpackedAged = unpackStateSnapshot(packedAged)!;
  const restoredAfterSeason = unpackedAged.players.find((p) => p.id === firstPlayerBefore.id)!;
  assert.equal(restoredAfterSeason.age, firstPlayerAfter.age);
  assert.equal(restoredAfterSeason.nationality, firstPlayerAfter.nationality);

  // Legacy 'GB' -> 'EN' migration preserves English nationality even for shared surnames
  const legacyGbLeague = {
    ...demo,
    players: demo.players.map((p, idx) =>
      idx === 0
        ? ({ ...p, name: 'Owen Cooper', nationality: 'GB' } as unknown as (typeof demo.players)[number])
        : p
    ),
  };
  const migratedGb = migrateLeagueState(legacyGbLeague);
  assert.equal(migratedGb.players[0].nationality, 'EN');

  // Legacy migration backfills missing nationality & age deterministically
  const legacyNoMeta = {
    ...demo,
    players: demo.players.map((p) => {
      const clone = { ...p } as Record<string, unknown>;
      delete clone.nationality;
      delete clone.age;
      return clone as unknown as (typeof demo.players)[number];
    }),
  };
  const mig1 = migrateLeagueState(legacyNoMeta);
  const mig2 = migrateLeagueState(legacyNoMeta);
  for (let i = 0; i < mig1.players.length; i++) {
    assert.ok(isValidCountryCode(mig1.players[i].nationality));
    assert.ok(mig1.players[i].age >= MIN_PLAYER_AGE && mig1.players[i].age <= MAX_PLAYER_AGE);
    assert.equal(mig1.players[i].nationality, mig2.players[i].nationality);
    assert.equal(mig1.players[i].age, mig2.players[i].age);
  }
});

test('Arcade Mode: 3-friend single Ready-Check settles round, evolves performance stats, rotates market once, and advances to Round 2', () => {
  // 1. Create an Arcade league with 3 human friends and bots
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Arcade Amigos',
    gameMode: 'arcade',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_1',
    managerName: 'Rubén',
    clubName: 'Real Café',
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
  });
  assert.equal(lg.gameMode, 'arcade');
  assert.deepEqual(lg.arcadeReadyClubIds, []);

  lg = requestJoinLeague(lg, 'u_2', 'Carlos', 'Atlético Patio', '#B91C1C', '#FFFFFF');
  const club2Pending = lg.clubs.find((c) => c.userId === 'u_2')!;
  lg = approvePendingMember(lg, club2Pending.id);

  lg = requestJoinLeague(lg, 'u_3', 'Alex', 'Sporting Sol', '#1D4ED8', '#FEF08A');
  const club3Pending = lg.clubs.find((c) => c.userId === 'u_3')!;
  lg = approvePendingMember(lg, club3Pending.id);

  lg = startLeagueSeason(lg);
  assert.equal(lg.status, 'active');
  assert.equal(lg.currentRound, 1);
  assert.equal(getArcadeRoundPhase(lg), 'prep');

  const required = getArcadeRequiredReadyClubs(lg);
  assert.equal(required.length, 3, 'Exactly 3 human friends must confirm Ready (bots excluded)');
  const [c1, c2, c3] = required;

  // Friend 1 places a blind bid on the cheapest affordable free agent
  const freeTarget = lg.players
    .filter((p) => p.ownerClubId === null && p.marketValue + 50_000 <= c1.budget)
    .sort((a, b) => a.marketValue - b.marketValue)[0];
  assert.ok(freeTarget, 'Expected at least one affordable free agent in market');
  const bidAmount = freeTarget.marketValue + 50_000;
  lg = placeBlindMarketBid(lg, c1.id, freeTarget.id, bidAmount);
  assert.equal(lg.marketBids.length, 1);

  // Friend 1 toggles Ready ON -> 1/3, then toggles OFF -> 0/3
  lg = toggleArcadeReady(lg, c1.id, 'prep', 1, 1000);
  assert.deepEqual(lg.arcadeReadyClubIds, [c1.id]);
  assert.equal(getArcadeRoundPhase(lg), 'prep');

  lg = toggleArcadeReady(lg, c1.id, 'prep', 1, 1000);
  assert.deepEqual(lg.arcadeReadyClubIds, []);

  // Friends 1 & 2 ready up -> still prep (2/3)
  lg = toggleArcadeReady(lg, c1.id, 'prep', 1, 1000);
  lg = toggleArcadeReady(lg, c2.id, 'prep', 1, 1000);
  assert.equal(lg.arcadeReadyClubIds?.length, 2);
  assert.equal(getArcadeRoundPhase(lg), 'prep');

  // Verify snapshot pack/unpack preserves gameMode and arcadeReadyClubIds losslessly
  const packedMidPrep = packStateSnapshot(lg);
  const unpackedMidPrep = unpackStateSnapshot(packedMidPrep)!;
  assert.equal(unpackedMidPrep.gameMode, 'arcade');
  assert.deepEqual(unpackedMidPrep.arcadeReadyClubIds, [c1.id, c2.id]);

  // Snapshot player stats before single Ready-Check settlement to verify performance-based stat evolution
  const statsBefore = new Map(
    lg.players.filter((p) => p.ownerClubId !== null).map((p) => [p.id, { ...p.stats }])
  );

  // Friend 3 clicks Ready -> 3/3! Single atomic Ready-Check simulates Round 1, settles, evolves stats, rotates market once, and advances to Round 2
  const kickoffMs = 50_000;
  lg = toggleArcadeReady(lg, c3.id, 'prep', 1, kickoffMs);
  assert.equal(lg.currentRound, 2, 'Round 1 settles and advances directly to Round 2 when 3/3 confirm');
  assert.equal(getArcadeRoundPhase(lg), 'prep');
  assert.deepEqual(lg.arcadeReadyClubIds, [], 'Ready list must reset after round settlement');
  assert.equal(lg.marketBids.length, 0, 'Market bids must be resolved after Round 1 settlement');
  const settledR1 = lg.matches.filter((m) => m.season === 1 && m.round === 1);
  assert.ok(settledR1.length > 0 && settledR1.every((m) => m.status === 'finished'));

  // Stale round guard: a late Round 1 'prep' or legacy 'live' ready click is ignored safely once on Round 2
  const stalePrep = toggleArcadeReady(lg, c1.id, 'prep', 1, kickoffMs + 500);
  assert.deepEqual(stalePrep.arcadeReadyClubIds, []);
  const staleLive = toggleArcadeReady(lg, c1.id, 'live', 1, kickoffMs + 500);
  assert.deepEqual(staleLive.arcadeReadyClubIds, []);

  // 2-minute Arcade synchronized clock check
  assert.equal(ARCADE_MATCH_DURATION_MS, 120_000);
  assert.equal(getSynchronizedMatchMinute(kickoffMs, kickoffMs, 1, ARCADE_MATCH_DURATION_MS), 0);
  assert.equal(
    getSynchronizedMatchMinute(kickoffMs, kickoffMs + 60_000, 1, ARCADE_MATCH_DURATION_MS),
    Math.floor(TOTAL_MATCH_MINUTES / 2)
  );
  assert.equal(
    getSynchronizedMatchMinute(kickoffMs, kickoffMs + 120_000, 1, ARCADE_MATCH_DURATION_MS),
    TOTAL_MATCH_MINUTES
  );

  // Verify at least one starter evolved (up or down) from match performance ratings
  let changedPlayers = 0;
  for (const p of lg.players) {
    const before = statsBefore.get(p.id);
    if (!before) continue;
    if (
      before.atk !== p.stats.atk ||
      before.def !== p.stats.def ||
      before.gk !== p.stats.gk ||
      before.pas !== p.stats.pas ||
      before.dri !== p.stats.dri
    ) {
      changedPlayers++;
    }
  }
  assert.ok(changedPlayers > 0, 'Arcade settlement must evolve player stats based on match ratings');

  // Verify balanced performance stat thresholds & clamping directly
  assert.deepEqual(getMatchPerformanceStatChange(8.7, 'DC', false), { statKey: 'atk', delta: 2 });
  assert.deepEqual(getMatchPerformanceStatChange(7.6, 'DFC', false), { statKey: 'def', delta: 1 });
  assert.equal(getMatchPerformanceStatChange(6.5, 'MC', false), null);
  assert.equal(getMatchPerformanceStatChange(5.0, 'DFC', false), null);
  assert.deepEqual(getMatchPerformanceStatChange(4.9, 'POR', false), { statKey: 'gk', delta: -1 });
  assert.deepEqual(getMatchPerformanceStatChange(3.8, 'DFC', false), { statKey: 'def', delta: -1 });
  assert.deepEqual(getMatchPerformanceStatChange(3.5, 'DC', false), { statKey: 'atk', delta: -2 });

  const sampleRng = createSeededRng('arcade_perf_clamp');
  const dc = generatePlayerForTargetOvr('p_dc', c1.id, 'DC', 70, sampleRng);
  const boosted = applyMatchPerformanceDeltaToPlayer(dc, 'atk', 2);
  assert.equal(boosted.stats.atk, Math.min(99, dc.stats.atk + 2));
  const dipped = applyMatchPerformanceDeltaToPlayer(dc, 'atk', -1);
  assert.equal(dipped.stats.atk, Math.max(30, dc.stats.atk - 1));

  // Admin force fallback advances Round 2 directly to Round 3 & mode switch locks mid-season
  const forcedNext = advanceArcadePhase(lg, 'prep', 2, kickoffMs + 120_000, true);
  assert.equal(forcedNext.currentRound, 3);
  assert.equal(getArcadeRoundPhase(forcedNext), 'prep');
  const blockedMidSeason = setLeagueGameMode(forcedNext, 'classic');
  assert.equal(blockedMidSeason.gameMode, 'arcade');
  const switchedInOffseason = setLeagueGameMode({ ...forcedNext, status: 'offseason' }, 'classic');
  assert.equal(switchedInOffseason.gameMode, 'classic');
  assert.deepEqual(switchedInOffseason.arcadeReadyClubIds, []);
});

test('Player progression history tracks match, training, and aging deltas, caps ring buffer, and packs/unpacks compactly', () => {
  // 1. Match performance progression in Arcade Mode
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Progresión',
    gameMode: 'arcade',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_prog',
    managerName: 'Rubén',
    clubName: 'FC Progresión',
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
  });
  lg = startLeagueSeason(lg);
  lg = advanceArcadePhase(lg, 'prep', 1, 10_000, false);

  const evolvedAfterMatch = lg.players.filter(
    (p) => p.progression && p.progression.events.some((e) => e.source === 'match')
  );
  assert.ok(evolvedAfterMatch.length > 0, 'Expected match performance progression events');
  const sampleMatchPlayer = evolvedAfterMatch[0];
  const matchEv = sampleMatchPlayer.progression!.events[0];
  assert.equal(matchEv.source, 'match');
  assert.equal(matchEv.season, 1);
  assert.equal(matchEv.round, 1);
  assert.ok(typeof matchEv.matchRating === 'number' && matchEv.matchRating >= 3 && matchEv.matchRating <= 10);

  // Untouched free-agent market players must keep progression undefined (0 extra bytes)
  const untouchedFreeAgent = lg.players.find((p) => p.ownerClubId === null)!;
  assert.equal(untouchedFreeAgent.progression, undefined);

  // 2. Classic daily training progression
  let classic = createDemoLeagueState('u_prog_c', 'Rubén', 'prog_classic_seed');
  const myClub = classic.clubs.find((c) => !c.isBot && !c.isSimulatedFriend)!;
  classic = recordMinigameAttempt(classic, myClub.id, 'ataque', 999);
  classic = resolveDailyTrainingCutoff(classic);
  const trainedPlayer = classic.players.find(
    (p) =>
      p.ownerClubId === myClub.id &&
      p.progression?.events.some((e) => e.source === 'training' && e.statKey === 'atk')
  );
  assert.ok(trainedPlayer, 'Expected training progression event on human club player');

  // 3. Seasonal aging progression
  const rng = createSeededRng('prog_age_seed');
  const prospect = { ...generatePlayerForTargetOvr('pr_1', myClub.id, 'DC', 62, rng), age: 19 };
  const aged = agePlayerForNewSeason(prospect, 2);
  assert.ok(aged.progression, 'Prospect aging +1 must record progression');
  assert.equal(aged.progression!.events[0].source, 'age');
  assert.equal(aged.progression!.events[0].season, 2);
  assert.equal(aged.progression!.events[0].round, 0);
  assert.equal(aged.progression!.statDeltas.atk, 1);

  // 4. Ring buffer cap at MAX_PLAYER_PROGRESSION_EVENTS while preserving cumulative statDeltas & baseOvr
  let cur = generatePlayerForTargetOvr('ring_1', myClub.id, 'DC', 55, rng);
  const initialOvr = cur.ovr;
  for (let i = 1; i <= MAX_PLAYER_PROGRESSION_EVENTS + 4; i++) {
    const next = applyMatchPerformanceDeltaToPlayer(cur, 'atk', 1);
    cur = recordPlayerProgression(cur, next, {
      season: 1,
      round: i,
      source: 'match',
      statKey: 'atk',
      matchRating: 7.8,
    });
  }
  assert.equal(cur.progression!.baseOvr, initialOvr);
  assert.equal(cur.progression!.events.length, MAX_PLAYER_PROGRESSION_EVENTS);
  assert.equal(cur.progression!.events[0].round, 5);
  assert.equal(
    cur.progression!.events[cur.progression!.events.length - 1].round,
    MAX_PLAYER_PROGRESSION_EVENTS + 4
  );
  assert.equal(cur.progression!.statDeltas.atk, MAX_PLAYER_PROGRESSION_EVENTS + 4);

  // 5. Pack/unpack v4 round-trip preserves progression losslessly
  const packed = packStateSnapshot(lg);
  const unpacked = unpackStateSnapshot(packed)!;
  const restored = unpacked.players.find((p) => p.id === sampleMatchPlayer.id)!;
  assert.deepEqual(restored.progression, sampleMatchPlayer.progression);
  const restoredFree = unpacked.players.find((p) => p.id === untouchedFreeAgent.id)!;
  assert.equal(restoredFree.progression, undefined);
});

test('Market transfer history records detailed competing bids only when 2+ clubs bid on the same player', () => {
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Subastas',
    gameMode: 'arcade',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_a',
    managerName: 'Rubén',
    clubName: 'Gamba Alioli',
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
  });
  lg = requestJoinLeague(lg, 'u_b', 'Carlos', 'Unión Costera', '#1D4ED8', '#FFFFFF');
  const c2Pending = lg.clubs.find((c) => c.userId === 'u_b')!;
  lg = approvePendingMember(lg, c2Pending.id);
  lg = startLeagueSeason(lg);

  const [c1, c2] = getArcadeRequiredReadyClubs(lg);
  const affordable = lg.players
    .filter((p) => p.ownerClubId === null && p.marketValue + 200_000 <= Math.min(c1.budget, c2.budget))
    .sort((a, b) => a.marketValue - b.marketValue);
  assert.ok(affordable.length >= 2);

  const contested = affordable[0];
  const uncontested = affordable[1];

  // 2 clubs bid on `contested`, only 1 club bids on `uncontested`
  lg = placeBlindMarketBid(lg, c1.id, contested.id, contested.marketValue + 100_000);
  lg = placeBlindMarketBid(lg, c2.id, contested.id, contested.marketValue + 180_000);
  lg = placeBlindMarketBid(lg, c1.id, uncontested.id, uncontested.marketValue + 50_000);

  lg = resolveDailyMarketAndRotate(lg);

  const contestedTransfer = lg.transferHistory.find((t) => t.playerId === contested.id);
  assert.ok(contestedTransfer, 'Contested transfer must exist in history');
  assert.equal(contestedTransfer.toClubId, c2.id);
  assert.ok(Array.isArray(contestedTransfer.bids) && contestedTransfer.bids.length >= 2);
  assert.equal(contestedTransfer.bids[0].clubId, c2.id);
  assert.equal(contestedTransfer.bids[0].won, true);
  assert.ok(
    contestedTransfer.bids.some(
      (b) => b.clubId === c1.id && b.won === false && b.amount === contested.marketValue + 100_000
    )
  );

  // Verify pack/unpack preserves transfer bids breakdown
  const unpacked = unpackStateSnapshot(packStateSnapshot(lg))!;
  const restoredTransfer = unpacked.transferHistory.find((t) => t.playerId === contested.id);
  assert.deepEqual(restoredTransfer?.bids, contestedTransfer.bids);
});

test('Stat progression above 99 spills over into the next highest-weighted stat for the position', () => {
  const rng = createSeededRng('spillover_seed');
  const baseDc = generatePlayerForTargetOvr('dc_robben', 'club_1', 'DC', 92, rng);

  // 1. Primary stat already at 99: DC priority is atk -> dri -> pas -> def -> gk
  const cappedDc = {
    ...baseDc,
    age: 29,
    stats: { atk: 99, def: 76, gk: 21, pas: 88, dri: 89 },
    ovr: calculatePlayerOvr('DC', { atk: 99, def: 76, gk: 21, pas: 88, dri: 89 }),
    progression: undefined,
  };
  const afterMatchRaw = applyMatchPerformanceDeltaToPlayer(cappedDc, 'atk', 2);
  const afterMatch = recordPlayerProgression(cappedDc, afterMatchRaw, {
    season: 1,
    round: 3,
    source: 'match',
    statKey: 'atk',
    matchRating: 8.6,
  });
  assert.equal(afterMatch.stats.atk, 99);
  assert.equal(afterMatch.stats.dri, 91, 'DC +2 overflow from 99 ATK must spill into DRI');
  assert.equal(afterMatch.ovr, 93, 'Spillover into DRI should raise DC OVR from 92 to 93');
  assert.equal(afterMatch.progression?.statDeltas.dri, 2);
  assert.equal(afterMatch.progression?.statDeltas.atk, 0);
  assert.equal(afterMatch.progression?.events.length, 1);
  assert.equal(afterMatch.progression?.events[0].statKey, 'dri');
  assert.equal(afterMatch.progression?.events[0].delta, 2);

  // 2. Partial overflow across 99 boundary splits cleanly and records both stats
  const nearCapDc = {
    ...cappedDc,
    stats: { atk: 98, def: 76, gk: 21, pas: 88, dri: 89 },
    ovr: calculatePlayerOvr('DC', { atk: 98, def: 76, gk: 21, pas: 88, dri: 89 }),
  };
  const splitRaw = applyMatchPerformanceDeltaToPlayer(nearCapDc, 'atk', 2);
  const splitTracked = recordPlayerProgression(nearCapDc, splitRaw, {
    season: 1,
    round: 4,
    source: 'match',
    statKey: 'atk',
    matchRating: 8.7,
  });
  assert.equal(splitTracked.stats.atk, 99);
  assert.equal(splitTracked.stats.dri, 90);
  assert.equal(splitTracked.progression?.statDeltas.atk, 1);
  assert.equal(splitTracked.progression?.statDeltas.dri, 1);
  assert.equal(splitTracked.progression?.events.length, 2);
  assert.equal(splitTracked.progression?.events[0].statKey, 'atk');
  assert.equal(splitTracked.progression?.events[0].delta, 1);
  assert.equal(splitTracked.progression?.events[1].statKey, 'dri');
  assert.equal(splitTracked.progression?.events[1].delta, 1);

  // 3. Multi-stat training spillover (+3 across atk -> dri -> pas)
  const doubleNearCapDc = {
    ...cappedDc,
    stats: { atk: 98, def: 76, gk: 21, pas: 88, dri: 98 },
    ovr: calculatePlayerOvr('DC', { atk: 98, def: 76, gk: 21, pas: 88, dri: 98 }),
  };
  const trainedRaw = applyTrainingDeltaToPlayer(doubleNearCapDc, 'ataque', 3, 1);
  const trained = recordPlayerProgression(doubleNearCapDc, trainedRaw, {
    season: 1,
    round: 5,
    source: 'training',
    statKey: 'atk',
  });
  assert.equal(trained.stats.atk, 99);
  assert.equal(trained.stats.dri, 99);
  assert.equal(trained.stats.pas, 89);
  assert.equal(trained.progression?.statDeltas.atk, 1);
  assert.equal(trained.progression?.statDeltas.dri, 1);
  assert.equal(trained.progression?.statDeltas.pas, 1);

  // 4. Prospect aging spills +1 to next highest-weighted stat (DFC: def -> pas)
  const baseDfc = generatePlayerForTargetOvr('dfc_wonderkid', 'club_1', 'DFC', 88, rng);
  const cappedProspect = {
    ...baseDfc,
    age: 19,
    stats: { atk: 65, def: 99, gk: 20, pas: 80, dri: 72 },
    ovr: calculatePlayerOvr('DFC', { atk: 65, def: 99, gk: 20, pas: 80, dri: 72 }),
    progression: undefined,
  };
  const agedProspect = agePlayerForNewSeason(cappedProspect, 2);
  assert.equal(agedProspect.age, 20);
  assert.equal(agedProspect.stats.def, 99);
  assert.equal(agedProspect.stats.pas, 81, 'DFC prospect with 99 DEF must spill +1 into PAS');
  assert.equal(agedProspect.progression?.statDeltas.pas, 1);
  assert.equal(agedProspect.progression?.events[0].statKey, 'pas');

  // 5. Negative delta still only affects target stat and does NOT spill over
  const dipped = applyMatchPerformanceDeltaToPlayer(cappedDc, 'atk', -2);
  assert.equal(dipped.stats.atk, 97);
  assert.equal(dipped.stats.dri, 89);

  // 6. All-99 player receives no changes and no progression events
  const maxedDc = {
    ...cappedDc,
    stats: { atk: 99, def: 99, gk: 99, pas: 99, dri: 99 },
    ovr: 99,
  };
  const afterMaxRaw = applyMatchPerformanceDeltaToPlayer(maxedDc, 'atk', 2);
  const afterMax = recordPlayerProgression(maxedDc, afterMaxRaw, {
    season: 1,
    round: 6,
    source: 'match',
    statKey: 'atk',
    matchRating: 9.0,
  });
  assert.equal(afterMax.progression, undefined);
  assert.deepEqual(afterMax.stats, { atk: 99, def: 99, gk: 99, pas: 99, dri: 99 });
});

test('Arcade final-round requires Admin close after N/N Ready, mode switch locks mid-season, noOp skips version bump, and legacy migration defaults to classic', () => {
  // 1. Legacy league without gameMode / arcadeReadyClubIds migrates safely to classic
  let legacy = createNewLeagueLobby({
    leagueName: 'Liga Legacy',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_admin',
    managerName: 'Rubén',
    clubName: 'Real Barrio',
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
  });
  const strippedLegacy = { ...legacy };
  delete strippedLegacy.gameMode;
  delete strippedLegacy.arcadeReadyClubIds;
  const migrated = migrateLeagueState(strippedLegacy as LeagueState);
  assert.equal(migrated.gameMode, 'classic');
  assert.deepEqual(migrated.arcadeReadyClubIds, []);

  // 2. Mode switching allowed in 'lobby', blocked during 'active', and re-enabled in 'offseason'
  let lg = setLeagueGameMode(migrated, 'arcade');
  assert.equal(lg.gameMode, 'arcade', 'Should allow switching to Arcade in lobby');
  lg = requestJoinLeague(lg, 'u_friend', 'Ana', 'Estrella Verde', '#1D4ED8', '#FFFFFF');
  const pending = lg.clubs.find((c) => c.userId === 'u_friend')!;
  lg = approvePendingMember(lg, pending.id);
  lg = startLeagueSeason(lg);

  const blockedMidSeason = setLeagueGameMode(lg, 'classic');
  assert.equal(blockedMidSeason, lg, 'Switching mode mid-season must be a strict no-op');
  assert.equal(blockedMidSeason.gameMode, 'arcade');

  // 3. No-op optimistic update does NOT bump stateVersion and flags noOp=true
  const noOpRes = resolveOptimisticVersionUpdate(lg, lg.stateVersion, 'merge_retry', (cur) =>
    setLeagueGameMode(cur, 'classic')
  );
  assert.equal(noOpRes.conflict, false);
  if (!noOpRes.conflict) {
    assert.equal(noOpRes.noOp, true);
    assert.equal(noOpRes.nextLeague.stateVersion, lg.stateVersion);
  }

  // 4. Final round in Arcade Mode: N/N Ready holds without auto-closing until Admin confirms season close
  const [adminClub, friendClub] = getArcadeRequiredReadyClubs(lg);
  // Step straight to final round via single-step Ready-Check
  while (lg.currentRound < lg.totalRounds) {
    lg = advanceArcadePhase(lg, 'prep', lg.currentRound, Date.now(), true);
  }
  assert.equal(lg.currentRound, lg.totalRounds);
  assert.equal(getArcadeRoundPhase(lg), 'prep');

  // Both managers mark Ready on final round -> must NOT auto-close season
  lg = toggleArcadeReady(lg, friendClub.id, 'prep', lg.totalRounds);
  assert.equal(lg.status, 'active');
  assert.equal(lg.arcadeReadyClubIds?.length, 1);

  lg = toggleArcadeReady(lg, adminClub.id, 'prep', lg.totalRounds);
  assert.equal(lg.status, 'active', 'Final round must wait for explicit Admin close after N/N Ready');
  assert.equal(lg.currentSeason, 1);
  assert.equal(lg.arcadeReadyClubIds?.length, 2);

  // Admin explicitly closes Season 1 -> transitions cleanly to offseason + Season 2
  lg = advanceArcadePhase(lg, 'prep', lg.totalRounds, Date.now(), true);
  assert.equal(lg.status, 'offseason');
  assert.equal(lg.currentSeason, 2);
  assert.deepEqual(lg.arcadeReadyClubIds, []);

  // Mode switching is allowed again during offseason (between seasons)
  const switchedOffseason = setLeagueGameMode(lg, 'classic');
  assert.equal(switchedOffseason.gameMode, 'classic', 'Should allow mode switch in offseason');
});

test('League membership lifecycle: leave in lobby vs active (Bot IA), admin transfer, 0-human auto-delete safeguard', () => {
  // 1. Create league with Admin + 2 friends in lobby
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Permanencia',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_admin',
    managerName: 'Rubén',
    clubName: 'Real Barrio',
    shortName: 'RBA',
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
    crestShape: 'hexagon',
    crestPattern: 'sash',
  });
  lg = requestJoinLeague(lg, 'u_ana', 'Ana', 'Estrella Verde', '#1D4ED8', '#FFFFFF', {
    shortName: 'EVF',
    crestShape: 'medallion',
    crestPattern: 'stripes',
  });
  lg = requestJoinLeague(lg, 'u_carlos', 'Carlos', 'Rayo Norte', '#B91C1C', '#FDE047', {
    shortName: 'RNO',
    crestShape: 'english',
    crestPattern: 'chevron',
  });

  const pendingAna = lg.clubs.find((c) => c.userId === 'u_ana')!;
  const pendingCarlos = lg.clubs.find((c) => c.userId === 'u_carlos')!;
  assert.equal(pendingAna.crestShape, 'medallion');
  assert.equal(pendingAna.crest?.shape, 'medallion');
  assert.equal(pendingAna.crestPattern, 'stripes');
  assert.equal(pendingAna.shortName, 'EVF');

  lg = approvePendingMember(lg, pendingAna.id);
  lg = approvePendingMember(lg, pendingCarlos.id);
  assert.equal(countHumanManagers(lg), 3);

  // 2. Non-admin leaving during lobby removes their club & players completely
  const leaveLobby = leaveLeague(lg, 'u_carlos');
  assert.equal(leaveLobby.changed, true);
  assert.equal(leaveLobby.shouldDeleteLeague, false);
  assert.equal(leaveLobby.convertedToBot, false);
  assert.equal(leaveLobby.league.clubs.some((c) => c.userId === 'u_carlos'), false);
  assert.equal(leaveLobby.league.players.some((p) => p.ownerClubId === pendingCarlos.id), false);
  assert.equal(countHumanManagers(leaveLobby.league), 2);
  lg = leaveLobby.league;

  // 3. Start season -> active
  lg = startLeagueSeason(lg);
  assert.equal(lg.status, 'active');

  // Admin cannot leave without selecting a human successor when other humans exist
  const blockedAdminLeave = leaveLeague(lg, 'u_admin');
  assert.equal(blockedAdminLeave.changed, false);

  // Admin transfers role & leaves in one atomic step during active season -> club becomes Bot IA preserving squad & matches
  const adminClubId = lg.clubs.find((c) => c.userId === 'u_admin')!.id;
  const anaClubId = lg.clubs.find((c) => c.userId === 'u_ana')!.id;
  const adminPlayersBefore = lg.players.filter((p) => p.ownerClubId === adminClubId).length;
  const adminMatchesBefore = lg.matches.filter(
    (m) => m.homeClubId === adminClubId || m.awayClubId === adminClubId
  ).length;

  const adminLeave = leaveLeague(lg, 'u_admin', anaClubId);
  assert.equal(adminLeave.changed, true);
  assert.equal(adminLeave.shouldDeleteLeague, false);
  assert.equal(adminLeave.convertedToBot, true);
  assert.equal(adminLeave.newAdminId, 'u_ana');
  assert.equal(adminLeave.league.adminId, 'u_ana');

  const convertedClub = adminLeave.league.clubs.find((c) => c.id === adminClubId)!;
  assert.equal(convertedClub.isBot, true);
  assert.equal(convertedClub.userId, null);
  assert.equal(convertedClub.clubName, 'Real Barrio');
  assert.equal(
    adminLeave.league.players.filter((p) => p.ownerClubId === adminClubId).length,
    adminPlayersBefore
  );
  assert.equal(
    adminLeave.league.matches.filter((m) => m.homeClubId === adminClubId || m.awayClubId === adminClubId)
      .length,
    adminMatchesBefore
  );
  assert.equal(countHumanManagers(adminLeave.league), 1);

  // 4. Explicit standalone transferLeagueAdmin rejects bots and transfers cleanly to humans
  const botClub = adminLeave.league.clubs.find((c) => c.isBot)!;
  assert.equal(transferLeagueAdmin(adminLeave.league, 'u_ana', botClub.id), adminLeave.league);

  // 5. Last remaining human leaves -> triggers 0-human auto-delete safeguard
  const lastLeave = leaveLeague(adminLeave.league, 'u_ana');
  assert.equal(lastLeave.changed, true);
  assert.equal(lastLeave.shouldDeleteLeague, true);
  assert.equal(countHumanManagers(lastLeave.league), 0);
});

test('Club identity editing: allowed in lobby/offseason, locked in active, and legacy crest migration backfills defaults', () => {
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Escudos',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_admin',
    managerName: 'Rubén',
    clubName: 'Barrio FC',
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
  });
  lg = requestJoinLeague(lg, 'u_ana', 'Ana', 'Club Ana', '#1D4ED8', '#FFFFFF');
  const anaPending = lg.clubs.find((c) => c.userId === 'u_ana')!;
  lg = approvePendingMember(lg, anaPending.id);

  // 1. Non-admin CAN edit their own club in lobby (full modular ClubCrestConfig)
  lg = updateClubIdentity(lg, 'u_ana', {
    clubName: 'Atlético Estrella',
    shortName: 'AES',
    primaryColor: '#6D28D9',
    secondaryColor: '#FACC15',
    crest: {
      shape: 'diamond',
      pattern: 'checker',
      accentColor: 'gold',
      stars: 2,
      crown: 'royal',
      frame: 'laurel',
      doubleBorder: true,
      textBanner: 'ribbon',
      emblem: 'lion',
    },
  });
  const anaUpdated = lg.clubs.find((c) => c.userId === 'u_ana')!;
  assert.equal(anaUpdated.clubName, 'Atlético Estrella');
  assert.equal(anaUpdated.shortName, 'AES');
  assert.equal(anaUpdated.primaryColor, '#6D28D9');
  assert.equal(anaUpdated.secondaryColor, '#FACC15');
  assert.equal(anaUpdated.crestShape, 'diamond');
  assert.equal(anaUpdated.crestPattern, 'checker');
  assert.equal(anaUpdated.crest?.crown, 'royal');
  assert.equal(anaUpdated.crest?.stars, 2);
  assert.equal(anaUpdated.crest?.emblem, 'lion');

  // Survives Firestore compact v4 pack/unpack cleanly
  const unpacked = unpackStateSnapshot(packStateSnapshot(lg))!;
  const anaRestored = unpacked.clubs.find((c) => c.userId === 'u_ana')!;
  assert.equal(anaRestored.crest?.shape, 'diamond');
  assert.equal(anaRestored.crest?.pattern, 'checker');
  assert.equal(anaRestored.crest?.crown, 'royal');
  assert.equal(anaRestored.crest?.frame, 'laurel');
  assert.equal(anaRestored.crest?.emblem, 'lion');

  // 2. Start season -> editing is strictly blocked during 'active'
  lg = startLeagueSeason(lg);
  const blockedEdit = updateClubIdentity(lg, 'u_ana', {
    clubName: 'Nombre Prohibido',
    shortName: 'PRO',
    primaryColor: '#DC2626',
    secondaryColor: '#FFFFFF',
    crestShape: 'banner',
    crestPattern: 'cross',
  });
  assert.equal(blockedEdit, lg);
  assert.equal(lg.clubs.find((c) => c.userId === 'u_ana')!.clubName, 'Atlético Estrella');

  // 3. Offseason -> editing is allowed again
  const offseasonLg: LeagueState = { ...lg, status: 'offseason' };
  const editedOffseason = updateClubIdentity(offseasonLg, 'u_admin', {
    clubName: 'Barrio Campeón',
    shortName: 'BCA',
    primaryColor: '#111827',
    secondaryColor: '#38BDF8',
    crest: {
      shape: 'banner',
      pattern: 'cross',
      accentColor: 'silver',
      stars: 1,
      crown: 'mural',
      frame: 'none',
      doubleBorder: true,
      textBanner: 'capsule',
      emblem: 'anchor',
    },
  });
  const adminAfter = editedOffseason.clubs.find((c) => c.userId === 'u_admin')!;
  assert.equal(adminAfter.clubName, 'Barrio Campeón');
  assert.equal(adminAfter.crest?.shape, 'banner');
  assert.equal(adminAfter.crest?.pattern, 'cross');
  assert.equal(adminAfter.crest?.accentColor, 'silver');

  // 4. Legacy club with old 8-shape / 8-pattern IDs (circle/oval/half-v/half-h/diagonal/checkered) migrates 1-to-1 without losing colors
  const legacyNoCrest: LeagueState = {
    ...editedOffseason,
    clubs: editedOffseason.clubs.map((c, idx) => {
      const clone = { ...c } as Record<string, unknown>;
      delete clone.crest;
      if (idx === 0) {
        delete clone.crestShape;
        delete clone.crestPattern;
      } else if (idx === 1) {
        clone.crestShape = 'circle';
        clone.crestPattern = 'diagonal';
      } else if (idx === 2) {
        clone.crestShape = 'oval';
        clone.crestPattern = 'checkered';
      } else if (idx === 3) {
        clone.crestShape = 'classic';
        clone.crestPattern = 'half-v';
      } else if (idx === 4) {
        clone.crestShape = 'english';
        clone.crestPattern = 'half-h';
      }
      return clone as unknown as (typeof editedOffseason.clubs)[number];
    }),
  };
  const migrated = migrateLeagueState(legacyNoCrest);
  const migratedAdmin = migrated.clubs[0];
  assert.equal(migratedAdmin.primaryColor, '#111827');
  assert.equal(migratedAdmin.secondaryColor, '#38BDF8');
  assert.equal(migratedAdmin.crest?.shape, 'classic');
  assert.equal(migratedAdmin.crest?.pattern, 'solid');
  assert.equal(migratedAdmin.crest?.doubleBorder, true);
  assert.equal(migratedAdmin.crest?.textBanner, 'horizontal');

  assert.equal(migrated.clubs[1].crest?.shape, 'medallion');
  assert.equal(migrated.clubs[1].crest?.pattern, 'sash');
  assert.equal(migrated.clubs[2].crest?.shape, 'italian');
  assert.equal(migrated.clubs[2].crest?.pattern, 'checker');
  assert.equal(migrated.clubs[3].crest?.pattern, 'half_v');
  assert.equal(migrated.clubs[4].crest?.pattern, 'half_h');
});

test('Modular ClubCrestConfig catalog: 20 shapes, 20 patterns, 8 reference presets, legacy normalizers, and balanced randomizer', () => {
  assert.equal(CREST_SHAPES.length, 20);
  assert.equal(CREST_PATTERNS.length, 20);
  assert.equal(new Set(CREST_SHAPES.map((s) => s.id)).size, 20);
  assert.equal(new Set(CREST_PATTERNS.map((p) => p.id)).size, 20);

  // Legacy 1-to-1 normalization
  assert.equal(normalizeCrestShape('circle'), 'medallion');
  assert.equal(normalizeCrestShape('oval'), 'italian');
  assert.equal(normalizeCrestShape('unknown_shape'), 'classic');
  assert.equal(normalizeCrestPattern('half-v'), 'half_v');
  assert.equal(normalizeCrestPattern('half-h'), 'half_h');
  assert.equal(normalizeCrestPattern('diagonal'), 'sash');
  assert.equal(normalizeCrestPattern('checkered'), 'checker');
  assert.equal(normalizeCrestPattern('unknown_pat'), 'solid');

  // Strict sanitization rejects invalid fields and falls back cleanly
  const sanitizedBad = sanitizeClubCrestConfig({
    shape: 'invalid' as never,
    pattern: 'diagonal' as never,
    stars: 99 as never,
    crown: 'emperor' as never,
    frame: 'fire' as never,
    accentColor: 'neon' as never,
    textBanner: 'floating' as never,
    emblem: 'dragon' as never,
  });
  assert.equal(sanitizedBad.shape, 'classic');
  assert.equal(sanitizedBad.pattern, 'sash');
  assert.equal(sanitizedBad.stars, 0);
  assert.equal(sanitizedBad.crown, 'none');
  assert.equal(sanitizedBad.frame, 'none');
  assert.equal(sanitizedBad.accentColor, 'gold');
  assert.equal(sanitizedBad.textBanner, 'horizontal');
  assert.equal(sanitizedBad.emblem, 'none');

  // All 8 reference presets (RBB, SOL, NOR, COR, EST, REY, MAR, FOR) validate cleanly
  assert.equal(REFERENCE_CREST_PRESETS.length, 8);
  assert.deepEqual(
    REFERENCE_CREST_PRESETS.map((p) => p.shortName),
    ['RBB', 'SOL', 'NOR', 'COR', 'EST', 'REY', 'MAR', 'FOR']
  );
  for (const preset of REFERENCE_CREST_PRESETS) {
    assert.ok(isValidCrestShape(preset.crest.shape));
    assert.ok(isValidCrestPattern(preset.crest.pattern));
    assert.deepEqual(sanitizeClubCrestConfig(preset.crest), preset.crest);
  }

  // Balanced randomizer produces valid, non-identical primary/secondary colors and valid crest config
  const rng = createSeededRng('crest_random_qa');
  for (let i = 0; i < 20; i++) {
    const r = buildBalancedRandomCrest(rng);
    assert.notEqual(r.primaryColor.toLowerCase(), r.secondaryColor.toLowerCase());
    assert.deepEqual(sanitizeClubCrestConfig(r.crest), r.crest);
  }
});

test('ClubCrest SVG engine renders all 8 reference presets at 20/48/96px, 20 shapes, 20 patterns, 9 emblems without NaN, collisions or ornament duplication', () => {
  // 1. All 8 reference presets (RBB, SOL, NOR, COR, EST, REY, MAR, FOR) at 20px, 48px, 96px
  for (const preset of REFERENCE_CREST_PRESETS) {
    for (const size of [20, 48, 96]) {
      const svg = renderToStaticMarkup(
        React.createElement(ClubCrest, {
          primaryColor: preset.primaryColor,
          secondaryColor: preset.secondaryColor,
          shortName: preset.shortName,
          crest: preset.crest,
          size,
        })
      );
      assert.ok(svg.startsWith('<svg '), `${preset.shortName}@${size} must render <svg>`);
      assert.ok(!svg.includes('NaN'), `${preset.shortName}@${size} must not contain NaN`);
      assert.ok(!svg.includes('undefined'), `${preset.shortName}@${size} must not contain undefined`);
      assert.ok(svg.includes(preset.shortName), `${preset.shortName}@${size} must render monogram`);

      if (size === 20) {
        assert.ok(
          !svg.includes('stroke-width="1.45"'),
          `${preset.shortName}@20 must simplify by hiding inner double-border line`
        );
      } else {
        const hasOrnaments =
          preset.crest.crown !== 'none' ||
          preset.crest.stars > 0 ||
          preset.crest.frame !== 'none' ||
          preset.crest.textBanner === 'ribbon';
        if (hasOrnaments) {
          assert.ok(
            svg.includes('viewBox="-26 -35 152 148"'),
            `${preset.shortName}@${size} must reserve wide viewBox margin`
          );
        }
      }
    }
  }

  // 2. All 20 shapes, 20 patterns, 9 emblems render cleanly
  for (const s of CREST_SHAPES) {
    const svg = renderToStaticMarkup(
      React.createElement(ClubCrest, {
        primaryColor: '#15803D',
        secondaryColor: '#F8FAFC',
        shortName: 'GOL',
        crest: { ...DEFAULT_CLUB_CREST_CONFIG, shape: s.id },
        size: 64,
      })
    );
    assert.ok(!svg.includes('NaN'), `Shape ${s.id} must not contain NaN`);
  }
  for (const p of CREST_PATTERNS) {
    const svg = renderToStaticMarkup(
      React.createElement(ClubCrest, {
        primaryColor: '#B91C1C',
        secondaryColor: '#F8FAFC',
        shortName: 'GOL',
        crest: { ...DEFAULT_CLUB_CREST_CONFIG, pattern: p.id },
        size: 64,
      })
    );
    assert.ok(!svg.includes('NaN'), `Pattern ${p.id} must not contain NaN`);
  }
  for (const e of CREST_EMBLEMS) {
    const svg = renderToStaticMarkup(
      React.createElement(ClubCrest, {
        primaryColor: '#1E3A8A',
        secondaryColor: '#FDE047',
        shortName: 'GOL',
        crest: { ...DEFAULT_CLUB_CREST_CONFIG, emblem: e.id },
        size: 64,
      })
    );
    assert.ok(!svg.includes('NaN'), `Emblem ${e.id} must not contain NaN`);
  }

  // 3. Unique clipPath IDs when multiple crests mount simultaneously
  const multiSvg = renderToStaticMarkup(
    React.createElement(
      'div',
      null,
      REFERENCE_CREST_PRESETS.map((p) =>
        React.createElement(ClubCrest, {
          key: p.shortName,
          primaryColor: p.primaryColor,
          secondaryColor: p.secondaryColor,
          shortName: p.shortName,
          crest: p.crest,
          size: 64,
        })
      )
    )
  );
  const clipIds = Array.from(multiSvg.matchAll(/<clipPath id="([^"]+)"/g)).map((m) => m[1]);
  assert.equal(clipIds.length, 8);
  assert.equal(new Set(clipIds).size, 8);

  // 4. Anti-duplication: laurel_medallion + laurel frame renders exactly 2 laurel stems (not 4)
  const singleLaurel = renderToStaticMarkup(
    React.createElement(ClubCrest, {
      primaryColor: '#1D4ED8',
      secondaryColor: '#F8FAFC',
      shortName: 'LAU',
      crest: { ...DEFAULT_CLUB_CREST_CONFIG, shape: 'laurel_medallion', frame: 'laurel' },
      size: 80,
    })
  );
  assert.equal(Array.from(singleLaurel.matchAll(/stroke-width="2\.2"/g)).length, 2);

  // 5. Anti-duplication: ribbon_shield + ribbon banner reuses integrated bottom scroll cleanly
  const singleRibbon = renderToStaticMarkup(
    React.createElement(ClubCrest, {
      primaryColor: '#15803D',
      secondaryColor: '#F8FAFC',
      shortName: 'CNT',
      crest: { ...DEFAULT_CLUB_CREST_CONFIG, shape: 'ribbon_shield', textBanner: 'ribbon' },
      size: 80,
    })
  );
  assert.ok(singleRibbon.includes('CNT'));
  assert.ok(!singleRibbon.includes('M 8 42 Q 50 30 92 42'));
});

test('Market 1:1 round sync (Classic 1 & 2/day), deferred CPU sales anti-exploit, deferred Bot direct offers & committed budget, and specific position + budget filters', () => {
  // 1. Classic Mode (both 1 and 2 matches/day): settling a round automatically closes & rotates the market in the same cycle
  for (const matchesPerDay of [1, 2] as const) {
    let lg = createNewLeagueLobby({
      leagueName: `Liga Clásica ${matchesPerDay}/día`,
      gameMode: 'classic',
      maxTeams: 10,
      matchesPerDay,
      marketSize: 16,
      adminId: 'u_admin',
      managerName: 'Rubén',
      clubName: 'Barrio FC',
      primaryColor: '#15803D',
      secondaryColor: '#FDE047',
    });
    lg = startLeagueSeason(lg);
    const myClub = lg.clubs.find((c) => c.userId === 'u_admin')!;
    const freeAgentBefore = lg.players
      .filter((p) => p.ownerClubId === null)
      .sort((a, b) => a.marketValue - b.marketValue)[0];
    const freeIdsBefore = new Set(lg.players.filter((p) => p.ownerClubId === null).map((p) => p.id));

    // Place a winning blind bid before Round 1 settles
    lg = placeBlindMarketBid(lg, myClub.id, freeAgentBefore.id, freeAgentBefore.marketValue + 50_000);
    assert.equal(lg.marketBids.length, 1);

    // Settling Round 1 must resolve the blind bid & rotate free agents atomically
    lg = startCurrentRoundMatches(lg);
    lg = completeCurrentRound(lg);
    assert.equal(lg.currentRound, 2);
    assert.equal(lg.marketBids.length, 0, 'Market bids must be cleared on round settlement');
    const signed = lg.players.find((p) => p.id === freeAgentBefore.id);
    assert.ok(signed && signed.ownerClubId !== null, 'Bid player must be resolved on round settlement');
    const freeIdsAfter = lg.players.filter((p) => p.ownerClubId === null).map((p) => p.id);
    assert.equal(freeIdsAfter.length, 16);
    assert.ok(
      freeIdsAfter.every((id) => !freeIdsBefore.has(id)),
      'Market free agents must rotate cleanly on round settlement'
    );
  }

  // 2. Deferred CPU sales & anti-exploit on reject
  let lg = createDemoLeagueState('u_mkt_ux', 'Rubén', 'mkt_deferred_seed');
  const myClub = lg.clubs.find((c) => c.userId === 'u_mkt_ux')!;
  const myPlayer = lg.players.find((p) => p.ownerClubId === myClub.id)!;

  lg = togglePlayerForSale(lg, myClub.id, myPlayer.id);
  const afterList = lg.players.find((p) => p.id === myPlayer.id)!;
  assert.equal(afterList.isForSale, true);
  assert.equal(afterList.cpuOfferAmount, null, 'Must NOT generate instant CPU offer on toggleForSale');

  // Market close generates CPU offer
  lg = resolveDailyMarketAndRotate(lg);
  const afterClose = lg.players.find((p) => p.id === myPlayer.id)!;
  assert.ok(afterClose.cpuOfferAmount && afterClose.cpuOfferAmount > 0);

  // Rejecting CPU offer clears it without regenerating immediately (anti-exploit)
  lg = respondCpuOffer(lg, myClub.id, myPlayer.id, false);
  const afterReject = lg.players.find((p) => p.id === myPlayer.id)!;
  assert.equal(afterReject.isForSale, true);
  assert.equal(afterReject.cpuOfferAmount, null, 'Rejecting CPU offer must NOT generate a new instant offer');

  // Next market close generates a fresh CPU offer again
  lg = resolveDailyMarketAndRotate(lg);
  const afterSecondClose = lg.players.find((p) => p.id === myPlayer.id)!;
  assert.ok(afterSecondClose.cpuOfferAmount && afterSecondClose.cpuOfferAmount > 0);

  // 3. Deferred Bot direct offers: pending -> update delta -> cancel -> re-offer -> resolve on market close
  const botClub = lg.clubs.find((c) => c.isBot)!;
  const botPlayers = lg.players
    .filter((p) => p.ownerClubId === botClub.id)
    .sort((a, b) => a.marketValue - b.marketValue);
  const targetA = botPlayers[0];
  const targetB = botPlayers[1];

  // Ensure buyer has plenty of budget for clean math
  lg = {
    ...lg,
    clubs: lg.clubs.map((c) => (c.id === myClub.id ? { ...c, budget: 3_000_000 } : c)),
  };
  const buyerBefore = lg.clubs.find((c) => c.id === myClub.id)!;

  // Lowball offer to Bot stays pending (NOT instantly rejected!)
  lg = sendDirectTransferOffer(lg, myClub.id, botClub.id, targetA.id, 100_000);
  const offerA = lg.transferOffers.find(
    (o) => o.fromClubId === myClub.id && o.playerId === targetA.id && o.status === 'pending'
  )!;
  assert.ok(offerA, 'Offer to AI Bot must stay pending until market close');
  assert.equal(getClubCommittedDirectOffers(lg.transferOffers, myClub.id), 100_000);
  assert.equal(
    getClubAvailableBidBudget(buyerBefore, lg.marketBids, undefined, lg.transferOffers),
    2_900_000
  );

  // Updating the same offer recalculates ONLY the difference (zero double-locking)
  lg = sendDirectTransferOffer(lg, myClub.id, botClub.id, targetA.id, 2_800_000);
  const pendingForA = lg.transferOffers.filter(
    (o) => o.fromClubId === myClub.id && o.playerId === targetA.id && o.status === 'pending'
  );
  assert.equal(pendingForA.length, 1, 'Must keep strictly 1 active pending offer per player');
  assert.equal(pendingForA[0].amount, 2_800_000);
  assert.equal(getClubCommittedFunds(lg.marketBids, lg.transferOffers, myClub.id), 2_800_000);

  // Cancelling releases funds immediately
  lg = cancelDirectTransferOffer(lg, pendingForA[0].id, myClub.id);
  assert.equal(getClubCommittedDirectOffers(lg.transferOffers, myClub.id), 0);
  assert.equal(
    getClubAvailableBidBudget(buyerBefore, lg.marketBids, undefined, lg.transferOffers),
    3_000_000
  );

  // Send 1 lowball offer (targetA) and 1 strong offer (targetB) -> resolve on market close
  const strongAmt = Math.round((targetB.marketValue * 1.3) / 10_000) * 10_000;
  lg = sendDirectTransferOffer(lg, myClub.id, botClub.id, targetA.id, 10_000);
  lg = sendDirectTransferOffer(lg, myClub.id, botClub.id, targetB.id, strongAmt);
  lg = resolveDailyMarketAndRotate(lg);

  const resolvedA = lg.transferOffers.find((o) => o.playerId === targetA.id && o.fromClubId === myClub.id)!;
  const resolvedB = lg.transferOffers.find((o) => o.playerId === targetB.id && o.fromClubId === myClub.id)!;
  assert.equal(resolvedA.status, 'rejected', 'Lowball offer to Bot must be rejected at market close');
  assert.equal(resolvedB.status, 'accepted', 'Fair strong offer to Bot must be accepted at market close');
  assert.equal(lg.players.find((p) => p.id === targetB.id)?.ownerClubId, myClub.id);

  // 4. Combined market filtering by specific position + available budget + min/max range + club-listed players
  const freeAgents = lg.players.filter((p) => p.ownerClubId === null);
  const samplePos = freeAgents[0].position;
  const affordableOnly = filterMarketPlayers(lg.players, {
    line: 'ALL',
    position: samplePos,
    tier: 'ALL',
    withinBudgetOnly: true,
    availableBudget: 2_500_000,
    minPrice: 200_000,
    maxPrice: 2_000_000,
  });
  for (const p of affordableOnly) {
    assert.equal(p.ownerClubId, null);
    assert.equal(p.position, samplePos);
    assert.ok(p.marketValue < 2_500_000);
    assert.ok(p.marketValue >= 200_000 && p.marketValue <= 2_000_000);
  }

  // Club-listed players appear alongside free agents when includeClubListed is enabled
  const listedInMarket = filterMarketPlayers(lg.players, {
    line: 'ALL',
    position: 'ALL',
    tier: 'ALL',
    withinBudgetOnly: false,
    availableBudget: 10_000_000,
    minPrice: null,
    maxPrice: null,
    includeClubListed: true,
    source: 'all',
  });
  assert.ok(
    listedInMarket.some((p) => p.id === myPlayer.id && p.ownerClubId === myClub.id),
    'Club player marked isForSale must appear in Mercado Diario alongside free agents'
  );
  const onlyClubListed = filterMarketPlayers(lg.players, {
    line: 'ALL',
    position: 'ALL',
    tier: 'ALL',
    withinBudgetOnly: false,
    availableBudget: 10_000_000,
    minPrice: null,
    maxPrice: null,
    includeClubListed: true,
    source: 'listed',
  });
  assert.ok(onlyClubListed.length >= 1);
  assert.ok(onlyClubListed.every((p) => p.ownerClubId !== null && p.isForSale));
});

test('Round-synced 1:1 training (Classic 1 & 2/day + Arcade), idempotency, practice mode / manual market guard, and legacy ISO migration', () => {
  // 1. Classic Mode (both 1 and 2 matches/day): settling a round resolves Match + Market + Training atomically & resets attempts to 0/3
  for (const matchesPerDay of [1, 2] as const) {
    let lg = createNewLeagueLobby({
      leagueName: `Entreno J1 ${matchesPerDay}/d`,
      gameMode: 'classic',
      maxTeams: 10,
      matchesPerDay,
      marketSize: 16,
      adminId: 'u_solo',
      managerName: 'Rubén',
      clubName: 'FC Único',
      primaryColor: '#15803D',
      secondaryColor: '#FFFFFF',
    });

    // In lobby (preseason): Practice mode — minigames don't record competitive scores or apply penalties
    const myLobbyClub = lg.clubs[0];
    const playersBeforeLobby = JSON.stringify(lg.players);
    lg = recordMinigameAttempt(lg, myLobbyClub.id, 'ataque', 500);
    assert.equal(lg.minigameScores.length, 0, 'Lobby practice must not record competitive minigameScores');
    lg = resolveRoundTraining(lg);
    assert.equal(JSON.stringify(lg.players), playersBeforeLobby, 'Lobby must never apply training stats or penalties');

    // Manual market rotation IS allowed in lobby
    const lobbyMarketBefore = new Set(lg.players.filter((p) => p.ownerClubId === null).map((p) => p.id));
    lg = resolveManualMarketAndRotate(lg);
    const lobbyMarketAfter = lg.players.filter((p) => p.ownerClubId === null).map((p) => p.id);
    if (lobbyMarketBefore.size > 0) {
      assert.ok(lobbyMarketAfter.some((id) => !lobbyMarketBefore.has(id)));
    }

    // Start season -> active
    lg = startLeagueSeason(lg);
    const myClub = lg.clubs.find((c) => c.userId === 'u_solo')!;
    const r1Key = getTrainingRoundKey(lg.currentSeason, lg.currentRound);
    assert.equal(r1Key, 'T1-J1');

    // Manual market rotation MUST be blocked during active season
    const activeMarketBefore = lg.players.filter((p) => p.ownerClubId === null).map((p) => p.id);
    const manualBlocked = resolveManualMarketAndRotate(lg);
    assert.deepEqual(
      manualBlocked.players.filter((p) => p.ownerClubId === null).map((p) => p.id),
      activeMarketBefore,
      'Manual market close must be a strict no-op while league.status === active'
    );

    // Single-human safeguard: play 'ataque' (>0 => +1 base main pos only), skip 'porteria' (0 => 0, no -1 penalty)
    const strikerBefore = lg.players.find((p) => p.ownerClubId === myClub.id && p.position === 'DC')!;
    const gkBefore = lg.players.find((p) => p.ownerClubId === myClub.id && p.position === 'POR')!;
    const strikerAtkBefore = strikerBefore.stats.atk;
    const gkStatBefore = gkBefore.stats.gk;

    lg = recordMinigameAttempt(lg, myClub.id, 'ataque', 410);
    lg = recordMinigameAttempt(lg, myClub.id, 'ataque', 520);
    const r1Entry = lg.minigameScores.find(
      (s) => s.clubId === myClub.id && s.date === r1Key && s.type === 'ataque'
    )!;
    assert.equal(r1Entry.attemptsUsed, 2);
    assert.equal(r1Entry.bestScore, 520);

    // Place a blind bid too to prove Match + Market + Training settle in ONE atomic call
    const freeTarget = lg.players
      .filter((p) => p.ownerClubId === null && p.marketValue + 50_000 <= myClub.budget)
      .sort((a, b) => a.marketValue - b.marketValue)[0];
    lg = placeBlindMarketBid(lg, myClub.id, freeTarget.id, freeTarget.marketValue + 50_000);

    lg = startCurrentRoundMatches(lg);
    lg = completeCurrentRound(lg);

    assert.equal(lg.currentRound, 2);
    assert.equal(lg.lastSettledTrainingKey, 'T1-J1');
    assert.equal(lg.marketBids.length, 0, 'Market bids resolved atomically with round settlement');
    assert.ok(
      lg.feed.some((f) => f.category === 'training' && f.message.includes('Entreno Jornada 1 aplicado')),
      'League feed must log round training summary'
    );

    // Single-human safeguard assertions:
    // - Played 'ataque' => striker gains >= 0 (+1 or +2 if <23; 0 possible only if veteran >=30)
    // - Skipped 'porteria' => goalkeeper keeps EXACT same GK stat (zero -1 penalty!)
    const strikerAfter = lg.players.find((p) => p.id === strikerBefore.id)!;
    const gkAfter = lg.players.find((p) => p.id === gkBefore.id)!;
    assert.ok(strikerAfter.stats.atk >= strikerAtkBefore, 'Playing ataque must never reduce ATK');
    assert.equal(gkAfter.stats.gk, gkStatBefore, 'Skipping porteria must NOT subtract -1 GK');

    // Next round (T1-J2) starts cleanly at 0/3 attempts
    const r2Key = getTrainingRoundKey(lg.currentSeason, lg.currentRound);
    assert.equal(r2Key, 'T1-J2');
    assert.equal(
      lg.minigameScores.filter((s) => s.clubId === myClub.id && s.date === r2Key).length,
      0,
      'Round 2 must start with fresh 0/3 training attempts'
    );

    // 2. Strict idempotency: calling resolveRoundTraining again for T1-J1 does NOTHING
    const playersAfterR1 = JSON.stringify(lg.players);
    const feedCountAfterR1 = lg.feed.length;
    const duplicate = resolveRoundTraining(lg, 1, 1);
    assert.equal(JSON.stringify(duplicate.players), playersAfterR1, 'Idempotent guard must prevent double stat apply');
    assert.equal(duplicate.feed.length, feedCountAfterR1, 'Idempotent guard must not duplicate feed entries');
  }

  // 3. Arcade Mode: settling round via Ready-Check marks lastSettledTrainingKey cleanly without spurious -1 penalties
  let arc = createNewLeagueLobby({
    leagueName: 'Arcade Sync Test',
    gameMode: 'arcade',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_a1',
    managerName: 'Rubén',
    clubName: 'Arcade FC',
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
  });
  arc = startLeagueSeason(arc);
  const arcClub = arc.clubs.find((c) => c.userId === 'u_a1')!;
  arc = toggleArcadeReady(arc, arcClub.id, 'prep', 1, 10_000);
  assert.equal(arc.currentRound, 2);
  assert.equal(getArcadeRoundPhase(arc), 'prep');
  assert.equal(arc.lastSettledTrainingKey, 'T1-J1');
  assert.ok(
    !arc.feed.some((f) => f.message.includes('Penalizados (-1)')),
    'Arcade Mode with disabled minigames must not apply spurious -1 penalties'
  );

  // 4. Retrocompatible legacy migration: ISO YYYY-MM-DD minigameScores migrate to T{season}-J{round}
  const activeForMigration = startLeagueSeason(
    createNewLeagueLobby({
      leagueName: 'Liga Migración Entreno',
      gameMode: 'classic',
      maxTeams: 10,
      matchesPerDay: 1,
      marketSize: 16,
      adminId: 'u_mig',
      managerName: 'Rubén',
      clubName: 'Club Mig',
      primaryColor: '#15803D',
      secondaryColor: '#FFFFFF',
    })
  );
  const migClub = activeForMigration.clubs.find((c) => c.userId === 'u_mig')!;
  const legacyWithIsoScores = {
    ...activeForMigration,
    currentSeason: 1,
    currentRound: 3,
    activeDate: '2026-12-06',
    minigameScores: [
      { clubId: migClub.id, date: '2026-12-05', type: 'regate' as const, bestScore: 150, attemptsUsed: 2 },
      { clubId: migClub.id, date: '2026-12-06', type: 'ataque' as const, bestScore: 480, attemptsUsed: 2 },
      { clubId: migClub.id, date: '2026-12-06', type: 'porteria' as const, bestScore: 310, attemptsUsed: 1 },
    ],
  };

  const migrated = migrateLeagueState(legacyWithIsoScores);
  assert.equal(
    migrated.minigameScores.some((s) => s.date === '2026-12-06' || s.date === '2026-12-05'),
    false,
    'Legacy ISO dates must be migrated/cleaned'
  );
  const migratedAtk = migrated.minigameScores.find(
    (s) => s.clubId === migClub.id && s.date === 'T1-J3' && s.type === 'ataque'
  );
  const migratedGk = migrated.minigameScores.find(
    (s) => s.clubId === migClub.id && s.date === 'T1-J3' && s.type === 'porteria'
  );
  assert.ok(migratedAtk && migratedAtk.bestScore === 480 && migratedAtk.attemptsUsed === 2);
  assert.ok(migratedGk && migratedGk.bestScore === 310 && migratedGk.attemptsUsed === 1);
});

test('Medical & disciplinary system: 16-player squads, cards/suspensions, age-scaled injuries, knock, auto-subs, proportional stamina, Assistant Coach, 0-3 forfeit, CPU discount & season reset', () => {
  // 1. New league generates 16 players per club; legacy 14-player league migrates medical/disciplinary defaults intact
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Médica',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_med',
    managerName: 'Rubén',
    clubName: 'Real Médico',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  lg = startLeagueSeason(lg);
  const homeClub = lg.clubs[0];
  const awayClub = lg.clubs[1];
  const homeSquad = lg.players.filter((p) => p.ownerClubId === homeClub.id);
  assert.equal(homeSquad.length, 16, 'New leagues must generate 16 players per club (11 starters + 5 bench)');

  const legacy14League: LeagueState = {
    ...lg,
    players: lg.players
      .filter((p) => p.ownerClubId !== homeClub.id)
      .concat(
        homeSquad.slice(0, 14).map((p) => {
          const clone = { ...p };
          delete clone.healthStatus;
          delete clone.injuryRoundsRemaining;
          delete clone.yellowCardsSeason;
          delete clone.suspensionRoundsRemaining;
          return clone;
        })
      ),
  };
  const migrated14 = migrateLeagueState(legacy14League);
  const migratedHome14 = migrated14.players.filter((p) => p.ownerClubId === homeClub.id);
  assert.equal(migratedHome14.length, 14, 'Existing 14-player leagues must keep their 14 players untouched');
  for (const p of migratedHome14) {
    assert.equal(p.healthStatus, 'healthy');
    assert.equal(p.injuryRoundsRemaining, 0);
    assert.equal(p.yellowCardsSeason, 0);
    assert.equal(p.suspensionRoundsRemaining, 0);
  }

  // 2. Straight red weighted severity distribution (72% / 18% / 7% / 3%)
  assert.equal(rollStraightRedSuspensionRounds(0.0), 1);
  assert.equal(rollStraightRedSuspensionRounds(0.719), 1);
  assert.equal(rollStraightRedSuspensionRounds(0.72), 2);
  assert.equal(rollStraightRedSuspensionRounds(0.899), 2);
  assert.equal(rollStraightRedSuspensionRounds(0.9), 3);
  assert.equal(rollStraightRedSuspensionRounds(0.969), 3);
  assert.equal(rollStraightRedSuspensionRounds(0.97), 4);
  assert.equal(rollStraightRedSuspensionRounds(0.999), 4);

  // 3. Age recovery multiplier & exact season-ending remaining rounds
  assert.equal(applyAgeRecoveryMultiplier(4, 21), 3); // <=23: round(4 * 0.85) = 3
  assert.equal(applyAgeRecoveryMultiplier(1, 19), 1); // min 1
  assert.equal(applyAgeRecoveryMultiplier(4, 26), 4); // 24-29: x1.00
  assert.equal(applyAgeRecoveryMultiplier(4, 31), 5); // 30-33: ceil(4 * 1.25) = 5
  assert.equal(applyAgeRecoveryMultiplier(4, 35), 6); // >=34: ceil(4 * 1.50) = 6
  assert.equal(applyAgeRecoveryMultiplier(8, 35, 5), 5); // capped to remaining season rounds

  // Season-ending injury roll (r >= 0.985) must equal Math.max(1, totalRounds - currentRound)
  const severeRoll = rollMedicalIncident(() => 0.995, { age: 25 }, 11, 18, false);
  assert.equal(severeRoll.isKnock, false);
  assert.equal(severeRoll.injuryRounds, 7, 'Severe injury at R11 of 18 must be exactly 7 remaining rounds');

  // Knock ('Tocado') applies -12% effective OVR
  const basePlayer = homeSquad[0];
  const healthyEff = getEffectiveOvr({ position: basePlayer.position, ovr: 80, healthStatus: 'healthy' }, basePlayer.position);
  const knockEff = getEffectiveOvr({ position: basePlayer.position, ovr: 80, healthStatus: 'knock' }, basePlayer.position);
  assert.equal(healthyEff, 80);
  assert.equal(knockEff, Math.round(80 * 0.88));

  // 4. Cards (5th yellow -> 1 round + reset; double yellow -> 1 round WITHOUT adding to 5-yellow cycle),
  //    injury auto-sub selection, proportional stamina drain (minutesPlayed / 90), and knock healing at 0 min
  const starterPlayers = homeClub.tactics.starterIds
    .map((id) => homeSquad.find((p) => p.id === id)!)
    .filter(Boolean);
  const benchPlayers = homeClub.tactics.benchIds
    .map((id) => homeSquad.find((p) => p.id === id)!)
    .filter(Boolean);
  const p5thYellow = starterPlayers[1];
  const pDoubleYellow = starterPlayers[2];
  const pInjuredOut = starterPlayers[3];
  const pSubIn = benchPlayers[0]; // bench player
  const pRestedKnock = benchPlayers[1]; // bench player resting with 'knock'
  const pPriorInjured = benchPlayers[2]; // bench player already injured 2 rounds before match

  const customPlayers = lg.players.map((p) => {
    if (p.id === p5thYellow.id) return { ...p, yellowCardsSeason: 4, stamina: 100 };
    if (p.id === pDoubleYellow.id) return { ...p, yellowCardsSeason: 3, stamina: 100 };
    if (p.id === pInjuredOut.id) return { ...p, stamina: 100 };
    if (p.id === pSubIn.id) return { ...p, stamina: 100 };
    if (p.id === pRestedKnock.id) return { ...p, healthStatus: 'knock' as const, injuryType: 'Contusión', stamina: 80 };
    if (p.id === pPriorInjured.id) return { ...p, healthStatus: 'injured' as const, injuryType: 'Sobrecarga', injuryRoundsRemaining: 2, stamina: 80 };
    return p;
  });

  // Verify pickBestInjurySubstitute maximizes effective OVR (with position compatibility)
  const testBench = [
    { ...homeSquad[11], position: 'POR' as Position, ovr: 72, stamina: 100, healthStatus: 'healthy' as const },
    { ...homeSquad[12], position: 'DC' as Position, ovr: 62, stamina: 100, healthStatus: 'healthy' as const },
    { ...homeSquad[13], position: 'DC' as Position, ovr: 62, stamina: 100, healthStatus: 'knock' as const },
  ];
  const chosenSub = pickBestInjurySubstitute(testBench, 'DC');
  assert.equal(chosenSub?.id, homeSquad[12].id, 'Auto-sub must pick healthy natural DC over -50% GK and -12% knocked DC');

  const syntheticMatch = {
    id: 'm_synth_med',
    season: 1,
    round: 1,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    scheduledAt: Date.now(),
    status: 'live' as const,
    homeScore: 1,
    awayScore: 0,
    lineups: {
      home: homeClub.tactics.starterIds.slice(0, 11),
      away: awayClub.tactics.starterIds.slice(0, 11),
    },
    timeline: [
      { minute: 0, kind: 'kickoff' as const, team: 'neutral' as const, ballZone: 0, ballY: 0.5, text: '', homeScore: 0, awayScore: 0 },
      // 5th yellow for p5thYellow
      { minute: 20, kind: 'yellow_card' as const, team: 'home' as const, ballZone: 0, ballY: 0.5, playerId: p5thYellow.id, playerName: p5thYellow.name, text: '', homeScore: 0, awayScore: 0 },
      // Double yellow for pDoubleYellow at min 30 (played 30/90 => loses ~5 stamina; yellowCardsSeason MUST remain 3!)
      { minute: 15, kind: 'yellow_card' as const, team: 'home' as const, ballZone: 0, ballY: 0.5, playerId: pDoubleYellow.id, playerName: pDoubleYellow.name, text: '', homeScore: 0, awayScore: 0 },
      { minute: 30, kind: 'red_card' as const, team: 'home' as const, ballZone: 0, ballY: 0.5, playerId: pDoubleYellow.id, playerName: pDoubleYellow.name, isSecondYellow: true, suspensionRounds: 1, text: '', homeScore: 0, awayScore: 0 },
      // Injury + auto-sub at min 45 (both pInjuredOut and pSubIn play 45/90 => each loses Math.round(14 * 0.5) = 7 stamina!)
      { minute: 45, kind: 'injury' as const, team: 'home' as const, ballZone: 0, ballY: 0.5, playerId: pInjuredOut.id, playerName: pInjuredOut.name, isKnock: false, injuryType: 'Esguince de tobillo', injuryRounds: 3, forcedSub: true, text: '', homeScore: 0, awayScore: 0 },
      { minute: 45, kind: 'substitution' as const, team: 'home' as const, ballZone: 0, ballY: 0.5, playerId: pInjuredOut.id, playerName: pInjuredOut.name, subInPlayerId: pSubIn.id, subInPlayerName: pSubIn.name, slotIndex: 3, text: '', homeScore: 0, awayScore: 0 },
      { minute: 94, kind: 'fulltime' as const, team: 'neutral' as const, ballZone: 0, ballY: 0.5, text: '', homeScore: 1, awayScore: 0 },
    ],
  };

  const settled = applyMatchSettlement(syntheticMatch, lg.clubs, customPlayers, 18);
  const after5th = settled.updatedPlayers.find((p) => p.id === p5thYellow.id)!;
  assert.equal(after5th.yellowCardsSeason, 0, '5th yellow must reset yellowCardsSeason to 0');
  assert.equal(after5th.suspensionRoundsRemaining, 1);
  assert.equal(after5th.suspensionReason, 'yellow_accumulation');

  const afterDouble = settled.updatedPlayers.find((p) => p.id === pDoubleYellow.id)!;
  assert.equal(afterDouble.yellowCardsSeason, 3, 'Double yellow must NOT add to 5-yellow cycle');
  assert.equal(afterDouble.suspensionRoundsRemaining, 1);
  assert.equal(afterDouble.suspensionReason, 'double_yellow');
  assert.equal(afterDouble.stamina, 100 + computeMatchStaminaDelta(30), 'Sent off at 30 min loses proportional stamina');

  const afterInjOut = settled.updatedPlayers.find((p) => p.id === pInjuredOut.id)!;
  const afterSubIn = settled.updatedPlayers.find((p) => p.id === pSubIn.id)!;
  assert.equal(afterInjOut.healthStatus, 'injured');
  assert.equal(afterInjOut.injuryRoundsRemaining, 3);
  assert.equal(afterInjOut.stamina, 100 + computeMatchStaminaDelta(45), 'Subbed off at 45 min loses half stamina');
  assert.equal(afterSubIn.stamina, 100 + computeMatchStaminaDelta(45), 'Subbed on at 45 min loses half stamina');

  const afterRestedKnock = settled.updatedPlayers.find((p) => p.id === pRestedKnock.id)!;
  assert.equal(afterRestedKnock.healthStatus, 'healthy', 'Tocado rested 0 minutes must heal automatically');
  assert.equal(afterRestedKnock.stamina, 80 + ENERGY_BALANCE.benchRecovery, 'Rested bench player recovers benchRecovery stamina');

  const afterPriorInj = settled.updatedPlayers.find((p) => p.id === pPriorInjured.id)!;
  assert.equal(afterPriorInj.injuryRoundsRemaining, 1, 'Pre-existing injury ticks down by -1 round');

  // Verify v4 snapshot pack/unpack round-trips medical & disciplinary fields losslessly
  const packedMed = packStateSnapshot({ ...lg, players: settled.updatedPlayers });
  const unpackedMed = unpackStateSnapshot(packedMed)!;
  const unpackedInj = unpackedMed.players.find((p) => p.id === pInjuredOut.id)!;
  assert.equal(unpackedInj.healthStatus, 'injured');
  assert.equal(unpackedInj.injuryType, 'Esguince de tobillo');
  assert.equal(unpackedInj.injuryRoundsRemaining, 3);
  const unpackedSusp = unpackedMed.players.find((p) => p.id === pDoubleYellow.id)!;
  assert.equal(unpackedSusp.suspensionRoundsRemaining, 1);
  assert.equal(unpackedSusp.suspensionReason, 'double_yellow');
  assert.equal(unpackedSusp.yellowCardsSeason, 3);

  // 5. Assistant Coach (Option A), empty slots (7-10 -> OVR 0), and < 7 forfeit (0-3)
  const injuredStarterId = homeClub.tactics.starterIds[0];
  const squadWith1InjuredStarter = homeSquad.map((p) =>
    p.id === injuredStarterId ? { ...p, healthStatus: 'injured' as const, injuryRoundsRemaining: 2 } : p
  );
  const assistantEff = resolveEffectiveMatchLineup(homeClub, squadWith1InjuredStarter);
  assert.equal(assistantEff.isForfeit, false);
  assert.equal(assistantEff.autoReplacements.length, 1, 'Assistant Coach must auto-replace unavailable starter');
  assert.ok(
    assistantEff.slots.every((s) => s !== null && s.player.id !== injuredStarterId),
    'Replaced starter must not remain in effective XI'
  );

  // 9 available players (7 injured out of 16) -> 2 empty null slots counting as 0 OVR
  const squad9Avail = homeSquad.map((p, idx) =>
    idx < 7 ? { ...p, healthStatus: 'injured' as const, injuryRoundsRemaining: 2 } : p
  );
  const eff9 = resolveEffectiveMatchLineup(homeClub, squad9Avail);
  assert.equal(eff9.availableCount, 9);
  assert.equal(eff9.isForfeit, false);
  assert.equal(eff9.slots.filter((s) => s === null).length, 2, '9 available players must leave 2 empty slots');
  assert.ok(
    getEffectiveTeamOvr(eff9.slots.map((s) => s?.player ?? null), homeClub.tactics.formation) <
      getEffectiveTeamOvr(homeSquad.slice(0, 11), homeClub.tactics.formation),
    'Empty slots must count as 0 effective OVR'
  );

  // 6 available players (< 7) -> automatic 0-3 technical forfeit
  const squad6Avail = homeSquad.map((p, idx) =>
    idx < 10 ? { ...p, healthStatus: 'injured' as const, injuryRoundsRemaining: 3 } : p
  );
  const awaySquad = lg.players.filter((p) => p.ownerClubId === awayClub.id);
  const forfeitMatch = simulateDeterministicMatch(
    {
      id: 'm_forfeit_test',
      season: 1,
      round: 2,
      homeClubId: homeClub.id,
      awayClubId: awayClub.id,
      scheduledAt: Date.now(),
      status: 'scheduled',
      homeScore: 0,
      awayScore: 0,
      timeline: [],
    },
    homeClub,
    awayClub,
    squad6Avail,
    awaySquad,
    18
  );
  assert.ok(forfeitMatch.forfeit?.homeForfeit === true);
  assert.equal(forfeitMatch.homeScore, 0);
  assert.equal(forfeitMatch.awayScore, 3);
  assert.equal(forfeitMatch.status, 'finished');

  // 6. CPU offer medical discount by injury rounds & complete season-change reset
  const mv = 1_000_000;
  const healthyOffer = generateCpuOffer(mv, 0.5, { healthStatus: 'healthy', injuryRoundsRemaining: 0 });
  const knockOffer = generateCpuOffer(mv, 0.5, { healthStatus: 'knock', injuryRoundsRemaining: 0 });
  const shortOffer = generateCpuOffer(mv, 0.5, { healthStatus: 'injured', injuryRoundsRemaining: 2 });
  const medOffer = generateCpuOffer(mv, 0.5, { healthStatus: 'injured', injuryRoundsRemaining: 4 });
  const longOffer = generateCpuOffer(mv, 0.5, { healthStatus: 'injured', injuryRoundsRemaining: 8 });
  const severeOffer = generateCpuOffer(mv, 0.5, { healthStatus: 'injured', injuryRoundsRemaining: 14 });
  assert.ok(healthyOffer > knockOffer && knockOffer > shortOffer && shortOffer > medOffer && medOffer > longOffer && longOffer > severeOffer);
  assert.ok(severeOffer >= 30_000, 'CPU offer must keep a reasonable floor (> €0)');

  // Season rollover clears all injuries, suspensions, and yellow cards
  const cleared = clearPlayerMedicalAndDisciplineForNewSeason({
    ...pInjuredOut,
    healthStatus: 'injured',
    injuryType: 'Rotura de ligamento cruzado',
    injuryRoundsRemaining: 12,
    yellowCardsSeason: 4,
    suspensionRoundsRemaining: 3,
    suspensionReason: 'red_direct',
  });
  assert.equal(cleared.healthStatus, 'healthy');
  assert.equal(cleared.injuryRoundsRemaining, 0);
  assert.equal(cleared.injuryType, undefined);
  assert.equal(cleared.yellowCardsSeason, 0);
  assert.equal(cleared.suspensionRoundsRemaining, 0);
  assert.equal(cleared.suspensionReason, undefined);
});

test('Pre-commit edge cases: -1 tick order, 0-3 forfeit recovery & MatchSummaryView SSR, bench knock subbed at 70\', and v2/v3/legacy-v4 unpack', () => {
  let lg = createNewLeagueLobby({
    leagueName: 'Edge QA',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_qa',
    managerName: 'Rubén',
    clubName: 'QA FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  lg = startLeagueSeason(lg);
  const home = lg.clubs[0];
  const away = lg.clubs[1];
  const homeSquad = lg.players.filter((p) => p.ownerClubId === home.id);
  const awaySquad = lg.players.filter((p) => p.ownerClubId === away.id);
  const starters = home.tactics.starterIds.map((id) => homeSquad.find((p) => p.id === id)!);
  const bench = home.tactics.benchIds.map((id) => homeSquad.find((p) => p.id === id)!);

  // EDGE 1 & 3:
  // - Pre-existing 1-round suspension ticks down to 0 (ready next round)
  // - New 1-round straight red earned THIS match MUST remain 1 (NOT 0!)
  // - New 1-round injury earned THIS match MUST remain 1 (NOT 0!)
  // - Bench player with 'knock' who enters as injury sub at min 70 MUST stay 'knock' (NOT healed!) and lose ~20/90 stamina
  const pNewRed1 = starters[1];
  const pNewInj1 = starters[2];
  const pPreSusp1 = bench[0];
  const pBenchKnockSub70 = bench[1];
  const pBenchKnockRested = bench[2];

  const qaPlayers = lg.players.map((p) => {
    if (p.id === pNewRed1.id || p.id === pNewInj1.id) return { ...p, stamina: 100 };
    if (p.id === pPreSusp1.id) {
      return { ...p, suspensionRoundsRemaining: 1, suspensionReason: 'red_direct' as const };
    }
    if (p.id === pBenchKnockSub70.id) {
      return { ...p, healthStatus: 'knock' as const, injuryType: 'Contusión', stamina: 90 };
    }
    if (p.id === pBenchKnockRested.id) {
      return { ...p, healthStatus: 'knock' as const, injuryType: 'Sobrecarga leve', stamina: 90 };
    }
    return p;
  });

  const qaMatch = {
    id: 'm_qa_edge',
    season: 1,
    round: 1,
    homeClubId: home.id,
    awayClubId: away.id,
    scheduledAt: Date.now(),
    status: 'live' as const,
    homeScore: 0,
    awayScore: 0,
    lineups: {
      home: home.tactics.starterIds.slice(0, 11),
      away: away.tactics.starterIds.slice(0, 11),
    },
    timeline: [
      { minute: 0, kind: 'kickoff' as const, team: 'neutral' as const, ballZone: 0, ballY: 0.5, text: '', homeScore: 0, awayScore: 0 },
      { minute: 60, kind: 'red_card' as const, team: 'home' as const, ballZone: 0, ballY: 0.5, playerId: pNewRed1.id, playerName: pNewRed1.name, isSecondYellow: false, suspensionRounds: 1, text: '', homeScore: 0, awayScore: 0 },
      { minute: 70, kind: 'injury' as const, team: 'home' as const, ballZone: 0, ballY: 0.5, playerId: pNewInj1.id, playerName: pNewInj1.name, isKnock: false, injuryType: 'Sobrecarga', injuryRounds: 1, forcedSub: true, text: '', homeScore: 0, awayScore: 0 },
      { minute: 70, kind: 'substitution' as const, team: 'home' as const, ballZone: 0, ballY: 0.5, playerId: pNewInj1.id, playerName: pNewInj1.name, subInPlayerId: pBenchKnockSub70.id, subInPlayerName: pBenchKnockSub70.name, slotIndex: 2, text: '', homeScore: 0, awayScore: 0 },
      { minute: 94, kind: 'fulltime' as const, team: 'neutral' as const, ballZone: 0, ballY: 0.5, text: '', homeScore: 0, awayScore: 0 },
    ],
  };

  const settledQA = applyMatchSettlement(qaMatch, lg.clubs, qaPlayers, 18);
  const afterNewRed = settledQA.updatedPlayers.find((p) => p.id === pNewRed1.id)!;
  const afterNewInj = settledQA.updatedPlayers.find((p) => p.id === pNewInj1.id)!;
  const afterPreSusp = settledQA.updatedPlayers.find((p) => p.id === pPreSusp1.id)!;
  const afterBenchKnockSub70 = settledQA.updatedPlayers.find((p) => p.id === pBenchKnockSub70.id)!;
  const afterBenchKnockRested = settledQA.updatedPlayers.find((p) => p.id === pBenchKnockRested.id)!;

  assert.equal(afterNewRed.suspensionRoundsRemaining, 1, 'New 1-round red card MUST stay at 1 after match settlement');
  assert.equal(afterNewInj.injuryRoundsRemaining, 1, 'New 1-round injury MUST stay at 1 after match settlement');
  assert.equal(afterPreSusp.suspensionRoundsRemaining, 0, 'Pre-existing 1-round suspension ticks down to 0');
  assert.equal(afterPreSusp.suspensionReason, undefined);
  assert.equal(afterBenchKnockSub70.healthStatus, 'knock', 'Knocked bench sub entering at 70\' (20 min played) MUST NOT auto-heal');
  assert.equal(afterBenchKnockSub70.stamina, 90 + computeMatchStaminaDelta(20), 'Bench sub playing 20 min loses 20/90 stamina');
  assert.equal(afterBenchKnockRested.healthStatus, 'healthy', 'Knocked bench player with 0 min played heals automatically');

  // EDGE 2: 0-3 technical forfeit ticks down -1 on injured/suspended players AND MatchSummaryView renders cleanly
  const forfeitPlayers = lg.players.map((p) => {
    if (p.ownerClubId !== home.id) return p;
    const idx = homeSquad.findIndex((x) => x.id === p.id);
    if (idx < 6) return p; // 6 healthy (< 7 => forfeit!)
    if (idx < 11) {
      return { ...p, healthStatus: 'injured' as const, injuryType: 'Esguince', injuryRoundsRemaining: 1 };
    }
    return { ...p, suspensionRoundsRemaining: 2, suspensionReason: 'red_direct' as const };
  });

  const forfeitSim = simulateDeterministicMatch(
    {
      id: 'm_forfeit_qa',
      season: 1,
      round: 2,
      homeClubId: home.id,
      awayClubId: away.id,
      scheduledAt: Date.now(),
      status: 'scheduled',
      homeScore: 0,
      awayScore: 0,
      timeline: [],
    },
    home,
    away,
    forfeitPlayers.filter((p) => p.ownerClubId === home.id),
    awaySquad,
    18
  );
  assert.equal(forfeitSim.homeScore, 0);
  assert.equal(forfeitSim.awayScore, 3);
  assert.ok(forfeitSim.forfeit?.homeForfeit);

  const settledForfeit = applyMatchSettlement(forfeitSim, lg.clubs, forfeitPlayers, 18);
  const homeAfterForfeit = settledForfeit.updatedPlayers.filter((p) => p.ownerClubId === home.id);
  const recoveredCount = homeAfterForfeit.filter((p) => p.healthStatus === 'healthy' && (p.suspensionRoundsRemaining ?? 0) === 0).length;
  const stillSusp1 = homeAfterForfeit.filter((p) => p.suspensionRoundsRemaining === 1).length;
  assert.equal(recoveredCount, 11, '5 injured players (1 round left) must heal to 0 on 0-3 forfeit (6 + 5 = 11 available)');
  assert.equal(stillSusp1, 5, '5 suspended players (2 rounds left) must tick down to 1 round left on 0-3 forfeit');

  // SSR render MatchSummaryView on a 0-3 forfeit (0 ratings, no MVP) -> must not throw and must show forfeit notice
  const summaryHtml = renderToStaticMarkup(
    React.createElement(MatchSummaryView, {
      match: settledForfeit.updatedMatch,
      homeClub: home,
      awayClub: away,
      homePlayers: homeAfterForfeit,
      awayPlayers: awaySquad,
      myClubId: home.id,
      settledClicked: true,
      canSettle: false,
      onSettleRound: () => {},
      onClose: () => {},
    })
  );
  assert.ok(summaryHtml.includes('Derrota técnica por incomparecencia'), 'MatchSummaryView must show forfeit banner');
  assert.ok(!summaryHtml.includes('NaN'), 'MatchSummaryView forfeit render must contain zero NaN');

  // EDGE 4: syncCodec retrocompatibility — v2, v3, and pre-medical v4 (14/16/17-element tuples without index 17 or '~' prefix)
  const v2Raw = {
    v: 2,
    stateVersion: 5,
    json: JSON.stringify({
      ...lg,
      players: lg.players.map((p) => {
        const stripped = { ...p };
        delete stripped.healthStatus;
        delete stripped.injuryRoundsRemaining;
        delete stripped.yellowCardsSeason;
        delete stripped.suspensionRoundsRemaining;
        return stripped;
      }),
    }),
  };
  const unpackedV2 = unpackStateSnapshot(v2Raw);
  assert.ok(unpackedV2 && unpackedV2.players.length === lg.players.length);
  assert.equal(unpackedV2.players[0].healthStatus, 'healthy');
  assert.equal(unpackedV2.players[0].yellowCardsSeason, 0);

  const { players: _p3, matches: _m3, ...rest3 } = lg;
  const v3Raw = {
    v: 3,
    stateVersion: 6,
    json: JSON.stringify({
      ...rest3,
      _p: lg.players.map((p) => [
        p.id,
        p.ownerClubId ?? '',
        p.name,
        p.position,
        p.avatarSeed,
        p.stats.gk,
        p.stats.def,
        p.stats.pas,
        p.stats.dri,
        p.stats.atk,
        p.ovr,
        p.stamina,
      ]),
      _m: [],
    }),
  };
  const unpackedV3 = unpackStateSnapshot(v3Raw);
  assert.ok(unpackedV3 && unpackedV3.players.length === lg.players.length);
  assert.equal(unpackedV3.players[0].healthStatus, 'healthy');
  assert.equal(unpackedV3.players[0].suspensionRoundsRemaining, 0);

  const v4LegacyRaw = {
    v: 4,
    stateVersion: 7,
    json: JSON.stringify({
      ...rest3,
      _p: lg.players.map((p) => [
        p.id,
        p.ownerClubId ?? '',
        p.name,
        p.position,
        p.avatarSeed, // non-'~' legacy avatarSeed
        p.stats.gk,
        p.stats.def,
        p.stats.pas,
        p.stats.dri,
        p.stats.atk,
        p.ovr,
        p.stamina,
        p.nationality,
        p.age,
      ]),
      _m: [],
    }),
  };
  const unpackedV4Legacy = unpackStateSnapshot(v4LegacyRaw);
  assert.ok(unpackedV4Legacy && unpackedV4Legacy.players.length === lg.players.length);
  assert.equal(unpackedV4Legacy.players[0].avatarSeed, lg.players[0].avatarSeed);
  assert.equal(unpackedV4Legacy.players[0].healthStatus, 'healthy');
  assert.equal(unpackedV4Legacy.players[0].injuryRoundsRemaining, 0);
});

test('Career balance: top-half training cutoffs, age-weighted gains, retirements, steep veteran decline, youth academy (<11), club mailbox & retiring sale refusal', () => {
  // 1. Top-half training cutoffs: Math.floor(n/2) for 2, 3, 4, 5 humans + 1-human safeguard + mandatory played (>0)
  // 1 human: played -> +1; did not play -> 0 (no -1)
  const soloPlayed = calculateDailyTrainingRanking(
    ['h1'],
    [{ clubId: 'h1', date: 'T1-J1', type: 'ataque', bestScore: 150, attemptsUsed: 1 }],
    'T1-J1',
    'ataque'
  );
  assert.equal(soloPlayed[0].mainDelta, 1);
  assert.equal(soloPlayed[0].otherDelta, 0);

  const soloInactive = calculateDailyTrainingRanking(['h1'], [], 'T1-J1', 'ataque');
  assert.equal(soloInactive[0].mainDelta, 0, 'Inactive solo manager must get 0, never -1');

  // 3 humans -> floor(3/2) = Top 1
  const r3 = calculateDailyTrainingRanking(
    ['h1', 'h2', 'h3'],
    [
      { clubId: 'h1', date: 'T1-J1', type: 'defensa', bestScore: 300, attemptsUsed: 2 },
      { clubId: 'h2', date: 'T1-J1', type: 'defensa', bestScore: 250, attemptsUsed: 2 },
      { clubId: 'h3', date: 'T1-J1', type: 'defensa', bestScore: 100, attemptsUsed: 1 },
    ],
    'T1-J1',
    'defensa'
  );
  assert.equal(r3.find((x) => x.clubId === 'h1')?.mainDelta, 1);
  assert.equal(r3.find((x) => x.clubId === 'h2')?.mainDelta, 0);
  assert.equal(r3.find((x) => x.clubId === 'h3')?.mainDelta, 0);

  // 5 humans -> floor(5/2) = Top 2, EXCEPT if 2nd place has 0 points (inactive) -> gets 0!
  const r5 = calculateDailyTrainingRanking(
    ['h1', 'h2', 'h3', 'h4', 'h5'],
    [{ clubId: 'h1', date: 'T1-J1', type: 'pases', bestScore: 220, attemptsUsed: 1 }],
    'T1-J1',
    'pases'
  );
  assert.equal(r5.find((x) => x.clubId === 'h1')?.mainDelta, 1);
  assert.equal(r5.find((x) => x.clubId === 'h2')?.mainDelta, 0, 'Inactive club inside top-half cutoff MUST get 0');
  assert.ok(r5.every((x) => x.mainDelta >= 0 && x.otherDelta === 0), 'No -1 penalties and no non-main bonuses');

  // 2. Age-weighted stat gains (<23 can roll +2; 23-29 always +1; 30+ declining probability)
  assert.deepEqual(getAgeStatGainWeights(20), { gainProb: 1.0, bonusExtraPointProb: 0.3 });
  assert.deepEqual(getAgeStatGainWeights(26), { gainProb: 1.0, bonusExtraPointProb: 0 });
  assert.equal(getAgeStatGainWeights(30).gainProb, 0.75);
  assert.equal(getAgeStatGainWeights(33).gainProb, 0.5);
  assert.equal(getAgeStatGainWeights(35).gainProb, 0.25);
  assert.equal(getAgeStatGainWeights(37).gainProb, 0.1);

  assert.equal(applyAgeWeightedStatGain(1, 20, () => 0.1), 2, '<23 with roll < 0.30 gets +2');
  assert.equal(applyAgeWeightedStatGain(1, 20, () => 0.5), 1, '<23 with roll >= 0.30 gets +1');
  assert.equal(applyAgeWeightedStatGain(1, 26, () => 0.99), 1, '23-29 always gets +1');
  assert.equal(applyAgeWeightedStatGain(1, 36, () => 0.05), 1, '36+ with roll < 0.10 gets +1');
  assert.equal(applyAgeWeightedStatGain(1, 36, () => 0.5), 0, '36+ with roll >= 0.10 gets 0');

  // Retirement probability curves (outfield vs GK)
  assert.equal(getRetirementNoticeProbability(30, 'DC'), 0);
  assert.equal(getRetirementNoticeProbability(38, 'DC'), 1);
  assert.equal(getRetirementNoticeProbability(31, 'POR'), 0);
  assert.equal(getRetirementNoticeProbability(39, 'POR'), 0.95);
  assert.equal(getRetirementNoticeProbability(40, 'POR'), 1);

  // Steep veteran decline curves (outfield vs GK)
  assert.equal(getSeasonNaturalDecline(33, 'DC'), -1);
  assert.equal(getSeasonNaturalDecline(36, 'DC'), -2);
  assert.equal(getSeasonNaturalDecline(38, 'DC'), -3);
  assert.equal(getSeasonNaturalDecline(33, 'POR'), 0);
  assert.equal(getSeasonNaturalDecline(34, 'POR'), -1);
  assert.equal(getSeasonNaturalDecline(37, 'POR'), -2);
  assert.equal(getSeasonNaturalDecline(39, 'POR'), -3);

  // 3. Season rollover: retirements execute, steep veteran decline applies to top 2 stats,
  //    Youth Academy refills both Human & Bot IA clubs (<11) prioritizing POR, and mailbox receives letters!
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Cantera',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_can',
    managerName: 'Rubén',
    clubName: 'Real Cantera',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  lg = startLeagueSeason(lg);
  const myClub = lg.clubs.find((c) => c.userId === 'u_can')!;
  const botClub = lg.clubs.find((c) => c.isBot)!;

  // Set up:
  // - Human club: remove all GKs + retire 7 players so squad drops to 9 (<11, 0 GKs) + 1 veteran aged 37 (becomes 38 => 100% retiringAfterSeason!)
  // - Bot club: retire 7 players so Bot squad drops to 9 (<11) too
  const mySquad = lg.players.filter((p) => p.ownerClubId === myClub.id);
  const botSquad = lg.players.filter((p) => p.ownerClubId === botClub.id);
  const myGks = new Set(mySquad.filter((p) => p.position === 'POR').map((p) => p.id));
  const myOutfield = mySquad.filter((p) => p.position !== 'POR');
  const myRetireNowIds = new Set([...myGks, ...myOutfield.slice(0, 5).map((p) => p.id)]); // 7 retiring now => 9 left, 0 GKs!
  const myVetAnnounceId = myOutfield[5].id; // age 37 -> becomes 38 -> 100% announces final season + -3 steep decline on top 2 stats!
  const botRetireNowIds = new Set(botSquad.slice(0, 7).map((p) => p.id)); // 7 retiring now => 9 left!

  const vetBeforeStats = { ...myOutfield[5].stats, atk: 75, dri: 75, pas: 75, def: 75, gk: 75 };
  const prepPlayers = lg.players.map((p) => {
    if (myRetireNowIds.has(p.id) || botRetireNowIds.has(p.id)) {
      return { ...p, retiringAfterSeason: true };
    }
    if (p.id === myVetAnnounceId) {
      return { ...p, age: 37, stats: vetBeforeStats, retiringAfterSeason: false };
    }
    return p;
  });

  const rollover = processSeasonRolloverCareerCycle(lg.clubs, prepPlayers, lg.id, 1, 2);

  // All 14 players marked retiringAfterSeason must be removed
  for (const rId of [...myRetireNowIds, ...botRetireNowIds]) {
    assert.ok(!rollover.players.some((p) => p.id === rId), 'Retiring player must be removed on season rollover');
  }

  // Human club & Bot club MUST both be topped up to exactly 11 players via Youth Academy
  const myAfter = rollover.players.filter((p) => p.ownerClubId === myClub.id);
  const botAfter = rollover.players.filter((p) => p.ownerClubId === botClub.id);
  assert.equal(myAfter.length, YOUTH_ACADEMY_CONFIG.minSquadSize, 'Human club must be refilled to 11');
  assert.equal(botAfter.length, YOUTH_ACADEMY_CONFIG.minSquadSize, 'Bot club must be refilled to 11');

  // Youth players must be 17-19 years, 42-55 OVR Bronze, and MUST include a POR since human had 0 GKs
  const myYouths = myAfter.filter((p) => p.id.startsWith('yth_'));
  assert.equal(myYouths.length, 2);
  assert.ok(myYouths.some((y) => y.position === 'POR'), 'Youth Academy must prioritize POR when club has 0 GKs');
  for (const y of myYouths) {
    assert.ok(y.age >= 17 && y.age <= 19, `Youth age ${y.age} must be 17..19`);
    assert.ok(y.ovr >= 42 && y.ovr <= 55, `Youth OVR ${y.ovr} must be 42..55`);
    assert.equal(y.tier, 'bronze');
  }

  // Veteran aged 37 -> 38 must suffer steep -3 decline on top 2 stats AND announce retiringAfterSeason = true
  const vetAfter = myAfter.find((p) => p.id === myVetAnnounceId)!;
  assert.equal(vetAfter.age, 38);
  assert.equal(vetAfter.retiringAfterSeason, true, 'Outfield age 38 must announce final season (prob 1.00)');
  const declinedStatsCount = (['atk', 'def', 'gk', 'pas', 'dri'] as const).filter(
    (k) => vetAfter.stats[k] === 72
  ).length;
  assert.equal(declinedStatsCount, 2, 'Age 38 outfield veteran must lose -3 in top 2 relevant stats');

  // Human club mailbox must contain BOTH Youth Academy letters (2) AND Retirement notice letter for vetAfter
  const myClubAfter = rollover.clubs.find((c) => c.id === myClub.id)!;
  const mailbox = myClubAfter.mailbox ?? [];
  assert.equal(
    mailbox.filter((m) => m.category === 'youth_promotion').length,
    2,
    'Human club must receive 1 Director de Cantera mail per promoted youth'
  );
  assert.ok(
    mailbox.some((m) => m.category === 'retirement_notice' && m.senderPlayerId === myVetAnnounceId),
    'Human club must receive personal farewell mail from veteran announcing final season'
  );

  // 4. Sale refusal: toggling for sale or sending direct transfer offer on retiringAfterSeason player MUST be a strict no-op (and NEVER add mail!)
  const leagueAfterRollover: LeagueState = {
    ...lg,
    currentSeason: 2,
    clubs: rollover.clubs,
    players: rollover.players,
  };
  const mailCountBeforeSaleAttempt = myClubAfter.mailbox!.length;
  const afterBlockedSale = togglePlayerForSale(leagueAfterRollover, myClub.id, myVetAnnounceId);
  assert.equal(
    afterBlockedSale.players.find((p) => p.id === myVetAnnounceId)?.isForSale,
    false,
    'Retiring player must NOT be listed for sale'
  );
  assert.equal(
    afterBlockedSale.clubs.find((c) => c.id === myClub.id)?.mailbox?.length,
    mailCountBeforeSaleAttempt,
    'Refused sale attempt must NEVER persist a message to club.mailbox'
  );

  const afterBlockedOffer = sendDirectTransferOffer(
    leagueAfterRollover,
    botClub.id,
    myClub.id,
    myVetAnnounceId,
    500_000
  );
  assert.equal(
    afterBlockedOffer.transferOffers.some((o) => o.playerId === myVetAnnounceId),
    false,
    'Direct transfer offer on rival retiring player must be blocked'
  );

  // 5. v4 snapshot pack/unpack round-trips retiringAfterSeason and mailbox cleanly + SSR render of both modals
  const packed = packStateSnapshot(leagueAfterRollover);
  const unpacked = unpackStateSnapshot(packed)!;
  assert.equal(
    unpacked.players.find((p) => p.id === myVetAnnounceId)?.retiringAfterSeason,
    true,
    'v4 snapshot must preserve retiringAfterSeason losslessly'
  );
  assert.equal(
    unpacked.clubs.find((c) => c.id === myClub.id)?.mailbox?.length,
    mailCountBeforeSaleAttempt,
    'v4 snapshot must preserve club.mailbox losslessly'
  );

  // 6. SSR verification of the 8 real extracted .webp sprites, filled/empty ClubMailboxModal & RetirementStayModal
  const spriteExpectations: Array<[React.ReactElement, string]> = [
    [React.createElement(ClosedEnvelopeSprite, { size: 28 }), '/mailbox/envelope-closed.webp'],
    [React.createElement(UnreadEnvelopeSprite, { size: 28 }), '/mailbox/envelope-unread.webp'],
    [React.createElement(EmptyMailboxSprite, { size: 92 }), '/mailbox/mailbox-empty.webp'],
    [React.createElement(PostageStampSprite, { season: 2, round: 3, size: 74 }), '/mailbox/stamp-base.webp'],
    [React.createElement(RetirementBootSprite, { size: 16 }), '/mailbox/icon-retirement.webp'],
    [React.createElement(YouthClipboardSprite, { size: 16 }), '/mailbox/icon-youth.webp'],
    [React.createElement(ClubNoticeScrollSprite, { size: 16 }), '/mailbox/icon-notice.webp'],
    [React.createElement(YouthDirectorAvatar, { primaryColor: myClubAfter.primaryColor, size: 48 }), '/mailbox/director-avatar.webp'],
  ];
  for (const [el, expectedSrc] of spriteExpectations) {
    const html = renderToStaticMarkup(el);
    assert.ok(html.includes('<img') && html.includes(expectedSrc), `Sprite must render real asset ${expectedSrc}`);
    assert.ok(!html.includes('NaN'), 'Pixel-art sprite markup must never produce NaN dimensions');
  }

  const mailboxHtml = renderToStaticMarkup(
    React.createElement(ClubMailboxModal, {
      leagueId: lg.id,
      club: myClubAfter,
      clubPlayers: myAfter,
      readIds: new Set<string>(),
      onMarkRead: () => {},
      onClose: () => {},
    })
  );
  assert.ok(mailboxHtml.includes('Correo del Club'));
  assert.ok(mailboxHtml.includes('Marcar todo leído'));
  assert.ok(mailboxHtml.includes('FOOTBITO · T2'));
  assert.ok(mailboxHtml.includes(vetAfter.name));

  const emptyMailboxHtml = renderToStaticMarkup(
    React.createElement(ClubMailboxModal, {
      leagueId: lg.id,
      club: { ...myClubAfter, mailbox: [] },
      clubPlayers: myAfter,
      readIds: new Set<string>(),
      onMarkRead: () => {},
      onClose: () => {},
    })
  );
  assert.ok(emptyMailboxHtml.includes('Buzón vacío'));
  assert.ok(emptyMailboxHtml.includes('Últimos 0/25 correos'));

  const stayHtml = renderToStaticMarkup(
    React.createElement(RetirementStayModal, {
      player: vetAfter,
      club: myClubAfter,
      season: 2,
      round: 1,
      onClose: () => {},
    })
  );
  assert.ok(stayHtml.includes('Nota personal del vestuario'));
  assert.ok(stayHtml.includes('AVISO DE RETIRO'));
  assert.ok(stayHtml.includes('FOOTBITO · T2'));
  assert.ok(stayHtml.includes(vetAfter.name));
});

test('Bug fixes & balance: 16/20-club AI bot fill with unique bots, exact marketValue bid, and ENERGY_BALANCE curve', () => {
  // 1. Bot catalog has >= 28 unique clubs
  assert.ok(BOT_CLUB_CATALOG_SIZE >= 28, `Expected >= 28 themed Bot AI clubs, got ${BOT_CLUB_CATALOG_SIZE}`);

  // 2. Starting a 16-club and a 20-club league fills strictly up to maxTeams with unique Bot AI clubs
  for (const targetSize of [16, 20] as const) {
    const lobby = createNewLeagueLobby({
      leagueName: `Liga ${targetSize}`,
      maxTeams: targetSize,
      matchesPerDay: 1,
      matchHours: ['20:00'],
      marketSize: 20,
      adminId: `u_${targetSize}`,
      managerName: 'Admin',
      clubName: 'Real Prueba FC',
      primaryColor: '#15803D',
      secondaryColor: '#FFFFFF',
    });
    const started = startLeagueSeason(lobby);
    assert.equal(
      started.clubs.length,
      targetSize,
      `League configured for ${targetSize} clubs must fill strictly to ${targetSize}, got ${started.clubs.length}`
    );
    assert.equal(started.totalRounds, (targetSize - 1) * 2);

    const uniqueNames = new Set(started.clubs.map((c) => c.clubName.toLowerCase()));
    const uniqueShorts = new Set(started.clubs.map((c) => c.shortName.toUpperCase()));
    assert.equal(uniqueNames.size, targetSize, 'All clubs in league must have unique names');
    assert.equal(uniqueShorts.size, targetSize, 'All clubs in league must have unique 3-letter codes');
  }

  // 3. Exact marketValue blind bid (amount === player.marketValue) is accepted; strictly lower is rejected
  const lg = createDemoLeagueState('u_exact_bid', 'Rubén', 'exact_bid_seed');
  const myClub = lg.clubs.find((c) => !c.isBot)!;
  const target = lg.players
    .filter((p) => p.ownerClubId === null && p.marketValue <= myClub.budget)
    .sort((a, b) => a.marketValue - b.marketValue)[0];
  assert.ok(target, 'Need an affordable free agent in market');

  const belowBid = placeBlindMarketBid(lg, myClub.id, target.id, target.marketValue - 1);
  assert.equal(
    belowBid.marketBids.some((b) => b.clubId === myClub.id && b.playerId === target.id),
    false,
    'Bid strictly below marketValue must be rejected'
  );

  const exactBid = placeBlindMarketBid(lg, myClub.id, target.id, target.marketValue);
  const placed = exactBid.marketBids.find((b) => b.clubId === myClub.id && b.playerId === target.id);
  assert.ok(placed, 'Bid strictly equal to player.marketValue must be accepted');
  assert.equal(placed.amount, target.marketValue);

  // 4. Centralized ENERGY_BALANCE: halved ~3.5% drain per 90', +16..18% bench recovery, steep low-energy OVR penalty
  assert.equal(ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN, 3.5);
  assert.equal(ENERGY_BALANCE.fullMatchDrain, 3.5);
  assert.ok(
    ENERGY_BALANCE.benchRecovery >= 16 && ENERGY_BALANCE.benchRecovery <= 18,
    `benchRecovery should be 16..18%, got ${ENERGY_BALANCE.benchRecovery}`
  );
  assert.equal(computeMatchStaminaDelta(90), -ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN);
  assert.equal(computeMatchStaminaDelta(0), ENERGY_BALANCE.benchRecovery);
  assert.ok(
    Math.abs(computeMatchStaminaDelta(45)) < Math.abs(computeMatchStaminaDelta(90)),
    '45 minutes played must drain less than 90 minutes played'
  );

  // Progressive fatigue curve on getEffectiveOvr
  assert.equal(getEnergyFatiguePenaltyPct(100), 0);
  assert.equal(getEnergyFatiguePenaltyPct(70), 0);
  assert.ok(getEnergyFatiguePenaltyPct(60) >= 4 && getEnergyFatiguePenaltyPct(60) <= 8);
  assert.ok(getEnergyFatiguePenaltyPct(40) >= 10 && getEnergyFatiguePenaltyPct(40) <= 18);
  assert.ok(getEnergyFatiguePenaltyPct(15) >= 26 && getEnergyFatiguePenaltyPct(15) <= 30);

  // A fresh 70 OVR Silver at 100% energy must beat an exhausted 92 OVR Diamond at 15% energy
  const freshSilverEff = getEffectiveOvr({ position: 'DC', ovr: 70, stamina: 100 }, 'DC');
  const tiredDiamondEff = getEffectiveOvr({ position: 'DC', ovr: 92, stamina: 15 }, 'DC');
  assert.equal(freshSilverEff, 70);
  assert.ok(
    freshSilverEff > tiredDiamondEff,
    `Fresh Silver (${freshSilverEff}) should outperform exhausted 15%-stamina Diamond (${tiredDiamondEff})`
  );
});

test('Player Packs & Franchise Star: odds/bounds, T1 delivery (humans + Bots), atomic anti-reroll open, untradeability, podium rewards & v4 codec', () => {
  // 1. Probabilities sum to 100 and generated rewards respect OVR & age bands for every pack type
  for (const type of ['basic', 'elite', 'legendary', 'franchise'] as const) {
    const def = PACK_DEFINITIONS[type];
    const sum = def.drops.reduce((acc, d) => acc + d.probabilityPct, 0);
    assert.ok(Math.abs(sum - 100) < 0.001, `Pack ${type} probabilities must sum to 100 (got ${sum})`);

    const allowedTiers = new Set(def.drops.filter((d) => d.probabilityPct > 0).map((d) => d.tier));
    for (let i = 0; i < 20; i++) {
      const p = generatePackRewardPlayer('club_test', type, `sample_${type}_${i}`);
      assert.ok(allowedTiers.has(p.tier), `Pack ${type} generated disallowed tier ${p.tier}`);
      const rule = def.drops.find((d) => d.tier === p.tier)!;
      assert.ok(
        p.ovr >= rule.minOvr && p.ovr <= rule.maxOvr,
        `Pack ${type} OVR ${p.ovr} outside [${rule.minOvr}, ${rule.maxOvr}]`
      );
      assert.ok(
        p.age >= def.minAge && p.age <= def.maxAge,
        `Pack ${type} age ${p.age} outside [${def.minAge}, ${def.maxAge}]`
      );
      if (type === 'franchise') {
        assert.equal(p.isFranchisePlayer, true);
        assert.equal(p.seasonSalary, calculateSeasonSalary(p.ovr));
      } else {
        assert.ok(!p.isFranchisePlayer);
      }
    }
  }

  // 2. Season 1 start with franchisePlayerEnabled: true delivers Franchise Pack + mail to humans & Franchise Star to Bots
  let lobby = createNewLeagueLobby({
    leagueName: 'Liga Insignia',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    franchisePlayerEnabled: false,
    adminId: 'u_f1',
    managerName: 'Rubén',
    clubName: 'Real Insignia',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  // Toggle allowed in Season 1 Preseason Lobby
  lobby = setLeagueFranchisePlayerEnabled(lobby, true);
  assert.equal(lobby.franchisePlayerEnabled, true);

  // Add 2 more human friends so we can test 1st/2nd/3rd podium rewards later
  lobby = requestJoinLeague(lobby, 'u_f2', 'Ana', 'Club Ana', '#1D4ED8', '#FFFFFF');
  lobby = approvePendingMember(lobby, lobby.clubs.find((c) => c.userId === 'u_f2')!.id);
  lobby = requestJoinLeague(lobby, 'u_f3', 'Luis', 'Club Luis', '#B91C1C', '#FFFFFF');
  lobby = approvePendingMember(lobby, lobby.clubs.find((c) => c.userId === 'u_f3')!.id);

  let active = startLeagueSeason(lobby);
  // Locked once Season 1 is active
  assert.equal(setLeagueFranchisePlayerEnabled(active, false).franchisePlayerEnabled, true);

  const humanClubs = active.clubs.filter((c) => !c.isBot);
  const botClubs = active.clubs.filter((c) => c.isBot);
  assert.equal(humanClubs.length, 3);
  assert.equal(botClubs.length, 7);

  for (const hc of humanClubs) {
    assert.equal(hc.pendingPacks?.length, 1, `Human ${hc.clubName} must receive 1 pending Franchise Pack`);
    assert.equal(hc.pendingPacks![0].type, 'franchise');
    const frMail = hc.mailbox?.find((m) => m.packId === hc.pendingPacks![0].id);
    assert.ok(frMail, 'Human club must receive President mail linked to Franchise Pack');
  }
  for (const bc of botClubs) {
    const botSquad = active.players.filter((p) => p.ownerClubId === bc.id);
    const botStar = botSquad.find((p) => p.isFranchisePlayer);
    assert.ok(botStar, `Bot ${bc.clubName} must receive a Franchise Star directly at T1 start`);
    assert.ok(botStar.ovr >= 82 && botStar.ovr <= 86);
    assert.ok(botStar.age >= 19 && botStar.age <= 22);
    assert.equal(botStar.seasonSalary, calculateSeasonSalary(botStar.ovr));
    assert.ok(
      bc.tactics.starterIds.includes(botStar.id),
      'Bot Auto-11 must be refreshed to start its 82-86 OVR Franchise Star'
    );
  }

  // 3. Atomic anti-reroll pack opening: removes pack, adds player, updates claimedSummary, blocks 2nd open
  const myClubBefore = humanClubs[0];
  const franchisePackId = myClubBefore.pendingPacks![0].id;
  const openRes = openPendingClubPack(active, myClubBefore.id, franchisePackId);
  assert.ok(openRes.pack && openRes.rewards.length === 1);
  const firstReward = openRes.rewards[0];
  if (firstReward.kind !== 'player') {
    assert.fail(`Expected franchise pack reward to be a player, got ${firstReward.kind}`);
  }
  const pulledStar = firstReward.player;
  assert.equal(pulledStar.isFranchisePlayer, true);
  assert.ok(pulledStar.ovr >= 82 && pulledStar.ovr <= 86);
  assert.ok(pulledStar.age >= 19 && pulledStar.age <= 22);

  active = openRes.league;
  const myClubAfterOpen = active.clubs.find((c) => c.id === myClubBefore.id)!;
  assert.equal(myClubAfterOpen.pendingPacks?.length, 0, 'Opened pack must be removed from pendingPacks');
  assert.ok(
    active.players.some((p) => p.id === pulledStar.id && p.ownerClubId === myClubBefore.id),
    'Pulled player must be added to club squad'
  );
  const claimedMail = myClubAfterOpen.mailbox?.find((m) => m.packId === franchisePackId);
  assert.equal(claimedMail?.claimedSummary?.playerName, pulledStar.name);
  assert.equal(claimedMail?.claimedSummary?.ovr, pulledStar.ovr);

  // Second attempt to open the same packId must be a strict no-op (anti-reroll)
  const secondTry = openPendingClubPack(active, myClubBefore.id, franchisePackId);
  assert.equal(secondTry.pack, null);
  assert.equal(secondTry.rewards.length, 0);
  assert.equal(secondTry.league.players.length, active.players.length);

  // 4. Untradeability protection: blocks listing for sale, CPU sale, and direct offers (human & Bot IA)
  const afterListTry = togglePlayerForSale(active, myClubBefore.id, pulledStar.id);
  assert.equal(
    afterListTry.players.find((p) => p.id === pulledStar.id)?.isForSale,
    false,
    'Franchise Star must NEVER be listed for sale'
  );
  const fakeCpuState = {
    ...active,
    players: active.players.map((p) =>
      p.id === pulledStar.id ? { ...p, isForSale: true, cpuOfferAmount: 5_000_000 } : p
    ),
  };
  const afterCpuTry = respondCpuOffer(fakeCpuState, myClubBefore.id, pulledStar.id, true);
  assert.ok(
    afterCpuTry.players.some((p) => p.id === pulledStar.id),
    'Franchise Star must NEVER be sold to CPU'
  );

  const botStarTarget = active.players.find((p) => p.ownerClubId === botClubs[0].id && p.isFranchisePlayer)!;
  const afterRivalOffer = sendDirectTransferOffer(
    active,
    myClubBefore.id,
    botClubs[0].id,
    botStarTarget.id,
    1_000_000
  );
  assert.equal(
    afterRivalOffer.transferOffers.some((o) => o.playerId === botStarTarget.id),
    false,
    'Direct offer on rival Bot Franchise Star must be blocked'
  );

  // 5. End-of-season podium rewards: 1st human gets Legendary, 2nd & 3rd humans get Elite + President mail
  assert.equal(SEASON_PODIUM_PACK_REWARDS[1], 'legendary');
  assert.equal(SEASON_PODIUM_PACK_REWARDS[2], 'elite');
  assert.equal(SEASON_PODIUM_PACK_REWARDS[3], 'elite');

  // Force the 3 human clubs to finish 1st, 2nd, 3rd on final round and settle season
  const preFinal: typeof active = {
    ...active,
    currentRound: active.totalRounds,
    clubs: active.clubs.map((c) => {
      if (c.id === humanClubs[0].id) return { ...c, standing: { ...c.standing, points: 90, goalsFor: 60 } };
      if (c.id === humanClubs[1].id) return { ...c, standing: { ...c.standing, points: 80, goalsFor: 50 } };
      if (c.id === humanClubs[2].id) return { ...c, standing: { ...c.standing, points: 70, goalsFor: 40 } };
      return { ...c, standing: { ...c.standing, points: 10 } };
    }),
  };
  const seasonClosed = completeCurrentRound(startCurrentRoundMatches(preFinal));
  assert.equal(seasonClosed.status, 'offseason');
  const firstClub = seasonClosed.clubs.find((c) => c.id === humanClubs[0].id)!;
  const secondClub = seasonClosed.clubs.find((c) => c.id === humanClubs[1].id)!;
  const thirdClub = seasonClosed.clubs.find((c) => c.id === humanClubs[2].id)!;

  assert.ok(firstClub.pendingPacks?.some((pk) => pk.type === 'legendary' && pk.source === 'season_champion'));
  assert.ok(secondClub.pendingPacks?.some((pk) => pk.type === 'elite' && pk.source === 'season_podium'));
  assert.ok(thirdClub.pendingPacks?.some((pk) => pk.type === 'elite' && pk.source === 'season_podium'));
  assert.ok(firstClub.mailbox?.some((m) => m.packType === 'legendary'));
  assert.ok(secondClub.mailbox?.some((m) => m.packType === 'elite'));

  // 6. Retrocompatible migration + compact v4 syncCodec round-trip + SSR rendering of new UI components
  const legacyLeague = {
    ...seasonClosed,
    franchisePlayerEnabled: undefined,
    clubs: seasonClosed.clubs.map((c) => {
      const copy = { ...c };
      delete copy.pendingPacks;
      return copy;
    }),
  } as unknown as typeof seasonClosed;
  const migrated = migrateLeagueState(legacyLeague);
  assert.equal(migrated.franchisePlayerEnabled, false);
  assert.ok(migrated.clubs.every((c) => Array.isArray(c.pendingPacks)));

  const packed = packStateSnapshot(seasonClosed);
  const unpacked = unpackStateSnapshot(packed)!;
  assert.equal(
    unpacked.players.find((p) => p.id === pulledStar.id)?.isFranchisePlayer,
    true,
    'v4 codec must preserve isFranchisePlayer losslessly'
  );
  assert.ok(
    unpacked.clubs.find((c) => c.id === humanClubs[0].id)?.pendingPacks?.some((pk) => pk.type === 'legendary'),
    'v4 codec must preserve pendingPacks losslessly'
  );

  // SSR render of ClosedPackVisual, RevealedPlayerCard, PackOpeningModal & FranchiseStayModal
  for (const pt of ['basic', 'elite', 'legendary', 'franchise'] as const) {
    const html = renderToStaticMarkup(React.createElement(ClosedPackVisual, { packType: pt, height: 156 }));
    assert.ok(html.includes('/packs/pack-') && !html.includes('NaN'));
    if (pt === 'basic') {
      assert.ok(!html.includes('BÁSICO'), 'Basic pack must leave printed ★ ribbon clean with no text overlay');
    } else if (pt === 'elite' || pt === 'franchise') {
      assert.ok(html.includes('top:62.5%') && html.includes('font-card'), 'Elite/Franchise label must lock to measured gold ribbon');
    } else if (pt === 'legendary') {
      assert.ok(html.includes('top:64.29%') && html.includes('font-card'), 'Legendary label must lock to measured cyan ribbon');
    }
  }
  const cardHtml = renderToStaticMarkup(
    React.createElement(RevealedPlayerCard, { player: pulledStar, club: firstClub, width: 236 })
  );
  assert.ok(cardHtml.includes('/packs/card-frame-gold.webp') && cardHtml.includes(pulledStar.name));
  assert.ok(cardHtml.includes('viewBox="2 2 28 29"'), 'RevealedPlayerCard must use frameless PlayerAvatar');
  assert.ok(cardHtml.includes('font-card'), 'RevealedPlayerCard must use Chakra Petch for OVR/POS/Name');
  assert.ok(cardHtml.includes('paint-order:stroke fill'), 'Card typography must use crisp outer paint-order stroke fill');
  assert.ok(cardHtml.includes('left-1/2 -translate-x-1/2'), 'PlayerAvatar and Flag must be dead-centered');
  assert.ok(cardHtml.includes('top:81.1%;height:13.5%'), 'Ribbon name container must match measured ribbon box');
  assert.ok(cardHtml.includes('whitespace-nowrap'), 'Ribbon player name must stay on a single line');
  assert.ok(
    cardHtml.includes('mask-image:url(/packs/card-frame-gold.webp)'),
    'Foil sheen must cover full card + ribbon masked to exact sprite alpha'
  );
  assert.ok(!cardHtml.includes('>ORO<') && !cardHtml.includes('>DIAMANTE<'), 'Bottom ribbon must not show tier label text');

  // Verify hybrid MP3 sample map covers all 8 expected pack SFX files
  assert.equal(Object.keys(PACK_SFX_SAMPLE_URLS).length, 8);
  assert.equal(PACK_SFX_SAMPLE_URLS.charge, '/sfx/packs/pack-charge.mp3');
  assert.equal(PACK_SFX_SAMPLE_URLS.diamondUpgrade, '/sfx/packs/diamond-upgrade.mp3');
  assert.equal(PACK_SFX_SAMPLE_URLS.walkoutHit, '/sfx/packs/walkout-hit.mp3');
  assert.equal(PACK_SFX_SAMPLE_URLS.revealDiamond, '/sfx/packs/reveal-diamond.mp3');

  // Verify frameless PlayerAvatar omits outer frame rails & backdrop bands while keeping crisp bottom outline
  const framelessData = buildPlayerAvatarRenderData(pulledStar.avatarSeed, 'diamond', '#15803D', '#FFFFFF', true, true);
  assert.ok(
    framelessData.rects.every((r) => r.x >= 2 && r.y >= 2 && r.x + r.w <= 30 && r.y <= 30),
    'Frameless avatar must have zero outer border/frame rects'
  );
  assert.ok(
    framelessData.rects.some((r) => r.y === 30),
    'Frameless avatar must include crisp 1px bottom bust outline at y=30'
  );

  // Verify Diamond & accented long-name cards (e.g. Mateo Aristizábal) & cinematic pacing timings
  const diamondSample = {
    ...pulledStar,
    name: 'Mateo Aristizábal',
    ovr: 97,
    tier: 'diamond' as const,
    position: 'MCO' as const,
    nationality: 'CO' as const,
    isFranchisePlayer: false,
  };
  const diamondCardHtml = renderToStaticMarkup(
    React.createElement(RevealedPlayerCard, { player: diamondSample, club: firstClub, width: 236 })
  );
  assert.ok(diamondCardHtml.includes('/packs/card-frame-diamond.webp'));
  assert.ok(diamondCardHtml.includes('Mateo Aristizábal') && !diamondCardHtml.includes('>DIAMANTE<'));
  assert.ok(diamondCardHtml.includes('mask-image:url(/packs/card-frame-diamond.webp)'));
  assert.equal(TIER_REVEAL_VISUALS.bronze.chargeMs, 1250);
  assert.equal(TIER_REVEAL_VISUALS.bronze.splitMs, 1150);
  assert.equal(TIER_REVEAL_VISUALS.gold.chargeMs, 2000);
  assert.equal(TIER_REVEAL_VISUALS.gold.splitMs, 1250);
  assert.equal(TIER_REVEAL_VISUALS.diamond.chargeMs, 2400);
  assert.equal(TIER_REVEAL_VISUALS.diamond.splitMs, 1450);

  const modalHtml = renderToStaticMarkup(
    React.createElement(PackOpeningModal, {
      pack: openRes.pack!,
      rewards: openRes.rewards,
      club: firstClub,
      onComplete: () => {},
    })
  );
  assert.ok(modalHtml.includes('Sobre Insignia'));

  const franchiseModalHtml = renderToStaticMarkup(
    React.createElement(FranchiseStayModal, {
      player: pulledStar,
      club: firstClub,
      season: 1,
      round: 1,
      onClose: () => {},
    })
  );
  assert.ok(franchiseModalHtml.includes('Comunicado de la Presidencia'));
  assert.ok(franchiseModalHtml.includes(pulledStar.name));
});

test('StarterSubstituteModal groups and orders bench substitutes by OVR for the starter slot position', () => {
  const makeTestPlayer = (overrides: Partial<Player> & { id: string; name: string; position: Position; ovr: number }): Player => ({
    ownerClubId: 'club-1',
    nationality: 'ES',
    age: 25,
    avatarSeed: overrides.id,
    stats: { atk: 60, def: 60, gk: 20, pas: 60, dri: 60 },
    tier: calculatePlayerTier(overrides.ovr),
    marketValue: 1_000_000,
    seasonSalary: 180_000,
    stamina: 100,
    isForSale: false,
    cpuOfferAmount: null,
    ...overrides,
  });

  const starterDfc = makeTestPlayer({ id: 'st-dfc', name: 'Carlos Starter', position: 'DFC', ovr: 72 });
  const subDfcLow = makeTestPlayer({ id: 'sub-dfc-low', name: 'Luis Bajo', position: 'DFC', ovr: 65 });
  const subDfcHigh = makeTestPlayer({ id: 'sub-dfc-high', name: 'Diego Alto', position: 'DFC', ovr: 78 });
  const subDfcMid = makeTestPlayer({ id: 'sub-dfc-mid', name: 'Marco Medio', position: 'DFC', ovr: 72 });
  const subDfcInjured = makeTestPlayer({
    id: 'sub-dfc-inj',
    name: 'Raúl Lesionado',
    position: 'DFC',
    ovr: 85,
    healthStatus: 'injured',
    injuryRoundsRemaining: 2,
    injuryType: 'Esguince',
  });
  const subLi = makeTestPlayer({ id: 'sub-li', name: 'Jordi Lateral', position: 'LI', ovr: 74 });
  const subLd = makeTestPlayer({ id: 'sub-ld', name: 'Óscar Carrilero', position: 'LD', ovr: 68 });
  const subMc = makeTestPlayer({ id: 'sub-mc', name: 'Pedro Medio', position: 'MC', ovr: 76 });
  const subPor = makeTestPlayer({ id: 'sub-por', name: 'Iker Portero', position: 'POR', ovr: 80 });

  const bench = [subDfcLow, subPor, subDfcInjured, subLd, subDfcHigh, subMc, subDfcMid, subLi];
  const grouped = getOrderedBenchSubstitutesForSlot(bench, 'DFC', getEffectiveOvr(starterDfc, 'DFC'));

  // Exact position (DFC): available sorted by OVR desc, injured after available
  assert.deepEqual(
    grouped.exactPosition.map((item) => item.player.id),
    ['sub-dfc-high', 'sub-dfc-mid', 'sub-dfc-low', 'sub-dfc-inj']
  );
  assert.equal(grouped.exactPosition[0].ovrDiff, 6);
  assert.equal(grouped.exactPosition[1].ovrDiff, 0);
  assert.equal(grouped.exactPosition[2].ovrDiff, -7);
  assert.equal(grouped.exactPosition[3].isAvailable, false);

  // Same line (DEF: LI, LD): sorted by effective OVR in DFC (-5%) desc
  assert.deepEqual(
    grouped.sameLine.map((item) => item.player.id),
    ['sub-li', 'sub-ld']
  );
  assert.equal(grouped.sameLine[0].compat.penaltyPct, 5);
  assert.equal(grouped.sameLine[0].effectiveOvr, Math.round(74 * 0.95));

  // Other positions (MC -10% => 68, POR -50% => 40): sorted by effective OVR desc
  assert.deepEqual(
    grouped.otherPositions.map((item) => item.player.id),
    ['sub-mc', 'sub-por']
  );
  assert.ok(grouped.otherPositions[0].effectiveOvr > grouped.otherPositions[1].effectiveOvr);

  // SSR render verifies order and sections
  const modalHtml = renderToStaticMarkup(
    React.createElement(StarterSubstituteModal, {
      starter: starterDfc,
      slotPosition: 'DFC',
      bench,
      club: { primaryColor: '#15803D', secondaryColor: '#FFFFFF' },
      onSelectSubstitute: () => {},
      onClose: () => {},
    })
  );
  assert.ok(modalHtml.includes('Suplentes para DFC'));
  assert.ok(modalHtml.includes('Misma posición · DFC (4)'));
  assert.ok(modalHtml.includes('Misma línea · Defensa (2)'));
  assert.ok(modalHtml.includes('Otros suplentes (2)'));
  assert.ok(
    modalHtml.indexOf('Diego Alto') < modalHtml.indexOf('Marco Medio') &&
      modalHtml.indexOf('Marco Medio') < modalHtml.indexOf('Luis Bajo') &&
      modalHtml.indexOf('Luis Bajo') < modalHtml.indexOf('Raúl Lesionado'),
    'Exact-position substitutes must render in descending OVR order with available players first'
  );
  // Injured/suspended substitute button must be disabled and labelled as Baja
  assert.ok(
    modalHtml.includes('disabled="" aria-disabled="true" data-testid="sub-picker-player-sub-dfc-inj"'),
    'Injured substitute button must be disabled so unavailable players cannot be selected'
  );
  assert.ok(modalHtml.includes('>Baja<'));

  // When bench has no exact or same-line subs, other positions auto-expand
  const onlyOtherHtml = renderToStaticMarkup(
    React.createElement(StarterSubstituteModal, {
      starter: starterDfc,
      slotPosition: 'DFC',
      bench: [subMc, subPor],
      club: { primaryColor: '#15803D', secondaryColor: '#FFFFFF' },
      onSelectSubstitute: () => {},
      onClose: () => {},
    })
  );
  assert.ok(onlyOtherHtml.includes('No tienes suplentes naturales de'));
  assert.ok(onlyOtherHtml.includes('Pedro Medio') && onlyOtherHtml.includes('Iker Portero'));

  // Empty bench renders clean empty state
  const emptyBenchHtml = renderToStaticMarkup(
    React.createElement(StarterSubstituteModal, {
      starter: starterDfc,
      slotPosition: 'DFC',
      bench: [],
      club: { primaryColor: '#15803D', secondaryColor: '#FFFFFF' },
      onSelectSubstitute: () => {},
      onClose: () => {},
    })
  );
  assert.ok(emptyBenchHtml.includes('Sin suplentes en el banquillo'));
});

test('filterAndSortBenchPlayers filters bench by POR/DEF/MED/DEL line and sorts by OVR descending', () => {
  const makeBenchPlayer = (id: string, name: string, position: Position, ovr: number, stamina = 100): Player => ({
    id,
    ownerClubId: 'club-1',
    name,
    nationality: 'ES',
    age: 24,
    position,
    avatarSeed: id,
    stats: { atk: 60, def: 60, gk: 20, pas: 60, dri: 60 },
    ovr,
    tier: calculatePlayerTier(ovr),
    marketValue: 1_000_000,
    seasonSalary: 180_000,
    stamina,
    isForSale: false,
    cpuOfferAmount: null,
  });

  const bench = [
    makeBenchPlayer('def-low', 'Defensa Bajo', 'LI', 62),
    makeBenchPlayer('por-1', 'Portero Suplente', 'POR', 70),
    makeBenchPlayer('del-mid', 'Extremo Medio', 'EI', 68),
    makeBenchPlayer('def-high', 'Central Alto', 'DFC', 74),
    makeBenchPlayer('med-low', 'Pivote Bajo', 'MCD', 65),
    makeBenchPlayer('med-high', 'Mediapunta Alto', 'MCO', 79),
    makeBenchPlayer('del-high', 'Delantero Top', 'DC', 81),
  ];

  assert.deepEqual(
    filterAndSortBenchPlayers(bench, 'ALL').map((p) => p.id),
    ['del-high', 'med-high', 'def-high', 'por-1', 'del-mid', 'med-low', 'def-low']
  );
  assert.deepEqual(
    filterAndSortBenchPlayers(bench, 'POR').map((p) => p.id),
    ['por-1']
  );
  assert.deepEqual(
    filterAndSortBenchPlayers(bench, 'DEF').map((p) => p.id),
    ['def-high', 'def-low']
  );
  assert.deepEqual(
    filterAndSortBenchPlayers(bench, 'MED').map((p) => p.id),
    ['med-high', 'med-low']
  );
  assert.deepEqual(
    filterAndSortBenchPlayers(bench, 'DEL').map((p) => p.id),
    ['del-high', 'del-mid']
  );

  // Unavailable (suspended/injured) players must sort after available players in bench list
  const suspendedTop: Player = {
    ...makeBenchPlayer('def-susp', 'Central Sancionado', 'DFC', 90),
    suspensionRoundsRemaining: 1,
    suspensionReason: 'red_direct',
  };
  assert.deepEqual(
    filterAndSortBenchPlayers([...bench, suspendedTop], 'DEF').map((p) => p.id),
    ['def-high', 'def-low', 'def-susp']
  );
});

// ============================================================================
// CONSUMABLES SYSTEM (1-OF-3 POST-MATCH PACKS, LOCKER 10/10, 23 CONSUMABLES)
// ============================================================================

test('Consumables: halved energy drain (3.5%), dynamic energy scaling, 23-item catalog, weights & odds', () => {
  // 1. Halved energy drain & dynamic energy coupling from FULL_MATCH_ENERGY_DRAIN
  assert.equal(ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN, 3.5);
  assert.equal(computeMatchStaminaDelta(90), -3.5);
  assert.equal(getConsumableEnergyGainPct(0.5), 2);
  assert.equal(getConsumableEnergyGainPct(1), 4);
  assert.equal(getConsumableEnergyGainPct(2), 7);
  assert.equal(getConsumableEnergyGainPct(4), 14);

  // Dynamic pills match FULL_MATCH_ENERGY_DRAIN multipliers
  assert.equal(
    getConsumableDisplayLabels({ defId: 'ene1_bronze' }).effectPill,
    `+${getConsumableEnergyGainPct(1)}% ENERGÍA (1J)`
  );
  assert.equal(
    getConsumableDisplayLabels({ defId: 'ene1_silver' }).effectPill,
    `+${getConsumableEnergyGainPct(2)}% ENERGÍA (1J)`
  );
  assert.equal(
    getConsumableDisplayLabels({ defId: 'ene1_gold' }).effectPill,
    `+${getConsumableEnergyGainPct(4)}% ENERGÍA (1J)`
  );
  assert.equal(
    getConsumableDisplayLabels({ defId: 'enesq_silver' }).effectPill,
    `+${getConsumableEnergyGainPct(0.5)}% PLANTILLA`
  );
  assert.equal(
    getConsumableDisplayLabels({ defId: 'enesq_gold' }).effectPill,
    `+${getConsumableEnergyGainPct(1)}% PLANTILLA`
  );

  // 2. Catalog has exactly 23 consumables, 7 categories, no money effects, tier weights sum to 100
  assert.equal(CONSUMABLE_CATALOG.length, 23);
  assert.equal(new Set(CONSUMABLE_CATALOG.map((d) => d.category)).size, 7);
  for (const rarity of ['bronze', 'silver', 'gold', 'diamond'] as const) {
    const sum = CONSUMABLES_BY_RARITY[rarity].reduce((acc, d) => acc + d.tierWeight, 0);
    assert.equal(sum, 100, `Tier ${rarity} internal weights must sum to 100, got ${sum}`);
  }
  const permPosDef = CONSUMABLES_BY_RARITY.diamond.find((d) => d.defId === 'pos_perm_diamond');
  assert.equal(permPosDef?.tierWeight, 10, 'Reconversión Perm. must have 10% weight inside Diamond');

  // 3. Result context odds sum to 100 and increase Diamond/Gold odds from loss -> win_human
  for (const ctx of ['loss', 'draw', 'win_bot', 'win_human'] as const) {
    const o = CONSUMABLE_RARITY_ODDS[ctx];
    assert.equal(o.bronze + o.silver + o.gold + o.diamond, 100);
  }
  assert.ok(CONSUMABLE_RARITY_ODDS.win_human.diamond > CONSUMABLE_RARITY_ODDS.loss.diamond);

  // 4. Monte Carlo anti-duplicate check & statistical alignment (3 distinct defIds every single pack)
  const rng = createSeededRng('consumables_mc_odds_v1');
  let diamondTotal = 0;
  let diamondPermPos = 0;
  const totalPacks = 4000;
  for (let i = 0; i < totalPacks; i++) {
    const choices = rollConsumablePackChoices('win_human', `p_${i}`, 1, rng);
    assert.equal(choices.length, CONSUMABLE_PACK_CHOICES);
    assert.equal(
      new Set(choices.map((c) => c.defId)).size,
      3,
      'Each 1-of-3 pack must always contain 3 distinct defIds'
    );
    for (const c of choices) {
      if (c.rarity === 'diamond') {
        diamondTotal++;
        if (c.defId === 'pos_perm_diamond') diamondPermPos++;
      }
    }
  }
  const permPosShare = diamondPermPos / Math.max(1, diamondTotal);
  assert.ok(
    permPosShare > 0.05 && permPosShare < 0.16,
    `Expected ~10% share of pos_perm_diamond within Diamond, got ${(permPosShare * 100).toFixed(1)}%`
  );
});

test('Consumables: human-only post-match delivery, anti-reroll 1-of-3, mailbox auto-cleanup, permanent mail protection & Locker Full 10/10', () => {
  const base = createDemoLeagueState('u_cons_1', 'Míster Cons', 'cons_flow_seed');
  const humanClub = base.clubs.find((c) => !c.isBot && c.userId === 'u_cons_1')!;
  const botClub = base.clubs.find((c) => c.isBot)!;

  // Fill human club mailbox with 25 permanent letters first to verify unopened consumable packs NEVER evict permanent history
  const seededPermanentMails = Array.from({ length: 25 }, (_, i) => ({
    id: `perm_mail_${i + 1}`,
    category: 'system' as const,
    season: 1,
    round: 1,
    senderName: 'Presidente del Club',
    senderRole: 'Presidencia',
    subject: `Carta permanente #${i + 1}`,
    body: 'Historial permanente protegido.',
    createdAt: 1000 + i,
  }));
  const withMails: LeagueState = {
    ...base,
    clubs: base.clubs.map((c) => (c.id === humanClub.id ? { ...c, mailbox: seededPermanentMails } : c)),
  };

  // Settle round 1
  const settled = completeCurrentRound(withMails);
  const settledHuman = settled.clubs.find((c) => c.id === humanClub.id)!;
  const settledBot = settled.clubs.find((c) => c.id === botClub.id)!;

  // AI Bot NEVER receives consumable packs, mails, or locker items
  assert.equal(settledBot.pendingConsumablePacks?.length ?? 0, 0);
  assert.equal(settledBot.consumables?.length ?? 0, 0);
  assert.equal(
    (settledBot.mailbox ?? []).filter((m) => Boolean(m.consumablePackId)).length,
    0
  );

  // Human club receives 1 pending pack + 1 mailbox letter, AND keeps all 25 permanent letters intact
  assert.equal(settledHuman.pendingConsumablePacks?.length, 1);
  const pack = settledHuman.pendingConsumablePacks![0];
  assert.equal(pack.revealedChoices, undefined);
  const packMails = (settledHuman.mailbox ?? []).filter((m) => m.consumablePackId === pack.id);
  assert.equal(packMails.length, 1);
  assert.equal(packMails[0].subject, 'Sobre de Consumibles · Jornada 1');
  const permanentRemaining = (settledHuman.mailbox ?? []).filter((m) => !m.consumablePackId);
  assert.equal(permanentRemaining.length, 25, 'All 25 permanent letters must remain protected');

  // Step 1 Anti-Reroll: first reveal generates & persists 3 distinct choices
  const firstReveal = revealPendingConsumablePack(settled, humanClub.id, pack.id);
  assert.equal(firstReveal.didMutate, true);
  assert.equal(firstReveal.pack?.revealedChoices?.length, 3);
  const lockedIds = firstReveal.pack!.revealedChoices!.map((c) => `${c.id}:${c.defId}:${c.targetStat ?? ''}`);

  // Reopening the same pack performs 0 mutations and returns the EXACT same 3 choices (no reroll!)
  const secondReveal = revealPendingConsumablePack(firstReveal.league, humanClub.id, pack.id);
  assert.equal(secondReveal.didMutate, false);
  assert.equal(secondReveal.league, firstReveal.league);
  assert.deepEqual(
    secondReveal.pack!.revealedChoices!.map((c) => `${c.id}:${c.defId}:${c.targetStat ?? ''}`),
    lockedIds
  );

  // Step 2 Claim with open locker (< 10): stores chosen card, removes pack, auto-deletes mailbox letter
  const chosenId = firstReveal.pack!.revealedChoices![1].id;
  const claimed = claimConsumablePackChoice(firstReveal.league, humanClub.id, pack.id, chosenId);
  assert.equal(claimed.ok, true);
  const afterClaimClub = claimed.league.clubs.find((c) => c.id === humanClub.id)!;
  assert.equal(afterClaimClub.consumables?.length, 1);
  assert.equal(afterClaimClub.consumables![0].id, chosenId);
  assert.equal(afterClaimClub.pendingConsumablePacks?.length ?? 0, 0);
  assert.equal(
    (afterClaimClub.mailbox ?? []).some((m) => m.consumablePackId === pack.id),
    false,
    'Consumable pack mail must be auto-deleted upon completing choice'
  );

  // Step 3 Locker Full (10/10): requires replacement target OR discarding all 3
  const fullLocker: ConsumableItem[] = Array.from({ length: CONSUMABLE_LOCKER_LIMIT }, (_, idx) => ({
    id: `full_item_${idx + 1}`,
    defId: 'ene1_bronze',
    rarity: 'bronze',
    category: 'energy_single',
    createdMatchday: 1,
  }));
  const fullPackId = 'cpk_s1_r2_full';
  const fullChoices: ConsumableItem[] = [
    { id: 'c_new_1', defId: 'perf_ovr_silver', rarity: 'silver', category: 'performance', createdMatchday: 2 },
    { id: 'c_new_2', defId: 'med_miracle_diamond', rarity: 'diamond', category: 'medical', createdMatchday: 2 },
    { id: 'c_new_3', defId: 'disc_appeal_silver', rarity: 'silver', category: 'discipline', createdMatchday: 2 },
  ];
  const fullState: LeagueState = {
    ...claimed.league,
    clubs: claimed.league.clubs.map((c) =>
      c.id === humanClub.id
        ? {
            ...c,
            consumables: fullLocker,
            pendingConsumablePacks: [
              { id: fullPackId, season: 1, matchday: 2, resultContext: 'win_human', revealedChoices: fullChoices },
            ],
            mailbox: [
              {
                id: `mail_${fullPackId}`,
                category: 'consumable_pack',
                season: 1,
                round: 2,
                senderName: 'Cuerpo Técnico',
                senderRole: 'Preparación',
                subject: 'Sobre de Consumibles · Jornada 2',
                body: 'Test',
                createdAt: Date.now(),
                consumablePackId: fullPackId,
              },
              ...(c.mailbox ?? []),
            ],
          }
        : c
    ),
  };

  // Without replaceConsumableId -> rejected
  const rejectedNoReplace = claimConsumablePackChoice(fullState, humanClub.id, fullPackId, 'c_new_2');
  assert.equal(rejectedNoReplace.ok, false);

  // With valid replaceConsumableId -> replaces exactly that item & cleans mail
  const replaced = claimConsumablePackChoice(
    fullState,
    humanClub.id,
    fullPackId,
    'c_new_2',
    'full_item_3'
  );
  assert.equal(replaced.ok, true);
  const replacedClub = replaced.league.clubs.find((c) => c.id === humanClub.id)!;
  assert.equal(replacedClub.consumables?.length, CONSUMABLE_LOCKER_LIMIT);
  assert.equal(replacedClub.consumables![2].id, 'c_new_2');
  assert.equal(replacedClub.pendingConsumablePacks?.length ?? 0, 0);
  assert.equal((replacedClub.mailbox ?? []).some((m) => m.consumablePackId === fullPackId), false);

  // Discarding all 3 when locker is full -> keeps existing 10 items, removes pack & auto-cleans mail
  const discardedAll = claimConsumablePackChoice(fullState, humanClub.id, fullPackId, null);
  assert.equal(discardedAll.ok, true);
  const discardedClub = discardedAll.league.clubs.find((c) => c.id === humanClub.id)!;
  assert.equal(discardedClub.consumables?.length, CONSUMABLE_LOCKER_LIMIT);
  assert.equal(discardedClub.pendingConsumablePacks?.length ?? 0, 0);
  assert.equal((discardedClub.mailbox ?? []).some((m) => m.consumablePackId === fullPackId), false);
});

test('Consumables: limits (3 temp/match, 1 perf/player, instant exempt) & all 23 mechanics including Role Fit, Perm Pos, Master Plan, Double Prog (Arcade & Classic), Spillover, OVR Jump, Medical/Discipline & Offseason', () => {
  const base = createDemoLeagueState('u_cons_mech', 'Míster Mech', 'cons_mech_seed');
  const myClub = base.clubs.find((c) => !c.isBot && c.userId === 'u_cons_mech')!;
  const squad = base.players.filter((p) => p.ownerClubId === myClub.id);
  const gk = squad.find((p) => p.position === 'POR')!;
  const outfield = squad.filter((p) => p.position !== 'POR');
  const p1 = outfield[0];
  const p2 = outfield[1];
  const p3 = outfield[2];
  const p4 = outfield[3];

  const giveItem = (lg: LeagueState, item: ConsumableItem): LeagueState => ({
    ...lg,
    clubs: lg.clubs.map((c) =>
      c.id === myClub.id ? { ...c, consumables: [...(c.consumables ?? []), item] } : c
    ),
  });

  // 1. Caps: max 1 perf/prog boost per player, role_fit can coexist, max 3 temp per match, instant exempt
  let state = giveItem(base, {
    id: 'i_spark',
    defId: 'perf_stat_bronze',
    rarity: 'bronze',
    category: 'performance',
    targetStat: 'atk',
  });
  state = giveItem(state, {
    id: 'i_grace',
    defId: 'perf_ovr_silver',
    rarity: 'silver',
    category: 'performance',
  });
  state = giveItem(state, {
    id: 'i_role',
    defId: 'pos_role_3p_silver',
    rarity: 'silver',
    category: 'position',
  });
  state = giveItem(state, {
    id: 'i_dprog',
    defId: 'spec_double_prog_gold',
    rarity: 'gold',
    category: 'special',
  });
  state = giveItem(state, {
    id: 'i_spark2',
    defId: 'perf_stat_bronze',
    rarity: 'bronze',
    category: 'performance',
    targetStat: 'def',
  });
  state = giveItem(state, {
    id: 'i_ene1',
    defId: 'ene1_bronze',
    rarity: 'bronze',
    category: 'energy_single',
  });

  // Apply Chispa de Stat (+3 ATQ) to p1 -> ok (1/3)
  let res = applyClubConsumable(state, myClub.id, 'i_spark', { playerId: p1.id });
  assert.equal(res.ok, true);
  state = res.league;

  // Attempt stacking Estado de Gracia on same p1 -> BLOCKED (max 1 perf/prog per player)
  res = applyClubConsumable(state, myClub.id, 'i_grace', { playerId: p1.id });
  assert.equal(res.ok, false);

  // Apply Ajuste de Rol (3p) to SAME p1 -> ALLOWED (coexists with perf boost! 2/3)
  res = applyClubConsumable(state, myClub.id, 'i_role', { playerId: p1.id });
  assert.equal(res.ok, true);
  state = res.league;

  // Apply Doble Progresión to p2 -> ok (3/3 temp slots full!)
  res = applyClubConsumable(state, myClub.id, 'i_dprog', { playerId: p2.id });
  assert.equal(res.ok, true);
  state = res.league;

  // 4th temporary boost on p3 -> BLOCKED (3/3 temp slots full)
  res = applyClubConsumable(state, myClub.id, 'i_spark2', { playerId: p3.id });
  assert.equal(res.ok, false);

  // Instant consumable (Recarga Rápida) STILL works even with 3/3 temp slots full!
  state = {
    ...state,
    players: state.players.map((p) => (p.id === p3.id ? { ...p, stamina: 70 } : p)),
  };
  res = applyClubConsumable(state, myClub.id, 'i_ene1', { playerId: p3.id });
  assert.equal(res.ok, true);
  state = res.league;
  assert.equal(
    state.players.find((p) => p.id === p3.id)!.stamina,
    70 + getConsumableEnergyGainPct(1)
  );

  // 2. Ajuste de Rol: cancels ONLY -5% (same line), NEVER -10%, -30%, -50%
  const clubEffects = state.clubs.find((c) => c.id === myClub.id)!.activeConsumableEffects!;
  const p1AsMd: Player = { ...p1, position: 'MD', ovr: 80, stamina: 100 };
  const p1RoleOnly = clubEffects.filter((e) => e.kind === 'role_fit');
  assert.equal(getPositionCompatibility('MD', 'MI', true).penaltyPct, 0);
  assert.equal(getEffectiveOvr(p1AsMd, 'MI', p1RoleOnly), 80, 'Same-line -5% cancelled by role_fit');
  assert.equal(getPositionCompatibility('MD', 'ED', true).penaltyPct, 10, '-10% NOT cancelled');
  assert.equal(getPositionCompatibility('DFC', 'DC', true).penaltyPct, 30, '-30% NOT cancelled');
  assert.equal(getPositionCompatibility('MD', 'POR', true).penaltyPct, 50, '-50% NOT cancelled');

  // 3. Plan Maestro: blocked on Equilibrada, cancels penalty on Ofensiva/Defensiva
  let mpState = giveItem(base, {
    id: 'i_mp',
    defId: 'spec_tactic_silver',
    rarity: 'silver',
    category: 'special',
  });
  const mpBalanced = applyClubConsumable(mpState, myClub.id, 'i_mp');
  assert.equal(mpBalanced.ok, false);
  assert.equal(mpBalanced.errorMessage, MASTER_PLAN_BALANCED_ERROR);

  mpState = {
    ...mpState,
    clubs: mpState.clubs.map((c) =>
      c.id === myClub.id ? { ...c, tactics: { ...c.tactics, mentality: 'offensive' } } : c
    ),
  };
  const mpOffensive = applyClubConsumable(mpState, myClub.id, 'i_mp');
  assert.equal(mpOffensive.ok, true);
  assert.deepEqual(getMentalityMods('offensive', true), { atk: 1.09, def: 1.0 });
  assert.deepEqual(getMentalityMods('defensive', true), { atk: 1.0, def: 1.09 });

  // 4. Reconversión Permanente: strictly closed bidirectional map
  assert.deepEqual(PERMANENT_POSITION_CONVERSION_MAP.MC, ['MCD', 'MCO']);
  assert.equal(PERMANENT_POSITION_CONVERSION_MAP.POR, undefined);
  assert.equal(PERMANENT_POSITION_CONVERSION_MAP.DFC, undefined);
  assert.equal(PERMANENT_POSITION_CONVERSION_MAP.DC, undefined);

  let posState: LeagueState = {
    ...base,
    players: base.players.map((p) =>
      p.id === p1.id ? { ...p, position: 'MC' } : p.id === p2.id ? { ...p, position: 'DC' } : p
    ),
  };
  posState = giveItem(posState, {
    id: 'i_pos_perm',
    defId: 'pos_perm_diamond',
    rarity: 'diamond',
    category: 'position',
  });
  // DC is NOT eligible
  const dcAttempt = applyClubConsumable(posState, myClub.id, 'i_pos_perm', {
    playerId: p2.id,
    targetPosition: 'ED',
  });
  assert.equal(dcAttempt.ok, false);
  // MC without targetPosition -> rejected (must choose MCD or MCO)
  const mcNoChoice = applyClubConsumable(posState, myClub.id, 'i_pos_perm', { playerId: p1.id });
  assert.equal(mcNoChoice.ok, false);
  // MC -> MCO -> succeeds permanently
  const mcToMco = applyClubConsumable(posState, myClub.id, 'i_pos_perm', {
    playerId: p1.id,
    targetPosition: 'MCO',
  });
  assert.equal(mcToMco.ok, true);
  assert.equal(mcToMco.league.players.find((p) => p.id === p1.id)!.position, 'MCO');

  // 5. Sesión Magistral (>99 spillover + POR/outfield filter) & Salto de Calidad (+1 OVR real, blocked at 99)
  let perfPermState: LeagueState = {
    ...base,
    players: base.players.map((p) => {
      if (p.id === p1.id) {
        const stats = { atk: 99, def: 65, gk: 20, pas: 75, dri: 82 };
        return { ...p, position: 'DC', stats, ovr: calculatePlayerOvr('DC', stats) };
      }
      if (p.id === p2.id) {
        const stats = { atk: 78, def: 60, gk: 20, pas: 72, dri: 74 };
        return { ...p, position: 'DC', stats, ovr: calculatePlayerOvr('DC', stats) };
      }
      if (p.id === p3.id) {
        const stats = { atk: 99, def: 99, gk: 99, pas: 99, dri: 99 };
        return { ...p, position: 'DC', stats, ovr: 99 };
      }
      return p;
    }),
  };
  perfPermState = giveItem(perfPermState, {
    id: 'i_sess_atk',
    defId: 'perf_perm_stat_gold',
    rarity: 'gold',
    category: 'performance',
    targetStat: 'atk',
  });
  perfPermState = giveItem(perfPermState, {
    id: 'i_ovr_jump',
    defId: 'perf_perm_ovr_diamond',
    rarity: 'diamond',
    category: 'performance',
  });

  // GK ineligible for ATQ Sesión Magistral
  const gkEligible = getEligiblePlayersForConsumable(
    perfPermState.clubs.find((c) => c.id === myClub.id)!,
    perfPermState.players.filter((p) => p.ownerClubId === myClub.id),
    { id: 'x', defId: 'perf_perm_stat_gold', rarity: 'gold', category: 'performance', targetStat: 'atk' }
  );
  assert.equal(gkEligible.some((p) => p.id === gk.id), false);
  assert.equal(gkEligible.some((p) => p.id === p3.id), false, 'All-99 player excluded');

  // p1 has atk=99, DC next priority is dri -> +1 spills over to dri!
  const spillRes = applyClubConsumable(perfPermState, myClub.id, 'i_sess_atk', { playerId: p1.id });
  assert.equal(spillRes.ok, true);
  const p1AfterSpill = spillRes.league.players.find((p) => p.id === p1.id)!;
  assert.equal(p1AfterSpill.stats.atk, 99);
  assert.equal(p1AfterSpill.stats.dri, 83, 'Excess >99 must spill over into next priority stat (dri)');

  // Salto de Calidad blocked at 99 OVR (p3), succeeds with EXACT +1 OVR on p2
  const ovr99Attempt = applyClubConsumable(spillRes.league, myClub.id, 'i_ovr_jump', {
    playerId: p3.id,
  });
  assert.equal(ovr99Attempt.ok, false);
  const p2BeforeOvr = spillRes.league.players.find((p) => p.id === p2.id)!.ovr;
  const ovrJumpRes = applyClubConsumable(spillRes.league, myClub.id, 'i_ovr_jump', {
    playerId: p2.id,
  });
  assert.equal(ovrJumpRes.ok, true);
  assert.equal(ovrJumpRes.league.players.find((p) => p.id === p2.id)!.ovr, p2BeforeOvr + 1);

  // 6. Medical & Discipline consumables
  let medDiscState: LeagueState = {
    ...base,
    players: base.players.map((p) => {
      if (p.id === p1.id) return { ...p, healthStatus: 'knock', injuryType: 'Contusión', injuryRoundsRemaining: 0 };
      if (p.id === p2.id) return { ...p, healthStatus: 'injured', injuryType: 'Rotura cruzado', injuryRoundsRemaining: 12 };
      if (p.id === p3.id) return { ...p, yellowCardsSeason: 1, suspensionRoundsRemaining: 3, suspensionReason: 'red_direct' };
      if (p.id === p4.id) return { ...p, yellowCardsSeason: 4, suspensionRoundsRemaining: 2, suspensionReason: 'red_direct' };
      return p;
    }),
  };
  for (const it of [
    { id: 'm1', defId: 'med_knock_bronze', rarity: 'bronze', category: 'medical' },
    { id: 'm2', defId: 'med_specialist_gold', rarity: 'gold', category: 'medical' },
    { id: 'm3', defId: 'med_miracle_diamond', rarity: 'diamond', category: 'medical' },
    { id: 'd1', defId: 'disc_yellows_bronze', rarity: 'bronze', category: 'discipline' },
    { id: 'd2', defId: 'disc_full_pardon_diamond', rarity: 'diamond', category: 'discipline' },
  ] as ConsumableItem[]) {
    medDiscState = giveItem(medDiscState, it);
  }
  medDiscState = applyClubConsumable(medDiscState, myClub.id, 'm1', { playerId: p1.id }).league;
  assert.equal(medDiscState.players.find((p) => p.id === p1.id)!.healthStatus, 'healthy');

  medDiscState = applyClubConsumable(medDiscState, myClub.id, 'm2', { playerId: p2.id }).league;
  assert.equal(medDiscState.players.find((p) => p.id === p2.id)!.injuryRoundsRemaining, 9);

  medDiscState = applyClubConsumable(medDiscState, myClub.id, 'm3', { playerId: p2.id }).league;
  assert.equal(medDiscState.players.find((p) => p.id === p2.id)!.healthStatus, 'healthy');
  assert.equal(medDiscState.players.find((p) => p.id === p2.id)!.injuryRoundsRemaining, 0);

  // Recurso Menor: 1 yellow - 2 -> clamped at 0
  medDiscState = applyClubConsumable(medDiscState, myClub.id, 'd1', { playerId: p3.id }).league;
  assert.equal(medDiscState.players.find((p) => p.id === p3.id)!.yellowCardsSeason, 0);

  // Indulto Total: clears both suspension & yellows to 0
  medDiscState = applyClubConsumable(medDiscState, myClub.id, 'd2', { playerId: p4.id }).league;
  const p4Clean = medDiscState.players.find((p) => p.id === p4.id)!;
  assert.equal(p4Clean.suspensionRoundsRemaining, 0);
  assert.equal(p4Clean.yellowCardsSeason, 0);

  // 7. Doble Progresión in Classic Mode (38yo veteran bypasses 30+ penalty AND earns +2 = 1 base + 1 extra!)
  let classicState: LeagueState = {
    ...base,
    gameMode: 'classic',
    clubs: base.clubs.map((c) =>
      c.id === myClub.id
        ? {
            ...c,
            activeConsumableEffects: [
              { id: 'dp_classic', defId: 'spec_double_prog_gold', kind: 'double_progression', playerId: p1.id, remainingMatches: 1 },
            ],
          }
        : c
    ),
    players: base.players.map((p) =>
      p.id === p1.id ? { ...p, position: 'DC', age: 38, stats: { atk: 70, def: 45, gk: 20, pas: 60, dri: 65 }, ovr: calculatePlayerOvr('DC', { atk: 70, def: 45, gk: 20, pas: 60, dri: 65 }) } : p
    ),
  };
  classicState = recordMinigameAttempt(classicState, myClub.id, 'ataque', 9999);
  const afterClassicTraining = resolveRoundTraining(classicState, classicState.currentSeason, classicState.currentRound);
  const p1ClassicAfter = afterClassicTraining.players.find((p) => p.id === p1.id)!;
  assert.equal(p1ClassicAfter.stats.atk, 72, '38yo DC with Doble Progresión must bypass 30+ penalty and gain +2 ATQ (1 + 1 extra)');

  // 8. Doble Progresión in Arcade Mode (38yo veteran with 8.0 rating earns +2 = 1 base + 1 extra!)
  const firstMatch = base.matches.find(
    (m) => m.season === base.currentSeason && m.round === base.currentRound && (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
  )!;
  const arcadeClubs = base.clubs.map((c) =>
    c.id === myClub.id
      ? {
          ...c,
          activeConsumableEffects: [
            { id: 'dp_arcade', defId: 'spec_double_prog_gold' as const, kind: 'double_progression' as const, playerId: p1.id, remainingMatches: 1 },
          ],
        }
      : c
  );
  const arcadePlayers = base.players.map((p) =>
    p.id === p1.id
      ? { ...p, position: 'DC' as Position, age: 38, stats: { atk: 70, def: 45, gk: 20, pas: 60, dri: 65 }, ovr: calculatePlayerOvr('DC', { atk: 70, def: 45, gk: 20, pas: 60, dri: 65 }) }
      : p
  );
  const syntheticMatch = {
    ...firstMatch,
    status: 'live' as const,
    homeScore: 2,
    awayScore: 0,
    timeline: [],
    analytics: {
      homeStats: { possessionPct: 55, shots: 10, shotsOnTarget: 5, fouls: 6, yellowCards: 1, redCards: 0, penaltiesWon: 0, penaltiesScored: 0, saves: 2 },
      awayStats: { possessionPct: 45, shots: 4, shotsOnTarget: 2, fouls: 8, yellowCards: 2, redCards: 0, penaltiesWon: 0, penaltiesScored: 0, saves: 3 },
      playerRatings: [
        {
          playerId: p1.id,
          clubId: myClub.id,
          name: p1.name,
          position: 'DC' as Position,
          avatarSeed: p1.avatarSeed,
          ovr: 70,
          tier: 'silver' as const,
          goals: 1,
          assists: 0,
          saves: 0,
          yellowCards: 0,
          redCard: false,
          injured: false,
          penaltyMissed: false,
          minutesPlayed: 90,
          rating: 7.8,
        },
      ],
      mvpPlayerId: 'other_id',
    },
  };
  const settledArcade = applyMatchSettlement(syntheticMatch, arcadeClubs, arcadePlayers, base.totalRounds, {
    applyPerformanceStats: true,
  });
  const p1ArcadeAfter = settledArcade.updatedPlayers.find((p) => p.id === p1.id)!;
  assert.equal(p1ArcadeAfter.stats.atk, 72, 'Arcade 38yo DC with 7.8 rating (+1 base) + Doble Progresión must gain +2 ATQ');

  // 9. Round settlement decrements remainingMatches & Offseason preserves Locker while expiring active effects
  const roundDecState: LeagueState = {
    ...base,
    clubs: base.clubs.map((c) =>
      c.id === myClub.id
        ? {
            ...c,
            consumables: [{ id: 'keep_me', defId: 'med_miracle_diamond', rarity: 'diamond', category: 'medical' }],
            activeConsumableEffects: [
              { id: 'e_1p', defId: 'spec_double_prog_gold', kind: 'double_progression', playerId: p1.id, remainingMatches: 1 },
              { id: 'e_3p', defId: 'pos_role_3p_silver', kind: 'role_fit', playerId: p2.id, remainingMatches: 3 },
            ],
          }
        : c
    ),
  };
  const afterR1 = completeCurrentRound(roundDecState);
  const clubAfterR1 = afterR1.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(clubAfterR1.activeConsumableEffects?.length, 1);
  assert.equal(clubAfterR1.activeConsumableEffects![0].id, 'e_3p');
  assert.equal(clubAfterR1.activeConsumableEffects![0].remainingMatches, 2);

  // Final round -> offseason: preserves Locker intact, expires remaining activeConsumableEffects
  const finalRoundState: LeagueState = {
    ...afterR1,
    currentRound: afterR1.totalRounds,
    matches: afterR1.matches.map((m) =>
      m.round === afterR1.totalRounds ? { ...m, status: 'scheduled' as const } : { ...m, status: 'finished' as const }
    ),
  };
  const afterOffseason = completeCurrentRound(finalRoundState);
  assert.equal(afterOffseason.status, 'offseason');
  const clubOffseason = afterOffseason.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(clubOffseason.consumables?.some((c) => c.id === 'keep_me'), true, 'Locker must survive offseason');
  assert.equal(clubOffseason.activeConsumableEffects?.length ?? 0, 0, 'Active match effects must expire in offseason');

  // Discard from locker
  const discarded = discardClubConsumable(afterOffseason, myClub.id, 'keep_me');
  assert.equal(discarded.ok, true);
  assert.equal(discarded.league.clubs.find((c) => c.id === myClub.id)!.consumables?.length ?? 0, 0);
});

test('Consumables: retrocompatible migration, compact syncCodec v4 round-trip (omitted when empty) & SSR visual smoke test', () => {
  const base = createDemoLeagueState('u_cons_codec', 'Míster Codec', 'cons_codec_seed');
  const myClub = base.clubs.find((c) => !c.isBot && c.userId === 'u_cons_codec')!;
  const botClub = base.clubs.find((c) => c.isBot)!;
  const squad = base.players.filter((p) => p.ownerClubId === myClub.id);

  // 1. Legacy league without consumable fields migrates cleanly
  const migratedLegacy = migrateLeagueState(base);
  const legacyClub = migratedLegacy.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(legacyClub.consumables, undefined);
  assert.equal(legacyClub.pendingConsumablePacks, undefined);
  assert.equal(legacyClub.activeConsumableEffects, undefined);

  // 2. Populated club packs compactly and round-trips losslessly; empty/Bot clubs omit fields completely
  const populated: LeagueState = {
    ...base,
    clubs: base.clubs.map((c) =>
      c.id === myClub.id
        ? {
            ...c,
            consumables: [
              { id: 'ci_1', defId: 'perf_stat_bronze', rarity: 'bronze', category: 'performance', targetStat: 'pas', createdMatchday: 3 },
              { id: 'ci_2', defId: 'pos_perm_diamond', rarity: 'diamond', category: 'position', createdMatchday: 4 },
            ],
            pendingConsumablePacks: [
              {
                id: 'cpk_s1_r4',
                season: 1,
                matchday: 4,
                resultContext: 'win_human',
                revealedChoices: [
                  { id: 'rc_1', defId: 'ene1_gold', rarity: 'gold', category: 'energy_single', createdMatchday: 4 },
                  { id: 'rc_2', defId: 'med_physio_silver', rarity: 'silver', category: 'medical', createdMatchday: 4 },
                  { id: 'rc_3', defId: 'spec_tactic_silver', rarity: 'silver', category: 'special', createdMatchday: 4 },
                ],
              },
            ],
            activeConsumableEffects: [
              { id: 'ce_1', defId: 'pos_role_3p_silver', kind: 'role_fit', playerId: squad[1].id, remainingMatches: 2 },
              { id: 'ce_2', defId: 'spec_tactic_silver', kind: 'master_plan', remainingMatches: 1 },
            ],
          }
        : c
    ),
  };

  const packed = packStateSnapshot(populated);
  const wireParsed = JSON.parse(packed.json) as { clubs: Record<string, unknown>[] };
  const wireBot = wireParsed.clubs.find((c) => c.id === botClub.id)!;
  assert.equal('_ci' in wireBot, false, 'Empty consumables must be omitted from wire JSON');
  assert.equal('_cp' in wireBot, false, 'Empty pendingConsumablePacks must be omitted from wire JSON');
  assert.equal('_ce' in wireBot, false, 'Empty activeConsumableEffects must be omitted from wire JSON');

  const unpacked = unpackStateSnapshot(packed)!;
  const restored = unpacked.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(restored.consumables?.length, 2);
  assert.equal(restored.consumables![0].targetStat, 'pas');
  assert.equal(restored.consumables![1].defId, 'pos_perm_diamond');
  assert.equal(restored.pendingConsumablePacks?.length, 1);
  assert.equal(restored.pendingConsumablePacks![0].revealedChoices?.length, 3);
  assert.equal(restored.pendingConsumablePacks![0].resultContext, 'win_human');
  assert.equal(restored.activeConsumableEffects?.length, 2);
  assert.equal(restored.activeConsumableEffects![1].kind, 'master_plan');

  // 3. SSR smoke test of ConsumableVisual, ConsumablePackModal, ApplyConsumableModal & ClubMailboxModal
  const packHtml = renderToStaticMarkup(React.createElement(ClosedConsumablePackVisual, { height: 140 }));
  assert.ok(packHtml.includes('CONSUMIBLES'));
  assert.ok(packHtml.includes('/consumables/pack-consumable-closed.webp'));

  const cardHtml = renderToStaticMarkup(
    React.createElement(ConsumableCard, { consumable: restored.consumables![0], showAura: true })
  );
  assert.ok(cardHtml.includes('Chispa de Stat'));
  assert.ok(cardHtml.includes('+3 PAS'));
  assert.ok(cardHtml.includes('/consumables/consumable-frame-bronze.webp'));
  assert.ok(cardHtml.includes('/consumables/icon-perf-bronze.webp'));

  const badgeHtml = renderToStaticMarkup(
    React.createElement(ConsumableEffectMicroBadge, { effect: restored.activeConsumableEffects![0] })
  );
  assert.ok(badgeHtml.includes('/consumables/icon-pos-silver.webp'));

  const modalHtml = renderToStaticMarkup(
    React.createElement(ConsumablePackModal, {
      pack: restored.pendingConsumablePacks![0],
      club: restored,
      skipOpeningAnimation: true,
      onConfirmChoice: () => {},
      onClose: () => {},
    })
  );
  assert.ok(modalHtml.includes('Elige 1 de 3'));

  const applyHtml = renderToStaticMarkup(
    React.createElement(ApplyConsumableModal, {
      consumable: restored.consumables![0],
      club: restored,
      clubPlayers: squad,
      onConfirm: () => {},
      onClose: () => {},
    })
  );
  assert.ok(applyHtml.includes('Chispa de Stat'));

  // 4. Player-first direct consumable picker (Plantilla -> Jugador -> Consumible)
  const fieldPlayer = squad.find((p) => p.position !== 'POR')!;
  const injuredFieldPlayer = {
    ...fieldPlayer,
    healthStatus: 'injured' as const,
    injuryRoundsRemaining: 3,
    stamina: 60,
  };
  const clubForPlayerPicker = {
    ...restored,
    activeConsumableEffects: [],
    consumables: [
      { id: 'c_perf', defId: 'perf_stat_bronze' as const, rarity: 'bronze' as const, category: 'performance' as const, targetStat: 'atk' as const },
      { id: 'c_gk', defId: 'perf_stat_bronze' as const, rarity: 'bronze' as const, category: 'performance' as const, targetStat: 'gk' as const },
      { id: 'c_team', defId: 'spec_tactic_silver' as const, rarity: 'silver' as const, category: 'special' as const },
      { id: 'c_med', defId: 'med_physio_silver' as const, rarity: 'silver' as const, category: 'medical' as const },
    ],
  };
  const eligibleForInjured = getEligibleConsumablesForPlayer(clubForPlayerPicker, injuredFieldPlayer);
  assert.deepEqual(
    eligibleForInjured.map((c) => c.id),
    ['c_med', 'c_perf'],
    'Must exclude GK-only & team consumables, and prioritize medical card first for an injured player'
  );
  const playerModalHtml = renderToStaticMarkup(
    React.createElement(PlayerConsumableModal, {
      player: injuredFieldPlayer,
      club: clubForPlayerPicker,
      clubPlayers: squad.map((p) => (p.id === injuredFieldPlayer.id ? injuredFieldPlayer : p)),
      onApply: () => {},
      onClose: () => {},
    })
  );
  assert.ok(playerModalHtml.includes(injuredFieldPlayer.name));
  assert.ok(playerModalHtml.includes('Fisioterapia'));
});

test('Post-match ratings & Arcade performance deltas stay balanced across lines and avoid mass defense penalties on losses', () => {
  const lobby = createNewLeagueLobby({
    leagueName: 'Rating Balance Check',
    gameMode: 'arcade',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 20,
    adminId: 'u_bal',
    managerName: 'Coach',
    clubName: 'FC Balance',
    shortName: 'BAL',
    primaryColor: '#16a34a',
    secondaryColor: '#ffffff',
  });
  const league = startLeagueSeason(lobby);

  let losses = 0;
  let totalDefNegOnLoss = 0;
  let allDefNegLosses = 0;
  let totalRatings = 0;
  let totalMinusTwo = 0;
  const lineTotals: Record<'POR' | 'DEF' | 'MED' | 'DEL', { n: number; sumDelta: number; sumRating: number; plusTwo: number }> = {
    POR: { n: 0, sumDelta: 0, sumRating: 0, plusTwo: 0 },
    DEF: { n: 0, sumDelta: 0, sumRating: 0, plusTwo: 0 },
    MED: { n: 0, sumDelta: 0, sumRating: 0, plusTwo: 0 },
    DEL: { n: 0, sumDelta: 0, sumRating: 0, plusTwo: 0 },
  };

  for (const m of league.matches) {
    const home = league.clubs.find((c) => c.id === m.homeClubId)!;
    const away = league.clubs.find((c) => c.id === m.awayClubId)!;
    const sim = simulateDeterministicMatch(
      m,
      home,
      away,
      league.players.filter((p) => p.ownerClubId === home.id),
      league.players.filter((p) => p.ownerClubId === away.id),
      league.totalRounds
    );
    if (sim.forfeit || !sim.analytics) continue;

    for (const side of ['home', 'away'] as const) {
      const clubId = side === 'home' ? home.id : away.id;
      const gf = side === 'home' ? sim.homeScore : sim.awayScore;
      const ga = side === 'home' ? sim.awayScore : sim.homeScore;
      const lost = gf < ga;
      const sideRatings = sim.analytics.playerRatings.filter((r) => r.clubId === clubId);
      let defCount = 0;
      let defNeg = 0;

      for (const r of sideRatings) {
        const line = getPositionLine(r.position);
        const ch = getMatchPerformanceStatChange(r.rating, r.position, r.playerId === sim.analytics.mvpPlayerId);
        const delta = ch?.delta ?? 0;
        totalRatings++;
        if (delta <= -2) totalMinusTwo++;
        lineTotals[line].n++;
        lineTotals[line].sumDelta += delta;
        lineTotals[line].sumRating += r.rating;
        if (delta >= 2) lineTotals[line].plusTwo++;

        if (line === 'DEF') {
          defCount++;
          if (delta < 0) defNeg++;
        }
      }

      if (lost) {
        losses++;
        totalDefNegOnLoss += defNeg;
        if (defCount > 0 && defNeg === defCount) allDefNegLosses++;
      }
    }
  }

  assert.ok(losses > 20, 'Expected sufficient losing matches in full season simulation');
  const avgDefNegOnLoss = totalDefNegOnLoss / losses;
  const allDefNegRate = allDefNegLosses / losses;
  assert.ok(
    avgDefNegOnLoss < 0.75,
    `Average defenders penalized on a loss should be < 0.75, got ${avgDefNegOnLoss.toFixed(2)}`
  );
  assert.ok(
    allDefNegRate < 0.05,
    `All defenders penalized together should be very rare (<5% of losses), got ${(allDefNegRate * 100).toFixed(1)}%`
  );
  assert.ok(
    totalMinusTwo / totalRatings < 0.003,
    `-2 regressions must be ultra-rare (<0.3%), got ${((totalMinusTwo / totalRatings) * 100).toFixed(3)}%`
  );

  // All 4 position lines should have balanced positive progression and defenders should realistically earn +2 games
  assert.ok(
    lineTotals.DEF.plusTwo > 0,
    'Defenders should be able to earn +2 masterclass performances over a full season'
  );
  for (const line of ['POR', 'DEF', 'MED', 'DEL'] as const) {
    const avgNet = lineTotals[line].sumDelta / lineTotals[line].n;
    const avgRating = lineTotals[line].sumRating / lineTotals[line].n;
    assert.ok(
      avgNet >= 0.04,
      `Line ${line} net stat delta should stay solidly positive (>= 0.04) over a full season, got ${avgNet.toFixed(3)}`
    );
    assert.ok(
      avgRating >= 6.1 && avgRating <= 6.8,
      `Line ${line} average rating should stay in [6.1, 6.8], got ${avgRating.toFixed(2)}`
    );
  }
});

test('Economy Modules: 6 independent flags, lobby T1 lock, legacy migration, Club tab visibility & module coexistence', () => {
  // 1. New leagues default all 6 economy flags to true
  const lobby = createNewLeagueLobby({
    leagueName: 'Liga Modular',
    maxTeams: 10,
    matchesPerDay: 1,
    matchHours: ['20:00'],
    marketSize: 16,
    adminId: 'u_mod',
    managerName: 'Admin',
    clubName: 'Real Modular CF',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  const mods = resolveLeagueEconomyModules(lobby);
  assert.deepEqual(mods, {
    dynamicTicketingEnabled: true,
    dynamicSponsorsEnabled: true,
    extraRevenueEnabled: true,
    bankLoansEnabled: true,
    clubStaffEnabled: true,
    randomDilemmasEnabled: true,
  });
  assert.equal(shouldShowClubTab(lobby), true);

  // 2. Flags can be toggled independently in Lobby T1
  const onlyBank = setLeagueEconomyModules(lobby, {
    clubStaffEnabled: false,
    extraRevenueEnabled: false,
  });
  assert.equal(onlyBank.clubStaffEnabled, false);
  assert.equal(onlyBank.bankLoansEnabled, true);
  assert.equal(shouldShowClubTab(onlyBank), true);

  const noClubTab = setLeagueEconomyModules(onlyBank, { bankLoansEnabled: false });
  assert.equal(shouldShowClubTab(noClubTab), false);

  // 3. Locked once season starts
  const active = startLeagueSeason(noClubTab);
  const attemptedChange = setLeagueEconomyModules(active, { bankLoansEnabled: true });
  assert.equal(attemptedChange.bankLoansEnabled, false);

  // 4. Legacy migration sets all 6 flags strictly to false
  const legacyRaw = { ...lobby } as Record<string, unknown>;
  delete legacyRaw.dynamicTicketingEnabled;
  delete legacyRaw.dynamicSponsorsEnabled;
  delete legacyRaw.extraRevenueEnabled;
  delete legacyRaw.bankLoansEnabled;
  delete legacyRaw.clubStaffEnabled;
  delete legacyRaw.randomDilemmasEnabled;
  const migrated = migrateLeagueState(legacyRaw as unknown as typeof lobby);
  assert.deepEqual(resolveLeagueEconomyModules(migrated), {
    dynamicTicketingEnabled: false,
    dynamicSponsorsEnabled: false,
    extraRevenueEnabled: false,
    bankLoansEnabled: false,
    clubStaffEnabled: false,
    randomDilemmasEnabled: false,
  });
  assert.equal(shouldShowClubTab(migrated), false);

  // 5. Coexistence: Marketing Director hides Merchandising in ClubTab when extraRevenueEnabled === false
  const clubNoMerch = startLeagueSeason(
    setLeagueEconomyModules(lobby, { extraRevenueEnabled: false })
  );
  const humanClub = clubNoMerch.clubs.find((c) => !c.isBot)!;
  const clubTabHtml = renderToStaticMarkup(
    React.createElement(ClubTab, {
      league: clubNoMerch,
      myClub: humanClub,
      isDemo: false,
      onUpgradeStaff: () => {},
      onChooseYouthTrial: () => {},
      onSignPrivateScout: () => {},
      onTakeLoan: () => {},
      onRepayLoanEarly: () => {},
    })
  );
  assert.ok(clubTabHtml.includes('Director de Marketing'));
  assert.equal(
    clubTabHtml.includes('Merchandising'),
    false,
    'Marketing Director copy must hide Merchandising when extraRevenueEnabled === false'
  );

  // 6. Coexistence: Dilemma #38 requires Youth Director >= 1, and #14 falls back to budget when extraRevenueEnabled === false
  const dil38Def = DILEMMAS_CATALOG.find((d) => d.number === 38)!;
  const dil14Def = DILEMMAS_CATALOG.find((d) => d.number === 14)!;
  assert.equal(dil38Def.conditions?.requiresStaffRole?.role, 'youthDirector');
  assert.equal(dil38Def.conditions?.requiresStaffRole?.minLevel, 1);
  // Without Youth Director Lv1, organic delivery must never pick #38 even if all other 57 are already seen
  const allOthersSeen = DILEMMAS_CATALOG.filter((d) => d.number !== 38).map((d) => d.id);
  const lgOnly38Left = {
    ...clubNoMerch,
    clubs: clubNoMerch.clubs.map((c) =>
      c.id === humanClub.id ? { ...c, seenDilemmaIds: allOthersSeen } : c
    ),
  };
  const organicPick = deliverDilemmaToClub(lgOnly38Left, humanClub.id, 2);
  assert.ok(organicPick.deliveredMail);
  assert.notEqual(
    organicPick.deliveredMail!.dilemma!.dilemmaId,
    dil38Def.id,
    'Dilemma #38 must be excluded organically when Youth Director is Lv0'
  );

  const dil14 = deliverDilemmaToClub(clubNoMerch, humanClub.id, 2, {
    forceDilemmaId: dil14Def.id,
  });
  assert.ok(dil14.deliveredMail, 'Dilemma #14 should still trigger without Merchandising using budget fallback');
  assert.equal(
    dil14.deliveredMail!.dilemma!.options[0].summary.includes('Merchandising'),
    false,
    'Dilemma #14 option summary should use fallback text without Merchandising'
  );
});

test('Dynamic Ticketing: Match Appeal, price elasticity, <20% boycott, Lv2 cost & ZERO Efecto Caldera', () => {
  // 1. Stadium Lv1 -> Lv2 cost is €750.000
  assert.equal(STADIUM_LEVEL_2_UPGRADE_COST, 750_000);
  assert.equal(calculateStadiumUpgradeCost(1), 750_000);

  // 2. Match Appeal & elasticity across tiers
  const lg = createDemoLeagueState('u_tick', 'Rubén', 'tick_seed');
  const home = lg.clubs.find((c) => !c.isBot)!;
  const awayHuman = { ...lg.clubs.find((c) => c.id !== home.id)!, isBot: false };
  const appealNormal = calculateMatchAppeal(
    { ...lg, clubs: lg.clubs.map((c) => (c.id === awayHuman.id ? awayHuman : c)) },
    { ...home, fanHappiness: 60 },
    awayHuman
  );
  assert.ok(appealNormal.score >= 50 && appealNormal.score <= 100);
  assert.ok(appealNormal.factors.some((f) => f.label.includes('Rival humano')));

  // Cold match (appeal 10): Low earns MORE than Abusive
  const coldLow = calculateDynamicTicketing(1, 'low', 50, 10);
  const coldAbusive = calculateDynamicTicketing(1, 'abusive', 50, 10);
  assert.ok(
    coldLow.gateReceipts > coldAbusive.gateReceipts,
    `In cold match, Low (€${coldLow.gateReceipts}) must beat Abusive (€${coldAbusive.gateReceipts})`
  );

  // Club Day (appeal 90): Abusive earns MORE than Low
  const hotLow = calculateDynamicTicketing(1, 'low', 80, 90);
  const hotAbusive = calculateDynamicTicketing(1, 'abusive', 80, 90);
  assert.ok(
    hotAbusive.gateReceipts > hotLow.gateReceipts,
    `In Club Day, Abusive (€${hotAbusive.gateReceipts}) must beat Low (€${hotLow.gateReceipts})`
  );

  // <20% boycott applies -35% on High & Abusive, NOT on Low/Normal
  const highNoBoycott = calculateDynamicTicketing(2, 'high', 25, 50);
  const highBoycott = calculateDynamicTicketing(2, 'high', 15, 50);
  assert.equal(highNoBoycott.isBoycott, false);
  assert.equal(highBoycott.isBoycott, true);
  assert.ok(
    Math.abs(highBoycott.attendance / highNoBoycott.attendance - 0.65) < 0.03,
    'Boycott (<20%) must cut High ticket attendance by ~35%'
  );
  const normalBoycott = calculateDynamicTicketing(2, 'normal', 15, 50);
  assert.equal(normalBoycott.isBoycott, false);

  // 3. ZERO EFECTO CALDERA: varying fanHappiness (0% vs 100%) produces identical match result when dynamicTicketingEnabled === true
  const match = lg.matches.find((m) => m.homeClubId === home.id && m.round === 1) ?? lg.matches[0];
  const hClub = lg.clubs.find((c) => c.id === match.homeClubId)!;
  const aClub = lg.clubs.find((c) => c.id === match.awayClubId)!;
  const hPlayers = lg.players.filter((p) => p.ownerClubId === hClub.id);
  const aPlayers = lg.players.filter((p) => p.ownerClubId === aClub.id);
  const simLowHappy = simulateDeterministicMatch(
    match,
    { ...hClub, fanHappiness: 0 },
    aClub,
    hPlayers,
    aPlayers,
    lg.totalRounds || 18,
    { dynamicTicketingEnabled: true }
  );
  const simHighHappy = simulateDeterministicMatch(
    match,
    { ...hClub, fanHappiness: 100 },
    aClub,
    hPlayers,
    aPlayers,
    lg.totalRounds || 18,
    { dynamicTicketingEnabled: true }
  );
  assert.equal(simLowHappy.homeScore, simHighHappy.homeScore, 'No Efecto Caldera on homeScore');
  assert.equal(simLowHappy.awayScore, simHighHappy.awayScore, 'No Efecto Caldera on awayScore');
  assert.equal(
    simLowHappy.timeline.length,
    simHighHappy.timeline.length,
    'No Efecto Caldera on match timeline'
  );
});

test('Dynamic Sponsors: all 18 brands, free T1 slot, duration scaling, mini-missions, 2x termination & expiry mail', () => {
  // 1. Exact catalog count: 18 unique sponsors
  assert.equal(DYNAMIC_SPONSOR_CATALOG.length, 18);
  assert.equal(new Set(DYNAMIC_SPONSOR_CATALOG.map((s) => s.id)).size, 18);

  // 2. Duration scaling short (<=22) vs long (>22)
  assert.equal(calculateDynamicSponsorDuration('short', 18, 1), 6);
  assert.equal(calculateDynamicSponsorDuration('medium', 18, 1), 9);
  assert.equal(calculateDynamicSponsorDuration('short', 38, 1), 10);
  assert.equal(calculateDynamicSponsorDuration('medium', 38, 1), 18);
  assert.equal(calculateDynamicSponsorDuration('short', 18, 16), 3); // capped by remaining rounds

  // 3. New league T1 starts with 0 sponsors (free Lv1 slot)
  const lobby = createNewLeagueLobby({
    leagueName: 'Liga Sponsors',
    maxTeams: 10,
    matchesPerDay: 1,
    matchHours: ['20:00'],
    marketSize: 12,
    adminId: 'u_sp',
    managerName: 'Admin',
    clubName: 'Sponsor United',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  const started = startLeagueSeason(lobby);
  const myClub = started.clubs.find((c) => !c.isBot)!;
  assert.equal(myClub.dynamicSponsors?.length ?? 0, 0, 'T1 must start with free Lv1 dynamic sponsor slot');

  // 4. Sign Estrella Sureña, block duplicate brand, block Lv2 brand at Lv1 stadium
  const afterSign = signDynamicSponsor(started, myClub.id, 'sponsor_estrella_surena');
  const clubSigned = afterSign.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(clubSigned.dynamicSponsors?.length, 1);
  assert.equal(clubSigned.dynamicSponsors![0].id, 'sponsor_estrella_surena');

  // Duplicate brand blocked even with 2 slots
  const withLv2 = {
    ...afterSign,
    clubs: afterSign.clubs.map((c) => (c.id === myClub.id ? { ...c, stadiumLevel: 2 } : c)),
  };
  const dupAttempt = signDynamicSponsor(withLv2, myClub.id, 'sponsor_estrella_surena');
  assert.equal(dupAttempt.clubs.find((c) => c.id === myClub.id)!.dynamicSponsors!.length, 1);

  // 5. Early termination deducts 2x perRoundPayout & frees slot
  const contract = clubSigned.dynamicSponsors![0];
  const expectedPenalty = calculateSponsorTerminationPenalty(contract);
  assert.equal(expectedPenalty, contract.perRoundPayout * 2);
  const afterTerm = terminateDynamicSponsor(afterSign, myClub.id, contract.id);
  const clubAfterTerm = afterTerm.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(clubAfterTerm.dynamicSponsors?.length ?? 0, 0);
  assert.equal(clubAfterTerm.budget, clubSigned.budget - expectedPenalty);

  // 6. Mini-mission completion (Bambo >= 65% happiness at expiry) & expiration mail
  const withBambo = signDynamicSponsor(afterTerm, myClub.id, 'sponsor_bambo');
  const preExpiry: typeof withBambo = {
    ...withBambo,
    clubs: withBambo.clubs.map((c) =>
      c.id === myClub.id
        ? {
            ...c,
            fanHappiness: 75,
            dynamicSponsors: c.dynamicSponsors!.map((sp) => ({ ...sp, roundsRemaining: 1 })),
          }
        : c
    ),
  };
  const preRank = new Map(preExpiry.clubs.map((c, idx) => [c.id, idx + 1]));
  const myMatchR1 = preExpiry.matches.find(
    (m) => m.round === 1 && (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
  )!;
  const fakeSettledMatch = {
    ...myMatchR1,
    status: 'finished' as const,
    homeScore: 2,
    awayScore: 0,
    timeline: [],
  };
  const processed = processRoundDynamicSponsors(
    {
      ...preExpiry,
      matches: preExpiry.matches.map((m) => (m.id === myMatchR1.id ? fakeSettledMatch : m)),
    },
    [fakeSettledMatch],
    preRank,
    preRank,
    false
  );
  const clubPost = processed.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(clubPost.dynamicSponsors?.length ?? 0, 0, 'Expired sponsor must be removed');
  assert.equal(
    clubPost.budget,
    preExpiry.clubs.find((c) => c.id === myClub.id)!.budget + 280_000,
    'Completed Bambo mission must credit €280.000 bonus'
  );
  assert.ok(
    (clubPost.mailbox ?? []).some((m) => m.category === 'sponsor'),
    'Sponsor expiration must deliver a sponsor mailbox message'
  );
});

test('Dynamic Sponsors UI display: accurate progress bars and labels for all 18 mission kinds', () => {
  const makeContract = (
    overrides: Partial<import('../types/game').DynamicSponsorContract> &
      Pick<
        import('../types/game').DynamicSponsorContract,
        'id' | 'name' | 'missionKind' | 'missionTarget'
      >
  ): import('../types/game').DynamicSponsorContract => ({
    sector: 'Test',
    minStadiumLevel: 1,
    durationTier: 'medium',
    seasonPayout: 2_300_000,
    perRoundPayout: 127_778,
    bonusPayout: 450_000,
    signedSeason: 1,
    signedRound: 1,
    durationRounds: 9,
    roundsRemaining: 3,
    missionDescription: 'Test mission',
    missionProgress: 0,
    missionRoundsTracked: 6,
    ...overrides,
  });

  // 1. Cacaolux (u23_starters_ratio): 60% of 9 rounds = 6 required matches (NOT 60!)
  const cacaoluxGuaranteed = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_cacaolux',
      name: 'Cacaolux',
      missionKind: 'u23_starters_ratio',
      missionTarget: 60,
      missionSecondaryTarget: 2,
      durationRounds: 9,
      roundsRemaining: 3,
      missionRoundsTracked: 6,
      missionProgress: 6,
    })
  );
  assert.equal(cacaoluxGuaranteed.pct, 100);
  assert.equal(cacaoluxGuaranteed.label, '6/6 jor.');
  assert.equal(cacaoluxGuaranteed.status, 'on_track');

  // Cacaolux in progress (3/6 with 3 remaining -> 50%, still possible)
  const cacaoluxMid = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_cacaolux',
      name: 'Cacaolux',
      missionKind: 'u23_starters_ratio',
      missionTarget: 60,
      durationRounds: 9,
      roundsRemaining: 3,
      missionRoundsTracked: 6,
      missionProgress: 3,
    })
  );
  assert.equal(cacaoluxMid.pct, 50);
  assert.equal(cacaoluxMid.label, '3/6 jor.');
  assert.equal(cacaoluxMid.status, 'in_progress');

  // Cacaolux mathematically impossible (2 + 3 = 5 < 6 -> failed)
  const cacaoluxFailed = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_cacaolux',
      name: 'Cacaolux',
      missionKind: 'u23_starters_ratio',
      missionTarget: 60,
      durationRounds: 9,
      roundsRemaining: 3,
      missionRoundsTracked: 6,
      missionProgress: 2,
    })
  );
  assert.equal(cacaoluxFailed.status, 'failed');

  // Cacaolux in long league (18 rounds -> ceil(18 * 0.6) = 11)
  const cacaoluxLong = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_cacaolux',
      name: 'Cacaolux',
      missionKind: 'u23_starters_ratio',
      missionTarget: 60,
      durationRounds: 18,
      roundsRemaining: 10,
      missionRoundsTracked: 8,
      missionProgress: 6,
    })
  );
  assert.equal(cacaoluxLong.label, '6/11 jor.');
  assert.equal(cacaoluxLong.pct, 55);

  // 2. Toro Rojo (avg_goals_per_match): 8 goals in 3 matches = 2.67 g/p >= 2.0 -> 100% on_track
  const toroOnTrack = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_toro_rojo',
      name: 'Toro Rojo Energy',
      missionKind: 'avg_goals_per_match',
      missionTarget: 20,
      durationRounds: 6,
      roundsRemaining: 3,
      missionRoundsTracked: 3,
      missionProgress: 8,
    })
  );
  assert.equal(toroOnTrack.pct, 100);
  assert.equal(toroOnTrack.label, '2,7/2,0 g/p');
  assert.equal(toroOnTrack.status, 'on_track');

  // 3. Fly Ibérica (finish_podium): 1st place -> 100% on_track, 8th place -> 38% in_progress (not inverted!)
  const flyFirst = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_fly_iberica',
      name: 'Fly Ibérica',
      missionKind: 'finish_podium',
      missionTarget: 3,
      missionProgress: 1,
    }),
    { currentRank: 1, totalTeams: 10 }
  );
  assert.equal(flyFirst.pct, 100);
  assert.equal(flyFirst.label, '1º (Top 3)');
  assert.equal(flyFirst.status, 'on_track');

  const flyEighth = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_fly_iberica',
      name: 'Fly Ibérica',
      missionKind: 'finish_podium',
      missionTarget: 3,
      missionProgress: 8,
    }),
    { currentRank: 8, totalTeams: 10 }
  );
  assert.equal(flyEighth.pct, 38);
  assert.equal(flyEighth.label, '8º (Top 3)');
  assert.equal(flyEighth.status, 'in_progress');

  // 4. Decatlonis (zero_red_cards): clean 4/6 -> 67% on_track; red card -> failed
  const decatClean = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_decatlonis',
      name: 'Decatlonis',
      missionKind: 'zero_red_cards',
      missionTarget: 0,
      durationRounds: 6,
      roundsRemaining: 2,
      missionRoundsTracked: 4,
      missionProgress: 0,
    })
  );
  assert.equal(decatClean.pct, 67);
  assert.equal(decatClean.label, '0 rojas (4/6 jor.)');
  assert.equal(decatClean.status, 'on_track');

  const decatRed = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_decatlonis',
      name: 'Decatlonis',
      missionKind: 'zero_red_cards',
      missionTarget: 0,
      durationRounds: 6,
      roundsRemaining: 2,
      missionRoundsTracked: 4,
      missionProgress: 1,
      missionFailed: true,
    })
  );
  assert.equal(decatRed.status, 'failed');
  assert.equal(decatRed.pct, 100);

  // 5. Adidax Prime (podium_happiness_and_star): evaluates all 3 parts instead of 78/3
  const adidaxAll = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_adidax',
      name: 'Adidax Prime',
      missionKind: 'podium_happiness_and_star',
      missionTarget: 3,
      missionSecondaryTarget: 75,
      missionProgress: 78,
      missionSecondaryProgress: 1,
    }),
    { currentRank: 2, totalTeams: 10, currentFanHappiness: 80, hasGoldOrDiamondStarter: true }
  );
  assert.equal(adidaxAll.pct, 100);
  assert.equal(adidaxAll.status, 'on_track');
  assert.ok(adidaxAll.label.includes('2º'));
  assert.ok(adidaxAll.label.includes('78%'));

  // 6. Rakutek Global (wins_and_clean_sheets): tracks both wins and clean sheets
  const rakutek = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_rakutek',
      name: 'Rakutek Global',
      missionKind: 'wins_and_clean_sheets',
      missionTarget: 6,
      missionSecondaryTarget: 3,
      missionProgress: 6,
      missionSecondaryProgress: 1,
    })
  );
  assert.equal(rakutek.label, '6/6 V · 1/3 P0');
  assert.equal(rakutek.pct, 67);
  assert.equal(rakutek.status, 'in_progress');

  // 7. Qatir Airways (lead_rounds_and_top2): tracks rounds led + current rank
  const qatir = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_qatir',
      name: 'Qatir Airways',
      missionKind: 'lead_rounds_and_top2',
      missionTarget: 5,
      missionSecondaryTarget: 2,
      durationRounds: 18,
      roundsRemaining: 6,
      missionRoundsTracked: 12,
      missionProgress: 5,
    }),
    { currentRank: 2, totalTeams: 10 }
  );
  assert.equal(qatir.pct, 100);
  assert.equal(qatir.status, 'on_track');
  assert.equal(qatir.label, '5/5 líd. · 2º');

  // 8. Bambo Panadería (end_happiness_min) & Banco Cantabria (finish_top_half)
  const bambo = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_bambo',
      name: 'Bambo Panadería',
      missionKind: 'end_happiness_min',
      missionTarget: 65,
      missionProgress: 60,
    }),
    { currentFanHappiness: 72 }
  );
  assert.equal(bambo.pct, 100);
  assert.equal(bambo.label, '72%/65%');
  assert.equal(bambo.status, 'on_track');

  const banco = getDynamicSponsorMissionDisplay(
    makeContract({
      id: 'sponsor_banco_cantabria',
      name: 'Banco Cantabria',
      missionKind: 'finish_top_half',
      missionTarget: 1,
      missionProgress: 1,
    }),
    { currentRank: 4, totalTeams: 10 }
  );
  assert.equal(banco.pct, 100);
  assert.equal(banco.label, '4º (Top 5)');
  assert.equal(banco.status, 'on_track');

  // 9. Verify StadiumTab renders Cacaolux as 6/6 jor. instead of 6/60
  const demo = createDemoLeagueState('u_sp_ui', 'Rubén', 'sp_ui_seed');
  const demoClub = demo.clubs.find((c) => !c.isBot)!;
  const withCacaolux: typeof demo = {
    ...demo,
    dynamicSponsorsEnabled: true,
    clubs: demo.clubs.map((c) =>
      c.id === demoClub.id
        ? {
            ...c,
            dynamicSponsors: [
              makeContract({
                id: 'sponsor_cacaolux',
                name: 'Cacaolux',
                sector: 'Batidos',
                missionKind: 'u23_starters_ratio',
                missionDescription:
                  'Alinear al menos 2 titulares <23 años en el 60% de las jornadas del tramo',
                missionTarget: 60,
                missionSecondaryTarget: 2,
                durationRounds: 9,
                roundsRemaining: 3,
                missionRoundsTracked: 6,
                missionProgress: 6,
              }),
            ],
          }
        : c
    ),
  };
  const renderedHtml = renderToStaticMarkup(
    React.createElement(StadiumTab, {
      league: withCacaolux,
      myClub: withCacaolux.clubs.find((c) => c.id === demoClub.id)!,
      onUpgradeStadium: () => {},
      onChangeTicketPrice: () => {},
      onSignSponsor: () => {},
    })
  );
  assert.ok(renderedHtml.includes('6/6 jor.'), 'StadiumTab must show 6/6 jor. for Cacaolux');
  assert.ok(!renderedHtml.includes('6/60'), 'StadiumTab must not show 6/60 for Cacaolux');
});

test('Extra Revenue: Merchandising formula & Partidazo TV selection/payout', () => {
  const lg = createDemoLeagueState('u_extra', 'Rubén', 'extra_seed');
  const myClub = lg.clubs.find((c) => !c.isBot)!;
  const myPlayers = lg.players.filter((p) => p.ownerClubId === myClub.id);

  // 1. Merchandising increases with Franchise Star and Marketing Director
  const baseMerch = calculateClubMerchandising(lg, { ...myClub, fanHappiness: 60 }, myPlayers);
  assert.ok(baseMerch.total > 0);
  const withFranchise = myPlayers.map((p, idx) =>
    idx === 0 ? { ...p, isFranchisePlayer: true } : p
  );
  const franchiseMerch = calculateClubMerchandising(
    { ...lg, players: lg.players.map((p) => withFranchise.find((w) => w.id === p.id) ?? p) },
    { ...myClub, fanHappiness: 60 },
    withFranchise
  );
  assert.ok(franchiseMerch.franchiseBonus > 0);
  assert.ok(franchiseMerch.total > baseMerch.total);

  const mktMerch = calculateClubMerchandising(
    lg,
    {
      ...myClub,
      fanHappiness: 60,
      staff: {
        fitnessCoach: 0,
        chiefScout: 0,
        chiefMedic: 0,
        marketingDirector: 5,
        youthDirector: 0,
        assistantCoach: 0,
      },
    },
    myPlayers
  );
  assert.equal(mktMerch.marketingMult, 1.75);
  assert.ok(mktMerch.total > baseMerch.total);

  // 2. Partidazo TV prioritizes Human vs Human clash when present
  const r1Match = lg.matches.find((m) => m.round === 1 && m.homeClubId === myClub.id) ?? lg.matches[0];
  const withTwoHumans = {
    ...lg,
    clubs: lg.clubs.map((c) =>
      c.id === r1Match.homeClubId || c.id === r1Match.awayClubId ? { ...c, isBot: false } : c
    ),
  };
  assert.equal(selectFeaturedMatchId(withTwoHumans, 1), r1Match.id);

  const tvBonus = getFeaturedMatchTvBonus(withTwoHumans);
  assert.ok(tvBonus >= 180_000 && tvBonus <= 300_000);
});

test('Banking & 5 Equilibrium Locks: 4 banks, rates, max 1 loan, 65% retention, sprint lock, 55% solvency, early repay & negative lock', () => {
  assert.equal(BANK_CATALOG.length, 4);
  const lg = createDemoLeagueState('u_bank', 'Rubén', 'bank_seed');
  const myClub = lg.clubs.find((c) => !c.isBot)!;
  const myPlayers = lg.players.filter((p) => p.ownerClubId === myClub.id);

  // Fluctuating rates deterministic in range
  for (const bank of BANK_CATALOG) {
    const rate = getBankInterestRateForRound(lg.id, 1, 1, bank.id);
    assert.ok(rate.ratePct >= bank.minInterestPct && rate.ratePct <= bank.maxInterestPct);
  }

  // Lock 4: Solvency > 55% rejected with exact message
  const brokeIncomeLg: typeof lg = {
    ...lg,
    clubs: lg.clubs.map((c) =>
      c.id === myClub.id ? { ...c, stadiumLevel: 5, dynamicSponsors: [], sponsors: [], fanHappiness: 0 } : c
    ),
  };
  const insolventEval = evaluateLoanOffer(
    brokeIncomeLg,
    brokeIncomeLg.clubs.find((c) => c.id === myClub.id)!,
    myPlayers,
    'bank_bbvia',
    5_000_000
  );
  assert.equal(insolventEval.eligible, false);
  assert.equal(insolventEval.reason, 'Ingresos insuficientes para asumir esta cuota');

  // Lock 3: <= 4 rounds remaining blocks everything except Caja Vecinal
  const sprintLg: typeof lg = {
    ...lg,
    currentRound: lg.totalRounds - BANK_CONSTRAINTS.finalSprintRemainingRoundsLock,
    clubs: lg.clubs.map((c) => (c.id === myClub.id ? { ...c, stadiumLevel: 5, fanHappiness: 80 } : c)),
  };
  const sprintClub = sprintLg.clubs.find((c) => c.id === myClub.id)!;
  const cantabriaSprint = evaluateLoanOffer(sprintLg, sprintClub, myPlayers, 'bank_cantabria', 1_500_000);
  assert.equal(cantabriaSprint.eligible, false);
  const vecinalSprint = evaluateLoanOffer(sprintLg, sprintClub, myPlayers, 'bank_caja_vecinal', 500_000);
  assert.equal(vecinalSprint.eligible, true);

  // Take a valid loan & verify Lock 1 (max 1 active loan)
  const lv3Lg: typeof lg = {
    ...lg,
    clubs: lg.clubs.map((c) => (c.id === myClub.id ? { ...c, stadiumLevel: 3, fanHappiness: 80 } : c)),
  };
  const afterLoan = takeBankLoan(lv3Lg, myClub.id, 'bank_caja_vecinal', 500_000);
  const clubLoaned = afterLoan.clubs.find((c) => c.id === myClub.id)!;
  assert.ok(clubLoaned.loan);
  assert.equal(clubLoaned.budget, myClub.budget + 500_000);
  const secondLoanEval = evaluateLoanOffer(afterLoan, clubLoaned, myPlayers, 'bank_caja_vecinal', 500_000);
  assert.equal(secondLoanEval.eligible, false);

  // Lock 2: Offseason retention capped at 65% of prize and keeps remaining debt
  const bigDebtLoan = {
    ...clubLoaned.loan!,
    remainingPrincipal: 1_000_000,
    remainingInterest: 200_000,
    remainingInstallments: 6,
  };
  const retention = applyOffseasonLoanRetention({ ...clubLoaned, loan: bigDebtLoan }, 1_000_000, true);
  assert.equal(retention.retained, 650_000, 'Must retain at most 65% of season prize');
  assert.equal(retention.netPrize, 350_000);
  assert.ok(retention.updatedClub.loan, 'Remaining debt must carry over to next season');

  // Lock 5a: Early repayment charges remainingPrincipal + 25% remainingInterest
  const payoff = calculateEarlyRepaymentAmount(clubLoaned.loan!);
  assert.equal(
    payoff.payoffAmount,
    clubLoaned.loan!.remainingPrincipal + Math.round(clubLoaned.loan!.remainingInterest * 0.25)
  );
  const afterRepay = repayBankLoanEarly(afterLoan, myClub.id);
  const clubRepaid = afterRepay.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(clubRepaid.loan, undefined);
  assert.equal(clubRepaid.budget, clubLoaned.budget - payoff.payoffAmount);

  // Lock 5b: Negative budget blocks bids, direct offers, stadium & staff upgrades
  const negLg: typeof lg = {
    ...lg,
    clubs: lg.clubs.map((c) => (c.id === myClub.id ? { ...c, budget: -50_000 } : c)),
  };
  const freeAgent = negLg.players.find((p) => p.ownerClubId === null)!;
  assert.equal(
    placeBlindMarketBid(negLg, myClub.id, freeAgent.id, freeAgent.marketValue).marketBids.length,
    0
  );
  assert.equal(
    upgradeClubStadium(negLg, myClub.id).clubs.find((c) => c.id === myClub.id)!.stadiumLevel,
    myClub.stadiumLevel
  );
  assert.equal(
    getClubStaffLevel(
      upgradeClubStaff(negLg, myClub.id, 'fitnessCoach').clubs.find((c) => c.id === myClub.id)!.staff,
      'fitnessCoach',
      true
    ),
    0
  );
});

test('Club Staff: all 6 permanent roles (€0 upkeep), Fitness, Scout, Medic, Marketing, Youth Trial & Assistant Coach', () => {
  assert.equal(STAFF_CATALOG.length, 6);
  for (const s of STAFF_CATALOG) {
    assert.equal(s.maintenanceCostPerRound, 0, `${s.role} must have €0 per-round upkeep`);
  }

  let lg = createDemoLeagueState('u_staff', 'Rubén', 'staff_seed');
  const myClubId = lg.clubs.find((c) => !c.isBot)!.id;
  lg = {
    ...lg,
    clubs: lg.clubs.map((c) => (c.id === myClubId ? { ...c, budget: 50_000_000 } : c)),
  };

  // 1. Fitness Coach multiplicative drain does NOT alter ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN
  assert.equal(ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN, 3.5);
  assert.equal(computeMatchStaminaDelta(90, 0.5), -1.75);
  assert.equal(ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN, 3.5);

  // 2. Chief Scout: N1 thermometer, N2 -12% salary, N3 95% min bid & -5% discount, N4 Private Agenda
  for (let i = 0; i < 4; i++) {
    lg = upgradeClubStaff(lg, myClubId, 'chiefScout');
  }
  const scoutClub = lg.clubs.find((c) => c.id === myClubId)!;
  assert.equal(getClubStaffLevel(scoutClub.staff, 'chiefScout', true), 4);

  const freeAgent = lg.players.find((p) => p.ownerClubId === null)!;
  const minBid95 = getClubMinBidAmount(freeAgent, scoutClub, true);
  assert.equal(minBid95, Math.round(freeAgent.marketValue * 0.95));

  // Thermometer qualitative levels + minBid 95% accepted + -5% final cost & -12% salary on win
  assert.equal(getAuctionCompetitionThermometer([], freeAgent.id).level, 'calm');
  const bid1 = placeBlindMarketBid(
    {
      ...lg,
      clubs: lg.clubs.map((c) => (c.isBot ? { ...c, budget: 0 } : c)),
    },
    myClubId,
    freeAgent.id,
    minBid95
  );
  assert.equal(getAuctionCompetitionThermometer(bid1.marketBids, freeAgent.id).level, 'interest');
  const budgetBeforeBidWin = bid1.clubs.find((c) => c.id === myClubId)!.budget;
  const resolvedBid = resolveDailyMarketAndRotate(bid1);
  const signedPlayer = resolvedBid.players.find((p) => p.id === freeAgent.id)!;
  assert.equal(signedPlayer.ownerClubId, myClubId);
  assert.equal(
    resolvedBid.clubs.find((c) => c.id === myClubId)!.budget,
    budgetBeforeBidWin - Math.round(minBid95 * 0.95),
    'Chief Scout N3 must discount winning market bid final cost by -5%'
  );
  assert.ok(
    signedPlayer.seasonSalary < freeAgent.seasonSalary,
    'Chief Scout N2 must discount negotiated salary by -12%'
  );

  // Private Agenda offer & signing
  const withPrivate = triggerDemoScoutPrivateOffer(resolvedBid, myClubId);
  const privOffer = withPrivate.clubs.find((c) => c.id === myClubId)!.scoutPrivateOffer!;
  assert.ok(privOffer);
  const afterPrivSign = signPrivateScoutPlayer(withPrivate, myClubId);
  assert.equal(afterPrivSign.clubs.find((c) => c.id === myClubId)!.scoutPrivateOffer, undefined);
  assert.ok(afterPrivSign.players.some((p) => p.id === privOffer.player.id && p.ownerClubId === myClubId));

  // 3. Chief Medic tables (injury reduction & knock relapse without altering injury duration)
  assert.equal(STAFF_EFFECT_TABLES.medicInjuryRiskMultiplier[5], 0.6);
  assert.equal(STAFF_EFFECT_TABLES.medicKnockRelapseProb[3], 0.22);
  assert.equal(STAFF_EFFECT_TABLES.medicKnockRelapseProb[5], 0.15);

  // 4. Marketing Director loss happiness cushion
  const lossBase = calculateFanHappinessDelta('loss', 'normal', true, {
    dynamicTicketingEnabled: true,
    marketingDirectorLevel: 0,
  });
  const lossLv5 = calculateFanHappinessDelta('loss', 'normal', true, {
    dynamicTicketingEnabled: true,
    marketingDirectorLevel: 5,
  });
  assert.equal(lossLv5, lossBase + 2);

  // 5. Youth Director 3-to-1 Trial (anti-reroll + promotion)
  let withYouth = upgradeClubStaff(afterPrivSign, myClubId, 'youthDirector');
  withYouth = triggerDemoYouthTrial(withYouth, myClubId);
  const trial = withYouth.clubs.find((c) => c.id === myClubId)!.youthTrial!;
  assert.equal(trial.candidates.length, 3);
  const chosenId = trial.candidates[1].id;
  const afterTrialPick = chooseYouthTrialPlayer(withYouth, myClubId, chosenId);
  assert.equal(afterTrialPick.clubs.find((c) => c.id === myClubId)!.youthTrial, undefined);
  assert.ok(afterTrialPick.players.some((p) => p.id === chosenId && p.ownerClubId === myClubId));

  // 6. Assistant Coach: U23 +2 prob & -5% same-line softening coexisting with Role Fit (0%)
  const compatBase = getPositionCompatibility('LI', 'LD', false, 0);
  const compatAst5 = getPositionCompatibility('LI', 'LD', false, 5);
  const compatRoleFit = getPositionCompatibility('LI', 'LD', true, 5);
  assert.equal(compatBase.penaltyPct, 5);
  assert.equal(compatAst5.penaltyPct, 3);
  assert.equal(compatRoleFit.penaltyPct, 0);
  assert.equal(applyAgeWeightedStatGain(1, 20, () => 0.5, 0.55), 2);
});

test('Random Club Dilemmas: exact 58 unique entries across 8 categories, organic cadence, anti-repeat, bets & auto-resolve', () => {
  // 1. Catalog completeness: 58 unique dilemmas across 8 categories
  assert.equal(DILEMMAS_CATALOG.length, 58, `Expected 58 dilemmas, got ${DILEMMAS_CATALOG.length}`);
  assert.equal(new Set(DILEMMAS_CATALOG.map((d) => d.id)).size, 58);
  assert.equal(new Set(DILEMMAS_CATALOG.map((d) => d.category)).size, 8);
  for (const d of DILEMMAS_CATALOG) {
    assert.ok(d.options.length >= 2 && d.options.length <= 3, `Dilemma ${d.id} must have 2-3 options`);
    assert.ok(
      d.options.some((o) => o.id === d.defaultOptionId),
      `Dilemma ${d.id} defaultOptionId must match an option`
    );
  }

  // 2. Organic cadence: 0 / 0 / 18% / 42% / 72% / 100%
  assert.equal(getDilemmaTriggerProbability(1), 0);
  assert.equal(getDilemmaTriggerProbability(2), 0.18);
  assert.equal(getDilemmaTriggerProbability(3), 0.42);
  assert.equal(getDilemmaTriggerProbability(4), 0.72);
  assert.equal(getDilemmaTriggerProbability(5), 1.0);

  // 3. Delivery, anti-repeat, resolution & post-match bet (#1 Prima del Presidente)
  const lg = createDemoLeagueState('u_dil', 'Rubén', 'dil_seed');
  const myClub = lg.clubs.find((c) => !c.isBot)!;
  const dil1Def = DILEMMAS_CATALOG.find((d) => d.number === 1)!;
  const dil8Def = DILEMMAS_CATALOG.find((d) => d.number === 8)!;

  const deliv1 = deliverDilemmaToClub(lg, myClub.id, 1, { forceDilemmaId: dil1Def.id });
  assert.ok(deliv1.deliveredMail);
  const clubWithDil1 = deliv1.league.clubs.find((c) => c.id === myClub.id)!;
  assert.ok((clubWithDil1.seenDilemmaIds ?? []).includes(dil1Def.id));

  // Resolve option A (bet: win +€350K & +8% happy, else -4% happy)
  const resolved1 = resolveClubDilemma(deliv1.league, myClub.id, deliv1.deliveredMail!.id, 'a');
  assert.equal(resolved1.ok, true);
  const clubWithBet = resolved1.league.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(clubWithBet.pendingDilemmaBets?.length, 1);

  // Settle bet after a win
  const r1Match = resolved1.league.matches.find(
    (m) => m.round === 1 && (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
  )!;
  const wonMatch = {
    ...r1Match,
    status: 'finished' as const,
    homeScore: r1Match.homeClubId === myClub.id ? 2 : 0,
    awayScore: r1Match.awayClubId === myClub.id ? 2 : 0,
    timeline: [],
  };
  const settledBetLg = settleDilemmaBetsAndTickEffects(
    {
      ...resolved1.league,
      matches: resolved1.league.matches.map((m) => (m.id === r1Match.id ? wonMatch : m)),
    },
    [wonMatch],
    false
  );
  const clubPostBet = settledBetLg.clubs.find((c) => c.id === myClub.id)!;
  assert.equal(clubPostBet.pendingDilemmaBets?.length ?? 0, 0);
  assert.equal(clubPostBet.budget, clubWithBet.budget + 350_000);

  // 4. Auto-resolution of unanswered dilemmas when round starts
  const deliv2 = deliverDilemmaToClub(settledBetLg, myClub.id, 2, { forceDilemmaId: dil8Def.id });
  assert.ok(deliv2.deliveredMail);
  const autoResolved = autoResolveUnansweredDilemmas(deliv2.league);
  const autoMail = autoResolved.clubs
    .find((c) => c.id === myClub.id)!
    .mailbox!.find((m) => m.id === deliv2.deliveredMail!.id)!;
  assert.ok(autoMail.dilemma?.resolvedOptionId);
  assert.equal(autoMail.dilemma?.autoResolved, true);
});

test('Compact v4 syncCodec round-trip (economy fields + folded dilemmas + negotiated salary) & SSR Smoke Tests', () => {
  let lg = createDemoLeagueState('u_codec_ec', 'Rubén', 'codec_ec_seed');
  const myClubId = lg.clubs.find((c) => !c.isBot)!.id;
  lg = {
    ...lg,
    clubs: lg.clubs.map((c) => (c.id === myClubId ? { ...c, stadiumLevel: 3, fanHappiness: 80, budget: 25_000_000 } : c)),
  };
  lg = upgradeClubStaff(lg, myClubId, 'chiefScout');
  lg = upgradeClubStaff(lg, myClubId, 'chiefScout');
  lg = upgradeClubStaff(lg, myClubId, 'marketingDirector');
  lg = takeBankLoan(lg, myClubId, 'bank_caja_vecinal', 500_000);
  lg = triggerDemoYouthTrial(lg, myClubId);
  lg = triggerDemoScoutPrivateOffer(lg, myClubId);
  lg = triggerDemoDilemma(lg, myClubId);

  // Negotiated salary on a squad player
  const myFirstPlayer = lg.players.find((p) => p.ownerClubId === myClubId)!;
  const negotiatedSalary = Math.round(myFirstPlayer.seasonSalary * 0.88);
  lg = {
    ...lg,
    players: lg.players.map((p) =>
      p.id === myFirstPlayer.id ? { ...p, seasonSalary: negotiatedSalary } : p
    ),
  };

  // Encode & Decode via syncCodec v4
  const packed = packStateSnapshot(lg);
  const decodedRaw = unpackStateSnapshot(packed);
  assert.ok(decodedRaw, 'unpackStateSnapshot must return decoded LeagueState');
  const decoded = decodedRaw!;
  const wire = JSON.parse(packed.json) as { clubs: Record<string, unknown>[] };

  const restoredClub = decoded.clubs.find((c) => c.id === myClubId)!;
  const origClub = lg.clubs.find((c) => c.id === myClubId)!;
  assert.deepEqual(restoredClub.staff, origClub.staff);
  assert.deepEqual(restoredClub.loan, origClub.loan);
  assert.equal(restoredClub.dynamicSponsors?.length, origClub.dynamicSponsors?.length);
  assert.equal(restoredClub.youthTrial?.candidates.length, 3);
  assert.equal(restoredClub.scoutPrivateOffer?.player.id, origClub.scoutPrivateOffer?.player.id);
  assert.equal(
    decoded.players.find((p) => p.id === myFirstPlayer.id)!.seasonSalary,
    negotiatedSalary,
    'Chief Scout negotiated salary must survive v4 codec round-trip'
  );
  assert.ok(
    (restoredClub.mailbox ?? []).some((m) => m.category === 'dilemma' && m.dilemma?.options.length),
    'Folded dilemma mail must reconstruct losslessly from DILEMMAS_CATALOG'
  );

  // Bots must have 0 extra economy wire keys
  const botWire = wire.clubs.find((c) => c.isBot)!;
  assert.equal(botWire._st, undefined);
  assert.equal(botWire._ln, undefined);
  assert.equal(botWire._ds, undefined);
  assert.equal(botWire._dm, undefined);

  // SSR Smoke Tests for all new/updated views
  const myPlayers = decoded.players.filter((p) => p.ownerClubId === myClubId);

  const clubTabHtml = renderToStaticMarkup(
    React.createElement(ClubTab, {
      league: decoded,
      myClub: restoredClub,
      isDemo: true,
      onUpgradeStaff: () => {},
      onChooseYouthTrial: () => {},
      onSignPrivateScout: () => {},
      onTakeLoan: () => {},
      onRepayLoanEarly: () => {},
      onDemoTriggerDilemma: () => {},
      onDemoTriggerYouthTrial: () => {},
      onDemoTriggerPrivateScout: () => {},
    })
  );
  assert.ok(clubTabHtml.includes('Cuerpo Técnico'));
  assert.ok(clubTabHtml.includes('Banca y Créditos'));
  assert.ok(clubTabHtml.includes('Pruebas del Equipo B'));

  const stadiumTabHtml = renderToStaticMarkup(
    React.createElement(StadiumTab, {
      league: decoded,
      myClub: restoredClub,
      onUpgradeStadium: () => {},
      onChangeTicketPrice: () => {},
      onSignSponsor: () => {},
      onSignDynamicSponsor: () => {},
      onTerminateDynamicSponsor: () => {},
    })
  );
  assert.ok(stadiumTabHtml.includes('Patrocinadores Vivos y Mini-Misiones'));
  assert.ok(stadiumTabHtml.includes('Bambo Panadería'));

  const mailboxHtml = renderToStaticMarkup(
    React.createElement(ClubMailboxModal, {
      leagueId: decoded.id,
      club: restoredClub,
      clubPlayers: myPlayers,
      readIds: new Set<string>(),
      dilemmasEnabled: true,
      onMarkRead: () => {},
      onResolveDilemma: () => {},
      onClose: () => {},
    })
  );
  assert.ok(mailboxHtml.includes('DILEMA'));

  // MatchSummaryView full economic breakdown smoke test
  const sampleMatch = decoded.matches[0];
  const hClub = decoded.clubs.find((c) => c.id === sampleMatch.homeClubId)!;
  const aClub = decoded.clubs.find((c) => c.id === sampleMatch.awayClubId)!;
  const matchWithFullEcon = {
    ...sampleMatch,
    status: 'finished' as const,
    homeScore: 2,
    awayScore: 1,
    economics: {
      home: {
        clubId: hClub.id,
        attendance: 8200,
        gateReceipts: 164_000,
        sponsorIncome: 133_000,
        sponsorMissionBonus: 280_000,
        merchandisingIncome: 42_000,
        tvBonusIncome: 200_000,
        salaryExpense: 120_000,
        loanPaymentExpense: 55_000,
        netBalance: 644_000,
        fanHappinessDelta: 4,
      },
      away: {
        clubId: aClub.id,
        attendance: 0,
        gateReceipts: 0,
        sponsorIncome: 100_000,
        merchandisingIncome: 30_000,
        tvBonusIncome: 200_000,
        salaryExpense: 100_000,
        netBalance: 230_000,
        fanHappinessDelta: -2,
      },
    },
  };
  const summaryHtml = renderToStaticMarkup(
    React.createElement(MatchSummaryView, {
      match: matchWithFullEcon,
      homeClub: hClub,
      awayClub: aClub,
      homePlayers: decoded.players.filter((p) => p.ownerClubId === hClub.id),
      awayPlayers: decoded.players.filter((p) => p.ownerClubId === aClub.id),
      myClubId: hClub.id,
      canSettle: false,
      isFeaturedMatch: true,
      extraRevenueEnabled: true,
      settledClicked: true,
      onSettleRound: () => {},
      onClose: () => {},
    })
  );
  assert.ok(summaryHtml.includes('PARTIDAZO TV'));
  assert.ok(summaryHtml.includes('Merchandising'));
  assert.ok(summaryHtml.includes('Cuota Crédito'));
  assert.ok(summaryHtml.includes('Prima misión'));
});

test('getSquadSeasonStats matches Pichichi scorers, computes assists/PJ/ratings/GK stats and stays clean in preseason', () => {
  const league = createDemoLeagueState('u_stats', 'Míster Test', 'squad_stats_seed');
  const myClub = league.clubs[0];
  const oppClub = league.clubs[1];
  const myPlayers = league.players.filter((p) => p.ownerClubId === myClub.id);
  const gk = myPlayers.find((p) => p.position === 'POR') ?? myPlayers[0];
  const striker = myPlayers.find((p) => p.position === 'DC') ?? myPlayers[1];
  const creator = myPlayers.find((p) => p.position !== 'POR' && p.id !== striker.id) ?? myPlayers[2];

  // 1) Preseason (no finished matches): clean 0 / null values, zero NaN
  const preseasonStats = getSquadSeasonStats(
    league.matches.map((m) => ({ ...m, status: 'scheduled' as const })),
    league.clubs,
    league.players,
    myClub.id,
    league.currentSeason
  );
  assert.equal(Object.keys(preseasonStats).length, myPlayers.length);
  for (const st of Object.values(preseasonStats)) {
    assert.equal(st.goals, 0);
    assert.equal(st.assists, 0);
    assert.equal(st.matchesPlayed, 0);
    assert.equal(st.averageRating, null);
    assert.equal(st.saves, 0);
    assert.equal(st.cleanSheets, 0);
    assert.equal(Number.isNaN(st.goals), false);
    assert.equal(Number.isNaN(st.assists), false);
  }

  // 2) Settled finished matches in current season + 1 older season match (must be excluded)
  const finishedMatch1: MatchRecord = {
    id: 'm_stats_1',
    season: league.currentSeason,
    round: 1,
    homeClubId: myClub.id,
    awayClubId: oppClub.id,
    scheduledAt: Date.now() - 10_000,
    status: 'finished',
    homeScore: 2,
    awayScore: 0,
    timeline: [
      {
        minute: 22,
        kind: 'goal',
        team: 'home',
        ballZone: 1,
        ballY: 0.5,
        playerId: striker.id,
        playerName: striker.name,
        assistPlayerId: creator.id,
        assistPlayerName: creator.name,
        text: 'Gol',
        homeScore: 1,
        awayScore: 0,
      },
      {
        minute: 68,
        kind: 'penalty_goal',
        team: 'home',
        ballZone: 1,
        ballY: 0.5,
        playerId: striker.id,
        playerName: striker.name,
        isPenalty: true,
        text: 'Gol de penalti',
        homeScore: 2,
        awayScore: 0,
      },
    ],
    analytics: {
      homeStats: {
        possessionPct: 55,
        shots: 10,
        shotsOnTarget: 6,
        fouls: 8,
        yellowCards: 1,
        redCards: 0,
        penaltiesWon: 1,
        penaltiesScored: 1,
        saves: 4,
      },
      awayStats: {
        possessionPct: 45,
        shots: 6,
        shotsOnTarget: 4,
        fouls: 10,
        yellowCards: 2,
        redCards: 0,
        penaltiesWon: 0,
        penaltiesScored: 0,
        saves: 4,
      },
      mvpPlayerId: striker.id,
      playerRatings: [
        {
          playerId: gk.id,
          clubId: myClub.id,
          name: gk.name,
          position: gk.position,
          avatarSeed: gk.avatarSeed,
          ovr: gk.ovr,
          tier: gk.tier,
          goals: 0,
          assists: 0,
          saves: 4,
          yellowCards: 0,
          redCard: false,
          injured: false,
          penaltyMissed: false,
          minutesPlayed: 90,
          rating: 7.8,
        },
        {
          playerId: striker.id,
          clubId: myClub.id,
          name: striker.name,
          position: striker.position,
          avatarSeed: striker.avatarSeed,
          ovr: striker.ovr,
          tier: striker.tier,
          goals: 2,
          assists: 0,
          saves: 0,
          yellowCards: 0,
          redCard: false,
          injured: false,
          penaltyMissed: false,
          minutesPlayed: 90,
          rating: 9.0,
        },
        {
          playerId: creator.id,
          clubId: myClub.id,
          name: creator.name,
          position: creator.position,
          avatarSeed: creator.avatarSeed,
          ovr: creator.ovr,
          tier: creator.tier,
          goals: 0,
          assists: 1,
          saves: 0,
          yellowCards: 0,
          redCard: false,
          injured: false,
          penaltyMissed: false,
          minutesPlayed: 90,
          rating: 7.4,
        },
      ],
    },
  };

  const finishedMatch2: MatchRecord = {
    id: 'm_stats_2',
    season: league.currentSeason,
    round: 2,
    homeClubId: oppClub.id,
    awayClubId: myClub.id,
    scheduledAt: Date.now() - 5_000,
    status: 'finished',
    homeScore: 1,
    awayScore: 1,
    timeline: [
      {
        minute: 41,
        kind: 'goal',
        team: 'away',
        ballZone: 1,
        ballY: 0.5,
        playerId: striker.id,
        playerName: striker.name,
        assistPlayerId: creator.id,
        assistPlayerName: creator.name,
        text: 'Gol visitante',
        homeScore: 0,
        awayScore: 1,
      },
    ],
    analytics: {
      homeStats: finishedMatch1.analytics!.homeStats,
      awayStats: finishedMatch1.analytics!.awayStats,
      mvpPlayerId: striker.id,
      playerRatings: [
        {
          playerId: gk.id,
          clubId: myClub.id,
          name: gk.name,
          position: gk.position,
          avatarSeed: gk.avatarSeed,
          ovr: gk.ovr,
          tier: gk.tier,
          goals: 0,
          assists: 0,
          saves: 3,
          yellowCards: 0,
          redCard: false,
          injured: false,
          penaltyMissed: false,
          minutesPlayed: 90,
          rating: 6.6,
        },
        {
          playerId: striker.id,
          clubId: myClub.id,
          name: striker.name,
          position: striker.position,
          avatarSeed: striker.avatarSeed,
          ovr: striker.ovr,
          tier: striker.tier,
          goals: 1,
          assists: 0,
          saves: 0,
          yellowCards: 0,
          redCard: false,
          injured: false,
          penaltyMissed: false,
          minutesPlayed: 90,
          rating: 8.0,
        },
        {
          playerId: creator.id,
          clubId: myClub.id,
          name: creator.name,
          position: creator.position,
          avatarSeed: creator.avatarSeed,
          ovr: creator.ovr,
          tier: creator.tier,
          goals: 0,
          assists: 1,
          saves: 0,
          yellowCards: 0,
          redCard: false,
          injured: false,
          penaltyMissed: false,
          minutesPlayed: 90,
          rating: 7.2,
        },
      ],
    },
  };

  const prevSeasonMatch: MatchRecord = {
    ...finishedMatch1,
    id: 'm_stats_prev_season',
    season: league.currentSeason + 1,
  };

  const sampleMatches = [finishedMatch1, finishedMatch2, prevSeasonMatch];
  const squadStats = getSquadSeasonStats(
    sampleMatches,
    league.clubs,
    league.players,
    myClub.id,
    league.currentSeason
  );
  const pichichi = calculateTopScorers(
    sampleMatches,
    league.clubs,
    league.players,
    league.currentSeason
  );

  // Exact match with calculateTopScorers (Pichichi)
  const strikerPichichi = pichichi.find((e) => e.playerId === striker.id);
  assert.ok(strikerPichichi);
  assert.equal(squadStats[striker.id].goals, strikerPichichi.goals);
  assert.equal(squadStats[striker.id].goals, 3);
  assert.equal(squadStats[striker.id].matchesPlayed, 2);
  assert.equal(squadStats[striker.id].averageRating, 8.5);

  assert.equal(squadStats[creator.id].assists, 2);
  assert.equal(squadStats[creator.id].matchesPlayed, 2);
  assert.equal(squadStats[creator.id].averageRating, 7.3);

  assert.equal(squadStats[gk.id].matchesPlayed, 2);
  assert.equal(squadStats[gk.id].saves, 7);
  assert.equal(squadStats[gk.id].cleanSheets, 1);
  assert.equal(squadStats[gk.id].averageRating, 7.2);

  // SquadDetailedView SSR smoke test with inline progression & boot icon
  const detailedHtml = renderToStaticMarkup(
    React.createElement(SquadDetailedView, {
      league: { ...league, matches: sampleMatches },
      myClub,
      myPlayers,
      draftStarterIds: myClub.tactics.starterIds,
      draftFormation: myClub.tactics.formation,
    })
  );
  assert.ok(detailedHtml.includes(`Temporada actual · T${league.currentSeason}`));
  assert.ok(detailedHtml.includes('Pichichi del club'));
  assert.ok(detailedHtml.includes('Máximo asistente'));
  assert.ok(detailedHtml.includes('Mayor progreso'));
  assert.ok(detailedHtml.includes('Energía media XI'));
});

test('getEffectiveOvrBreakdown exposes out-of-position, fatigue, knock and consumables independently and matches getEffectiveOvr', () => {
  const player: Player = {
    id: 'p_breakdown_1',
    ownerClubId: 'club_1',
    name: 'Carlos Soler',
    nationality: 'ES',
    age: 26,
    position: 'DFC',
    avatarSeed: 'seed_bd_1',
    stats: { atk: 60, def: 82, gk: 20, pas: 74, dri: 70 },
    ovr: 80,
    tier: 'gold',
    marketValue: 5_000_000,
    seasonSalary: 900_000,
    stamina: 45, // 30-49% band -> moderate fatigue penalty
    isForSale: false,
    cpuOfferAmount: null,
    healthStatus: 'knock', // -12% Tocado
  };

  const activeEffects: ActiveConsumableEffect[] = [
    {
      id: 'eff_ovr_1',
      defId: 'perf_ovr_silver',
      kind: 'ovr_boost',
      playerId: player.id,
      amount: 2,
      remainingMatches: 1,
    },
  ];

  // DFC deployed as MC -> -10% (1 line away), stamina 45% -> fatigue penalty, Tocado -> -12%, +2 OVR consumable
  const breakdown = getEffectiveOvrBreakdown(player, 'MC', activeEffects);
  const directEffOvr = getEffectiveOvr(player, 'MC', activeEffects);

  assert.equal(breakdown.effectiveOvr, directEffOvr);
  assert.equal(breakdown.baseOvr, 80);
  assert.equal(breakdown.positionPenaltyPct, 10);
  assert.equal(breakdown.fatiguePenaltyPct, getEnergyFatiguePenaltyPct(45));
  assert.ok(breakdown.fatiguePenaltyPct >= 10 && breakdown.fatiguePenaltyPct <= 18);
  assert.equal(breakdown.isKnocked, true);
  assert.equal(breakdown.knockPenaltyPct, 12);
  assert.equal(breakdown.consumableOvrDelta, 2);

  // Every single modifier must appear as its own independent line (never hidden/masked)
  const kinds = breakdown.lines.map((l) => l.kind);
  assert.deepEqual(kinds, ['base', 'position', 'fatigue', 'knock', 'consumable', 'final']);

  // Also test Ajuste de Rol cancelling -5% same-line penalty while fatigue STILL appears independently
  const roleFitEffects: ActiveConsumableEffect[] = [
    {
      id: 'eff_rf_1',
      defId: 'pos_role_1p_bronze',
      kind: 'role_fit',
      playerId: player.id,
      remainingMatches: 1,
    },
  ];
  const roleFitBreakdown = getEffectiveOvrBreakdown(
    { ...player, healthStatus: 'healthy' },
    'LD', // same line as DFC -> -5% cancelled by Ajuste de Rol
    roleFitEffects
  );
  assert.equal(
    roleFitBreakdown.effectiveOvr,
    getEffectiveOvr({ ...player, healthStatus: 'healthy' }, 'LD', roleFitEffects)
  );
  assert.equal(roleFitBreakdown.roleFitActive, true);
  assert.equal(roleFitBreakdown.positionPenaltyPct, 0);
  const posLine = roleFitBreakdown.lines.find((l) => l.kind === 'position');
  const fatLine = roleFitBreakdown.lines.find((l) => l.kind === 'fatigue');
  assert.ok(posLine && posLine.value.includes('Ajuste de Rol'));
  assert.ok(fatLine && fatLine.value.includes('45%'));

  // Breakdown card SSR check
  const cardHtml = renderToStaticMarkup(
    React.createElement(EffectiveOvrBreakdownCard, {
      breakdown,
      playerName: player.name,
      forceDark: true,
    })
  );
  assert.ok(cardHtml.includes('OVR base'));
  assert.ok(cardHtml.includes('Posición'));
  assert.ok(cardHtml.includes('Fatiga'));
  assert.ok(cardHtml.includes('Estado Tocado'));
  assert.ok(cardHtml.includes('Consumibles activos'));
  assert.ok(cardHtml.includes('OVR efectivo final'));
});

test('getEnergyBandInfo and EnergyBar map exactly to the 4 ENERGY_BALANCE bands without inline %', () => {
  // 1) 70-100%: fresh (0% penalty)
  const fresh70 = getEnergyBandInfo(ENERGY_BALANCE.freshThreshold);
  const fresh92 = getEnergyBandInfo(92);
  assert.equal(fresh70.band, 'fresh');
  assert.equal(fresh70.penaltyPct, 0);
  assert.equal(fresh92.band, 'fresh');
  assert.equal(fresh92.isCritical, false);
  assert.ok(fresh92.tooltipText.includes('Energía: 92% · Rendimiento pleno'));

  // 2) 50-69%: mild (-4% to -8% OVR)
  const mild50 = getEnergyBandInfo(ENERGY_BALANCE.fatigueBands.mild.minStamina);
  const mild69 = getEnergyBandInfo(ENERGY_BALANCE.fatigueBands.mild.maxStamina);
  assert.equal(mild50.band, 'mild');
  assert.equal(mild69.band, 'mild');
  assert.equal(mild50.penaltyPct, ENERGY_BALANCE.fatigueBands.mild.maxPenaltyPct);
  assert.equal(mild69.penaltyPct, ENERGY_BALANCE.fatigueBands.mild.minPenaltyPct);
  assert.equal(mild50.injuryRiskLabel, null);

  // 3) 30-49%: moderate (-10% to -18% OVR + moderate injury risk)
  const mod30 = getEnergyBandInfo(ENERGY_BALANCE.fatigueBands.moderate.minStamina);
  const mod49 = getEnergyBandInfo(ENERGY_BALANCE.fatigueBands.moderate.maxStamina);
  assert.equal(mod30.band, 'moderate');
  assert.equal(mod49.band, 'moderate');
  assert.equal(mod30.penaltyPct, ENERGY_BALANCE.fatigueBands.moderate.maxPenaltyPct);
  assert.equal(mod49.penaltyPct, ENERGY_BALANCE.fatigueBands.moderate.minPenaltyPct);
  assert.equal(mod30.injuryRiskLabel, 'riesgo moderado de lesión');

  // 4) <30%: severe (-22% to -32% OVR + high injury risk + critical flag)
  const sev18 = getEnergyBandInfo(18);
  const sev29 = getEnergyBandInfo(ENERGY_BALANCE.fatigueBands.severe.maxStamina);
  assert.equal(sev18.band, 'severe');
  assert.equal(sev29.band, 'severe');
  assert.equal(sev18.isCritical, true);
  assert.equal(sev18.injuryRiskLabel, 'riesgo alto de lesión');
  assert.ok(sev18.tooltipText.includes('Agotado'));

  // EnergyBar SSR check: correct band attribute, aria-label, exact colors, zero inline `%` visible text
  const freshHtml = renderToStaticMarkup(
    React.createElement(EnergyBar, { stamina: 92, variant: 'table' })
  );
  assert.ok(freshHtml.includes('data-energy-band="fresh"'));
  assert.ok(freshHtml.includes('#56D382'));
  assert.ok(freshHtml.includes('#15803D'));
  assert.ok(freshHtml.includes('aria-label="Energía: 92% · Rendimiento pleno (sin penalización)"'));
  assert.equal(freshHtml.includes('>92%<'), false);

  const severePitchHtml = renderToStaticMarkup(
    React.createElement(EnergyBar, { stamina: 18, variant: 'pitch' })
  );
  assert.ok(severePitchHtml.includes('data-energy-band="severe"'));
  assert.ok(severePitchHtml.includes('#F87171'));
  assert.ok(severePitchHtml.includes('animate-pulse'));

  // SquadTab SSR check: 3 sibling subtabs + simultaneous OOP & fatigue slots
  const league = createDemoLeagueState('u_ui', 'Míster UI', 'squad_ui_seed');
  const club = league.clubs[0];
  const players = league.players.map((p) =>
    p.id === club.tactics.starterIds[0]
      ? { ...p, position: 'DC' as const, stamina: 42 } // GK slot with DC natural pos + 42% fatigue
      : p
  );
  const squadHtml = renderToStaticMarkup(
    React.createElement(SquadTab, {
      league: { ...league, players },
      myClub: club,
      onUpdateTactics: () => {},
      onToggleForSale: () => {},
    })
  );
  assert.ok(squadHtml.includes('squad-subtab-lineup'));
  assert.ok(squadHtml.includes('squad-subtab-detailed'));
  assert.ok(squadHtml.includes('squad-subtab-consumables'));
  assert.ok(squadHtml.includes('pitch-tactical-slot-0'));
  assert.ok(squadHtml.includes('-50%'));
  assert.ok(squadHtml.includes('pitch-energy-bar-0'));
  assert.ok(squadHtml.includes('data-energy-band="moderate"'));

  // Season progression inline helper sanity check
  const sampleProg = getPlayerSeasonProgressionSummary(
    {
      ovr: 74,
      progression: {
        baseOvr: 72,
        statDeltas: { atk: 2, def: 0, gk: 0, pas: 1, dri: 0 },
        events: [
          {
            season: 1,
            round: 3,
            source: 'training',
            statKey: 'atk',
            delta: 2,
            ovrBefore: 72,
            ovrAfter: 74,
          },
        ],
      },
    },
    1
  );
  assert.equal(sampleProg.ovrDelta, 2);
  assert.equal(sampleProg.statChips.length, 2);
  assert.equal(sampleProg.statChips[0].label, 'ATQ');
});

// ============================================================================
// END-OF-SEASON DRAFT & POST-DRAFT MARKET WINDOW — FULL TEST SUITE (1..9)
// ============================================================================

test('Draft 1: Budgets (6★->5★->4★->3★), lottery group for N=10..20 & <10, OVR 61-85 (17-20y) & 2★-5★ mathematical guarantee', () => {
  const sizes = [6, 8, 10, 12, 14, 16, 18, 20];
  for (const n of sizes) {
    const lotteryPositions: number[] = [];
    let totalStars = 0;
    for (let pos = 1; pos <= n; pos++) {
      const { stars, inLottery } = getDraftBudgetForPosition(pos, n);
      totalStars += stars;
      if (pos <= 3) {
        assert.equal(stars, 3, `Podium pos ${pos} in N=${n} must get 3★`);
        assert.equal(inLottery, false);
      }
      if (inLottery) {
        assert.equal(stars, 6, `Lottery pos ${pos} in N=${n} must get 6★`);
        lotteryPositions.push(pos);
      }
    }
    const expectedLotteryCount = n <= 12 ? Math.min(3, Math.max(0, n - 3)) : 4;
    assert.equal(
      lotteryPositions.length,
      expectedLotteryCount,
      `N=${n} must have exactly ${expectedLotteryCount} clubs in 6★ lottery`
    );

    const rng = createSeededRng(`pool_check_${n}`);
    const pool = generateDraftPool({
      totalTeams: n,
      totalLeagueStars: totalStars,
      season: 2,
      leagueId: `lg_pool_${n}`,
      usedNames: new Set(),
      rng,
    });

    // Strict age (17-20) & OVR (61-85) invariants + exact 5★ count
    const fiveStarCount = pool.filter((p) => p.cost === 5).length;
    assert.equal(fiveStarCount, getGenerationalFiveStarCount(n));
    for (const pr of pool) {
      assert.ok(
        pr.player.age >= DRAFT_PROSPECT_MIN_AGE && pr.player.age <= DRAFT_PROSPECT_MAX_AGE,
        `Prospect age ${pr.player.age} out of 17..20`
      );
      assert.ok(
        pr.player.ovr >= DRAFT_PROSPECT_MIN_OVR && pr.player.ovr <= DRAFT_PROSPECT_MAX_OVR,
        `Prospect OVR ${pr.player.ovr} out of 61..85`
      );
      assert.equal(pr.player.seasonSalary, calculateRookieSeasonSalary(pr.player.ovr));
      assert.equal(isPlayerProtectedRookie(pr.player), true);
    }

    // Strict mathematical anti-shortage guarantee: sum(cost of 2★..5★) >= totalLeagueStars
    const stars2to5 = pool.filter((p) => p.cost >= 2).reduce((acc, p) => acc + p.cost, 0);
    assert.ok(
      stars2to5 >= totalStars,
      `N=${n}: 2★..5★ star supply (${stars2to5}) must be >= total league stars (${totalStars})`
    );
    const oneStarCount = pool.filter((p) => p.cost === 1).length;
    assert.ok(oneStarCount >= 4, `N=${n}: must include 1★ cushion prospects`);
  }
});

test('Draft 2: 6★ Lottery (equal & soft_weighted), intact 5★->4★->3★ order, AI Bots included & anti-repeat Pick #1', () => {
  let league = createNewLeagueLobby({
    leagueName: 'Liga Loteria',
    maxTeams: 14,
    matchesPerDay: 1,
    marketSize: 20,
    adminId: 'u_lot',
    managerName: 'Admin',
    clubName: 'Club Uno',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  league = startLeagueSeason(league);
  const standings = sortStandings(league.clubs);
  assert.equal(standings.length, 14);

  // Lottery tail for N=14 is positions 11..14 (4 clubs, includes AI Bots)
  const tailClubs = standings.slice(10);
  const blockedId = tailClubs[3].id; // 14th place club won #1 last season

  for (const mode of ['equal', 'soft_weighted'] as const) {
    for (let trial = 0; trial < 20; trial++) {
      const res = runDraftLottery({
        standings,
        lastDraftFirstPickClubId: blockedId,
        weightMode: mode,
        preventConsecutiveFirstPick: true,
        rng: createSeededRng(`lot_${mode}_${trial}`),
      });
      assert.equal(res.lotteryResult.entries.length, 4);
      const pick1 = res.lotteryResult.entries.find((e) => e.drawnPick === 1)!;
      assert.notEqual(
        pick1.clubId,
        blockedId,
        `Club ${blockedId} must have 0% chance for Pick #1 on repeat (${mode})`
      );
      const blockedEntry = res.lotteryResult.entries.find((e) => e.clubId === blockedId)!;
      assert.equal(blockedEntry.blockedFirstPick, true);
      assert.equal(blockedEntry.oddsFirstPickPct, 0);
      assert.ok(blockedEntry.drawnPick >= 2 && blockedEntry.drawnPick <= 4);

      // Non-lottery clubs (positions 10 down to 1) MUST preserve strict reverse standings order
      const expectedNonLotteryOrder = standings
        .slice(0, 10)
        .reverse()
        .map((c) => c.id);
      assert.deepEqual(res.turnOrder.slice(4), expectedNonLotteryOrder);
    }
  }
});

test('Draft 3 & 4: single_turn and snake_rounds respect MAX_PICKS_PER_CLUB=3, snake bounce, pass & CASH_PER_UNUSED_STAR', () => {
  // Build a 10-team league with 2 human managers
  let base = createNewLeagueLobby({
    leagueName: 'Liga Formatos',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    draftEnabled: true,
    draftFormat: 'single_turn',
    postDraftMarketRotations: 0,
    adminId: 'u_h1',
    managerName: 'Human1',
    clubName: 'Alpha FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  base = requestJoinLeague(base, 'u_h2', 'Human2', 'Beta FC', '#1D4ED8', '#FEF08A');
  const h2Pending = base.clubs.find((c) => c.userId === 'u_h2')!;
  base = approvePendingMember(base, h2Pending.id);
  base = startLeagueSeason(base);

  const h1 = base.clubs.find((c) => c.userId === 'u_h1')!;
  const h2 = base.clubs.find((c) => c.userId === 'u_h2')!;
  const bots = base.clubs.filter((c) => c.isBot);
  // Put both humans in the middle/tail so they definitely get turns with >= 5★
  const orderedStandings = [...bots.slice(0, 5), h1, h2, ...bots.slice(5)];

  // A) single_turn: test MAX_PICKS_PER_CLUB=3 guard + exact CASH_PER_UNUSED_STAR payout
  let single = openSeasonDraft(
    { ...base, status: 'offseason', currentSeason: 2, draftFormat: 'single_turn' },
    orderedStandings,
    2,
    { nowMs: 1_700_000_000_000 }
  );
  assert.ok(single.draftState);
  const active1Id = single.draftState.activeClubId;
  assert.ok(active1Id === h1.id || active1Id === h2.id, 'Leading Bots must auto-resolve in bulk to first human');

  // Attempt to pick 4 × 1★ prospects -> MUST be rejected (MAX_PICKS_PER_CLUB = 3)
  const fourOneStars = single.draftState.pool
    .filter((p) => !p.pickedByClubId && p.cost === 1)
    .slice(0, 4)
    .map((p) => p.id);
  if (fourOneStars.length === 4) {
    const rejected = submitDraftTurn(single, active1Id, fourOneStars);
    assert.equal(rejected, single, 'Submitting > MAX_PICKS_PER_CLUB (3) must be rejected');
  }

  // Pick 1 × 3★ prospect when holding 5★ -> leftover 2★ MUST pay 2 * CASH_PER_UNUSED_STAR immediately
  const budgetBefore = single.clubs.find((c) => c.id === active1Id)!.budget;
  const starsBefore = single.draftState.clubBudgets[active1Id];
  const threeStar = single.draftState.pool.find((p) => !p.pickedByClubId && p.cost === 3)!;
  single = submitDraftTurn(single, active1Id, [threeStar.id], { nowMs: 1_700_000_010_000 });
  const budgetAfter = single.clubs.find((c) => c.id === active1Id)!.budget;
  const expectedCash = (starsBefore - 3) * CASH_PER_UNUSED_STAR;
  assert.equal(budgetAfter - budgetBefore, expectedCash, 'Unused stars must credit CASH_PER_UNUSED_STAR immediately');

  // Second human passes voluntarily -> receives full stars * CASH_PER_UNUSED_STAR
  assert.ok(single.draftState);
  const active2Id = single.draftState.activeClubId;
  const b2Before = single.clubs.find((c) => c.id === active2Id)!.budget;
  const s2Before = single.draftState.clubBudgets[active2Id];
  single = submitDraftTurn(single, active2Id, [], { passAndTakeCash: true, nowMs: 1_700_000_020_000 });
  assert.equal(single.draftState, undefined, 'Remaining Bots must resolve in bulk and close Draft');
  assert.equal(
    single.clubs.find((c) => c.id === active2Id)!.budget - b2Before,
    s2Before * CASH_PER_UNUSED_STAR
  );

  // B) snake_rounds: 1 pick per turn, alternating direction R1 (+1) -> R2 (-1), skip 0★ / passed clubs
  let snake = openSeasonDraft(
    { ...base, status: 'offseason', currentSeason: 2, draftFormat: 'snake_rounds' },
    orderedStandings,
    2,
    { nowMs: 1_700_000_000_000 }
  );
  assert.ok(snake.draftState);
  assert.equal(snake.draftState.round, 1);
  assert.equal(snake.draftState.direction, 1);
  const firstSnakeHuman = snake.draftState.activeClubId;
  const twoPicksAttempt = snake.draftState.pool
    .filter((p) => !p.pickedByClubId && p.cost === 1)
    .slice(0, 2)
    .map((p) => p.id);
  assert.equal(
    submitDraftTurn(snake, firstSnakeHuman, twoPicksAttempt),
    snake,
    'snake_rounds must reject selecting > 1 prospect per turn'
  );

  let seenReverseRound = false;
  let guard = 0;
  while (snake.draftState && guard < 20) {
    guard++;
    if (snake.draftState.round >= 2 && snake.draftState.direction === -1) {
      seenReverseRound = true;
    }
    const curId = snake.draftState.activeClubId;
    const rem = snake.draftState.clubBudgets[curId];
    const cheap = snake.draftState.pool.find((p) => !p.pickedByClubId && p.cost <= Math.min(2, rem));
    if (cheap && (snake.draftState.clubPickCounts[curId] ?? 0) < MAX_PICKS_PER_CLUB) {
      snake = submitDraftTurn(snake, curId, [cheap.id], { nowMs: 1_700_000_000_000 + guard * 1000 });
    } else {
      snake = submitDraftTurn(snake, curId, [], { passAndTakeCash: true });
    }
  }
  assert.equal(snake.draftState, undefined, 'snake_rounds draft must finish cleanly');
  assert.equal(seenReverseRound, true, 'snake_rounds must alternate to direction -1 in Round 2');
  for (const club of snake.clubs) {
    const clubRookies = snake.players.filter((p) => p.ownerClubId === club.id && isPlayerProtectedRookie(p));
    assert.ok(clubRookies.length <= MAX_PICKS_PER_CLUB, `Club ${club.id} exceeded MAX_PICKS_PER_CLUB`);
  }
});

test('Draft 5: Priority Queue, bulk AI Bot resolution, Admin Force Auto-pick & idempotent advanceExpiredDraftTurn', () => {
  let league = createNewLeagueLobby({
    leagueName: 'Liga AutoPick',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    draftEnabled: true,
    draftFormat: 'single_turn',
    draftTurnDurationHours: 1,
    postDraftMarketRotations: 2,
    adminId: 'u_ap',
    managerName: 'Ruben',
    clubName: 'Auto FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  league = startLeagueSeason(league);
  const human = league.clubs.find((c) => !c.isBot)!;
  const bots = league.clubs.filter((c) => c.isBot);
  // Place human 6th (5★ budget) so leading Bots pick first in bulk, then stop on human
  const standings = [...bots.slice(0, 5), human, ...bots.slice(5)];
  const t0 = 1_700_000_000_000;

  let draftLg = openSeasonDraft(
    { ...league, status: 'offseason', currentSeason: 2 },
    standings,
    2,
    { nowMs: t0 }
  );
  assert.ok(draftLg.draftState);
  assert.equal(draftLg.draftState.activeClubId, human.id);
  assert.ok(draftLg.draftState.picksLog.length > 0, 'Leading AI Bots must resolve immediately in bulk');

  // Set human Priority Queue to a specific 4★ prospect
  const target4Star = draftLg.draftState.pool.find((p) => !p.pickedByClubId && p.cost === 4)!;
  draftLg = saveDraftPriorityQueue(draftLg, human.id, [target4Star.id], 'highest_star');
  assert.deepEqual(draftLg.draftState!.queues[human.id].prospectIds, [target4Star.id]);

  // Calling advanceExpiredDraftTurn BEFORE deadline must be strict no-op (same ref, 0 writes)
  const beforeDeadline = advanceExpiredDraftTurn(draftLg, t0 + 1000, human.id);
  assert.equal(beforeDeadline, draftLg);

  // Calling advanceExpiredDraftTurn AT/AFTER deadline must pick queued prospect, cash remaining 1★, resolve remaining Bots & finalize!
  const humanBudgetBefore = draftLg.clubs.find((c) => c.id === human.id)!.budget;
  const expired = advanceExpiredDraftTurn(draftLg, draftLg.draftState!.turnDeadline + 500, human.id);
  assert.equal(expired.draftState, undefined, 'Draft must finalize after last human auto-picks and trailing Bots resolve');
  assert.ok(
    expired.players.some((p) => p.id === target4Star.id && p.ownerClubId === human.id && isPlayerProtectedRookie(p)),
    'Auto-pick must honor Priority Queue top prospect'
  );
  // Concurrent duplicate call on already-resolved state MUST be strict no-op
  const duplicateCall = advanceExpiredDraftTurn(expired, t0 + 10_000_000, human.id);
  assert.equal(duplicateCall, expired);
  // Also verify leftover budget cashed if 1★ remained
  const myRookies = expired.players.filter((p) => p.ownerClubId === human.id && isPlayerProtectedRookie(p));
  assert.ok(myRookies.length >= 1 && myRookies.length <= MAX_PICKS_PER_CLUB);
  assert.ok(expired.clubs.find((c) => c.id === human.id)!.budget >= humanBudgetBefore);
});

test('Draft 6 & 7: Rookie Contract (50% wage, untradeable 1 season, no double offseason gain, Podium Packs pre-Draft, next-season expiry) & BOT_LOWER_TABLE_BOOST', () => {
  // 10-team Classic league, play a full Season 1 -> complete final round with Draft ON
  let league = createNewLeagueLobby({
    leagueName: 'Liga Rookie Ciclo',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    draftEnabled: true,
    draftFormat: 'single_turn',
    postDraftMarketRotations: 2,
    adminId: 'u_rk',
    managerName: 'Ruben',
    clubName: 'Champions FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  league = startLeagueSeason(league);
  const humanId = league.clubs.find((c) => !c.isBot)!.id;

  // Boost human squad strongly so human finishes Top 3 (gets Podium Pack!) and Bots lag behind human XI
  league = {
    ...league,
    players: league.players.map((p) =>
      p.ownerClubId === humanId
        ? {
            ...p,
            stats: { atk: 88, def: 88, gk: 88, pas: 88, dri: 88 },
            ovr: 88,
            tier: 'gold',
            marketValue: calculateMarketValue(88),
            seasonSalary: calculateSeasonSalary(88),
          }
        : p
    ),
  };

  for (let r = 1; r <= league.totalRounds; r++) {
    league = startCurrentRoundMatches(league);
    league = completeCurrentRound(league);
  }

  // After Season 1 closes: status='offseason', currentSeason=2, Draft OPEN, Podium Pack ALREADY delivered before picking!
  assert.equal(league.status, 'offseason');
  assert.equal(league.currentSeason, 2);
  assert.ok(league.draftState && league.draftState.status === 'active');

  const humanPrePick = league.clubs.find((c) => c.id === humanId)!;
  assert.ok(
    (humanPrePick.pendingPacks?.length ?? 0) >= 1,
    'Podium pack must be available BEFORE making Draft pick'
  );
  // Human can open their Podium Pack while Draft is open!
  const podiumPackId = humanPrePick.pendingPacks![0].id;
  const openedPackRes = openPendingClubPack(league, humanId, podiumPackId);
  assert.ok(openedPackRes.pack && openedPackRes.rewards.length > 0);
  league = openedPackRes.league;

  // Human drafts a Rookie and remembers its exact Draft OVR (must NOT receive double offseason progression)
  const chosenProspect = league.draftState!.pool.find(
    (p) => !p.pickedByClubId && p.cost <= (league.draftState!.clubBudgets[humanId] ?? 0)
  )!;
  const draftOvr = chosenProspect.player.ovr;
  const draftAge = chosenProspect.player.age;

  league = submitDraftTurn(league, humanId, [chosenProspect.id]);
  assert.equal(league.draftState, undefined, 'Draft closed cleanly');
  assert.ok(league.preseasonMarketState, 'Post-Draft Market Window opened (rotation 1/2)');

  const draftedRookie = league.players.find((p) => p.id === chosenProspect.id)!;
  assert.equal(draftedRookie.ownerClubId, humanId);
  assert.equal(draftedRookie.ovr, draftOvr, 'Rookie must debut at exact Draft OVR (no double offseason bump)');
  assert.equal(draftedRookie.age, draftAge);
  assert.equal(isPlayerProtectedRookie(draftedRookie), true);
  assert.equal(draftedRookie.seasonSalary, calculateRookieSeasonSalary(draftOvr));

  // Rookie is strictly untradeable during Post-Draft Window & Season 2
  assert.equal(togglePlayerForSale(league, humanId, draftedRookie.id), league);
  const botRival = league.clubs.find((c) => c.isBot)!;
  assert.equal(
    sendDirectTransferOffer(league, botRival.id, humanId, draftedRookie.id, draftedRookie.marketValue * 2),
    league
  );

  // Verify BOT_LOWER_TABLE_BOOST excluded newly drafted Bot Rookies AND stayed below best human XI
  const botRookies = league.players.filter((p) => p.ownerClubId && p.ownerClubId !== humanId && isPlayerProtectedRookie(p));
  for (const br of botRookies) {
    assert.ok(br.ovr <= DRAFT_PROSPECT_MAX_OVR, 'Bot lower-table boost must never dope newly drafted Rookies');
  }
  const boostDirect = applyBotLowerTableBoost(
    league.clubs,
    league.players,
    league.clubs.map((c) => c.id),
    'ceiling_check'
  );
  // Check every Bot XI avg stays strictly below human's 88 OVR XI
  for (const c of boostDirect.clubs.filter((cl) => cl.isBot)) {
    const sq = boostDirect.players.filter((p) => p.ownerClubId === c.id);
    const avg = sq.slice(0, 11).reduce((a, p) => a + p.ovr, 0) / Math.max(1, Math.min(11, sq.length));
    assert.ok(avg < 88, `Boosted Bot XI (${avg.toFixed(1)}) must remain below best human XI (88)`);
  }

  // Next offseason rollover: Rookie expires (transferable + 100% recalculated salary!)
  const agedAfterS2 = processSeasonRolloverCareerCycle(
    league.clubs,
    league.players,
    league.id,
    2,
    3
  );
  const graduated = agedAfterS2.players.find((p) => p.id === draftedRookie.id)!;
  assert.equal(isPlayerProtectedRookie(graduated), false, 'Rookie protection must expire after 1 season');
  assert.equal(graduated.seasonSalary, calculateSeasonSalary(graduated.ovr), 'Salary must restore to 100% on expiry');
  // Now transferable!
  const afterS2League = { ...league, clubs: agedAfterS2.clubs, players: agedAfterS2.players };
  const listed = togglePlayerForSale(afterS2League, humanId, graduated.id);
  assert.equal(listed.players.find((p) => p.id === graduated.id)!.isForSale, true);
});

test('Draft 8: Post-Draft Market Window (2 rotations + Ready-Check + 0/3 support), ZERO matchday side-effects, youth <11 only after K/K', () => {
  let league = createNewLeagueLobby({
    leagueName: 'Liga PostDraft',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    draftEnabled: true,
    draftFormat: 'single_turn',
    postDraftMarketRotations: 2,
    adminId: 'u_pd',
    managerName: 'Ruben',
    clubName: 'PostDraft FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  league = startLeagueSeason(league);
  const humanId = league.clubs.find((c) => !c.isBot)!.id;

  // Trim human squad to 9 players (< 11) and attach active consumable + stamina=77 to verify isolation!
  const mySquad = league.players.filter((p) => p.ownerClubId === humanId);
  const droppedIds = new Set(mySquad.slice(9).map((p) => p.id));
  league = {
    ...league,
    status: 'offseason',
    currentSeason: 2,
    players: league.players
      .filter((p) => !droppedIds.has(p.id))
      .map((p) => (p.ownerClubId === humanId ? { ...p, stamina: 77 } : p)),
    clubs: league.clubs.map((c) =>
      c.id === humanId
        ? {
            ...c,
            budget: 5_000_000,
            activeConsumableEffects: [
              { id: 'ce_test', defId: 'spec_tactic_silver', kind: 'master_plan', remainingMatches: 2 },
            ],
          }
        : c
    ),
  };

  // Open Draft -> human passes voluntarily -> enters Post-Draft Market Rotation 1/2 (NO youth refill yet!)
  league = openSeasonDraft(league, sortStandings(league.clubs), 2);
  league = submitDraftTurn(league, humanId, [], { passAndTakeCash: true });

  assert.equal(league.draftState, undefined);
  assert.deepEqual(league.preseasonMarketState, {
    totalRotations: 2,
    currentRotation: 1,
    readyClubIds: [],
  });
  assert.equal(
    league.players.filter((p) => p.ownerClubId === humanId).length,
    9,
    'Youth <11 refill must wait until AFTER Post-Draft Rotation K/K'
  );

  // Place a blind bid & mark a non-rookie player for sale during Rotation 1/2
  const freeAgent = league.players.find((p) => p.ownerClubId === null && p.marketValue <= 1_000_000)!;
  const sellable = league.players.find(
    (p) => p.ownerClubId === humanId && !p.isFranchisePlayer && !isPlayerProtectedRookie(p)
  )!;
  league = placeBlindMarketBid(league, humanId, freeAgent.id, freeAgent.marketValue + 200_000);
  league = togglePlayerForSale(league, humanId, sellable.id);
  const budgetBeforeRot1 = league.clubs.find((c) => c.id === humanId)!.budget;

  // 1-human Ready-Check advances Rotation 1/2 -> 2/2 instantaneously!
  league = togglePostDraftMarketReady(league, humanId);
  assert.equal(league.preseasonMarketState?.currentRotation, 2);
  // Deferred CPU offer generated, NO salary/stamina/consumable side-effects
  const sellableAfterRot1 = league.players.find((p) => p.id === sellable.id)!;
  assert.ok(sellableAfterRot1.cpuOfferAmount && sellableAfterRot1.cpuOfferAmount > 0);
  assert.equal(sellableAfterRot1.stamina, 77, 'Post-Draft rotation must NOT touch stamina');
  assert.equal(
    league.clubs.find((c) => c.id === humanId)!.activeConsumableEffects?.[0].remainingMatches,
    2,
    'Post-Draft rotation must NOT decrement activeConsumableEffects'
  );
  // Transfer history entry attributed to Season 2 (T+1)
  const myHistoryT2 = league.transferHistory.filter((h) => h.season === 2 && h.toClubId === humanId);
  assert.ok(myHistoryT2.length >= 1, 'Post-Draft signing must be recorded in T+1 Transfer History');
  const paid = myHistoryT2[0].amount;
  assert.equal(
    league.clubs.find((c) => c.id === humanId)!.budget,
    budgetBeforeRot1 - paid,
    'Post-Draft rotation must deduct ONLY transfer fee (zero salaries/sponsors/gate)'
  );

  // Close Rotation 2/2 -> preseasonMarketState deleted AND Youth Academy refills <11 -> 11!
  league = togglePostDraftMarketReady(league, humanId);
  assert.equal(league.preseasonMarketState, undefined, 'preseasonMarketState must be deleted after K/K');
  assert.ok(
    league.players.filter((p) => p.ownerClubId === humanId).length >= 11,
    'Youth Academy emergency refill (<11) must execute right after Rotation K/K'
  );

  // Verify 3 rotations option is supported via setLeagueDraftSettings
  const with3 = setLeagueDraftSettings(
    { ...league, status: 'lobby', draftState: undefined, preseasonMarketState: undefined },
    { postDraftMarketRotations: 3 }
  );
  assert.equal(with3.postDraftMarketRotations, 3);
});

test('Draft 9: Legacy migration (draftEnabled=false, postDraft=0), syncCodec round-trip, 1 consolidated Draft Acta mail & SSR UI verification', () => {
  // A) Legacy league without Draft fields migrates safely to draftEnabled=false & postDraftMarketRotations=0
  const base = createNewLeagueLobby({
    leagueName: 'Legacy Liga',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_leg',
    managerName: 'Ruben',
    clubName: 'Legacy FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  assert.equal(base.draftEnabled, DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.draftEnabled);
  assert.equal(base.postDraftMarketRotations, DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.postDraftMarketRotations);

  const legacyRaw = { ...base } as Record<string, unknown>;
  delete legacyRaw.draftEnabled;
  delete legacyRaw.draftFormat;
  delete legacyRaw.draftTurnDurationHours;
  delete legacyRaw.postDraftMarketRotations;
  const migrated = migrateLeagueState(legacyRaw as unknown as typeof base);
  assert.equal(migrated.draftEnabled, LEGACY_MIGRATED_DRAFT_SETTINGS.draftEnabled);
  assert.equal(migrated.postDraftMarketRotations, LEGACY_MIGRATED_DRAFT_SETTINGS.postDraftMarketRotations);
  assert.equal(migrated.draftState, undefined);
  assert.equal(migrated.preseasonMarketState, undefined);

  // B) Active Draft + Rookie syncCodec pack/unpack round-trip fidelity
  let active = startDemoDraftNow(startLeagueSeason(base));
  assert.ok(active.draftState);
  const packedOpen = packStateSnapshot(active);
  const unpackedOpen = unpackStateSnapshot(packedOpen)!;
  assert.ok(unpackedOpen.draftState);
  assert.equal(unpackedOpen.draftState!.pool.length, active.draftState!.pool.length);
  assert.equal(unpackedOpen.draftState!.activeClubId, active.draftState!.activeClubId);

  // Complete Draft -> check 1 single consolidated mail ("Acta del Draft · Temporada T{X}") & zero draftState on wire
  const myClub = unpackedOpen.clubs.find((c) => !c.isBot)!;
  const mailCountBefore = (myClub.mailbox ?? []).length;
  const firstProspect = unpackedOpen.draftState!.pool.find(
    (p) => !p.pickedByClubId && p.cost <= (unpackedOpen.draftState!.clubBudgets[myClub.id] ?? 0)
  )!;
  const finished = submitDraftTurn(unpackedOpen, myClub.id, [firstProspect.id]);
  assert.equal(finished.draftState, undefined);
  assert.ok(finished.lastDraftFirstPickClubId);

  const myClubAfter = finished.clubs.find((c) => c.id === myClub.id)!;
  const actaMails = (myClubAfter.mailbox ?? []).filter((m) =>
    m.subject.startsWith(`Acta del Draft · Temporada T${finished.currentSeason}`)
  );
  assert.equal(actaMails.length, 1, 'Exactly 1 consolidated Draft Acta mail must be delivered');
  assert.equal((myClubAfter.mailbox ?? []).length, mailCountBefore + 1);

  // Round-trip Rookie metadata (`isRookie`, `rookieSeasonsLeft`, `draftPickNumber`, 50% wage) through syncCodec
  const packedClosed = packStateSnapshot(finished);
  assert.equal(packedClosed.json.includes('"_dr":'), false, 'Closed draftState must be omitted from wire');
  const unpackedClosed = unpackStateSnapshot(packedClosed)!;
  const restoredRookie = unpackedClosed.players.find((p) => p.id === firstProspect.id)!;
  assert.equal(isPlayerProtectedRookie(restoredRookie), true);
  assert.equal(restoredRookie.draftPickNumber, finished.players.find((p) => p.id === firstProspect.id)!.draftPickNumber);
  assert.equal(restoredRookie.seasonSalary, calculateRookieSeasonSalary(restoredRookie.ovr));

  // C) SSR verification of Draft Room, Rookie Card Opción C, PostDraftMarketBanner, RookieStayModal & all 8 sprites
  const draftRoomHtml = renderToStaticMarkup(
    React.createElement(DraftRoomView, {
      league: active,
      myClub: active.clubs.find((c) => !c.isBot)!,
      isAdmin: true,
      nowMs: Date.now(),
      onSubmitTurn: () => {},
      onSaveQueue: () => {},
      onForceAutoPick: () => {},
      onClose: () => {},
    })
  );
  assert.ok(draftRoomHtml.includes(DRAFT_SPRITES.headerBg));
  assert.ok(draftRoomHtml.includes(DRAFT_SPRITES.roomEmblem));
  assert.ok(draftRoomHtml.includes(DRAFT_SPRITES.rookieCornerRibbon));
  assert.ok(draftRoomHtml.includes(DRAFT_SPRITES.badgeDraftStar));
  assert.ok(draftRoomHtml.includes(DRAFT_SPRITES.badgeDraftPick));
  assert.ok(draftRoomHtml.includes('ROOKIE'));
  assert.ok(draftRoomHtml.includes('Resultado del Sorteo'));
  assert.ok(draftRoomHtml.includes('Mi Plantilla'));
  assert.ok(draftRoomHtml.includes('Masa salarial'));

  const bannerHtml = renderToStaticMarkup(
    React.createElement(PostDraftMarketBanner, {
      league: unpackedClosed,
      myClub: myClubAfter,
      isAdmin: true,
      onToggleReady: () => {},
      onAdminCloseRotation: () => {},
    })
  );
  assert.ok(bannerHtml.includes('Mercado Post-Draft'));
  assert.ok(bannerHtml.includes('Rotación 1 / 2'));

  const stayHtml = renderToStaticMarkup(
    React.createElement(RookieStayModal, {
      player: restoredRookie,
      club: myClubAfter,
      season: unpackedClosed.currentSeason,
      round: 0,
      onClose: () => {},
    })
  );
  assert.ok(stayHtml.includes(DRAFT_SPRITES.badgeDraftLock));
  assert.ok(stayHtml.includes(DRAFT_SPRITES.badgeRookieSeal));
  assert.ok(stayHtml.includes(DRAFT_SPRITES.badgeRookieContract));
});

test('Demo fast-forward: simulateRemainingDemoSeason completes all rounds and opens Draft Room directly', () => {
  const demo = createDemoLeagueState('demo_u1', 'Míster Demo', 'sim_demo_season_seed');
  assert.equal(demo.status, 'active');
  assert.equal(demo.draftEnabled, true);

  const afterSim = simulateRemainingDemoSeason(demo);
  assert.equal(afterSim.status, 'offseason');
  assert.equal(afterSim.currentSeason, 2);
  assert.equal(afterSim.champions.length, 1);
  assert.ok(afterSim.draftState && afterSim.draftState.status === 'active');
  const myClub = afterSim.clubs.find((c) => c.userId === 'demo_u1')!;
  assert.equal(
    afterSim.draftState.activeClubId,
    myClub.id,
    'Simulated friends and AI Bots ahead of the demo user must auto-resolve cleanly'
  );
});

test('Berger double round-robin schedule: exact integrity, balanced H/A per leg, max streak <= 2 across seam (N=10..20), and fresh deterministic draw per season (T1/T2/T3)', () => {
  const sizes = [10, 12, 14, 16, 18, 20] as const;
  const baseTs = Date.UTC(2026, 8, 1, 18, 0, 0);

  const verifySchedule = (
    clubIds: string[],
    matches: ReturnType<typeof generateRoundRobinSchedule>,
    label: string
  ) => {
    const n = clubIds.length;
    const singleLeg = n - 1;
    const totalRounds = singleLeg * 2;
    const matchesPerRound = n / 2;

    assert.equal(matches.length, n * singleLeg, `${label}: total matches`);

    const byRound = new Map<number, typeof matches>();
    for (const m of matches) {
      assert.notEqual(m.homeClubId, m.awayClubId, `${label}: no self-match`);
      assert.ok(m.round >= 1 && m.round <= totalRounds, `${label}: valid round ${m.round}`);
      const list = byRound.get(m.round) ?? [];
      list.push(m);
      byRound.set(m.round, list);
    }

    assert.equal(byRound.size, totalRounds, `${label}: exact round count`);

    const orderedPairs = new Set<string>();
    const teamVenues = new Map<string, ('H' | 'A')[]>();
    for (const id of clubIds) teamVenues.set(id, []);

    for (let r = 1; r <= totalRounds; r++) {
      const rnd = byRound.get(r)!;
      assert.equal(rnd.length, matchesPerRound, `${label}: R${r} match count`);
      const seenInRound = new Set<string>();
      for (const m of rnd) {
        assert.ok(!seenInRound.has(m.homeClubId), `${label}: R${r} duplicate home ${m.homeClubId}`);
        assert.ok(!seenInRound.has(m.awayClubId), `${label}: R${r} duplicate away ${m.awayClubId}`);
        seenInRound.add(m.homeClubId);
        seenInRound.add(m.awayClubId);

        const pairKey = `${m.homeClubId}->${m.awayClubId}`;
        assert.ok(!orderedPairs.has(pairKey), `${label}: duplicate ordered fixture ${pairKey}`);
        orderedPairs.add(pairKey);

        teamVenues.get(m.homeClubId)!.push('H');
        teamVenues.get(m.awayClubId)!.push('A');
      }
      assert.equal(seenInRound.size, n, `${label}: R${r} covers all clubs`);
    }

    // Every ordered pair (A, B) with A !== B appears exactly once
    assert.equal(orderedPairs.size, n * (n - 1), `${label}: complete double round-robin`);

    // Strictly mirrored second leg: J(m + r) inverts Jr
    for (let r = 1; r <= singleLeg; r++) {
      const leg1Sig = byRound
        .get(r)!
        .map((m) => `${m.homeClubId}>${m.awayClubId}`)
        .sort();
      const leg2InvSig = byRound
        .get(r + singleLeg)!
        .map((m) => `${m.awayClubId}>${m.homeClubId}`)
        .sort();
      assert.deepEqual(leg2InvSig, leg1Sig, `${label}: R${r + singleLeg} strictly mirrors R${r}`);
    }

    // Home/Away balance per leg + max consecutive streak <= 2 across full season (including seam)
    const minLegHome = Math.floor(singleLeg / 2);
    const maxLegHome = Math.ceil(singleLeg / 2);

    for (const id of clubIds) {
      const seq = teamVenues.get(id)!;
      assert.equal(seq.length, totalRounds, `${label}: ${id} plays every round`);

      const leg1Home = seq.slice(0, singleLeg).filter((v) => v === 'H').length;
      const leg2Home = seq.slice(singleLeg).filter((v) => v === 'H').length;
      assert.ok(
        leg1Home >= minLegHome && leg1Home <= maxLegHome,
        `${label}: ${id} leg1 home=${leg1Home} outside [${minLegHome}..${maxLegHome}]`
      );
      assert.ok(
        leg2Home >= minLegHome && leg2Home <= maxLegHome,
        `${label}: ${id} leg2 home=${leg2Home} outside [${minLegHome}..${maxLegHome}]`
      );
      assert.equal(leg1Home + leg2Home, singleLeg, `${label}: ${id} total home=${singleLeg}`);

      let maxHomeStreak = 0;
      let maxAwayStreak = 0;
      let curStreak = 0;
      let curVenue: 'H' | 'A' | null = null;
      for (const v of seq) {
        if (v === curVenue) {
          curStreak += 1;
        } else {
          curVenue = v;
          curStreak = 1;
        }
        if (v === 'H' && curStreak > maxHomeStreak) maxHomeStreak = curStreak;
        if (v === 'A' && curStreak > maxAwayStreak) maxAwayStreak = curStreak;
      }
      assert.ok(
        maxHomeStreak <= 2 && maxAwayStreak <= 2,
        `${label}: ${id} streak violation (H=${maxHomeStreak}, A=${maxAwayStreak}) in ${seq.join('')}`
      );
    }
  };

  // 1-3. Verify Berger guarantees for every supported even league size (N = 10, 12, 14, 16, 18, 20)
  for (const n of sizes) {
    const clubIds = Array.from({ length: n }, (_, i) => `club_${String(i + 1).padStart(2, '0')}`);
    for (const season of [1, 2, 3]) {
      const schedule = generateRoundRobinSchedule(
        clubIds,
        season,
        1,
        baseTs,
        ['20:00'],
        `lg_berger_${n}`
      );
      verifySchedule(clubIds, schedule, `N=${n} S=${season}`);
    }
  }

  // 4. Verify determinism & distinct draws across Season 1, 2, and 3
  const clubs10 = Array.from({ length: 10 }, (_, i) => `club_${String(i + 1).padStart(2, '0')}`);
  const s1a = generateRoundRobinSchedule(clubs10, 1, 1, baseTs, ['20:00'], 'lg_seasons_check');
  const s1b = generateRoundRobinSchedule(clubs10, 1, 1, baseTs, ['20:00'], 'lg_seasons_check');
  const s2 = generateRoundRobinSchedule(clubs10, 2, 1, baseTs, ['20:00'], 'lg_seasons_check');
  const s3 = generateRoundRobinSchedule(clubs10, 3, 1, baseTs, ['20:00'], 'lg_seasons_check');

  const fullSig = (ms: typeof s1a) => ms.map((m) => `${m.round}:${m.homeClubId}>${m.awayClubId}`).join(';');
  const r1Sig = (ms: typeof s1a) =>
    ms
      .filter((m) => m.round === 1)
      .map((m) => `${m.homeClubId}>${m.awayClubId}`)
      .sort()
      .join('|');

  assert.equal(fullSig(s1a), fullSig(s1b), 'Same (leagueId, season) must be 100% deterministic');
  assert.notEqual(fullSig(s1a), fullSig(s2), 'Season 2 must have a different schedule from Season 1');
  assert.notEqual(fullSig(s2), fullSig(s3), 'Season 3 must have a different schedule from Season 2');
  assert.notEqual(fullSig(s1a), fullSig(s3), 'Season 3 must have a different schedule from Season 1');
  assert.notEqual(r1Sig(s1a), r1Sig(s2), 'Season 2 Round 1 pairings must differ from Season 1');
  assert.notEqual(r1Sig(s2), r1Sig(s3), 'Season 3 Round 1 pairings must differ from Season 2');

  // 5. End-to-end startLeagueSeason transition (lobby T1 -> offseason T2 -> offseason T3)
  const lobby = createNewLeagueLobby({
    leagueName: 'Liga Berger Multi-Temp',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_berger_admin',
    managerName: 'Admin Berger',
    clubName: 'CD Berger',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });

  const t1 = startLeagueSeason(lobby);
  const t2 = startLeagueSeason({ ...t1, status: 'offseason', currentSeason: 2 });
  const t3 = startLeagueSeason({ ...t2, status: 'offseason', currentSeason: 3 });

  const clubIds = t1.clubs.map((c) => c.id);
  verifySchedule(clubIds, t1.matches, 'startLeagueSeason T1');
  verifySchedule(clubIds, t2.matches, 'startLeagueSeason T2');
  verifySchedule(clubIds, t3.matches, 'startLeagueSeason T3');

  assert.notEqual(r1Sig(t1.matches), r1Sig(t2.matches), 'startLeagueSeason T2 redraws Round 1');
  assert.notEqual(r1Sig(t2.matches), r1Sig(t3.matches), 'startLeagueSeason T3 redraws Round 1');
  assert.ok(
    t2.matches.some((m) => m.round === 1 && m.id === t2.featuredMatchId),
    'T2 recalculates featuredMatchId on the new Round 1 schedule'
  );
  assert.ok(
    t3.matches.some((m) => m.round === 1 && m.id === t3.featuredMatchId),
    'T3 recalculates featuredMatchId on the new Round 1 schedule'
  );
});

test('Classic real-clock auto-advance: trustedClock offset, live window lock + synced minute, chained J1-J4 silent catch-up & offseason closure', () => {
  // 1. Trusted clock offset sanity
  const beforeWall = Date.now();
  setTrustedClockOffsetForTest(60_000);
  const shifted = getTrustedNow();
  assert.ok(shifted >= beforeWall + 59_000 && shifted <= beforeWall + 65_000);
  setTrustedClockOffsetForTest(0);

  // Create a 10-team Classic league (18 rounds)
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Reloj Real',
    maxTeams: 10,
    matchesPerDay: 2,
    matchHours: ['14:00', '20:00'],
    marketSize: 16,
    adminId: 'u_clock',
    managerName: 'Rubén',
    clubName: 'Real Reloj FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
    gameMode: 'classic',
  });
  lg = startLeagueSeason(lg);
  const myClub = lg.clubs.find((c) => c.userId === 'u_clock')!;

  // Assign deterministic tightly-spaced round kickoffs: J1..J4 in the past, J5 in the future
  const baseKickoff = 1_800_000_000_000;
  const hourMs = 3_600_000;
  lg = {
    ...lg,
    matches: lg.matches.map((m) => ({
      ...m,
      scheduledAt: baseKickoff + (m.round - 1) * hourMs,
    })),
  };

  // Next settle timestamp for J1 must be kickoff(J1) + 6 min
  assert.equal(computeNextClassicSettleAtMs(lg), baseKickoff + REAL_MATCH_DURATION_MS);

  // Window 1 (Preview): 10s before J1 kickoff
  const wPreview = getClassicRoundWindow(lg, baseKickoff - 10_000);
  assert.equal(wPreview.window, 'preview');
  assert.equal(isClassicLiveLocked(lg, baseKickoff - 10_000, false), false);

  // Window 2 (Live): 2 minutes after J1 kickoff (~31' of 94' over 6 min)
  const twoMinIn = baseKickoff + 120_000;
  const wLive = getClassicRoundWindow(lg, twoMinIn);
  assert.equal(wLive.window, 'live');
  assert.ok(
    wLive.liveMinute >= 30 && wLive.liveMinute <= 32,
    `Expected ~31' at 2 min elapsed, got ${wLive.liveMinute}`
  );
  assert.equal(isClassicLiveLocked(lg, twoMinIn, false), true, 'Online Classic MUST lock during Window 2');
  assert.equal(isClassicLiveLocked(lg, twoMinIn, true), false, 'Demo league MUST stay manual/unlocked');

  // In-memory live view simulation must match atomic settlement score 100% identically
  const myJ1 = lg.matches.find(
    (m) => m.round === 1 && (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
  )!;
  const liveInMemory = prepareClassicLiveMatchForView(lg, myJ1.id);
  assert.ok(liveInMemory, 'prepareClassicLiveMatchForView must return a simulated live match');
  assert.equal(liveInMemory.status, 'live');
  assert.ok(liveInMemory.timeline.length > 5);
  assert.equal(myJ1.status, 'scheduled', 'prepareClassicLiveMatchForView must NOT mutate source match');

  // Window 3 (Chained Catch-Up): nowMs is after J4 kickoff + 6 min, BEFORE J5 kickoff
  const afterJ4 = baseKickoff + 3 * hourMs + REAL_MATCH_DURATION_MS + 30_000;
  assert.equal(getClassicRoundWindow(lg, afterJ4).window, 'due_settle');

  const catchUp = catchUpClassicLeagueRounds(lg, afterJ4);
  assert.equal(catchUp.settledRounds, 4, 'Must settle exactly J1..J4 in one atomic pass');
  assert.equal(catchUp.league.status, 'active');
  assert.equal(catchUp.league.currentRound, 5, 'Must land cleanly on J5');

  // Verify J1 in-memory preview score matches persisted J1 settled score bit-for-bit!
  const settledJ1 = catchUp.league.matches.find((m) => m.id === myJ1.id)!;
  assert.equal(settledJ1.status, 'finished');
  assert.equal(settledJ1.homeScore, liveInMemory.homeScore);
  assert.equal(settledJ1.awayScore, liveInMemory.awayScore);

  // Every club must have played exactly 4 matches (no duplicates), and J5 remains scheduled
  for (const c of catchUp.league.clubs) {
    assert.equal(c.standing.played, 4, `Club ${c.clubName} must have 4 matches played`);
  }
  const j5Matches = catchUp.league.matches.filter((m) => m.round === 5);
  assert.ok(j5Matches.every((m) => m.status === 'scheduled'));

  // Re-running catchUp at the same timestamp is a strict no-op
  const noop = catchUpClassicLeagueRounds(catchUp.league, afterJ4);
  assert.equal(noop.settledRounds, 0);
  assert.equal(noop.league.currentRound, 5);

  // Final-round catch-up: when all remaining rounds through totalRounds are overdue, closes cleanly into offseason
  const afterFinalRound =
    baseKickoff + (lg.totalRounds - 1) * hourMs + REAL_MATCH_DURATION_MS + 60_000;
  const fullSeasonCatchUp = catchUpClassicLeagueRounds(catchUp.league, afterFinalRound);
  assert.equal(fullSeasonCatchUp.settledRounds, lg.totalRounds - 4);
  assert.equal(fullSeasonCatchUp.league.status, 'offseason');
  assert.equal(fullSeasonCatchUp.league.champions.length, 1);
  assert.equal(computeNextClassicSettleAtMs(fullSeasonCatchUp.league), null);
});

test('Replay (Ver en diferido): exact fidelity on full & compacted matches, 0 mutation, and SSR DIFERIDO starting at 0-0', () => {
  let lg = createDemoLeagueState('u_rep', 'Míster Replay', 'replay_test_seed');
  lg = completeCurrentRound(lg); // J1 finished
  lg = completeCurrentRound(lg); // J2 finished
  lg = completeCurrentRound(lg); // J3 finished (J1 is now compacted!)

  const myClub = lg.clubs[0];
  const j1Match = lg.matches.find(
    (m) => m.season === 1 && m.round === 1 && (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
  )!;
  const homeClub = lg.clubs.find((c) => c.id === j1Match.homeClubId)!;
  const awayClub = lg.clubs.find((c) => c.id === j1Match.awayClubId)!;
  assert.equal(j1Match.status, 'finished');

  // Simulate an old compacted match (only goal events persisted, empty text)
  const persistedGoals = j1Match.timeline.filter(
    (e) => e.kind === 'goal' || e.kind === 'penalty_goal'
  );
  const compactedMatch = {
    ...j1Match,
    timeline: persistedGoals.map((g) => ({ ...g, text: '', ballZone: 0 })),
  };
  const snapshotBefore = JSON.stringify(compactedMatch);

  const replayTimeline = buildReplayTimelineForMatch(compactedMatch, homeClub, awayClub);
  assert.equal(JSON.stringify(compactedMatch), snapshotBefore, 'Replay must NEVER mutate match');
  assert.equal(replayTimeline[0].kind, 'kickoff');
  assert.equal(replayTimeline[0].minute, 0);
  assert.equal(replayTimeline[0].homeScore, 0);
  assert.equal(replayTimeline[0].awayScore, 0);
  assert.equal(replayTimeline[replayTimeline.length - 1].kind, 'fulltime');
  assert.equal(replayTimeline[replayTimeline.length - 1].homeScore, compactedMatch.homeScore);
  assert.equal(replayTimeline[replayTimeline.length - 1].awayScore, compactedMatch.awayScore);
  const replayedGoals = replayTimeline.filter(
    (e) => e.kind === 'goal' || e.kind === 'penalty_goal'
  );
  assert.equal(replayedGoals.length, persistedGoals.length, 'Every persisted goal must appear verbatim');
  for (let i = 0; i < persistedGoals.length; i++) {
    assert.equal(replayedGoals[i].minute, persistedGoals[i].minute);
    assert.equal(replayedGoals[i].playerName, persistedGoals[i].playerName);
    assert.equal(replayedGoals[i].team, persistedGoals[i].team);
  }

  // SSR of MatchSimulatorModal in mode="replay": must render DIFERIDO badge, start at 0-0, never show En directo
  const nonZeroGoalMatch = {
    ...compactedMatch,
    homeScore: 3,
    awayScore: 2,
    timeline: [
      { minute: 15, kind: 'goal' as const, team: 'home' as const, ballZone: 3, ballY: 0.5, playerName: 'Tester A', text: '', homeScore: 1, awayScore: 0 },
      { minute: 30, kind: 'goal' as const, team: 'away' as const, ballZone: -3, ballY: 0.5, playerName: 'Tester B', text: '', homeScore: 1, awayScore: 1 },
      { minute: 55, kind: 'goal' as const, team: 'home' as const, ballZone: 3, ballY: 0.5, playerName: 'Tester A', text: '', homeScore: 2, awayScore: 1 },
      { minute: 72, kind: 'goal' as const, team: 'away' as const, ballZone: -3, ballY: 0.5, playerName: 'Tester B', text: '', homeScore: 2, awayScore: 2 },
      { minute: 88, kind: 'goal' as const, team: 'home' as const, ballZone: 3, ballY: 0.5, playerName: 'Tester A', text: '', homeScore: 3, awayScore: 2 },
    ],
  };
  const replayHtml = renderToStaticMarkup(
    React.createElement(MatchSimulatorModal, {
      match: nonZeroGoalMatch,
      mode: 'replay',
      homeClub,
      awayClub,
      homePlayers: lg.players.filter((p) => p.ownerClubId === homeClub.id),
      awayPlayers: lg.players.filter((p) => p.ownerClubId === awayClub.id),
      homeRank: 1,
      awayRank: 2,
      currentRound: lg.currentRound,
      myClubId: myClub.id,
      isDemo: true,
      isAdmin: true,
      nowMs: Date.now(),
      onStartMatch: () => {},
      onAdjustLineup: () => {},
      onSettleRound: () => {},
      onClose: () => {},
    })
  );
  assert.ok(replayHtml.includes('match-replay-badge'), 'Replay modal must render DIFERIDO badge');
  assert.ok(replayHtml.includes('DIFERIDO'));
  assert.equal(replayHtml.includes('>En directo<'), false, 'Replay must not show En directo');
  assert.ok(replayHtml.includes('1ª PARTE · 0&#x27;'), 'Replay must start at minute 0');
  assert.equal(replayHtml.includes('3 - 2'), false, 'Replay must NOT leak final 3-2 score at minute 0');

  // SSR of MatchSummaryView in read-only replay mode hides Liquidar Jornada
  const readOnlySummaryHtml = renderToStaticMarkup(
    React.createElement(MatchSummaryView, {
      match: j1Match,
      homeClub,
      awayClub,
      homePlayers: lg.players.filter((p) => p.ownerClubId === homeClub.id),
      awayPlayers: lg.players.filter((p) => p.ownerClubId === awayClub.id),
      myClubId: myClub.id,
      canSettle: false,
      isReadOnlyReplay: true,
      settledClicked: true,
      onSettleRound: () => {},
      onClose: () => {},
    })
  );
  assert.ok(readOnlySummaryHtml.includes('solo lectura'));
  assert.equal(readOnlySummaryHtml.includes('Liquidar Jornada'), false);
});

test('Anti-Spoiler shield: unseen matches, feed filtering, mailbox masking & DashboardTab veil SSR', () => {
  let lg = createDemoLeagueState('u_sp', 'Míster Spoiler', 'spoiler_test_seed');
  lg = completeCurrentRound(lg); // J1 finished
  lg = completeCurrentRound(lg); // J2 finished
  const myClub = lg.clubs[0];

  const myFinished = lg.matches
    .filter((m) => m.season === 1 && m.status === 'finished' && (m.homeClubId === myClub.id || m.awayClubId === myClub.id))
    .sort((a, b) => a.round - b.round);
  assert.equal(myFinished.length, 2);

  // J1 seen, J2 unseen -> only J2 is unseen & protected
  const seenSet = new Set<string>([myFinished[0].id]);
  const unseen = getUnseenFinishedClubMatches(lg, myClub.id, seenSet);
  assert.equal(unseen.length, 1);
  assert.equal(unseen[0].round, 2);

  const protectedRounds = getSpoilerProtectedRounds(lg, myClub.id, true, seenSet);
  assert.equal(protectedRounds.has(2), true);
  assert.equal(protectedRounds.has(1), false);

  // Feed spoiler detection: match feed in J2 is hidden, unrelated transfer is visible
  assert.equal(
    isFeedEventSpoiler(
      { id: 'f1', category: 'match', message: 'Jornada 2 liquidada: gran victoria 3-0.', createdAt: Date.now() },
      protectedRounds,
      myClub.clubName
    ),
    true
  );
  assert.equal(
    isFeedEventSpoiler(
      { id: 'f2', category: 'transfer', message: 'Otro club fichó a un delantero libre.', createdAt: Date.now() },
      protectedRounds,
      myClub.clubName
    ),
    false
  );

  // Mailbox consumable pack from J2 is protected & masked in ClubMailboxModal SSR
  const packMail = (myClub.mailbox ?? []).find(
    (m) => m.category === 'consumable_pack' && m.round === 2
  );
  assert.ok(packMail, 'Demo club should have a J2 consumable pack mail');
  assert.equal(
    isMailboxMessageSpoilerProtected(packMail!.season, packMail!.round ?? 0, 1, protectedRounds),
    true
  );

  const mailboxHtml = renderToStaticMarkup(
    React.createElement(ClubMailboxModal, {
      leagueId: lg.id,
      club: myClub,
      clubPlayers: lg.players.filter((p) => p.ownerClubId === myClub.id),
      readIds: new Set<string>(),
      currentSeason: 1,
      spoilerProtectedRounds: protectedRounds,
      onMarkRead: () => {},
      onOpenConsumablePack: () => {},
      onClose: () => {},
    })
  );
  assert.ok(
    mailboxHtml.includes('Resultado oculto (Sin spoilers)'),
    'ClubMailboxModal must mask post-match consumable pack result label when round is spoiler-protected'
  );

  // DashboardTab SSR with Anti-Spoiler enabled shows banner, masks position with ?, and overlays standings veil
  const dashHtml = renderToStaticMarkup(
    React.createElement(DashboardTab, {
      league: lg,
      myClub,
      isDemo: true,
      isAdmin: true,
      nowMs: Date.now(),
      spoilerFreeEnabled: true,
      unseenMatches: unseen,
      spoilerProtectedRounds: protectedRounds,
      onToggleSpoilerFree: () => {},
      onRevealAllSpoilers: () => {},
      onNavigate: () => {},
      onOpenMatch: () => {},
      onOpenLeagueAdmin: () => {},
    })
  );
  assert.ok(dashHtml.includes('anti-spoiler-banner'));
  assert.ok(dashHtml.includes('Ver en diferido (J2)'));
  assert.ok(dashHtml.includes('dashboard-standings-spoiler-veil'));
  assert.ok(dashHtml.includes('Tu posición: ? de'));
});

test('2.5D Pixel-Art Match Engine: visual chances determinism, 0-byte syncCodec, projectToPitch, kit anti-clash & Play Director', () => {
  // 1. projectToPitch corners, depth scaling, z-elevation & clamped camera bounds
  const tl = projectToPitch(0, 0, 0, STADIUM_BASE_W, STADIUM_BASE_H);
  const tr = projectToPitch(100, 0, 0, STADIUM_BASE_W, STADIUM_BASE_H);
  const bl = projectToPitch(0, 100, 0, STADIUM_BASE_W, STADIUM_BASE_H);
  const br = projectToPitch(100, 100, 0, STADIUM_BASE_W, STADIUM_BASE_H);

  assert.ok(Math.abs(tl.sx - PITCH_TRAPEZOID.topLeft.x * STADIUM_BASE_W) < 0.01);
  assert.ok(Math.abs(tr.sx - PITCH_TRAPEZOID.topRight.x * STADIUM_BASE_W) < 0.01);
  assert.ok(Math.abs(bl.sx - PITCH_TRAPEZOID.bottomLeft.x * STADIUM_BASE_W) < 0.01);
  assert.ok(Math.abs(br.sx - PITCH_TRAPEZOID.bottomRight.x * STADIUM_BASE_W) < 0.01);
  assert.ok(bl.sx < tl.sx && br.sx > tr.sx, 'Perspective trapezoid must widen toward bottom');
  assert.ok(Math.abs(tl.depthScale - DEPTH_SCALE_TOP) < 0.001);
  assert.ok(Math.abs(bl.depthScale - DEPTH_SCALE_BOTTOM) < 0.001);

  const lowBall = projectToPitch(50, 50, 0, STADIUM_BASE_W, STADIUM_BASE_H);
  const highBall = projectToPitch(50, 50, 14, STADIUM_BASE_W, STADIUM_BASE_H);
  assert.ok(highBall.sy < lowBall.sy, 'Positive z must lift ball upward on screen');
  assert.equal(highBall.groundY, lowBall.groundY, 'Shadow groundY stays anchored at z = 0');

  const camEdge = computeClampedCameraTransform(1.24, 98, 96, STADIUM_BASE_W, STADIUM_BASE_H);
  assert.ok(camEdge.translateX <= 0 && camEdge.translateX >= STADIUM_BASE_W - STADIUM_BASE_W * camEdge.zoom);
  assert.ok(camEdge.translateY <= 0 && camEdge.translateY >= STADIUM_BASE_H - STADIUM_BASE_H * camEdge.zoom);

  // 2. Kit anti-clash & GK contrast
  const clashing = resolveMatchKitPalette(
    { primaryColor: '#DC2626', secondaryColor: '#FFFFFF' },
    { primaryColor: '#E11D48', secondaryColor: '#1E3A8A' }
  );
  assert.equal(clashing.away.usedAltKit, true, 'Near-identical red kits must trigger Away alt kit');
  assert.ok(
    rgbColorDistance(clashing.home.primary, clashing.away.primary) >= 165,
    'Resolved Away kit must clearly contrast Home kit'
  );
  assert.ok(
    rgbColorDistance(clashing.home.gkPrimary, clashing.away.gkPrimary) >= 100,
    'Home & Away GKs must wear distinct colors'
  );
  assert.equal(getPlayerVisualVariant('seed_alpha'), getPlayerVisualVariant('seed_alpha'));

  // 3. Deterministic visual chances (5..9 coherent events, 0 mutation, 0 extra bytes in syncCodec)
  let lg = createDemoLeagueState('u_vis', 'Míster 25D', 'match_25d_seed');
  lg = completeCurrentRound(lg);
  const packedBefore = packStateSnapshot(lg);
  const match = lg.matches.find((m) => m.season === 1 && m.round === 1 && m.status === 'finished')!;
  const homeClub = lg.clubs.find((c) => c.id === match.homeClubId)!;
  const awayClub = lg.clubs.find((c) => c.id === match.awayClubId)!;
  const homePlayers = lg.players.filter((p) => p.ownerClubId === homeClub.id);
  const awayPlayers = lg.players.filter((p) => p.ownerClubId === awayClub.id);

  const matchSnapshotBefore = JSON.stringify(match);
  const enrichedA = buildEnrichedVisualTimeline(match, match.timeline, homeClub, awayClub, homePlayers, awayPlayers);
  const enrichedB = buildEnrichedVisualTimeline(match, match.timeline, homeClub, awayClub, homePlayers, awayPlayers);
  assert.equal(JSON.stringify(match), matchSnapshotBefore, 'Visual timeline enricher must NEVER mutate MatchRecord');
  assert.deepEqual(enrichedA, enrichedB, 'Visual timeline enricher must be 100% deterministic');

  const derived = enrichedA.filter((e) => e.isVisualDerived);
  assert.ok(derived.length >= 5 && derived.length <= 9, `Expected 5..9 derived chances, got ${derived.length}`);
  assert.equal(
    JSON.stringify(packStateSnapshot(lg)).length,
    JSON.stringify(packedBefore).length,
    'Visual chances must add strictly 0 bytes to syncCodec Firestore payload'
  );

  // 4. Continuous 60 FPS Match Physics & State Machine (strict velocity cap, physical passes, 0 repeats, 220ms TV cuts, mid-game Classic sync)
  const sim = createInitialMatchSimState({
    matchKey: `${match.id}_arcade_test`,
    homeClub,
    awayClub,
    homePlayers,
    awayPlayers,
    homeLineupIds: match.lineups?.home,
    awayLineupIds: match.lineups?.away,
    timeline: enrichedA,
    isArcade: true,
    matchDurationSec: 120,
    initialMatchSec: 0,
  });

  const revealedLog: string[] = [];
  let sawPassFlight = false;
  let sawSetPieceCutFade = false;
  let sawFulltime = false;
  let clockSec = 0;
  const dt = 1 / 60;

  for (let frame = 0; frame < 60 * 155; frame++) {
    const out = stepMatchSimulation(sim, dt, {
      targetMatchSec: clockSec,
      isPaused: false,
    });
    if (!out.holdMatchClock) {
      clockSec = Math.min(120, clockSec + dt);
    }
    if (sim.ball.mode === 'PASS_FLIGHT') sawPassFlight = true;
    if (sim.phase === 'SET_PIECE_CUT' && sim.cutFadeAlpha > 0.1) sawSetPieceCutFade = true;
    for (const id of out.revealedEventIds) revealedLog.push(id);

    if (out.goalOverlayEvent) {
      triggerPostOverlayKickoff(sim, out.goalOverlayEvent.team === 'home' ? 'away' : 'home');
    }
    if (out.halftimeOverlayEvent) {
      triggerPostOverlayKickoff(sim, 'away');
    }
    if (out.fulltimeReached) {
      sawFulltime = true;
      break;
    }
  }

  assert.ok(
    sim.peakLiveSpeed <= MAX_SPEED_SPRINT + 0.05,
    `Peak live speed ${sim.peakLiveSpeed.toFixed(2)} exceeded strict sprint cap ${MAX_SPEED_SPRINT}`
  );
  assert.equal(sawPassFlight, true, 'Ball must physically travel in PASS_FLIGHT between teammates');
  assert.equal(sawSetPieceCutFade, true, 'Set-piece / post-overlay kickoffs must execute 220ms TV-cut fade');
  assert.equal(sawFulltime, true, 'Simulation must reach FULLTIME cleanly');
  assert.equal(
    revealedLog.length,
    new Set(revealedLog).size,
    'Every queued match event must be revealed at most ONCE (zero repeats)'
  );
  assert.equal(SET_PIECE_CUT_DURATION_SEC, 0.22);
  assert.equal(formatPitchSurname(undefined, 'Santiago Ortega'), 'ORTEGA');

  // Mid-game Classic sync join (~30' of 360s): silently skips past events with 0 past sounds/replays
  const midJoinSim = createInitialMatchSimState({
    matchKey: `${match.id}_classic_mid30`,
    homeClub,
    awayClub,
    homePlayers,
    awayPlayers,
    homeLineupIds: match.lineups?.home,
    awayLineupIds: match.lineups?.away,
    timeline: enrichedA,
    isArcade: false,
    matchDurationSec: 360,
    initialMatchSec: 120,
  });
  assert.equal(midJoinSim.phase, 'LIVE_POSSESSION');
  assert.ok(midJoinSim.nextEventIndex > 0, 'Mid-game Classic join must skip already-elapsed queued events');
  assert.equal(midJoinSim.consumedIds.size, midJoinSim.nextEventIndex);
  const firstMidStep = stepMatchSimulation(midJoinSim, dt, {
    targetMatchSec: 120.02,
    isPaused: false,
  });
  assert.equal(firstMidStep.sounds.length, 0, 'Mid-game Classic join must not burst past audio cues');
  assert.equal(firstMidStep.goalOverlayEvent, null, 'Mid-game Classic join must not replay past goals');

  // 5. All 7 hybrid match audio paths registered
  assert.equal(Object.keys(MATCH_SFX_SAMPLE_URLS).length, 7);
  assert.equal(MATCH_SFX_SAMPLE_URLS['goal-roar'], '/sfx/match/goal-roar.mp3');
  assert.equal(MATCH_SFX_SAMPLE_URLS.woodwork, '/sfx/match/woodwork.mp3');
});

test('Configurable Match Visual Mode (2D vs 2.5D): durations, legacy migration, syncCodec v4, active lock & sporting parity', () => {
  // 1. Duration helper covers all 4 combinations cleanly
  assert.equal(CLASSIC_MATCH_DURATION_SEC, 360);
  assert.equal(ARCADE_2D_MATCH_DURATION_SEC, 60);
  assert.equal(ARCADE_25D_MATCH_DURATION_SEC, 120);

  assert.equal(getMatchDurationSec({ gameMode: 'classic', matchVisualMode: '2d' }), 360);
  assert.equal(getMatchDurationSec({ gameMode: 'classic', matchVisualMode: '25d' }), 360);
  assert.equal(getMatchDurationSec({ gameMode: 'arcade', matchVisualMode: '2d' }), 60);
  assert.equal(getMatchDurationSec({ gameMode: 'arcade', matchVisualMode: '25d' }), 120);
  assert.equal(getMatchDurationMinutesLabel({ gameMode: 'arcade', matchVisualMode: '2d' }), '1 min');
  assert.equal(getMatchDurationMinutesLabel({ gameMode: 'arcade', matchVisualMode: '25d' }), '2 min');
  assert.equal(getMatchVisualMode({}), '2d');
  assert.equal(getMatchVisualMode({ matchVisualMode: '25d' }), '25d');

  // 2. New leagues & Demo default to '25d' (and allow choosing '2d')
  const demo = createDemoLeagueState('u_vm_demo', 'Demo', 'vm_demo_seed');
  assert.equal(demo.matchVisualMode, '25d');

  let lobby = createNewLeagueLobby({
    leagueName: 'Liga Visual',
    gameMode: 'arcade',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_adm',
    managerName: 'Admin',
    clubName: 'Visual FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  assert.equal(lobby.matchVisualMode, '25d', 'New leagues must default to 2.5D Pixel-Art');

  const lobby2D = createNewLeagueLobby({
    leagueName: 'Liga 2D',
    gameMode: 'arcade',
    matchVisualMode: '2d',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_adm',
    managerName: 'Admin',
    clubName: 'Fichas FC',
    primaryColor: '#1D4ED8',
    secondaryColor: '#FFFFFF',
  });
  assert.equal(lobby2D.matchVisualMode, '2d');

  // 3. Admin can toggle matchVisualMode in lobby & offseason, strictly locked in active
  lobby = setLeagueMatchVisualMode(lobby, '2d');
  assert.equal(lobby.matchVisualMode, '2d');
  lobby = setLeagueMatchVisualMode(lobby, '25d');
  assert.equal(lobby.matchVisualMode, '25d');

  const active = startLeagueSeason(lobby);
  const blockedActive = setLeagueMatchVisualMode(active, '2d');
  assert.equal(blockedActive.matchVisualMode, '25d', 'Must be locked while season is active');
  assert.equal(blockedActive, active);

  const offseason = setLeagueMatchVisualMode({ ...active, status: 'offseason' }, '2d');
  assert.equal(offseason.matchVisualMode, '2d', 'Must be editable again during offseason');

  // 4. Legacy leagues without matchVisualMode migrate cleanly to '2d'
  const legacyRaw = { ...active };
  delete (legacyRaw as Partial<LeagueState>).matchVisualMode;
  const migratedLegacy = migrateLeagueState(legacyRaw);
  assert.equal(migratedLegacy.matchVisualMode, '2d', 'Legacy leagues without matchVisualMode must default to 2d');

  // 5. syncCodec v4 round-trip preserves both '2d' (0 extra bytes) and '25d' (_mv: 1)
  const packed2D = packStateSnapshot(offseason);
  assert.ok(!packed2D.json.includes('"_mv"'), '2d mode should omit _mv on wire for 0 extra bytes');
  const unpacked2D = unpackStateSnapshot(packed2D)!;
  assert.equal(unpacked2D.matchVisualMode, '2d');

  const packed25D = packStateSnapshot(active);
  assert.ok(packed25D.json.includes('"_mv":1'), '25d mode should encode compact _mv:1 on wire');
  const unpacked25D = unpackStateSnapshot(packed25D)!;
  assert.equal(unpacked25D.matchVisualMode, '25d');

  // 6. Zero sporting impact: startCurrentRoundMatches & simulateDeterministicMatch produce 100% identical results for '2d' vs '25d'
  const mSample = active.matches[0];
  const hc = active.clubs.find((c) => c.id === mSample.homeClubId)!;
  const ac = active.clubs.find((c) => c.id === mSample.awayClubId)!;
  const hp = active.players.filter((p) => p.ownerClubId === hc.id);
  const ap = active.players.filter((p) => p.ownerClubId === ac.id);
  const simResA = simulateDeterministicMatch({ ...mSample }, hc, ac, hp, ap, active.totalRounds);
  const simResB = simulateDeterministicMatch({ ...mSample }, hc, ac, hp, ap, active.totalRounds);
  assert.deepEqual(simResA, simResB, 'Match simulation results must be 100% deterministic & independent of visual mode');

  const fixedNow = 1_780_000_000_000;
  const started2D = startCurrentRoundMatches({ ...active, matchVisualMode: '2d' }, fixedNow);
  const started25D = startCurrentRoundMatches({ ...active, matchVisualMode: '25d' }, fixedNow);
  assert.deepEqual(
    started2D.matches,
    started25D.matches,
    'Round match simulation results, scores, stats, ratings & timelines must be 100% identical in 2D and 2.5D'
  );

  // 7. SSR routing check: 2d renders MatchPitchCanvas2D, 25d renders 2.5D MatchPitchCanvas
  const liveSample = { ...simResA, status: 'live' as const, scheduledAt: Date.now() - 5000 };
  const html2D = renderToStaticMarkup(
    React.createElement(MatchSimulatorModal, {
      match: liveSample,
      mode: 'replay',
      homeClub: hc,
      awayClub: ac,
      homePlayers: hp,
      awayPlayers: ap,
      homeRank: 1,
      awayRank: 2,
      currentRound: 1,
      myClubId: hc.id,
      isDemo: true,
      isAdmin: true,
      isArcade: true,
      matchVisualMode: '2d',
      nowMs: Date.now(),
      onStartMatch: () => {},
      onAdjustLineup: () => {},
      onSettleRound: () => {},
      onClose: () => {},
    })
  );
  assert.ok(html2D.includes('match-pitch-2d-canvas'), '2d visual mode must mount MatchPitchCanvas2D');
  assert.ok(!html2D.includes('match-pitch-25d-canvas'));

  const html25D = renderToStaticMarkup(
    React.createElement(MatchSimulatorModal, {
      match: liveSample,
      mode: 'replay',
      homeClub: hc,
      awayClub: ac,
      homePlayers: hp,
      awayPlayers: ap,
      homeRank: 1,
      awayRank: 2,
      currentRound: 1,
      myClubId: hc.id,
      isDemo: true,
      isAdmin: true,
      isArcade: true,
      matchVisualMode: '25d',
      nowMs: Date.now(),
      onStartMatch: () => {},
      onAdjustLineup: () => {},
      onSettleRound: () => {},
      onClose: () => {},
    })
  );
  assert.ok(html25D.includes('match-pitch-25d-canvas'), '25d visual mode must mount 2.5D MatchPitchCanvas');
  assert.ok(!html25D.includes('match-pitch-2d-canvas'));
});

test('2.5D Simulator Fixes: 2nd-half side flip, 1:1 PlayerAvatar appearance, GK sub exclusion, realistic shot zone, 0 ball teleports, coherent set-piece buildup, striker goal share & set-piece goals', () => {
  // ---------------------------------------------------------------------------
  // 1. 1:1 Appearance parity between PlayerAvatar & matchSpritePalette
  // ---------------------------------------------------------------------------
  const testSeeds = [
    'lovro_rakitic_cro',
    'bruno_cesar_gk',
    'tommaso_gallo_sub',
    ...Array.from({ length: 80 }, (_, i) => `seed_appearance_check_${i}`),
  ];
  const seenSkinIndices = new Set<number>();
  const seenHairIndices = new Set<number>();
  for (const seed of testSeeds) {
    const avatarApp = getPlayerAppearance(seed);
    const spriteApp = getPlayerSpriteAppearance(seed);
    assert.equal(spriteApp.skinTone, avatarApp.skinTone, `skinTone 1:1 mismatch for ${seed}`);
    assert.equal(spriteApp.hairColor, avatarApp.hairColor, `hairColor 1:1 mismatch for ${seed}`);
    assert.equal(spriteApp.appearanceKey, avatarApp.appearanceKey);
    const renderData = buildPlayerAvatarRenderData(seed, 'gold', '#15803D', '#FFFFFF', true);
    const renderedFills = new Set(renderData.rects.map((r) => r.fill.toUpperCase()));
    assert.ok(
      renderedFills.has(avatarApp.skinTone.toUpperCase()),
      `PlayerAvatar must paint exact skinTone ${avatarApp.skinTone} for ${seed}`
    );
    seenSkinIndices.add(avatarApp.skinIndex);
    seenHairIndices.add(avatarApp.hairIndex);
  }
  assert.ok(seenSkinIndices.size >= 5, 'Appearance generator must span light..deep skin tones');
  assert.ok(seenHairIndices.size >= 5, 'Appearance generator must span black..blonde/silver hair');

  // ---------------------------------------------------------------------------
  // 2. Substitutions & Red Cards respected in ALL visual events & 2.5D pitch GK swap
  // ---------------------------------------------------------------------------
  const lg = createDemoLeagueState('u_25d_fix', 'Míster QA', 'fix_25d_qa_seed');
  const homeClub = lg.clubs[0];
  const awayClub = lg.clubs[1];
  const homePlayers = lg.players.filter((p) => p.ownerClubId === homeClub.id);
  const awayPlayers = lg.players.filter((p) => p.ownerClubId === awayClub.id);

  const startingHomeIds = [...homeClub.tactics.starterIds];
  const startingAwayIds = [...awayClub.tactics.starterIds];
  const subGkCandidate =
    homePlayers.find((p) => !startingHomeIds.includes(p.id) && p.position === 'POR') ??
    homePlayers.find((p) => !startingHomeIds.includes(p.id))!;
  const starterGk = homePlayers.find((p) => p.id === startingHomeIds[0])!;
  const sentOffOutfielder = homePlayers.find((p) => p.id === startingHomeIds[3])!;

  // Rename cleanly to mirror reported regression (Bruno César -> Tommaso Gallo at 62')
  const patchedHomePlayers = homePlayers.map((p) =>
    p.id === starterGk.id
      ? { ...p, name: 'Bruno César' }
      : p.id === subGkCandidate.id
        ? { ...p, name: 'Tommaso Gallo' }
        : p
  );

  const syntheticSubMatch: MatchRecord = {
    id: 'm_sub_gk_62',
    season: 1,
    round: 1,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    scheduledAt: Date.now(),
    status: 'finished',
    homeScore: 2,
    awayScore: 1,
    lineups: {
      home: startingHomeIds,
      away: startingAwayIds,
    },
    analytics: {
      homeStats: {
        possessionPct: 52,
        shots: 14,
        shotsOnTarget: 8,
        fouls: 10,
        yellowCards: 1,
        redCards: 1,
        penaltiesWon: 0,
        penaltiesScored: 0,
        saves: 5,
      },
      awayStats: {
        possessionPct: 48,
        shots: 15,
        shotsOnTarget: 9,
        fouls: 11,
        yellowCards: 1,
        redCards: 0,
        penaltiesWon: 1,
        penaltiesScored: 1,
        saves: 4,
      },
      playerRatings: [],
      mvpPlayerId: startingHomeIds[9],
    },
    timeline: [
      { minute: 0, kind: 'kickoff', team: 'neutral', ballZone: 0, ballY: 0.5, text: 'Inicio', homeScore: 0, awayScore: 0 },
      {
        minute: 22,
        kind: 'goal',
        team: 'home',
        ballZone: 0.94,
        ballY: 0.48,
        playerId: startingHomeIds[9],
        playerName: patchedHomePlayers.find((p) => p.id === startingHomeIds[9])?.name ?? 'Delantero',
        assistPlayerId: startingHomeIds[7],
        text: 'Gol 1-0',
        homeScore: 1,
        awayScore: 0,
      },
      { minute: 45, kind: 'halftime', team: 'neutral', ballZone: 0, ballY: 0.5, text: 'Descanso', homeScore: 1, awayScore: 0 },
      {
        minute: 55,
        kind: 'red_card',
        team: 'home',
        ballZone: 0,
        ballY: 0.5,
        playerId: sentOffOutfielder.id,
        playerName: sentOffOutfielder.name,
        slotIndex: 3,
        text: `Roja directa para ${sentOffOutfielder.name}`,
        homeScore: 1,
        awayScore: 0,
      },
      {
        minute: 62,
        kind: 'injury',
        team: 'home',
        ballZone: -0.6,
        ballY: 0.5,
        playerId: starterGk.id,
        playerName: 'Bruno César',
        slotIndex: 0,
        forcedSub: true,
        text: 'Bruno César queda tocado. No puede seguir.',
        homeScore: 1,
        awayScore: 0,
      },
      {
        minute: 62,
        kind: 'substitution',
        team: 'home',
        ballZone: -0.6,
        ballY: 0.5,
        playerId: starterGk.id,
        playerName: 'Bruno César',
        subInPlayerId: subGkCandidate.id,
        subInPlayerName: 'Tommaso Gallo',
        slotIndex: 0,
        text: 'Cambio automático: entra Tommaso Gallo por Bruno César.',
        homeScore: 1,
        awayScore: 0,
      },
      {
        minute: 74,
        kind: 'penalty_goal',
        team: 'away',
        ballZone: -0.95,
        ballY: 0.5,
        playerId: startingAwayIds[9],
        playerName: awayPlayers.find((p) => p.id === startingAwayIds[9])?.name ?? 'Away FW',
        keeperId: subGkCandidate.id,
        keeperName: 'Tommaso Gallo',
        isPenalty: true,
        text: 'Penalti gol 1-1',
        homeScore: 1,
        awayScore: 1,
      },
      {
        minute: 84,
        kind: 'goal',
        team: 'home',
        ballZone: 0.94,
        ballY: 0.5,
        playerId: startingHomeIds[10],
        playerName: patchedHomePlayers.find((p) => p.id === startingHomeIds[10])?.name ?? 'Extremo',
        assistPlayerId: startingHomeIds[8],
        text: 'Gol 2-1',
        homeScore: 2,
        awayScore: 1,
      },
      { minute: 94, kind: 'fulltime', team: 'neutral', ballZone: 0, ballY: 0.5, text: 'Final', homeScore: 2, awayScore: 1 },
    ],
  };

  // Verify getActivePlayersAtMinute before & after 62'
  const activeBefore62 = getActivePlayersAtMinute(
    syntheticSubMatch.timeline,
    homeClub,
    patchedHomePlayers,
    'home',
    61,
    startingHomeIds
  );
  assert.equal(activeBefore62.activeKeeper?.id, starterGk.id);
  assert.ok(activeBefore62.inactiveIds.has(sentOffOutfielder.id));

  const activeAt67 = getActivePlayersAtMinute(
    syntheticSubMatch.timeline,
    homeClub,
    patchedHomePlayers,
    'home',
    67,
    startingHomeIds
  );
  assert.equal(activeAt67.activeKeeper?.id, subGkCandidate.id, 'After 62\', Tommaso Gallo must be the active GK');
  assert.ok(activeAt67.inactiveIds.has(starterGk.id), 'Bruno César must be marked inactive after 62\'');
  assert.ok(!activeAt67.activePlayers.some((p) => p.id === starterGk.id));

  // Verify across 20 seeds that NO visual event after minute 62 mentions Bruno César or sent-off player
  let sawSubGkSave = false;
  for (let s = 0; s < 20; s++) {
    const variantMatch = { ...syntheticSubMatch, id: `m_sub_gk_62_${s}` };
    const enriched = buildEnrichedVisualTimeline(
      variantMatch,
      variantMatch.timeline,
      homeClub,
      awayClub,
      patchedHomePlayers,
      awayPlayers
    );
    for (const ev of enriched) {
      if (ev.minute > 62) {
        assert.notEqual(ev.keeperId, starterGk.id, `Seed ${s}: subbed GK must NEVER be credited after 62'`);
        assert.notEqual(ev.playerId, starterGk.id, `Seed ${s}: subbed GK must NEVER act after 62'`);
        assert.ok(
          !ev.text.includes('Bruno César'),
          `Seed ${s}: event at ${ev.minute}' still mentions Bruno César: ${ev.text}`
        );
        if (ev.visualKind === 'chance_saved' && ev.team === 'away') {
          assert.equal(ev.keeperId, subGkCandidate.id);
          assert.ok(ev.text.includes('Tommaso Gallo'));
          sawSubGkSave = true;
        }
      }
      if (ev.minute > 55 && ev.isVisualDerived) {
        assert.notEqual(ev.playerId, sentOffOutfielder.id, 'Sent-off player must never act after 55\'');
      }
    }
  }
  assert.equal(sawSubGkSave, true, 'Saves after GK substitution must credit Tommaso Gallo');

  // ---------------------------------------------------------------------------
  // 3 & 4. Full frame-by-frame 2.5D Physics: 2nd-half side flip, GK swap on pitch,
  //        realistic shot zones (<= 28 u, 0% own half), 0 ball teleports & coherent set-piece buildup
  // ---------------------------------------------------------------------------
  const enrichedSub = buildEnrichedVisualTimeline(
    syntheticSubMatch,
    syntheticSubMatch.timeline,
    homeClub,
    awayClub,
    patchedHomePlayers,
    awayPlayers
  );

  const sim = createInitialMatchSimState({
    matchKey: 'test_25d_full_invariants',
    homeClub,
    awayClub,
    homePlayers: patchedHomePlayers,
    awayPlayers,
    homeLineupIds: startingHomeIds,
    awayLineupIds: startingAwayIds,
    timeline: enrichedSub,
    isArcade: true,
    matchDurationSec: 120,
    initialMatchSec: 0,
  });

  // 1st half: Home defends left (x ~ 4.5), attacks right (+1)
  assert.equal(sim.isSecondHalf, false);
  assert.equal(getAttackDir(sim, 'home'), 1);
  assert.ok(sim.home[0].x < 20, '1st half Home GK must defend left goal');
  assert.ok(sim.away[0].x > 80, '1st half Away GK must defend right goal');
  assert.equal(sim.home[0].surname, 'CÉSAR');

  const dt = 1 / 60;
  let clockSec = 0;
  let verifiedSecondHalfFlip = false;
  let verifiedPitchGkSwap = false;
  let sawFulltime = false;

  for (let frame = 0; frame < 60 * 210; frame++) {
    const prevPhase = sim.phase;
    const prevBx = sim.ball.x;
    const prevBy = sim.ball.y;

    const out = stepMatchSimulation(sim, dt, {
      targetMatchSec: clockSec,
      isPaused: false,
    });
    if (!out.holdMatchClock) {
      clockSec = Math.min(120, clockSec + dt);
    }

    // Strict per-frame ball teleport check outside SET_PIECE_CUT
    if (prevPhase !== 'SET_PIECE_CUT' && sim.phase !== 'SET_PIECE_CUT') {
      const jump = Math.hypot(sim.ball.x - prevBx, sim.ball.y - prevBy);
      assert.ok(
        jump <= MAX_BALL_SPEED_U_PER_SEC * dt + 0.2,
        `Frame ${frame}: illegal ball teleport ${jump.toFixed(2)} u in phase ${sim.phase} (mode ${sim.ball.mode})`
      );
    }

    if (sim.isSecondHalf && sim.phase === 'LIVE_POSSESSION' && !verifiedSecondHalfFlip) {
      assert.equal(getAttackDir(sim, 'home'), -1, '2nd half Home must attack LEFT (-1)');
      assert.equal(getAttackDir(sim, 'away'), 1, '2nd half Away must attack RIGHT (+1)');
      assert.ok(sim.home[0].x > 80, `2nd half Home GK must defend right goal (got x=${sim.home[0].x.toFixed(1)})`);
      assert.ok(sim.away[0].x < 20, `2nd half Away GK must defend left goal (got x=${sim.away[0].x.toFixed(1)})`);
      verifiedSecondHalfFlip = true;
    }

    if (sim.home[0].playerId === subGkCandidate.id) {
      assert.equal(sim.home[0].surname, 'GALLO', 'Substituted GK must display GALLO surname on pitch');
      assert.equal(
        sim.home[0].appearanceKey,
        getPlayerAppearance(subGkCandidate.avatarSeed).appearanceKey,
        'Substituted GK must adopt Tommaso Gallo appearance 1:1'
      );
      verifiedPitchGkSwap = true;
    }

    if (out.goalOverlayEvent) {
      triggerPostOverlayKickoff(sim, out.goalOverlayEvent.team === 'home' ? 'away' : 'home');
    }
    if (out.halftimeOverlayEvent) {
      triggerPostOverlayKickoff(sim, 'away');
    }
    if (out.fulltimeReached) {
      sawFulltime = true;
      break;
    }
  }

  assert.equal(sawFulltime, true, 'Full simulation must reach FULLTIME');
  assert.equal(verifiedSecondHalfFlip, true, 'Must flip pitch sides cleanly after halftime');
  assert.equal(verifiedPitchGkSwap, true, 'Must swap GK entity on pitch at 62\' to Tommaso Gallo');
  assert.equal(sim.ballTeleportClamps, 0, 'Zero ball teleport clamps should be needed in live play');
  assert.ok(sim.recordedShots.length >= 4, `Expected >= 4 recorded shots, got ${sim.recordedShots.length}`);
  for (const shot of sim.recordedShots) {
    assert.equal(shot.fromOwnHalf, false, `Shot (${shot.category} ${shot.minute}') fired from own half!`);
    assert.ok(
      shot.distToGoal <= 28.0,
      `Shot (${shot.category} ${shot.minute}') fired from unrealistic distance ${shot.distToGoal.toFixed(1)} u (> 28 u)`
    );
  }
  assert.ok(sim.recordedSetPieceCuts.length >= 1, 'Expected at least 1 set-piece cut (penalty/corner/FK)');
  for (const cut of sim.recordedSetPieceCuts) {
    assert.equal(
      cut.hadPreBuildupInOppHalf,
      true,
      `Set-piece ${cut.kind} (${cut.minute}') jumped without buildup in opponent half!`
    );
    assert.ok(
      cut.ballDistToOppGoalBeforeCut <= 36,
      `Set-piece ${cut.kind} cut occurred too far from rival goal (${cut.ballDistToOppGoalBeforeCut.toFixed(1)} u)`
    );
  }

  // Mid-game Classic sync join in 2nd half (minute ~65' -> 260s of 360s): starts already flipped + GK already Gallo!
  const midSecondHalf = createInitialMatchSimState({
    matchKey: 'test_mid_2nd_half',
    homeClub,
    awayClub,
    homePlayers: patchedHomePlayers,
    awayPlayers,
    homeLineupIds: startingHomeIds,
    awayLineupIds: startingAwayIds,
    timeline: enrichedSub,
    isArcade: false,
    matchDurationSec: 360,
    initialMatchSec: 260,
  });
  assert.equal(midSecondHalf.isSecondHalf, true, 'Mid-game join after 45\' must start in 2nd-half orientation');
  assert.ok(midSecondHalf.home[0].x > 80, 'Mid-game 2nd-half Home GK must immediately defend right goal');
  assert.equal(midSecondHalf.home[0].playerId, subGkCandidate.id, 'Mid-game join at 65\' must already have sub GK in goal');

  // ---------------------------------------------------------------------------
  // 5 & 6. Scorer distribution (Strikers/Wingers > Central Mids) + Set-Piece Goals (~15-22%)
  // ---------------------------------------------------------------------------
  let totalMatches = 0;
  let totalGoals = 0;
  let forwardGoals = 0; // DC, EI, ED
  let centralMidGoals = 0; // MC, MCD
  let nonPenaltyGoals = 0;
  let cornerGoals = 0;
  let freeKickGoals = 0;

  const allPlayerById = new Map(lg.players.map((p) => [p.id, p]));
  for (let i = 0; i < 80; i++) {
    const cH = lg.clubs[i % lg.clubs.length];
    const cA = lg.clubs[(i + 3 + Math.floor(i / lg.clubs.length)) % lg.clubs.length];
    if (cH.id === cA.id) continue;
    const pH = lg.players.filter((p) => p.ownerClubId === cH.id);
    const pA = lg.players.filter((p) => p.ownerClubId === cA.id);
    const baseMatch: MatchRecord = {
      id: `m_dist_${i}`,
      season: 1,
      round: (i % 18) + 1,
      homeClubId: cH.id,
      awayClubId: cA.id,
      scheduledAt: Date.now(),
      status: 'scheduled',
      homeScore: 0,
      awayScore: 0,
      timeline: [],
    };
    const simulated = simulateDeterministicMatch(baseMatch, cH, cA, pH, pA, 18);
    totalMatches++;
    totalGoals += simulated.homeScore + simulated.awayScore;

    const enriched = buildEnrichedVisualTimeline(simulated, simulated.timeline, cH, cA, pH, pA);
    for (const ev of enriched) {
      if (ev.kind === 'goal' || ev.kind === 'penalty_goal') {
        const scorer = ev.playerId ? allPlayerById.get(ev.playerId) : undefined;
        if (scorer) {
          if (scorer.position === 'DC' || scorer.position === 'EI' || scorer.position === 'ED') {
            forwardGoals++;
          } else if (scorer.position === 'MC' || scorer.position === 'MCD') {
            centralMidGoals++;
          }
        }
        if (ev.kind === 'goal' && !ev.isPenalty) {
          nonPenaltyGoals++;
          if (ev.setPieceGoalKind === 'corner_goal') cornerGoals++;
          if (ev.setPieceGoalKind === 'free_kick_goal') freeKickGoals++;
        }
      }
    }
  }

  const avgGoalsPerMatch = totalGoals / Math.max(1, totalMatches);
  assert.ok(
    avgGoalsPerMatch >= 1.6 && avgGoalsPerMatch <= 3.6,
    `Average goals/match (${avgGoalsPerMatch.toFixed(2)}) drifted outside balanced range [1.6..3.6]`
  );
  assert.ok(
    forwardGoals > centralMidGoals * 2.2,
    `Forwards/Wingers (${forwardGoals}) must clearly outscore MC/MCD (${centralMidGoals})`
  );
  assert.ok(
    forwardGoals / Math.max(1, totalGoals) >= 0.48,
    `Forwards/Wingers should account for ~50%+ of goals (got ${((forwardGoals / Math.max(1, totalGoals)) * 100).toFixed(1)}%)`
  );

  const setPieceGoalRate = (cornerGoals + freeKickGoals) / Math.max(1, nonPenaltyGoals);
  assert.ok(cornerGoals >= 1, `Expected corner_goal events in sample (got ${cornerGoals})`);
  assert.ok(freeKickGoals >= 1, `Expected free_kick_goal events in sample (got ${freeKickGoals})`);
  assert.ok(
    setPieceGoalRate >= 0.1 && setPieceGoalRate <= 0.3,
    `Set-piece goal rate ${(setPieceGoalRate * 100).toFixed(1)}% outside expected [10%..30%] band`
  );
});

test('2.5D Match Director 30-match stress test: zero deadlocks, strict phase watchdogs, zero lost events & guaranteed 90+4\' fulltime', () => {
  const lg = createDemoLeagueState('u_stress_30', 'Rubén', 'stress_30_matches_seed');
  const formations = ['4-4-2', '3-5-2', '4-3-3', '4-2-3-1', '5-3-2'] as const;

  let verifiedMatches = 0;
  let verifiedLateGoalMatches = 0;

  for (let m = 0; m < 30; m++) {
    const rawHome = lg.clubs[m % lg.clubs.length];
    const rawAway = lg.clubs[(m + 1 + Math.floor(m / lg.clubs.length)) % lg.clubs.length];
    // Mix formations including the exact 4-4-2 vs 3-5-2 pair from the reported deadlock
    const homeFormation = m % 3 === 0 ? '4-4-2' : formations[m % formations.length];
    const awayFormation = m % 3 === 0 ? '3-5-2' : formations[(m + 2) % formations.length];
    const homeClub = { ...rawHome, tactics: { ...rawHome.tactics, formation: homeFormation } };
    const awayClub = { ...rawAway, tactics: { ...rawAway.tactics, formation: awayFormation } };
    const homePlayers = lg.players.filter((p) => p.ownerClubId === homeClub.id);
    const awayPlayers = lg.players.filter((p) => p.ownerClubId === awayClub.id);

    const isArcade = m % 2 === 0;
    const isReplay = m % 3 === 0;
    const matchDurationSec = isArcade ? ARCADE_25D_MATCH_DURATION_SEC : CLASSIC_MATCH_DURATION_SEC;
    const dt = m < 6 ? 1 / 60 : 1 / 30;

    const baseMatch: MatchRecord = {
      id: `m_stress_${m}`,
      season: 1,
      round: (m % 18) + 1,
      homeClubId: homeClub.id,
      awayClubId: awayClub.id,
      scheduledAt: Date.now(),
      status: 'scheduled',
      homeScore: 0,
      awayScore: 0,
      timeline: [],
    };
    const simulated = simulateDeterministicMatch(baseMatch, homeClub, awayClub, homePlayers, awayPlayers, 18);

    // Inject stress edge cases on a few matches: 63' goal + 93' injury-time goal + 78' red card + 62' sub
    if (m % 6 === 0) {
      const homeStarterIds = homeClub.tactics.starterIds.filter(Boolean) as string[];
      const awayStarterIds = awayClub.tactics.starterIds.filter(Boolean) as string[];
      const homeFwd = homePlayers.find((p) => homeStarterIds.includes(p.id) && p.position !== 'POR') ?? homePlayers[1];
      const awayFwd = awayPlayers.find((p) => awayStarterIds.includes(p.id) && p.position !== 'POR') ?? awayPlayers[1];
      const hScore = simulated.homeScore;
      const aScore = simulated.awayScore;
      const withoutFt = simulated.timeline.filter((e) => e.kind !== 'fulltime');
      withoutFt.push(
        {
          minute: 63,
          kind: 'goal',
          team: 'home',
          playerId: homeFwd.id,
          ballZone: 0.9,
          ballY: 0.48,
          homeScore: hScore + 1,
          awayScore: aScore,
          text: `¡GOL de ${homeClub.clubName}! ${homeFwd.name} marca en el 63'.`,
        },
        {
          minute: 78,
          kind: 'yellow_card',
          team: 'away',
          playerId: awayFwd.id,
          ballZone: 0.5,
          ballY: 0.52,
          homeScore: hScore + 1,
          awayScore: aScore,
          text: `Amarilla para ${awayFwd.name}.`,
        },
        {
          minute: 93,
          kind: 'goal',
          team: 'away',
          playerId: awayFwd.id,
          ballZone: 0.1,
          ballY: 0.54,
          homeScore: hScore + 1,
          awayScore: aScore + 1,
          text: `¡GOL en el 93' de ${awayFwd.name}!`,
        },
        {
          minute: TOTAL_MATCH_MINUTES,
          kind: 'fulltime',
          team: 'neutral',
          ballZone: 0.5,
          ballY: 0.5,
          homeScore: hScore + 1,
          awayScore: aScore + 1,
          text: 'Final del partido.',
        }
      );
      withoutFt.sort((a, b) => a.minute - b.minute);
      simulated.timeline = withoutFt;
      simulated.homeScore = hScore + 1;
      simulated.awayScore = aScore + 1;
      verifiedLateGoalMatches++;
    }

    const baseTimeline = isReplay
      ? buildReplayTimelineForMatch(simulated, homeClub, awayClub)
      : simulated.timeline;

    const enriched = buildEnrichedVisualTimeline(
      simulated,
      baseTimeline,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers
    );

    const sim = createInitialMatchSimState({
      matchKey: `stress_match_${m}`,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      timeline: enriched,
      isArcade,
      matchDurationSec,
      initialMatchSec: 0,
    });

    let clockSec = 0;
    let wallAfterFullSec = 0;
    let sawFulltime = false;
    let trapAnchorX = sim.ball.x;
    let trapAnchorY = sim.ball.y;
    let ballTrapSec = 0;
    let maxBallTrapSec = 0;
    let scrumSec = 0;
    let maxScrumSec = 0;

    // Max frames = enough for full match + pauses + goal holds (never infinite)
    const maxFrames = Math.ceil((matchDurationSec + 80) / dt);
    for (let f = 0; f < maxFrames; f++) {
      const out = stepMatchSimulation(sim, dt, {
        targetMatchSec: clockSec,
        isPaused: false,
      });

      if (!out.holdMatchClock) {
        clockSec = Math.min(matchDurationSec, clockSec + dt);
      }
      if (clockSec >= matchDurationSec) {
        wallAfterFullSec += dt;
      }

      if (out.goalOverlayEvent) {
        triggerPostOverlayKickoff(sim, out.goalOverlayEvent.team === 'home' ? 'away' : 'home');
      }
      if (out.halftimeOverlayEvent) {
        triggerPostOverlayKickoff(sim, 'away');
      }
      if (out.fulltimeReached) {
        sawFulltime = true;
        break;
      }

      // Active play anti-scrum / trapped-ball telemetry (outside goal/halftime pauses & cuts)
      const isActivePlay =
        sim.phase === 'LIVE_POSSESSION' ||
        sim.phase === 'EVENT_BUILDUP' ||
        sim.phase === 'EVENT_CLIMAX';
      if (isActivePlay) {
        if (Math.hypot(sim.ball.x - trapAnchorX, sim.ball.y - trapAnchorY) >= 3.0) {
          trapAnchorX = sim.ball.x;
          trapAnchorY = sim.ball.y;
          ballTrapSec = 0;
        } else {
          ballTrapSec += dt;
          if (ballTrapSec > maxBallTrapSec) maxBallTrapSec = ballTrapSec;
        }

        let playersNearBall = 0;
        for (const ent of sim.home) {
          if (ent.active && Math.hypot(ent.x - sim.ball.x, ent.y - sim.ball.y) < 4.5) {
            playersNearBall++;
          }
        }
        for (const ent of sim.away) {
          if (ent.active && Math.hypot(ent.x - sim.ball.x, ent.y - sim.ball.y) < 4.5) {
            playersNearBall++;
          }
        }
        if (playersNearBall >= 4) {
          scrumSec += dt;
          if (scrumSec > maxScrumSec) maxScrumSec = scrumSec;
        } else {
          scrumSec = 0;
        }
      } else {
        trapAnchorX = sim.ball.x;
        trapAnchorY = sim.ball.y;
        ballTrapSec = 0;
        scrumSec = 0;
      }
    }

    // 1. Guaranteed fulltime within durationSec + 4s
    assert.equal(
      sawFulltime,
      true,
      `Match ${m} (${homeFormation} vs ${awayFormation}, ${isArcade ? 'Arcade' : 'Classic'}): hung without reaching FULLTIME!`
    );
    assert.ok(
      wallAfterFullSec <= WATCHDOG_OVERTIME_GOAL_GRACE_SEC + 0.35,
      `Match ${m}: fulltime took ${wallAfterFullSec.toFixed(2)}s past durationSec (limit <= 4.0s)`
    );

    // 2. All official goals, penalties & cards emitted before fulltime (zero lost events)
    enriched.forEach((ev, idx) => {
      if (
        !ev.isVisualDerived &&
        (ev.kind === 'goal' ||
          ev.kind === 'penalty_goal' ||
          ev.kind === 'penalty_missed' ||
          ev.kind === 'yellow_card' ||
          ev.kind === 'red_card')
      ) {
        const id = getVisualEventId(ev, idx);
        assert.ok(
          sim.revealedIds.has(id),
          `Match ${m}: official ${ev.kind} at ${ev.minute}' was NEVER revealed before fulltime!`
        );
      }
    });

    // 3. Strict phase watchdog limits never exceeded
    const buildupCeiling = (isArcade ? WATCHDOG_BUILDUP_ARCADE_SEC : WATCHDOG_BUILDUP_CLASSIC_SEC) + 0.1;
    assert.ok(
      sim.maxPhaseDurations.SET_PIECE_CUT <= WATCHDOG_SET_PIECE_CUT_SEC + 0.1,
      `Match ${m}: SET_PIECE_CUT exceeded watchdog (${sim.maxPhaseDurations.SET_PIECE_CUT.toFixed(2)}s)`
    );
    assert.ok(
      sim.maxPhaseDurations.SET_PIECE_EXECUTE <= WATCHDOG_SET_PIECE_EXECUTE_SEC + 0.1,
      `Match ${m}: SET_PIECE_EXECUTE exceeded watchdog (${sim.maxPhaseDurations.SET_PIECE_EXECUTE.toFixed(2)}s)`
    );
    assert.ok(
      sim.maxPhaseDurations.EVENT_BUILDUP <= buildupCeiling,
      `Match ${m}: EVENT_BUILDUP exceeded watchdog (${sim.maxPhaseDurations.EVENT_BUILDUP.toFixed(2)}s > ${buildupCeiling.toFixed(2)}s)`
    );
    assert.ok(
      sim.maxPhaseDurations.EVENT_CLIMAX <= WATCHDOG_CLIMAX_SEC + 0.1,
      `Match ${m}: EVENT_CLIMAX exceeded watchdog (${sim.maxPhaseDurations.EVENT_CLIMAX.toFixed(2)}s)`
    );
    assert.ok(
      sim.maxPhaseDurations.EVENT_RESOLUTION <= WATCHDOG_RESOLUTION_SEC + 0.1,
      `Match ${m}: EVENT_RESOLUTION exceeded watchdog (${sim.maxPhaseDurations.EVENT_RESOLUTION.toFixed(2)}s)`
    );

    // 4. Anti-scrum & trapped ball invariant: never stuck >= 8s in < 3 u radius or >= 4 players piled up
    assert.ok(
      maxBallTrapSec < 8.0,
      `Match ${m}: ball stayed trapped within < 3 u for ${maxBallTrapSec.toFixed(2)}s (>= 8s)!`
    );
    assert.ok(
      maxScrumSec < 8.0,
      `Match ${m}: >= 4 players stayed piled on the ball for ${maxScrumSec.toFixed(2)}s (>= 8s)!`
    );

    // 5. Preserve 0-teleport ball invariant across all 30 matches
    assert.equal(
      sim.ballTeleportClamps,
      0,
      `Match ${m}: ${sim.ballTeleportClamps} illegal ball teleport clamp(s) occurred!`
    );

    verifiedMatches++;
  }

  assert.equal(verifiedMatches, 30, 'All 30/30 stress matches must complete cleanly');
  assert.ok(verifiedLateGoalMatches >= 5, 'Must include late 93\' injury-time goal stress matches');
});

test('Arcade Mode 1-Ready-Check settles round, rotates market exactly once (deterministic across retries), and performs 0 rotations on season close', () => {
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Single Rotation',
    gameMode: 'arcade',
    draftEnabled: false,
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_rot_1',
    managerName: 'Admin',
    clubName: 'Rotación FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  lg = requestJoinLeague(lg, 'u_rot_2', 'Amigo', 'Espejo CF', '#1D4ED8', '#FDE047');
  const pending = lg.clubs.find((c) => c.userId === 'u_rot_2')!;
  lg = approvePendingMember(lg, pending.id);
  lg = startLeagueSeason(lg);

  const c1 = lg.clubs.find((c) => c.userId === 'u_rot_1')!;
  const c2 = lg.clubs.find((c) => c.userId === 'u_rot_2')!;

  const marketBeforePrep = lg.players
    .filter((p) => p.ownerClubId === null)
    .map((p) => p.id)
    .sort();

  // First manager readies up -> market must NOT rotate yet
  lg = toggleArcadeReady(lg, c1.id, 'prep', 1, 10_000);
  assert.deepEqual(
    lg.players.filter((p) => p.ownerClubId === null).map((p) => p.id).sort(),
    marketBeforePrep,
    'Market must not rotate before all managers confirm Ready'
  );

  // Determinism across repeated evaluation / Firestore transaction retries on identical state
  const evalA = toggleArcadeReady(lg, c2.id, 'prep', 1, 10_500);
  const evalB = toggleArcadeReady(lg, c2.id, 'prep', 1, 12_900);
  const freeA = evalA.players
    .filter((p) => p.ownerClubId === null)
    .map((p) => `${p.id}:${p.name}:${p.ovr}`)
    .sort();
  const freeB = evalB.players
    .filter((p) => p.ownerClubId === null)
    .map((p) => `${p.id}:${p.name}:${p.ovr}`)
    .sort();
  assert.deepEqual(
    freeA,
    freeB,
    'Market rotation on the same state must be deterministic (no preview vs server-commit mismatch)'
  );

  // Single Ready-Check settles Round 1, rotates market once, clears Ready list, and advances directly to Round 2
  lg = evalA;
  assert.equal(lg.currentRound, 2);
  assert.equal(getArcadeRoundPhase(lg), 'prep');
  assert.deepEqual(lg.arcadeReadyClubIds, []);
  assert.ok(
    lg.matches.filter((m) => m.season === 1 && m.round === 1).every((m) => m.status === 'finished'),
    'All Round 1 matches must be finished after single Ready-Check'
  );
  const marketAfterRound1 = lg.players
    .filter((p) => p.ownerClubId === null)
    .map((p) => `${p.id}:${p.name}:${p.ovr}`)
    .sort();
  assert.notDeepEqual(
    lg.players.filter((p) => p.ownerClubId === null).map((p) => p.id).sort(),
    marketBeforePrep,
    'Market must rotate once when all managers confirm Ready'
  );

  // Stale legacy 'live' or Round 1 calls are strict no-ops (zero second rotation)
  const staleCall = toggleArcadeReady(lg, c1.id, 'live', 1, 70_000);
  assert.deepEqual(
    staleCall.players.filter((p) => p.ownerClubId === null).map((p) => `${p.id}:${p.name}:${p.ovr}`).sort(),
    marketAfterRound1,
    'Stale legacy live Ready-Check must not rotate the market a second time'
  );

  // Next round Ready-Check produces a fresh distinct market rotation and advances to Round 3
  lg = toggleArcadeReady(lg, c1.id, 'prep', 2, 80_000);
  lg = toggleArcadeReady(lg, c2.id, 'prep', 2, 81_000);
  assert.equal(lg.currentRound, 3);
  assert.equal(getArcadeRoundPhase(lg), 'prep');
  const marketAfterRound2 = lg.players
    .filter((p) => p.ownerClubId === null)
    .map((p) => p.id)
    .sort();
  assert.notDeepEqual(
    marketAfterRound2,
    evalA.players.filter((p) => p.ownerClubId === null).map((p) => p.id).sort(),
    'Round 2 Ready-Check must produce a fresh distinct market rotation'
  );

  // Play to final round -> season close in Arcade Mode performs 0 market rotations
  while (lg.currentRound < lg.totalRounds) {
    lg = advanceArcadePhase(lg, 'prep', lg.currentRound, 200_000 + lg.currentRound * 1000, true);
  }
  const marketBeforeFinalClose = lg.players
    .filter((p) => p.ownerClubId === null)
    .map((p) => p.id)
    .sort();
  lg = advanceArcadePhase(lg, 'prep', lg.totalRounds, 560_000, true);
  assert.equal(lg.status, 'offseason');
  assert.deepEqual(
    lg.players.filter((p) => p.ownerClubId === null).map((p) => p.id).sort(),
    marketBeforeFinalClose,
    'Final round season close in Arcade Mode must perform 0 market rotations'
  );

  // Consecutive manual rotations in offseason still produce fresh distinct players each time
  const manual1 = resolveManualMarketAndRotate(lg);
  const manual2 = resolveManualMarketAndRotate(manual1);
  assert.notDeepEqual(
    manual1.players.filter((p) => p.ownerClubId === null).map((p) => p.id).sort(),
    marketBeforeFinalClose,
    'Manual offseason rotation #1 must generate fresh players'
  );
  assert.notDeepEqual(
    manual2.players.filter((p) => p.ownerClubId === null).map((p) => p.id).sort(),
    manual1.players.filter((p) => p.ownerClubId === null).map((p) => p.id).sort(),
    'Manual offseason rotation #2 must generate fresh players even at the same timestamp'
  );
});

test('filterMarketPlayers filters accurately by minAge, maxAge, combined age range, and (age ?? 24) fallback', () => {
  const baseMarket = generateDailyMarketPlayers(24, 'age_filter_seed');
  // Assign known ages spanning prospects, prime, and veterans
  const sampleAges = [18, 20, 22, 24, 27, 30, 33, 36];
  const players = baseMarket.map((p, idx) => ({
    ...p,
    age: sampleAges[idx % sampleAges.length],
  }));

  const youngOnly = filterMarketPlayers(players, {
    line: 'ALL',
    position: 'ALL',
    tier: 'ALL',
    withinBudgetOnly: false,
    availableBudget: 99_000_000,
    maxPrice: null,
    minAge: null,
    maxAge: 22,
  });
  assert.equal(youngOnly.length, 9);
  assert.ok(youngOnly.every((p) => p.age <= 22));

  const primeOnly = filterMarketPlayers(players, {
    line: 'ALL',
    position: 'ALL',
    tier: 'ALL',
    withinBudgetOnly: false,
    availableBudget: 99_000_000,
    maxPrice: null,
    minAge: 24,
    maxAge: 30,
  });
  assert.equal(primeOnly.length, 9);
  assert.ok(primeOnly.every((p) => p.age >= 24 && p.age <= 30));

  const veteransOnly = filterMarketPlayers(players, {
    line: 'ALL',
    position: 'ALL',
    tier: 'ALL',
    withinBudgetOnly: false,
    availableBudget: 99_000_000,
    maxPrice: null,
    minAge: 33,
    maxAge: null,
  });
  assert.equal(veteransOnly.length, 6);
  assert.ok(veteransOnly.every((p) => p.age >= 33));

  // Defensive guard: partial payload with missing age defaults safely to 24
  const missingAgePlayer = { ...players[0], id: 'p_missing_age', age: undefined as unknown as number };
  const includesFallback = filterMarketPlayers([missingAgePlayer], {
    line: 'ALL',
    position: 'ALL',
    tier: 'ALL',
    withinBudgetOnly: false,
    availableBudget: 99_000_000,
    maxPrice: null,
    minAge: 20,
    maxAge: 28,
  });
  assert.equal(includesFallback.length, 1, 'Player without age must default to 24 and match 20-28 filter');

  const excludesFallback = filterMarketPlayers([missingAgePlayer], {
    line: 'ALL',
    position: 'ALL',
    tier: 'ALL',
    withinBudgetOnly: false,
    availableBudget: 99_000_000,
    maxPrice: null,
    minAge: 30,
    maxAge: null,
  });
  assert.equal(excludesFallback.length, 0, 'Player without age (fallback 24) must not match minAge 30');
});

test('Same-round market signings NEVER play in Round N (Arcade & Classic) and resolveMatchParticipantsForClub preserves sold players & excludes new signings', () => {
  // 1. Arcade Mode: winning bid placed before Round 1 Ready-Check
  let arc = createNewLeagueLobby({
    leagueName: 'Liga No Eligible Same Round',
    gameMode: 'arcade',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_noel',
    managerName: 'Rubén',
    clubName: 'Invariante FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  arc = startLeagueSeason(arc);
  const myClub = arc.clubs.find((c) => c.userId === 'u_noel')!;
  const targetSigning = arc.players
    .filter((p) => p.ownerClubId === null)
    .sort((a, b) => b.ovr - a.ovr)[0];
  assert.ok(targetSigning, 'Market must have at least one free agent');

  // Ensure human club has enough budget and wins the blind auction unambiguously
  arc = {
    ...arc,
    clubs: arc.clubs.map((c) => (c.id === myClub.id ? { ...c, budget: 50_000_000 } : c)),
  };
  arc = placeBlindMarketBid(arc, myClub.id, targetSigning.id, Math.max(targetSigning.marketValue * 2, 10_000_000));

  // Single Ready-Check settles Round 1 FIRST, then resolves market & awards targetSigning for Round 2
  arc = toggleArcadeReady(arc, myClub.id, 'prep', 1, 50_000);
  assert.equal(arc.currentRound, 2);

  const signedPlayer = arc.players.find((p) => p.id === targetSigning.id)!;
  assert.equal(signedPlayer.ownerClubId, myClub.id, 'Winning bid must award player to club for Round N+1');

  const r1Match = arc.matches.find(
    (m) => m.season === 1 && m.round === 1 && (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
  )!;
  assert.equal(r1Match.status, 'finished');
  const mySide: 'home' | 'away' = r1Match.homeClubId === myClub.id ? 'home' : 'away';
  const sideLineup = mySide === 'home' ? r1Match.lineups?.home ?? [] : r1Match.lineups?.away ?? [];
  assert.ok(!sideLineup.includes(targetSigning.id), 'New signing must NOT appear in Round N lineup');
  assert.ok(
    !(r1Match.analytics?.playerRatings ?? []).some((r) => r.playerId === targetSigning.id),
    'New signing must NOT appear in Round N playerRatings (not even as an injury sub)'
  );
  assert.ok(
    !(r1Match.timeline ?? []).some(
      (ev) =>
        ev.playerId === targetSigning.id ||
        ev.assistPlayerId === targetSigning.id ||
        ev.subInPlayerId === targetSigning.id
    ),
    'New signing must NOT appear anywhere in Round N match timeline'
  );

  // Visual integrity: resolveMatchParticipantsForClub excludes the new Round N+1 signing
  // AND preserves a Round N starter even if sold to another club or purged from league.players
  const myClubAfter = arc.clubs.find((c) => c.id === myClub.id)!;
  const participantsAfterMarket = resolveMatchParticipantsForClub(r1Match, mySide, myClubAfter, arc.players);
  assert.ok(
    !participantsAfterMarket.some((p) => p.id === targetSigning.id),
    'MatchSimulatorModal participants must never leak a Round N+1 signing into Round N playback'
  );

  const soldStarterId = sideLineup[0];
  assert.ok(soldStarterId, 'Round 1 lineup must contain a starter');
  const purgedLeaguePlayers = arc.players.filter((p) => p.id !== soldStarterId);
  const participantsWithPurgedStarter = resolveMatchParticipantsForClub(
    r1Match,
    mySide,
    myClubAfter,
    purgedLeaguePlayers
  );
  assert.ok(
    participantsWithPurgedStarter.some((p) => p.id === soldStarterId),
    'MatchSimulatorModal participants must synthesize fallback player from match report if a Round N starter was sold/purged'
  );

  // 2. Classic Mode: winning bid placed before completeCurrentRound also NEVER plays in Round 1
  let cls = createNewLeagueLobby({
    leagueName: 'Liga Clásica No Eligible',
    gameMode: 'classic',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_cls_noel',
    managerName: 'Rubén',
    clubName: 'Clásico FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  cls = startLeagueSeason(cls);
  const clsClub = cls.clubs.find((c) => c.userId === 'u_cls_noel')!;
  const clsTarget = cls.players.filter((p) => p.ownerClubId === null).sort((a, b) => b.ovr - a.ovr)[0];
  cls = {
    ...cls,
    clubs: cls.clubs.map((c) => (c.id === clsClub.id ? { ...c, budget: 50_000_000 } : c)),
  };
  cls = placeBlindMarketBid(cls, clsClub.id, clsTarget.id, Math.max(clsTarget.marketValue * 2, 10_000_000));
  cls = completeCurrentRound(cls);

  const clsSigned = cls.players.find((p) => p.id === clsTarget.id)!;
  assert.equal(clsSigned.ownerClubId, clsClub.id);
  const clsR1 = cls.matches.find(
    (m) => m.season === 1 && m.round === 1 && (m.homeClubId === clsClub.id || m.awayClubId === clsClub.id)
  )!;
  const clsLineup = clsR1.homeClubId === clsClub.id ? clsR1.lineups?.home ?? [] : clsR1.lineups?.away ?? [];
  assert.ok(!clsLineup.includes(clsTarget.id), 'Classic Mode new signing must NOT appear in Round N lineup');
  assert.ok(
    !(clsR1.analytics?.playerRatings ?? []).some((r) => r.playerId === clsTarget.id),
    'Classic Mode new signing must NOT appear in Round N playerRatings'
  );
});

test('1-human Arcade league settles normal rounds and final round in 1 single Ready click without deadlock', () => {
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Demo Solo',
    gameMode: 'arcade',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_solo',
    managerName: 'Solo',
    clubName: 'Solo CF',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  lg = startLeagueSeason(lg);
  const soloClub = lg.clubs.find((c) => c.userId === 'u_solo')!;

  // Step through entire season with 1 click per round
  const totalRounds = lg.totalRounds;
  for (let r = 1; r <= totalRounds; r++) {
    assert.equal(lg.currentRound, r);
    assert.equal(lg.status, 'active');
    lg = toggleArcadeReady(lg, soloClub.id, 'prep', r, 10_000 + r * 1000);
  }
  assert.equal(lg.status, 'offseason', '1-human Arcade final round must close directly to offseason in 1 click');
  assert.equal(lg.currentSeason, 2);
  assert.deepEqual(lg.arcadeReadyClubIds, []);
});

test('migrateLeagueState recovers legacy Arcade leagues saved mid-old-live phase back to prep cleanly', () => {
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Legacy Live Arcade',
    gameMode: 'arcade',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_leg_live',
    managerName: 'Rubén',
    clubName: 'Legacy FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  lg = startLeagueSeason(lg);
  const myClub = lg.clubs.find((c) => c.userId === 'u_leg_live')!;

  // Simulate a legacy Arcade league saved mid-old-'live' phase with partial ready list
  const stuckLiveState: LeagueState = {
    ...lg,
    arcadeReadyClubIds: [myClub.id],
    matches: lg.matches.map((m) =>
      m.season === 1 && m.round === 1 ? { ...m, status: 'live' as const } : m
    ),
  };

  const recovered = migrateLeagueState(stuckLiveState);
  assert.equal(recovered.currentRound, 1, 'Current round must be preserved');
  assert.equal(getArcadeRoundPhase(recovered), 'prep', 'Legacy Arcade live phase must migrate back to prep');
  assert.deepEqual(recovered.arcadeReadyClubIds, [], 'Legacy ready list must be cleared on migration');
  assert.ok(
    recovered.matches.filter((m) => m.season === 1 && m.round === 1).every((m) => m.status === 'scheduled'),
    'Legacy unsettled live matches in Arcade must reset cleanly to scheduled'
  );
});

test('Draft edge-case 1: market pauses during active Draft (0 free agents, bids & manual rotation blocked, finalizeDraft clears marketBids & < 90 KiB)', () => {
  let lg = createDemoLeagueState('u_draft_mkt', 'Rubén', 'draft_mkt_lock_seed');
  for (let r = 1; r <= 18; r++) {
    lg = startCurrentRoundMatches(lg);
    lg = completeCurrentRound(lg);
  }
  assert.equal(lg.status, 'offseason');
  assert.equal(lg.draftState?.status, 'active');

  // 1) completeCurrentRound with draftEnabled=true must NOT spawn useless free agents during Draft
  const freeDuringDraft = lg.players.filter((p) => p.ownerClubId === null);
  assert.equal(freeDuringDraft.length, 0, 'Zero free agents should exist while Draft Room is open');

  // Snapshot stays well under 90 KiB
  const packed = packStateSnapshot(lg);
  assert.ok(
    Buffer.byteLength(packed.json, 'utf8') < 92_160,
    `Draft-open 18-round snapshot must remain under 90 KiB, got ${Buffer.byteLength(packed.json, 'utf8')}`
  );

  // 2) Even if a stray free agent existed, placeBlindMarketBid & resolveManualMarketAndRotate are blocked during Draft
  const myClub = lg.clubs.find((c) => !c.isBot)!;
  const strayFree = generateDailyMarketPlayers(10, 'stray_seed')[0];
  const withStray: LeagueState = {
    ...lg,
    players: [...lg.players, strayFree],
    marketBids: [
      {
        id: 'orphan_bid_1',
        playerId: strayFree.id,
        clubId: myClub.id,
        amount: strayFree.marketValue,
        createdAt: 1000,
      },
    ],
  };
  const bidAttempt = placeBlindMarketBid(withStray, myClub.id, strayFree.id, strayFree.marketValue + 50_000);
  assert.equal(bidAttempt, withStray, 'placeBlindMarketBid must be a strict no-op while Draft is active');

  const manualRotAttempt = resolveManualMarketAndRotate(withStray);
  assert.equal(manualRotAttempt, withStray, 'resolveManualMarketAndRotate must be blocked while Draft is active');

  // 3) Finishing Draft clears marketBids defensively, spawns fresh Post-Draft market, and uses Footbito branding
  const affordable = withStray.draftState!.pool.find(
    (p) => !p.pickedByClubId && p.cost <= (withStray.draftState!.clubBudgets[myClub.id] ?? 0)
  )!;
  const afterDraft = submitDraftTurn(withStray, myClub.id, [affordable.id]);
  assert.equal(afterDraft.draftState, undefined);
  assert.deepEqual(afterDraft.marketBids, [], 'finalizeDraft must defensively clear any marketBids');
  assert.ok(afterDraft.preseasonMarketState, 'Post-Draft Market Window must open after Draft');
  assert.ok(
    afterDraft.players.filter((p) => p.ownerClubId === null).length >= 10,
    'Post-Draft Rotation 1 must spawn fresh free agents'
  );
  const myClubAfter = afterDraft.clubs.find((c) => c.id === myClub.id)!;
  const actaMail = (myClubAfter.mailbox ?? []).find((m) =>
    m.subject.startsWith(`Acta del Draft · Temporada T${afterDraft.currentSeason}`)
  )!;
  assert.ok(actaMail, 'Consolidated Draft Acta mail must exist');
  assert.ok(actaMail.body.includes('Footbito'), 'Draft Acta mail must use Footbito brand');
  assert.ok(!actaMail.body.includes('GolClub'), 'Draft Acta mail must not mention GolClub');
  assert.ok(actaMail.senderRole.includes('Footbito'), 'Draft Acta senderRole must use Footbito brand');
});

test('Draft edge-case 2: leaveLeague during active Draft resolves leaving club turn immediately & auto-closes Post-Draft rotation if remaining humans are ready', () => {
  // Part A: Active Draft with 2 human clubs; active human club leaves -> converts to Bot and advances immediately
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Leave Draft',
    gameMode: 'arcade',
    draftEnabled: true,
    postDraftMarketRotations: 2,
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_ld_1',
    managerName: 'Admin',
    clubName: 'Alpha FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  lg = requestJoinLeague(lg, 'u_ld_2', 'Amigo', 'Beta CF', '#1D4ED8', '#FDE047');
  const pending = lg.clubs.find((c) => c.userId === 'u_ld_2')!;
  lg = approvePendingMember(lg, pending.id);
  lg = startLeagueSeason(lg);
  lg = openSeasonDraft(lg, sortStandings(lg.clubs), 2, { nowMs: 100_000 });
  assert.equal(lg.draftState?.status, 'active');

  const activeClub = lg.clubs.find((c) => c.id === lg.draftState!.activeClubId)!;
  assert.ok(activeClub && !activeClub.isBot && activeClub.userId, 'Active turn must belong to a human club');
  const otherHuman = lg.clubs.find((c) => !c.isBot && c.id !== activeClub.id)!;
  const picksBeforeLeave = lg.draftState!.picksLog.length;

  const leaveRes = leaveLeague(
    lg,
    activeClub.userId!,
    activeClub.userId === lg.adminId ? otherHuman.id : undefined
  );
  assert.equal(leaveRes.changed, true);
  assert.equal(leaveRes.convertedToBot, true);
  const afterLeave = leaveRes.league;
  const convertedClub = afterLeave.clubs.find((c) => c.id === activeClub.id)!;
  assert.equal(convertedClub.isBot, true);
  if (afterLeave.draftState) {
    assert.notEqual(
      afterLeave.draftState.activeClubId,
      activeClub.id,
      'Leaving active human club must immediately resolve its Bot turn without freezing Draft Room'
    );
    assert.ok(
      afterLeave.draftState.picksLog.length > picksBeforeLeave,
      'Converted Bot must execute its Draft pick immediately'
    );
  }

  // Part B: Post-Draft Market Window with 2 humans; c1 is already Ready, then c2 leaves -> rotation auto-closes 1 -> 2
  let pmLg = createNewLeagueLobby({
    leagueName: 'Liga Leave PostDraft',
    gameMode: 'classic',
    draftEnabled: true,
    postDraftMarketRotations: 2,
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_pm_1',
    managerName: 'Admin',
    clubName: 'Uno FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  pmLg = requestJoinLeague(pmLg, 'u_pm_2', 'Dos', 'Dos CF', '#1D4ED8', '#FDE047');
  const pmPending = pmLg.clubs.find((c) => c.userId === 'u_pm_2')!;
  pmLg = approvePendingMember(pmLg, pmPending.id);
  pmLg = startLeagueSeason(pmLg);
  const c1 = pmLg.clubs.find((c) => c.userId === 'u_pm_1')!;
  const c2 = pmLg.clubs.find((c) => c.userId === 'u_pm_2')!;
  pmLg = {
    ...pmLg,
    status: 'offseason',
    currentSeason: 2,
    preseasonMarketState: {
      totalRotations: 2,
      currentRotation: 1,
      readyClubIds: [c1.id],
    },
  };
  const pmLeave = leaveLeague(pmLg, c2.userId!);
  assert.equal(pmLeave.changed, true);
  assert.equal(
    pmLeave.league.preseasonMarketState?.currentRotation,
    2,
    'When leaving human makes all remaining humans Ready, Post-Draft rotation must advance 1 -> 2 automatically'
  );
  assert.deepEqual(pmLeave.league.preseasonMarketState?.readyClubIds, []);
});

test('Draft edge-case 3: applyBotLowerTableBoost recalculates seasonSalary without inflating custom salary in syncCodec', () => {
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Bot Boost Wage',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_bbw',
    managerName: 'Admin',
    clubName: 'Humano Top',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  lg = startLeagueSeason(lg);
  const humanClub = lg.clubs.find((c) => !c.isBot)!;
  const botClubs = lg.clubs.filter((c) => c.isBot);

  // Make human XI clearly stronger (+12 OVR) so lower-table Bots definitely qualify for boost
  const boostedHumanPlayers = lg.players.map((p) => {
    if (p.ownerClubId !== humanClub.id) return p;
    const stats = {
      atk: Math.min(95, p.stats.atk + 14),
      def: Math.min(95, p.stats.def + 14),
      gk: Math.min(95, p.stats.gk + 14),
      pas: Math.min(95, p.stats.pas + 14),
      dri: Math.min(95, p.stats.dri + 14),
    };
    const ovr = calculatePlayerOvr(p.position, stats);
    return { ...p, stats, ovr, seasonSalary: calculateSeasonSalary(ovr) };
  });
  const turnOrder = [...botClubs.map((b) => b.id), humanClub.id];

  const boostRes = applyBotLowerTableBoost(lg.clubs, boostedHumanPlayers, turnOrder, 'wage_test_seed');
  assert.ok(boostRes.boostedClubCount > 0, 'At least one lagging lower-table Bot must receive boost');

  const beforeById = new Map(boostedHumanPlayers.map((p) => [p.id, p]));
  let verifiedBoostedPlayers = 0;
  for (const p of boostRes.players) {
    const prev = beforeById.get(p.id);
    if (!prev || p.ovr === prev.ovr) continue;
    verifiedBoostedPlayers++;
    assert.equal(
      p.seasonSalary,
      calculateSeasonSalary(p.ovr),
      `Boosted Bot player ${p.name} must recalculate seasonSalary to match new OVR ${p.ovr}`
    );
  }
  assert.ok(verifiedBoostedPlayers > 0, 'Must verify at least one boosted Bot player');

  // Verify syncCodec omits custom salary tuple entry for boosted Bot players
  const packed = packStateSnapshot({ ...lg, clubs: boostRes.clubs, players: boostRes.players });
  const wire = JSON.parse(packed.json) as { _p: unknown[][] };
  for (const p of boostRes.players) {
    const prev = beforeById.get(p.id);
    if (!prev || p.ovr === prev.ovr) continue;
    const tuple = wire._p.find((t) => t[0] === p.id)!;
    assert.ok(tuple, 'Boosted player must be encoded in _p');
    assert.ok(
      tuple.length < 19,
      `Boosted Bot player with standard salary must not emit a custom salary override in syncCodec (got tuple length ${tuple.length})`
    );
  }
});

test('Draft edge-case 4: advanceExpiredDraftTurn strictly respects trusted clock deadline and advances cleanly at deadline', () => {
  let lg = createNewLeagueLobby({
    leagueName: 'Liga Draft Clock',
    draftEnabled: true,
    draftTurnDurationHours: 1,
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_dc_1',
    managerName: 'Admin',
    clubName: 'Reloj FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  lg = requestJoinLeague(lg, 'u_dc_2', 'Rival', 'Cronos CF', '#1D4ED8', '#FDE047');
  const pending = lg.clubs.find((c) => c.userId === 'u_dc_2')!;
  lg = approvePendingMember(lg, pending.id);
  lg = startLeagueSeason(lg);

  const openTs = 1_700_000_000_000;
  lg = openSeasonDraft(lg, sortStandings(lg.clubs), 2, { nowMs: openTs });
  assert.equal(lg.draftState?.status, 'active');

  const activeClubId = lg.draftState!.activeClubId;
  const deadline = lg.draftState!.turnDeadline;
  assert.equal(deadline, openTs + 3_600_000);

  // 1 ms before trusted deadline -> strict no-op (exact same reference!)
  const tooEarly = advanceExpiredDraftTurn(lg, deadline - 1, activeClubId);
  assert.equal(tooEarly, lg, 'advanceExpiredDraftTurn must be a strict no-op before trusted turnDeadline');

  // Exact trusted deadline -> advances turn via auto-pick and sets next deadline from trusted clock
  const atDeadline = advanceExpiredDraftTurn(lg, deadline, activeClubId);
  assert.notEqual(atDeadline, lg);
  if (atDeadline.draftState) {
    assert.notEqual(atDeadline.draftState.activeClubId, activeClubId);
    assert.equal(atDeadline.draftState.turnDeadline, deadline + 3_600_000);
  } else {
    assert.ok(atDeadline.lastDraftFirstPickClubId);
  }
});

test('2.5D Match Center startup: pre-indexed sprite recolor (< 50ms), race-free onReady handshake (sync cache + cold async + fallback) and real clock/sim progression (0\' -> 1\' -> 2\'+) in Arcade 2.5D, Replay 2.5D and 2D', async () => {
  // 1. Pre-indexed mask recoloring accuracy + performance benchmark for 22 players across 7 poses
  const w = 49;
  const h = SPRITE_BAKE_REF_HEIGHT; // 72px optimal bake height (~3,528 px vs 32,264 native)
  const samplePixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const off = (y * w + x) * 4;
      if (y >= 10 && y < 24 && x >= 15 && x < 34) {
        // Hair (dark warm brown)
        samplePixels[off] = 68;
        samplePixels[off + 1] = 44;
        samplePixels[off + 2] = 28;
        samplePixels[off + 3] = 255;
      } else if (y >= 24 && y < 38 && x >= 15 && x < 34) {
        // Skin (warm midtone)
        samplePixels[off] = 224;
        samplePixels[off + 1] = 172;
        samplePixels[off + 2] = 132;
        samplePixels[off + 3] = 255;
      } else if (y >= 38 && y < 56 && x >= 12 && x < 37) {
        // Magenta jersey chroma
        samplePixels[off] = 226;
        samplePixels[off + 1] = 24;
        samplePixels[off + 2] = 160;
        samplePixels[off + 3] = 255;
      } else if (y >= 56 && y < 68 && x >= 14 && x < 35) {
        // Cyan shorts chroma
        samplePixels[off] = 20;
        samplePixels[off + 1] = 190;
        samplePixels[off + 2] = 235;
        samplePixels[off + 3] = 255;
      }
    }
  }

  const indexed = indexSpritePixelData(samplePixels, w, h, false);
  assert.ok(indexed.magentaIdx.length > 0, 'Magenta shirt mask must be indexed');
  assert.ok(indexed.cyanIdx.length > 0, 'Cyan shorts mask must be indexed');
  assert.ok(indexed.skinIdx.length > 0, 'Skin mask must be indexed');
  assert.ok(indexed.hairIdx.length > 0, 'Hair mask must be indexed');

  // Simulate deduplicated recolor of 22 players (11 home + 11 away) across 7 poses
  const demo = createDemoLeagueState('u_25d_perf', 'Rubén', 'perf_25d_seed');
  const homeClub = demo.clubs[0];
  const awayClub = demo.clubs[1];
  const kits = resolveMatchKitPalette(homeClub, awayClub);
  const homeSquad = demo.players.filter((p) => p.ownerClubId === homeClub.id).slice(0, 11);
  const awaySquad = demo.players.filter((p) => p.ownerClubId === awayClub.id).slice(0, 11);

  const uniqueHomeKeys = Array.from(
    new Set(homeSquad.map((p) => getPlayerSpriteAppearance(p.avatarSeed).appearanceKey))
  );
  const uniqueAwayKeys = Array.from(
    new Set(awaySquad.map((p) => getPlayerSpriteAppearance(p.avatarSeed).appearanceKey))
  );

  // Warm up V8 JIT once before timing the batch
  recolorIndexedSpritePixels(indexed, {
    primaryHex: kits.home.primary,
    secondaryHex: kits.home.secondary,
    appearance: getPlayerSpriteAppearance(uniqueHomeKeys[0]),
  });

  const t0 = performance.now();
  let bakedSpritesCount = 0;
  let sampleRecolored: Uint8ClampedArray | null = null;
  for (const key of uniqueHomeKeys) {
    const app = getPlayerSpriteAppearance(key);
    for (let pose = 0; pose < 7; pose++) {
      sampleRecolored = recolorIndexedSpritePixels(indexed, {
        primaryHex: kits.home.primary,
        secondaryHex: kits.home.secondary,
        appearance: app,
      });
      bakedSpritesCount++;
    }
  }
  for (const key of uniqueAwayKeys) {
    const app = getPlayerSpriteAppearance(key);
    for (let pose = 0; pose < 7; pose++) {
      recolorIndexedSpritePixels(indexed, {
        primaryHex: kits.away.primary,
        secondaryHex: kits.away.secondary,
        appearance: app,
      });
      bakedSpritesCount++;
    }
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(bakedSpritesCount > 0);
  assert.ok(
    elapsedMs < 250,
    `Pre-indexed recoloring of ${bakedSpritesCount} sprites must be ultra-fast (< 250ms in Node), got ${elapsedMs.toFixed(1)}ms`
  );
  const jerseyOff = (45 * w + 24) * 4;
  assert.ok(sampleRecolored);
  assert.notEqual(
    `${sampleRecolored![jerseyOff]},${sampleRecolored![jerseyOff + 1]},${sampleRecolored![jerseyOff + 2]}`,
    '226,24,160',
    'Magenta jersey pixel must be recolored onto club primary'
  );

  // 2. Handshake regression: sync cached assets vs cold async load vs network failure/stall
  const mockRawAssets = { referenceSpriteHeight: SPRITE_BAKE_REF_HEIGHT } as unknown as RawMatchAssets;

  // 2a. Synchronous cache hit (child effect runs BEFORE parent reset effect — must stay ready!)
  const arcadeKey = computeMatchCanvasKey('m_arc_1', 'broadcast', '25d', 0);
  let readyMatchKey: string | null = null;
  let syncBankBuilt = false;
  let syncSettledCount = 0;
  const cleanupSync = startPitchAssetLoad({
    getCached: () => mockRawAssets,
    loadAsync: () => Promise.reject(new Error('should not call async when cached')),
    onBankBuilt: () => {
      syncBankBuilt = true;
    },
    onSettled: () => {
      syncSettledCount++;
      readyMatchKey = arcadeKey;
    },
  });
  cleanupSync();
  assert.equal(syncBankBuilt, true, 'Sync cache hit must build sprite bank immediately');
  assert.equal(syncSettledCount, 1, 'Sync cache hit must fire onReady/onSettled immediately');
  assert.equal(
    isMatchCanvasReadyForKey('25d', arcadeKey, readyMatchKey),
    true,
    'Readiness keyed by matchCanvasKey must survive child-before-parent mount order without freezing at 0'
  );

  // Switching to Replay mode changes matchCanvasKey so previous readiness does NOT leak
  const replayKey = computeMatchCanvasKey('m_arc_1', 'replay', '25d', 0);
  assert.notEqual(replayKey, arcadeKey);
  assert.equal(
    isMatchCanvasReadyForKey('25d', replayKey, readyMatchKey),
    false,
    'Switching match/mode must immediately require fresh onReady for the new matchCanvasKey'
  );

  // 2b. Cold async load: stays paused until promise resolves, then fires onReady once
  let resolveCold!: (raw: RawMatchAssets) => void;
  let coldBankBuilt = false;
  let coldSettledCount = 0;
  const cleanupCold = startPitchAssetLoad({
    getCached: () => null,
    loadAsync: () =>
      new Promise<RawMatchAssets>((resolve) => {
        resolveCold = resolve;
      }),
    onBankBuilt: () => {
      coldBankBuilt = true;
    },
    onSettled: () => {
      coldSettledCount++;
      readyMatchKey = replayKey;
    },
    safetyTimeoutMs: 500,
  });
  assert.equal(coldBankBuilt, false, 'Cold load must not report ready before images resolve');
  assert.equal(coldSettledCount, 0);
  assert.equal(isMatchCanvasReadyForKey('25d', replayKey, readyMatchKey), false);

  resolveCold(mockRawAssets);
  await new Promise((r) => setTimeout(r, 10));
  cleanupCold();
  assert.equal(coldBankBuilt, true, 'Cold load must build sprite bank when assets resolve');
  assert.equal(coldSettledCount, 1, 'Cold load must emit onReady once upon resolution');
  assert.equal(isMatchCanvasReadyForKey('25d', replayKey, readyMatchKey), true);

  // 2c. Stalled network safety fallback: settles cleanly so a match can NEVER stay stuck at 0'
  let fallbackSettledCount = 0;
  const cleanupStalled = startPitchAssetLoad({
    getCached: () => null,
    loadAsync: () => new Promise<RawMatchAssets>(() => {}),
    onBankBuilt: () => {},
    onSettled: () => {
      fallbackSettledCount++;
    },
    safetyTimeoutMs: 25,
  });
  await new Promise((r) => setTimeout(r, 50));
  cleanupStalled();
  assert.equal(fallbackSettledCount, 1, 'Safety fallback must release kickoff if network stalls');

  // 2d. 2D basic mode is ALWAYS ready immediately without waiting for 2.5D sprites
  const key2D = computeMatchCanvasKey('m_arc_1', 'broadcast', '2d', 0);
  assert.equal(
    isMatchCanvasReadyForKey('2d', key2D, null),
    true,
    '2D visual mode must be ready immediately without waiting for 2.5D onReady'
  );

  // 3. Real clock + simulation progression (0' -> 1' -> 2'+) across Arcade 2.5D, Replay 2.5D & 2D
  let arc = createNewLeagueLobby({
    leagueName: 'Liga Arcade 0 Min',
    gameMode: 'arcade',
    matchVisualMode: '25d',
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 12,
    adminId: 'u_arc_0',
    managerName: 'Rubén',
    clubName: 'Cero Minutos FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  arc = startLeagueSeason(arc);
  const myClub = arc.clubs.find((c) => c.userId === 'u_arc_0')!;
  arc = toggleArcadeReady(arc, myClub.id, 'prep', 1, 100_000);
  const r1Match = arc.matches.find(
    (m) => m.season === 1 && m.round === 1 && (m.homeClubId === myClub.id || m.awayClubId === myClub.id)
  )!;
  const hc = arc.clubs.find((c) => c.id === r1Match.homeClubId)!;
  const ac = arc.clubs.find((c) => c.id === r1Match.awayClubId)!;
  const hp = resolveMatchParticipantsForClub(r1Match, 'home', hc, arc.players);
  const ap = resolveMatchParticipantsForClub(r1Match, 'away', ac, arc.players);
  const replayTimeline = buildReplayTimelineForMatch(r1Match, hc, ac);
  const enriched = buildEnrichedVisualTimeline(r1Match, replayTimeline, hc, ac, hp, ap);

  const sim = createInitialMatchSimState({
    matchKey: arcadeKey,
    homeClub: hc,
    awayClub: ac,
    homePlayers: hp,
    awayPlayers: ap,
    homeLineupIds: r1Match.lineups?.home,
    awayLineupIds: r1Match.lineups?.away,
    timeline: enriched,
    isArcade: true,
    matchDurationSec: ARCADE_25D_MATCH_DURATION_SEC,
    initialMatchSec: 0,
  });

  // 3a. Before onReady: 5s wait keeps sim strictly at 0s
  for (let f = 0; f < 300; f++) {
    stepMatchSimulation(sim, 1 / 60, {
      targetMatchSec: 0,
      isPaused: true,
      homeActiveSlots: sim.home.map(() => true),
      awayActiveSlots: sim.away.map(() => true),
    });
  }
  assert.equal(sim.simTimeSec, 0, 'Simulation clock must remain strictly at 0s until pitch onReady fires');

  // 3b. After onReady (anchored at tAnchor): Arcade 2.5D (120s) advances 0' -> 1' -> 2' -> 4'+ AND physics move!
  const tAnchor = 500_000;
  const arcTick0 = computeBroadcastClockTick({
    startRefMs: tAnchor,
    clockNowMs: tAnchor,
    pausedOffsetMs: 0,
    matchDurationSec: ARCADE_25D_MATCH_DURATION_SEC,
    matchDurationMs: ARCADE_25D_MATCH_DURATION_SEC * 1000,
  });
  const arcTick1 = computeBroadcastClockTick({
    startRefMs: tAnchor,
    clockNowMs: tAnchor + 1_600,
    pausedOffsetMs: 0,
    matchDurationSec: ARCADE_25D_MATCH_DURATION_SEC,
    matchDurationMs: ARCADE_25D_MATCH_DURATION_SEC * 1000,
  });
  const arcTick2 = computeBroadcastClockTick({
    startRefMs: tAnchor,
    clockNowMs: tAnchor + 3_200,
    pausedOffsetMs: 0,
    matchDurationSec: ARCADE_25D_MATCH_DURATION_SEC,
    matchDurationMs: ARCADE_25D_MATCH_DURATION_SEC * 1000,
  });
  assert.equal(arcTick0.nextMinute, 0, 'Arcade 2.5D must start at exact minute 0 upon onReady');
  assert.ok(arcTick1.nextMinute >= 1, `Arcade 2.5D must advance to minute 1+, got ${arcTick1.nextMinute}`);
  assert.ok(
    arcTick2.nextMinute > arcTick1.nextMinute && arcTick2.nextMinute >= 2,
    `Arcade 2.5D must keep advancing to minute 2+, got ${arcTick2.nextMinute}`
  );

  // Step 180 real frames (~3s) unpaused after onReady -> physics & ball must advance off center spot
  for (let f = 1; f <= 180; f++) {
    const tSec = (f / 60);
    stepMatchSimulation(sim, 1 / 60, {
      targetMatchSec: tSec,
      isPaused: false,
      homeActiveSlots: sim.home.map(() => true),
      awayActiveSlots: sim.away.map(() => true),
    });
  }
  assert.ok(sim.simTimeSec >= 2.5, `2.5D simTimeSec must advance smoothly after onReady, got ${sim.simTimeSec}`);
  assert.ok(
    Math.hypot(sim.ball.x - 50, sim.ball.y - 50) > 1.5,
    'Ball must actually leave center spot after kickoff once onReady unpauses the simulation'
  );

  // 3c. Replay 2.5D (360s Classic replay) advances cleanly 0' -> 1' -> 2'+ after onReady
  const repTick0 = computeBroadcastClockTick({
    startRefMs: tAnchor,
    clockNowMs: tAnchor,
    pausedOffsetMs: 0,
    matchDurationSec: 360,
    matchDurationMs: 360_000,
  });
  const repTick1 = computeBroadcastClockTick({
    startRefMs: tAnchor,
    clockNowMs: tAnchor + 5_000,
    pausedOffsetMs: 0,
    matchDurationSec: 360,
    matchDurationMs: 360_000,
  });
  const repTick2 = computeBroadcastClockTick({
    startRefMs: tAnchor,
    clockNowMs: tAnchor + 10_000,
    pausedOffsetMs: 0,
    matchDurationSec: 360,
    matchDurationMs: 360_000,
  });
  assert.equal(repTick0.nextMinute, 0);
  assert.ok(repTick1.nextMinute >= 1);
  assert.ok(repTick2.nextMinute >= 2 && repTick2.nextMinute > repTick1.nextMinute);

  // 3d. Basic 2D Arcade (60s) advances immediately 0' -> 1' -> 3'+
  const d2Tick0 = computeBroadcastClockTick({
    startRefMs: tAnchor,
    clockNowMs: tAnchor,
    pausedOffsetMs: 0,
    matchDurationSec: 60,
    matchDurationMs: 60_000,
  });
  const d2Tick1 = computeBroadcastClockTick({
    startRefMs: tAnchor,
    clockNowMs: tAnchor + 1_000,
    pausedOffsetMs: 0,
    matchDurationSec: 60,
    matchDurationMs: 60_000,
  });
  const d2Tick2 = computeBroadcastClockTick({
    startRefMs: tAnchor,
    clockNowMs: tAnchor + 2_500,
    pausedOffsetMs: 0,
    matchDurationSec: 60,
    matchDurationMs: 60_000,
  });
  assert.equal(d2Tick0.nextMinute, 0);
  assert.ok(d2Tick1.nextMinute >= 1);
  assert.ok(d2Tick2.nextMinute >= 3 && d2Tick2.nextMinute > d2Tick1.nextMinute);

  // 3e. Verify MatchSimulatorModal SSR in Arcade 2.5D broadcast starts strictly at 0' with clean overlay
  const ssrHtml = renderToStaticMarkup(
    React.createElement(MatchSimulatorModal, {
      match: r1Match,
      mode: 'broadcast',
      homeClub: hc,
      awayClub: ac,
      homePlayers: hp,
      awayPlayers: ap,
      homeRank: 1,
      awayRank: 2,
      currentRound: 2,
      myClubId: myClub.id,
      isDemo: false,
      isAdmin: true,
      isArcade: true,
      matchVisualMode: '25d',
      nowMs: 200_000,
      onStartMatch: () => {},
      onAdjustLineup: () => {},
      onSettleRound: () => {},
      onClose: () => {},
    })
  );
  assert.ok(
    ssrHtml.includes("1ª PARTE · 0'") || ssrHtml.includes('1ª PARTE · 0&#x27;'),
    'Arcade 2.5D broadcast modal must render starting strictly at minute 0'
  );
  assert.ok(
    ssrHtml.includes('match-pitch-loading-overlay') && ssrHtml.includes('Saltando al césped...'),
    '2.5D pitch must show clean loading state instead of empty black box before assets finish'
  );
});

test('2.5D Goal Physics & Clock Sync Invariants: zero phantom goals without SHOT_FLIGHT, physical goal-line crossing, >= M - 0.5 minute sync (early 7\' goal), woodwork/save separation & 30 vs 60 FPS determinism', () => {
  const lg = createDemoLeagueState('u_goal_inv', 'Rubén', 'goal_physics_invariants_seed');
  const homeClub = lg.clubs[0];
  const awayClub = lg.clubs[1];
  const homePlayers = lg.players.filter((p) => p.ownerClubId === homeClub.id);
  const awayPlayers = lg.players.filter((p) => p.ownerClubId === awayClub.id);
  const homeFwd =
    homePlayers.find((p) => p.id === homeClub.tactics.starterIds[9]) ?? homePlayers[9];
  const homeMid =
    homePlayers.find((p) => p.id === homeClub.tactics.starterIds[6]) ?? homePlayers[6];
  const awayFwd =
    awayPlayers.find((p) => p.id === awayClub.tactics.starterIds[9]) ?? awayPlayers[9];

  // Explicit timeline with an early 7' open-play goal, 19' woodwork, 28' save, 35' penalty goal, and 61' 2nd-half goal
  const customTimeline: MatchRecord['timeline'] = [
    {
      minute: 0,
      kind: 'kickoff',
      team: 'neutral',
      ballZone: 0,
      ballY: 0.5,
      homeScore: 0,
      awayScore: 0,
      text: 'Inicio del partido.',
    },
    {
      minute: 7,
      kind: 'goal',
      team: 'home',
      playerId: homeFwd.id,
      assistPlayerId: homeMid.id,
      ballZone: 0.88,
      ballY: 0.48,
      homeScore: 1,
      awayScore: 0,
      text: `¡GOL temprano en el 7' de ${homeFwd.name}!`,
    },
    {
      minute: 28,
      kind: 'shot_saved',
      team: 'away',
      playerId: awayFwd.id,
      ballZone: -0.82,
      ballY: 0.52,
      homeScore: 1,
      awayScore: 0,
      text: `Paradón al disparo de ${awayFwd.name}.`,
    },
    {
      minute: 35,
      kind: 'penalty_goal',
      team: 'home',
      playerId: homeFwd.id,
      isPenalty: true,
      ballZone: 0.9,
      ballY: 0.5,
      homeScore: 2,
      awayScore: 0,
      text: `¡GOL de penalti de ${homeFwd.name}!`,
    },
    {
      minute: 45,
      kind: 'halftime',
      team: 'neutral',
      ballZone: 0,
      ballY: 0.5,
      homeScore: 2,
      awayScore: 0,
      text: 'Descanso.',
    },
    {
      minute: 61,
      kind: 'goal',
      team: 'away',
      playerId: awayFwd.id,
      ballZone: 0.86,
      ballY: 0.54,
      homeScore: 2,
      awayScore: 1,
      text: `¡GOL en la segunda parte de ${awayFwd.name}!`,
    },
    {
      minute: TOTAL_MATCH_MINUTES,
      kind: 'fulltime',
      team: 'neutral',
      ballZone: 0,
      ballY: 0.5,
      homeScore: 2,
      awayScore: 1,
      text: 'Final del partido.',
    },
  ];

  const matchRec: MatchRecord = {
    id: 'm_goal_invariants_7min',
    season: 1,
    round: 1,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    scheduledAt: 100_000,
    status: 'finished',
    homeScore: 2,
    awayScore: 1,
    timeline: customTimeline,
  };

  const enriched = buildEnrichedVisualTimeline(
    matchRec,
    customTimeline,
    homeClub,
    awayClub,
    homePlayers,
    awayPlayers
  );

  // Inject a guaranteed woodwork visual event at minute 19 to verify woodwork physics too
  enriched.push({
    minute: 19,
    kind: 'shot_missed',
    visualKind: 'woodwork',
    isVisualDerived: true,
    team: 'home',
    playerId: homeFwd.id,
    ballZone: 0.9,
    ballY: 0.45,
    homeScore: 1,
    awayScore: 0,
    text: `¡AL PALO! Disparo de ${homeFwd.name} que se estrella en la madera.`,
  });
  enriched.sort((a, b) => a.minute - b.minute);

  const eventById = new Map(enriched.map((ev, idx) => [getVisualEventId(ev, idx), ev]));

  const runFullFixedMatch = (frameDt: number) => {
    const sim = createInitialMatchSimState({
      matchKey: 'm_goal_invariants_7min_replay_25d_0',
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      timeline: enriched,
      isArcade: true,
      matchDurationSec: ARCADE_25D_MATCH_DURATION_SEC,
      initialMatchSec: 0,
    });

    let clockSec = 0;
    let sawWoodworkImpact = false;
    let sawSaveImpact = false;
    const goalEventsSeen = new Set<string>();
    const maxFrames = Math.ceil((ARCADE_25D_MATCH_DURATION_SEC + 50) / frameDt);

    for (let f = 0; f < maxFrames; f++) {
      clockSec = Math.min(ARCADE_25D_MATCH_DURATION_SEC, (f + 1) * frameDt);
      const prevBallMode = sim.ball.mode;
      const prevPhase = sim.phase;
      const out = stepMatchSimulationFixed(sim, frameDt, {
        targetMatchSec: clockSec,
        isPaused: false,
      });

      const simMinute = (sim.matchSec / ARCADE_25D_MATCH_DURATION_SEC) * TOTAL_MATCH_MINUTES;

      for (const id of out.revealedEventIds) {
        const ev = eventById.get(id);
        if (!ev) continue;

        // 3. Minute synchronization invariant: no official event M may reveal when simMinute < M - 0.5
        if (!ev.isVisualDerived && ev.kind !== 'kickoff' && ev.kind !== 'fulltime') {
          assert.ok(
            simMinute >= ev.minute - 0.5,
            `Official event ${ev.kind} (${ev.minute}') revealed prematurely at simMinute ${simMinute.toFixed(2)}' (< ${(ev.minute - 0.5).toFixed(2)}')!`
          );
        }

        if (ev.kind === 'goal' || ev.kind === 'penalty_goal') {
          goalEventsSeen.add(id);
          // 1. ZERO phantom goals from CARRIED or EVENT_BUILDUP: must come from SHOT_FLIGHT
          assert.notEqual(
            prevBallMode,
            'CARRIED',
            `Goal ${ev.minute}' emitted while ball was still CARRIED (prevPhase=${prevPhase})!`
          );
          assert.notEqual(
            prevPhase,
            'EVENT_BUILDUP',
            `Goal ${ev.minute}' emitted directly from EVENT_BUILDUP without a shot!`
          );
          // 2. Physical goal-line crossing inside safe frame + net bulge + stopped inside net
          const goalDir = getAttackDir(sim, ev.team === 'away' ? 'away' : 'home');
          assert.ok(
            goalDir === 1 ? sim.ball.x >= 100 : sim.ball.x <= 0,
            `Goal ${ev.minute}' impact ballX=${sim.ball.x.toFixed(2)} did not cross goal line (dir=${goalDir})!`
          );
          assert.ok(
            sim.ball.y >= GOAL_SAFE_MIN_Y - 0.05 && sim.ball.y <= GOAL_SAFE_MAX_Y + 0.05,
            `Goal ${ev.minute}' impact ballY=${sim.ball.y.toFixed(2)} too close to posts [${GOAL_MOUTH_TOP_Y}..${GOAL_MOUTH_BOTTOM_Y}]`
          );
          assert.ok(sim.goalBulge !== null, `Goal ${ev.minute}' must activate goalNetBulge on impact`);
          assert.equal(sim.ball.vx, 0, `Goal ${ev.minute}' ball must settle inside net instead of bouncing out`);
        }

        if (ev.visualKind === 'woodwork') {
          sawWoodworkImpact = true;
          assert.ok(
            sim.ball.x > 0 && sim.ball.x < 100,
            `Woodwork must stay strictly in front of goal line, got x=${sim.ball.x.toFixed(2)}`
          );
          assert.equal(sim.goalBulge, null, 'Woodwork must NEVER activate goalNetBulge');
        }

        if (ev.kind === 'shot_saved' || ev.visualKind === 'chance_saved') {
          sawSaveImpact = true;
          assert.ok(
            sim.ball.x > 0 && sim.ball.x < 100,
            `Save must stay strictly in front of goal line, got x=${sim.ball.x.toFixed(2)}`
          );
          assert.equal(sim.goalBulge, null, 'Save must NEVER activate goalNetBulge');
        }
      }

      if (out.goalOverlayEvent) {
        triggerPostOverlayKickoff(sim, out.goalOverlayEvent.team === 'home' ? 'away' : 'home');
      }
      if (out.halftimeOverlayEvent) {
        triggerPostOverlayKickoff(sim, 'away');
      }
      if (out.fulltimeReached) break;
    }

    return { sim, goalEventsSeen, sawWoodworkImpact, sawSaveImpact };
  };

  // Run at 60 FPS (FIXED_SIM_DT) AND at 30 FPS (2 * FIXED_SIM_DT)
  const run60 = runFullFixedMatch(FIXED_SIM_DT);
  const run30 = runFullFixedMatch(FIXED_SIM_DT * 2);

  // All 3 official goals (7', 35' pen, 61') must have been physically scored & recorded
  assert.equal(run60.goalEventsSeen.size, 3, 'All 3 official goals (7\', 35\' pen, 61\') must fire physically');
  assert.equal(run60.sim.recordedGoalImpacts.length, 3);
  for (const gi of run60.sim.recordedGoalImpacts) {
    assert.equal(gi.hadShotFlight, true, `Goal ${gi.eventMinute}' must be preceded by SHOT_FLIGHT`);
    assert.equal(gi.goalBulgeActive, true, `Goal ${gi.eventMinute}' must trigger goalBulge`);
    assert.ok(
      gi.simMinuteAtImpact >= gi.eventMinute - 0.5,
      `Recorded goal ${gi.eventMinute}' impacted at ${gi.simMinuteAtImpact.toFixed(2)}'`
    );
  }
  assert.equal(run60.sawWoodworkImpact, true, 'Woodwork event at 19\' must execute and stay outside goal line');
  assert.equal(run60.sawSaveImpact, true, 'Save event at 28\' must execute and stay outside goal line');
  assert.equal(run60.sim.ballTeleportClamps, 0, 'Zero ball teleports allowed');

  // 4. Exact 30 FPS vs 60 FPS replay determinism!
  assert.equal(
    run30.sim.recordedGoalImpacts.length,
    run60.sim.recordedGoalImpacts.length,
    '30 FPS and 60 FPS runs must record identical goal impact counts'
  );
  for (let i = 0; i < run60.sim.recordedGoalImpacts.length; i++) {
    const g60 = run60.sim.recordedGoalImpacts[i];
    const g30 = run30.sim.recordedGoalImpacts[i];
    assert.equal(g30.eventId, g60.eventId);
    assert.ok(
      Math.abs(g30.ballX - g60.ballX) < 1e-6 && Math.abs(g30.ballY - g60.ballY) < 1e-6,
      `Goal #${i} impact coordinates differed between 30 FPS (${g30.ballX},${g30.ballY}) and 60 FPS (${g60.ballX},${g60.ballY})`
    );
    assert.ok(
      Math.abs(g30.simMinuteAtImpact - g60.simMinuteAtImpact) < 1e-6,
      `Goal #${i} impact timing differed between 30 FPS and 60 FPS`
    );
  }
  assert.equal(
    run30.sim.rngState,
    run60.sim.rngState,
    'Fixed-timestep 30 FPS and 60 FPS runs must end with identical deterministic rngState'
  );
});

// ============================================================================
// PHASE 1 EXPANSION TESTS: DIVISIONS, UNIFIED SLOTS, BOT SUMMER MARKET, 64 BOT POOL & TROPHY
// ============================================================================

test('Phase 1.1 — National Bot Pool has 64 unique clubs & zero collisions in 24-club (12+12) Divisions league', () => {
  assert.equal(NATIONAL_BOT_CLUBS.length, 64, 'National bot pool must contain exactly 64 unique clubs');
  assert.equal(BOT_CLUB_CATALOG_SIZE, 64, 'BOT_CLUB_CATALOG_SIZE must equal 64');

  const nameSet = new Set(NATIONAL_BOT_CLUBS.map((c) => c.name.trim().toLowerCase()));
  const shortSet = new Set(NATIONAL_BOT_CLUBS.map((c) => c.short.trim().toUpperCase()));
  assert.equal(nameSet.size, 64, 'All 64 national bot club names must be strictly unique');
  assert.equal(shortSet.size, 64, 'All 64 national bot 3-letter short codes must be strictly unique');

  const lobby = createNewLeagueLobby({
    leagueName: 'Liga Nacional 24',
    gameMode: 'arcade',
    leagueStructure: 'divisions',
    divisionSize: 12,
    humanStartDivision: 'first',
    maxTeams: 24,
    matchesPerDay: 1,
    marketSize: 20,
    adminId: 'u_div24',
    managerName: 'Rubén',
    clubName: 'Real Prueba 24',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  const started = startLeagueSeason(lobby);
  assert.equal(started.clubs.length, 24);
  const leagueNames = new Set(started.clubs.map((c) => c.clubName.toLowerCase()));
  const leagueShorts = new Set(started.clubs.map((c) => c.shortName.toUpperCase()));
  assert.equal(leagueNames.size, 24, 'All 24 clubs across 1ª and 2ª División must have unique names');
  assert.equal(leagueShorts.size, 24, 'All 24 clubs across 1ª and 2ª División must have unique short codes');
});

test('Phase 1.2 — Divisions Mode (10+10 & 12+12): parallel Berger, SeasonSlots, Lobby Estándar/Desde Abajo, T2+ newcomer in 2ª & promo/releg', () => {
  // 1) 10+10 Estándar (1ª Div.) + structure settings toggle in Lobby T1
  let lobby = createNewLeagueLobby({
    leagueName: 'Liga Divisiones 10',
    gameMode: 'arcade',
    leagueStructure: 'draft',
    maxTeams: 12,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_adm',
    managerName: 'Admin',
    clubName: 'Club Admin',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  assert.equal(isDivisionsLeague(lobby), false);

  lobby = setLeagueStructureSettings(lobby, {
    leagueStructure: 'divisions',
    divisionSize: 10,
    humanStartDivision: 'first',
  });
  assert.equal(isDivisionsLeague(lobby), true);
  assert.equal(lobby.draftEnabled, false, 'Divisions Mode must force draftEnabled = false');
  assert.equal(lobby.maxTeams, 20);
  assert.equal(getClubDivision(lobby.clubs[0]), 1);

  // Switch to "Desde Abajo" -> moves Lobby human to 2ª División
  lobby = setLeagueStructureSettings(lobby, { humanStartDivision: 'second' });
  assert.equal(getClubDivision(lobby.clubs[0]), 2);

  // Switch back to Estándar and add 11 extra humans -> 10 in 1ª, overflow (2) in 2ª
  lobby = setLeagueStructureSettings(lobby, { humanStartDivision: 'first' });
  for (let i = 1; i <= 11; i++) {
    lobby = requestJoinLeague(lobby, `u_h_${i}`, `Manager ${i}`, `Human FC ${i}`, '#1D4ED8', '#FFFFFF');
    const pending = lobby.clubs.find((c) => c.userId === `u_h_${i}`)!;
    lobby = approvePendingMember(lobby, pending.id);
  }
  const lobbyDiv1 = lobby.clubs.filter((c) => c.status === 'approved' && getClubDivision(c) === 1);
  const lobbyDiv2 = lobby.clubs.filter((c) => c.status === 'approved' && getClubDivision(c) === 2);
  assert.equal(lobbyDiv1.length, 10, 'First 10 approved humans must fill 1ª División');
  assert.equal(lobbyDiv2.length, 2, 'Overflow humans in T1 Lobby must spill cleanly into 2ª División');

  // Start T1 -> 10 in 1ª + 10 in 2ª, 18 rounds, parallel Berger integrity, 18 league SeasonSlots
  const started10 = startLeagueSeason(lobby);
  assert.equal(started10.totalRounds, 18);
  assert.equal(started10.clubs.filter((c) => getClubDivision(c) === 1).length, 10);
  assert.equal(started10.clubs.filter((c) => getClubDivision(c) === 2).length, 10);
  assert.equal(resolveSeasonSlots(started10).length, 18);
  assert.equal(getCurrentSeasonSlot(started10)?.roundNumber, 1);

  // Locked once season is active
  const triedChangeActive = setLeagueStructureSettings(started10, { leagueStructure: 'draft' });
  assert.equal(isDivisionsLeague(triedChangeActive), true, 'Structure must be locked while season is active');
  const triedDraftActive = setLeagueDraftSettings(started10, { draftEnabled: true });
  assert.equal(triedDraftActive.draftEnabled, false, 'Draft cannot be enabled in Divisions Mode');

  // Parallel Berger check: 90 matches in Div 1, 90 matches in Div 2, 0 cross-division fixtures
  const clubDivMap = new Map(started10.clubs.map((c) => [c.id, getClubDivision(c)]));
  const div1Matches = started10.matches.filter((m) => getMatchDivision(m) === 1);
  const div2Matches = started10.matches.filter((m) => getMatchDivision(m) === 2);
  assert.equal(div1Matches.length, 90);
  assert.equal(div2Matches.length, 90);
  for (const m of started10.matches) {
    assert.equal(
      clubDivMap.get(m.homeClubId),
      clubDivMap.get(m.awayClubId),
      `Cross-division match detected: ${m.id}`
    );
  }

  // 2) 12+12 full close -> 22 rounds, 3 promoted & 3 relegated, T2+ newcomer enters 2ª replacing a 2ª Bot
  let lobby12 = createNewLeagueLobby({
    leagueName: 'Liga Divisiones 12',
    gameMode: 'arcade',
    leagueStructure: 'divisions',
    divisionSize: 12,
    humanStartDivision: 'second',
    maxTeams: 24,
    matchesPerDay: 1,
    marketSize: 18,
    adminId: 'u_d12',
    managerName: 'Rubén',
    clubName: 'Subida CF',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  let active12 = startLeagueSeason(lobby12);
  assert.equal(active12.totalRounds, 22);
  assert.equal(getDivisionPromoRelegCount(getDivisionSize(active12)), 3);
  const adminClub = active12.clubs.find((c) => c.userId === 'u_d12')!;
  assert.equal(getClubDivision(adminClub), 2, 'Desde Abajo must place admin in 2ª División');

  // Fast-forward final round with deterministic standings so we know exact 3 promoted & 3 relegated
  const div1Before = active12.clubs.filter((c) => getClubDivision(c) === 1);
  const div2Before = active12.clubs.filter((c) => getClubDivision(c) === 2);
  const expectedRelIds = new Set(div1Before.slice(-3).map((c) => c.id));
  // Make adminClub finish 1st in 2ª División and next 2 clubs finish 2nd & 3rd
  const orderedDiv2 = [adminClub, ...div2Before.filter((c) => c.id !== adminClub.id)];
  const expectedPromoIds = new Set(orderedDiv2.slice(0, 3).map((c) => c.id));

  const preFinal12: typeof active12 = {
    ...active12,
    currentRound: active12.totalRounds,
    clubs: active12.clubs.map((c) => {
      const idx1 = div1Before.findIndex((x) => x.id === c.id);
      if (idx1 >= 0) {
        return { ...c, standing: { ...c.standing, points: 90 - idx1 * 5, goalsFor: 60 - idx1 * 3 } };
      }
      const idx2 = orderedDiv2.findIndex((x) => x.id === c.id);
      return { ...c, standing: { ...c.standing, points: 95 - idx2 * 5, goalsFor: 65 - idx2 * 3 } };
    }),
  };

  let closed12 = completeCurrentRound(preFinal12);
  assert.equal(closed12.status, 'offseason');
  assert.equal(closed12.currentSeason, 2);
  assert.equal(closed12.draftState, undefined, 'Divisions Mode must NEVER open Draft Room');

  // Verify exact 3 up & 3 down
  for (const id of expectedPromoIds) {
    assert.equal(getClubDivision(closed12.clubs.find((c) => c.id === id)!), 1, `Club ${id} must promote to 1ª`);
  }
  for (const id of expectedRelIds) {
    assert.equal(getClubDivision(closed12.clubs.find((c) => c.id === id)!), 2, `Club ${id} must relegate to 2ª`);
  }
  assert.equal(closed12.clubs.filter((c) => getClubDivision(c) === 1).length, 12);
  assert.equal(closed12.clubs.filter((c) => getClubDivision(c) === 2).length, 12);

  // Verify T2+ newcomer human ALWAYS enters 2ª División replacing a 2ª Bot (1ª stays 12 intact)
  const div1IdsBeforeNewcomer = new Set(
    closed12.clubs.filter((c) => getClubDivision(c) === 1).map((c) => c.id)
  );
  closed12 = requestJoinLeague(closed12, 'u_new_t2', 'Nuevo T2', 'Recién Llegado FC', '#7C3AED', '#FFFFFF');
  const pendingT2 = closed12.clubs.find((c) => c.userId === 'u_new_t2')!;
  closed12 = approvePendingMember(closed12, pendingT2.id);

  const approvedT2 = closed12.clubs.find((c) => c.userId === 'u_new_t2')!;
  assert.equal(getClubDivision(approvedT2), 2, 'T2+ newcomer in Divisions Mode must enter 2ª División');
  assert.equal(approvedT2.joinedSeason, 2);
  assert.equal(closed12.clubs.filter((c) => getClubDivision(c) === 1).length, 12);
  assert.equal(closed12.clubs.filter((c) => getClubDivision(c) === 2).length, 12);
  for (const id of div1IdsBeforeNewcomer) {
    assert.ok(
      closed12.clubs.some((c) => c.id === id && getClubDivision(c) === 1),
      'Approving a T2 newcomer must NEVER remove a 1ª División club'
    );
  }
});

test('Phase 1.3 — Differentiated Divisions economy: 1ª vs 2ª prizes, +€1.2M promo bonus, 2ª Champion Elite Pack, 0.85x gate & Partidazo TV priority', () => {
  let lobby = createNewLeagueLobby({
    leagueName: 'Liga Economía Div',
    gameMode: 'arcade',
    leagueStructure: 'divisions',
    divisionSize: 10,
    humanStartDivision: 'first',
    maxTeams: 20,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_e1',
    managerName: 'Human 1ª',
    clubName: 'Élite 1ª FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  // Add a second human who starts in 2ª
  lobby = setLeagueStructureSettings(lobby, { humanStartDivision: 'second' });
  lobby = requestJoinLeague(lobby, 'u_e2', 'Human 2ª', 'Plata 2ª FC', '#2563EB', '#FFFFFF');
  const p2 = lobby.clubs.find((c) => c.userId === 'u_e2')!;
  lobby = approvePendingMember(lobby, p2.id);
  // Put u_e1 in 1ª and u_e2 in 2ª
  lobby = {
    ...lobby,
    clubs: lobby.clubs.map((c) =>
      c.userId === 'u_e1' ? { ...c, division: 1 } : c.userId === 'u_e2' ? { ...c, division: 2 } : c
    ),
  };

  const active = startLeagueSeason(lobby);
  const h1 = active.clubs.find((c) => c.userId === 'u_e1')!;
  const h2 = active.clubs.find((c) => c.userId === 'u_e2')!;

  // 1) Gate receipts 0.85× in 2ª División vs identical home club in 1ª División
  const div1Match = active.matches.find((m) => m.round === 1 && m.homeClubId === h1.id)
    ?? active.matches.find((m) => m.round === 1 && getMatchDivision(m) === 1)!;
  const homeTemplate = {
    ...h1,
    stadiumLevel: 4,
    fanHappiness: 75,
    ticketPrice: 'normal' as const,
  };
  const awayTemplate = active.clubs.find((c) => c.id === div1Match.awayClubId)!;
  const homePlayers = active.players.filter((p) => p.ownerClubId === h1.id);
  const awayPlayers = active.players.filter((p) => p.ownerClubId === awayTemplate.id);

  const simDiv1 = simulateDeterministicMatch(
    { ...div1Match, division: 1 },
    { ...homeTemplate, division: 1 },
    { ...awayTemplate, division: 1 },
    homePlayers,
    awayPlayers,
    18,
    { dynamicTicketingEnabled: true }
  );
  const settledDiv1 = applyMatchSettlement(
    simDiv1,
    active.clubs.map((c) =>
      c.id === homeTemplate.id
        ? { ...homeTemplate, division: 1 }
        : c.id === awayTemplate.id
          ? { ...awayTemplate, division: 1 }
          : c
    ),
    active.players,
    18,
    { leagueContext: active }
  );
  const simDiv2 = simulateDeterministicMatch(
    { ...div1Match, division: 2 },
    { ...homeTemplate, division: 2 },
    { ...awayTemplate, division: 2 },
    homePlayers,
    awayPlayers,
    18,
    { dynamicTicketingEnabled: true }
  );
  const settledDiv2 = applyMatchSettlement(
    simDiv2,
    active.clubs.map((c) =>
      c.id === homeTemplate.id
        ? { ...homeTemplate, division: 2 }
        : c.id === awayTemplate.id
          ? { ...awayTemplate, division: 2 }
          : c
    ),
    active.players,
    18,
    { leagueContext: active }
  );
  assert.ok(settledDiv1.updatedMatch.economics && settledDiv2.updatedMatch.economics);
  const ratio =
    settledDiv2.updatedMatch.economics.home.gateReceipts /
    settledDiv1.updatedMatch.economics.home.gateReceipts;
  assert.ok(
    Math.abs(ratio - DIVISIONS_CONFIG.secondDivisionGateMultiplier) < 0.02,
    `2ª División gate receipts should be ~0.85x of 1ª (got ratio ${ratio.toFixed(3)})`
  );

  // 2) Partidazo TV priority: Human vs Bot in 1ª beats Human vs Bot in 2ª
  const featuredId = selectFeaturedMatchId(active, 1);
  const featuredMatch = active.matches.find((m) => m.id === featuredId)!;
  assert.equal(getMatchDivision(featuredMatch), 1, 'Partidazo TV must prioritize 1ª División human fixture over 2ª');
  assert.ok(
    featuredMatch.homeClubId === h1.id || featuredMatch.awayClubId === h1.id,
    'Partidazo TV should pick the 1ª División human club match'
  );

  // 3) End-of-season prizes, 2ª Champion Elite Pack, separate secondDivisionChampions & movement mails
  const preFinal: typeof active = {
    ...active,
    currentRound: active.totalRounds,
    clubs: active.clubs.map((c) => {
      if (c.id === h1.id) {
        // Put h1 last in 1ª so it gets relegated and receives relegation mail
        return { ...c, budget: 0, standing: { ...c.standing, points: 1, goalsFor: 5, goalsAgainst: 50 } };
      }
      if (c.id === h2.id) {
        // Put h2 1st in 2ª so it wins 2ª, gets +1.2M promotion bonus + Elite Pack + Champion 2ª mail
        return { ...c, budget: 0, standing: { ...c.standing, points: 95, goalsFor: 70, goalsAgainst: 5 } };
      }
      return {
        ...c,
        budget: 0,
        standing: { ...c.standing, points: getClubDivision(c) === 1 ? 50 : 30, goalsFor: 30, goalsAgainst: 20 },
      };
    }),
  };

  const closed = completeCurrentRound(preFinal);
  const h1After = closed.clubs.find((c) => c.id === h1.id)!;
  const h2After = closed.clubs.find((c) => c.id === h2.id)!;

  assert.equal(getClubDivision(h1After), 2, 'Last in 1ª must relegate to 2ª');
  assert.equal(getClubDivision(h2After), 1, '1st in 2ª must promote to 1ª');
  assert.ok(
    h2After.pendingPacks?.some((pk) => pk.type === 'elite'),
    '2ª División human champion must receive 1 Elite Pack'
  );
  assert.ok(
    h2After.mailbox?.some((m) => m.subject.includes('2ª División')),
    '2ª División human champion must receive Champion 2ª mail'
  );
  assert.ok(
    h1After.mailbox?.some((m) => m.subject.includes('Descenso')),
    'Relegated human club must receive official relegation mail'
  );
  // 2ª Champion base prize (~45% of 5M = 2.25M) + 1.2M promo bonus = ~3.45M > 1ª last place (500k)
  assert.ok(
    h2After.budget > h1After.budget + 1_000_000,
    `2ª Champion + promotion bonus (${h2After.budget}) must clearly exceed 1ª relegated prize (${h1After.budget})`
  );
  assert.equal(closed.champions.length, 1);
  assert.equal(closed.secondDivisionChampions?.length, 1);
  assert.equal(closed.secondDivisionChampions?.[0].clubId, h2.id);
  assert.notEqual(
    closed.champions[0].clubId,
    h2.id,
    '2ª División title must NEVER be mixed into 1ª División champions list'
  );
  assert.ok(
    closed.feed.some((f) => f.message.includes('Ascensos y Descensos')),
    'Feed must publish Ascensos y Descensos summary'
  );
});

test('Phase 1.4 — Automatic AI Bot Scaling ("Mercado de Verano"): 0.70 factor, hierarchy, anti-rookie safeguard, 2ª gap (-7..-9), realistic signings & protection', () => {
  let lobby = createNewLeagueLobby({
    leagueName: 'Liga Scaling',
    gameMode: 'arcade',
    leagueStructure: 'divisions',
    divisionSize: 10,
    humanStartDivision: 'first',
    maxTeams: 20,
    matchesPerDay: 1,
    marketSize: 16,
    franchisePlayerEnabled: true,
    adminId: 'u_s1',
    managerName: 'Veterano',
    clubName: 'Real Veterano',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  // Add a T2 newcomer human with weak squad to verify anti-rookie safeguard
  lobby = requestJoinLeague(lobby, 'u_rookie_mgr', 'Novato T2', 'Novato FC', '#DC2626', '#FFFFFF');
  lobby = approvePendingMember(lobby, lobby.clubs.find((c) => c.userId === 'u_rookie_mgr')!.id);
  let active = startLeagueSeason(lobby);

  const veteranHuman = active.clubs.find((c) => c.userId === 'u_s1')!;
  const rookieHuman = active.clubs.find((c) => c.userId === 'u_rookie_mgr')!;

  // Boost veteranHuman XI to ~84 OVR while rookieHuman (joinedSeason: 2) stays weak (~56 OVR)
  const scalingTestRng = createSeededRng('phase1_scaling_test');
  const boostedPlayers = active.players.map((p) => {
    if (p.ownerClubId === veteranHuman.id) {
      return {
        ...generatePlayerForTargetOvr(`vet_${p.id}`, veteranHuman.id, p.position, 84, scalingTestRng),
        age: 24,
      };
    }
    if (p.ownerClubId === rookieHuman.id) {
      return {
        ...generatePlayerForTargetOvr(`new_${p.id}`, rookieHuman.id, p.position, 56, scalingTestRng),
        age: 22,
      };
    }
    return p;
  });
  const updatedClubs = active.clubs.map((c) =>
    c.id === rookieHuman.id ? { ...c, joinedSeason: 2 } : c
  );

  // 1) Anti-rookie safeguard excludes weak T2 newcomer from avgHumanOvr
  const filtered = computeFilteredAvgHumanXiOvr(
    updatedClubs.filter((c) => !c.isBot && getClubDivision(c) === 1),
    boostedPlayers,
    2
  );
  assert.ok(
    filtered.excludedNewcomerIds.includes(rookieHuman.id),
    'Weak T2 newcomer human lagging > 4 OVR below veterans must be excluded from avgHumanOvr'
  );
  assert.ok((filtered.avgOvr ?? 0) >= 80, `Filtered avgHumanOvr should stay near veteran ~84 (got ${filtered.avgOvr})`);

  // 2) Tag a Bot player as Franchise & another as Rookie + add a 34y veteran to verify realistic replacement
  const div1Bots = updatedClubs.filter((c) => c.isBot && getClubDivision(c) === 1);
  const topBot = div1Bots[0];
  const midBot = div1Bots[3];
  const bottomBot = div1Bots[div1Bots.length - 1];
  const botFranchise = boostedPlayers.find((p) => p.ownerClubId === topBot.id && p.isFranchisePlayer)!;
  assert.ok(botFranchise, 'Top Bot must have a Franchise player');
  const botRookieCandidate = boostedPlayers.find(
    (p) => p.ownerClubId === midBot.id && !p.isFranchisePlayer
  )!;
  const botVeteran34 = boostedPlayers.find(
    (p) => p.ownerClubId === bottomBot.id && !p.isFranchisePlayer
  )!;

  const prepPlayers = boostedPlayers.map((p) => {
    if (p.id === botRookieCandidate.id) {
      return { ...p, isRookie: true, rookieSeasonsLeft: 1, seasonSalary: calculateRookieSeasonSalary(p.ovr) };
    }
    if (p.id === botVeteran34.id) {
      return { ...p, age: 34, ovr: 55, stats: { atk: 55, def: 55, gk: 55, pas: 55, dri: 55 } };
    }
    return p;
  });

  const rankByClubId = new Map<string, number>();
  const divCountById = new Map<string, number>();
  div1Bots.forEach((b, i) => {
    rankByClubId.set(b.id, i + 1);
    divCountById.set(b.id, 10);
  });
  updatedClubs
    .filter((c) => c.isBot && getClubDivision(c) === 2)
    .forEach((b, i) => {
      rankByClubId.set(b.id, i + 1);
      divCountById.set(b.id, 10);
    });

  const avgBot1Before =
    div1Bots.reduce((acc, b) => acc + computeClubStartingXiAvgOvr(b, prepPlayers), 0) / div1Bots.length;

  const result = runOffseasonBotSummerMarket({
    clubs: updatedClubs,
    players: prepPlayers,
    league: active,
    completedSeason: 2,
    rankByClubId,
    divisionClubCountById: divCountById,
  });

  assert.equal(BOT_SCALING_CONFIG.scalingFactor, 0.7);
  assert.ok(result.globalDelta > 0, `Expected positive globalDelta toward ~84 OVR human, got ${result.globalDelta}`);

  const avgBot1After =
    div1Bots.reduce(
      (acc, b) => acc + computeClubStartingXiAvgOvr(result.clubs.find((c) => c.id === b.id)!, result.players),
      0
    ) / div1Bots.length;
  const div2Bots = updatedClubs.filter((c) => c.isBot && getClubDivision(c) === 2);
  const avgBot2After =
    div2Bots.reduce(
      (acc, b) => acc + computeClubStartingXiAvgOvr(result.clubs.find((c) => c.id === b.id)!, result.players),
      0
    ) / div2Bots.length;

  // 1ª División Bots scaled up toward veteran human, while staying within [48..92]
  assert.ok(avgBot1After > avgBot1Before + 2, `1ª Bots must scale up (${avgBot1Before.toFixed(1)} -> ${avgBot1After.toFixed(1)})`);
  assert.ok(avgBot1After <= BOT_SCALING_CONFIG.ovrMax && avgBot1After >= BOT_SCALING_CONFIG.ovrMin);

  // Hierarchy preserved: topBot > bottomBot
  const topBotAfterOvr = computeClubStartingXiAvgOvr(
    result.clubs.find((c) => c.id === topBot.id)!,
    result.players
  );
  const bottomBotAfterOvr = computeClubStartingXiAvgOvr(
    result.clubs.find((c) => c.id === bottomBot.id)!,
    result.players
  );
  assert.ok(
    topBotAfterOvr > bottomBotAfterOvr,
    `Bot hierarchy must be preserved: top (${topBotAfterOvr.toFixed(1)}) > bottom (${bottomBotAfterOvr.toFixed(1)})`
  );

  // 2ª División Bots anchored noticeably below 1ª División (gap ~7..9 OVR)
  const divGap = avgBot1After - avgBot2After;
  assert.ok(
    divGap >= 4.5 && divGap <= 11.5,
    `2ª División Bots must sit ~7-9 OVR below 1ª División (got gap ${divGap.toFixed(1)}: 1ª=${avgBot1After.toFixed(1)}, 2ª=${avgBot2After.toFixed(1)})`
  );

  // Franchise Star & active Rookie strictly untouched
  const franchiseAfter = result.players.find((p) => p.id === botFranchise.id)!;
  assert.ok(franchiseAfter, 'Bot Franchise Star must never be released');
  assert.equal(franchiseAfter.ovr, botFranchise.ovr, 'Bot Franchise Star OVR must be untouched');
  const rookieAfter = result.players.find((p) => p.id === botRookieCandidate.id)!;
  assert.ok(rookieAfter, 'Bot protected Rookie must never be released');
  assert.equal(rookieAfter.ovr, botRookieCandidate.ovr, 'Bot protected Rookie OVR must be untouched');

  // Every new summer signing has realistic age 19..30 and properly recalculated seasonSalary
  const newSignings = result.players.filter((p) => p.id.startsWith('bsm_s'));
  assert.ok(newSignings.length > 0, 'Summer market must produce realistic new signings');
  for (const s of newSignings) {
    assert.ok(s.age >= 19 && s.age <= 30, `Summer signing age ${s.age} must be 19..30`);
    assert.equal(s.seasonSalary, calculateSeasonSalary(s.ovr), 'Summer signing salary must match calculateSeasonSalary(ovr)');
  }
  // 34y veteran never received an artificial +18 jump (either replaced or untouched)
  const vet34After = result.players.find((p) => p.id === botVeteran34.id);
  if (vet34After) {
    assert.equal(vet34After.ovr, 55, '34-year-old veteran must NEVER receive artificial OVR boosts');
  }
});

test('Phase 1.5 — 24-club (12+12) × 22-round Firestore v4 compaction (< 350 KiB), legacy migration & SSR Trophy/Divisions UI', () => {
  // 1) Simulate full 22-round season for 24 clubs (12+12) -> 264 matches!
  let league = createNewLeagueLobby({
    leagueName: 'Gran Liga 24x22',
    gameMode: 'arcade',
    leagueStructure: 'divisions',
    divisionSize: 12,
    humanStartDivision: 'first',
    maxTeams: 24,
    matchesPerDay: 1,
    marketSize: 20,
    adminId: 'u_pack24',
    managerName: 'Rubén',
    clubName: 'Real 24 FC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  league = startLeagueSeason(league);
  assert.equal(league.clubs.length, 24);
  assert.equal(league.totalRounds, 22);
  assert.equal(league.matches.length, 264);

  for (let r = 1; r <= 22; r++) {
    league = completeCurrentRound(league);
  }
  assert.equal(league.status, 'offseason');
  assert.equal(league.champions.length, 1);
  assert.equal(league.secondDivisionChampions?.length, 1);

  const packed = packStateSnapshot(league);
  const byteSize = Buffer.byteLength(packed.json, 'utf8');
  assert.ok(
    byteSize < 350 * 1024,
    `24-club × 22-round Divisions snapshot must stay < 350 KiB (got ${(byteSize / 1024).toFixed(1)} KiB)`
  );

  // Round-trip lossless check
  const unpacked = unpackStateSnapshot(packed)!;
  assert.equal(unpacked.leagueStructure, 'divisions');
  assert.equal(unpacked.divisionSize, 12);
  assert.equal(unpacked.clubs.filter((c) => getClubDivision(c) === 1).length, 12);
  assert.equal(unpacked.clubs.filter((c) => getClubDivision(c) === 2).length, 12);
  assert.equal(unpacked.matches.filter((m) => getMatchDivision(m) === 2).length, 132);
  assert.equal(unpacked.secondDivisionChampions?.length, 1);

  // 2) Legacy migration preserves existing Firestore leagues seamlessly
  const legacyRaw = {
    ...createDemoLeagueState('u_leg_p1', 'Legacy', 'leg_p1'),
    leagueStructure: undefined,
    divisionSize: undefined,
    humanStartDivision: undefined,
    nationalCupEnabled: undefined,
    europeanCupEnabled: undefined,
    clubs: createDemoLeagueState('u_leg_p1', 'Legacy', 'leg_p1').clubs.map((c) => {
      const copy = { ...c };
      delete copy.division;
      delete copy.joinedSeason;
      return copy;
    }),
  } as unknown as LeagueState;
  const migrated = migrateLeagueState(legacyRaw);
  assert.equal(migrated.leagueStructure, 'draft');
  assert.equal(migrated.nationalCupEnabled, false);
  assert.equal(migrated.europeanCupEnabled, false);
  assert.ok(migrated.clubs.every((c) => c.division === 1 && c.joinedSeason === 1));

  // 3) SSR UI checks: LeagueTab (switcher + Palmarés Trophy), DashboardTab (trophy in offseason), LeagueModal (NO Cup/Europe toggles yet)
  const myClub = unpacked.clubs.find((c) => c.userId === 'u_pack24')!;
  const leagueTabHtml = renderToStaticMarkup(
    React.createElement(LeagueTab, {
      league: unpacked,
      myClub,
      isDemo: true,
      isAdmin: true,
      nowMs: Date.now(),
      onOpenMatch: () => {},
    })
  );
  assert.ok(leagueTabHtml.includes('1ª División') && leagueTabHtml.includes('2ª División'), 'LeagueTab must render 1ª/2ª División switcher');

  const dashHtml = renderToStaticMarkup(
    React.createElement(DashboardTab, {
      league: unpacked,
      myClub,
      isDemo: true,
      isAdmin: true,
      nowMs: Date.now(),
      onNavigate: () => {},
      onOpenMatch: () => {},
      onOpenLeagueAdmin: () => {},
    })
  );
  assert.ok(dashHtml.includes(LEAGUE_TROPHY_SPRITE_PATH), 'DashboardTab offseason banner must display pixel-art League Trophy');

  const modalHtml = renderToStaticMarkup(
    React.createElement(LeagueModal, {
      user: { uid: 'u_pack24', username: 'Rubén', email: null, avatarSeed: 'u_pack24', isDemo: true },
      leagues: [unpacked],
      activeLeague: unpacked,
      initialMode: 'create',
      onSelectLeague: () => {},
      onCreateLeague: () => {},
      onJoinByCode: async () => '',
      onApproveMember: () => {},
      onRemoveMember: () => {},
      onStartSeason: () => {},
      onClose: () => {},
    })
  );
  assert.ok(modalHtml.includes('Estructura de la Liga'), 'LeagueModal must show Estructura de la Liga selector');
  assert.ok(modalHtml.includes('Modo Divisiones'), 'LeagueModal must show Modo Divisiones option');
  assert.ok(
    !modalHtml.includes('Copa Nacional') && !modalHtml.includes('Competición Europea'),
    'Phase 1 UI must NOT expose Cup or European competition toggles yet'
  );
});

test('Phase 1 Offseason Bugfixes (1-4) — J18 full playerRatings (>=22) after syncCodec, Bot Summer Market deferred to startNextSeason (0 numeric "2"/"6" names), offseason Replay access & 0-0 Frame-0 zero-spoiler', () => {
  // 1) Simulate full 18-round Divisions season (10+10) into offseason
  let league = createNewLeagueLobby({
    leagueName: 'Liga Divisiones J18 QA',
    gameMode: 'arcade',
    leagueStructure: 'divisions',
    divisionSize: 10,
    humanStartDivision: 'first',
    maxTeams: 20,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_j18',
    managerName: 'Rubén',
    clubName: 'Real Final CF',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  league = startLeagueSeason(league);
  const myClubId = league.clubs.find((c) => c.userId === 'u_j18')!.id;

  // Record Bot player IDs during T1 BEFORE J18 closes
  const sampleBotClub = league.clubs.find((c) => c.isBot && getClubDivision(c) === 1)!;
  const botPlayerIdsBeforeJ18 = new Set(
    league.players.filter((p) => p.ownerClubId === sampleBotClub.id).map((p) => p.id)
  );

  for (let r = 1; r <= 18; r++) {
    league = completeCurrentRound(league);
  }
  assert.equal(league.status, 'offseason');
  assert.equal(league.currentSeason, 2);

  // Round-trip pack/unpack through syncCodec v4 in offseason
  const packedDiv = packStateSnapshot(league);
  const unpackedDiv = unpackStateSnapshot(packedDiv)!;
  const divBytes = Buffer.byteLength(packedDiv.json, 'utf8');
  assert.ok(divBytes < 350 * 1024, `20-club Divisions offseason snapshot must stay < 350 KiB (got ${(divBytes / 1024).toFixed(1)} KiB)`);

  // Bug 1 check: J18 matches preserve FULL >= 22 playerRatings + lineups + economics after syncCodec round-trip
  const myJ18Match = unpackedDiv.matches.find(
    (m) =>
      m.season === 1 &&
      m.round === 18 &&
      m.status === 'finished' &&
      (m.homeClubId === myClubId || m.awayClubId === myClubId)
  )!;
  assert.ok(myJ18Match, 'J18 match must remain persisted in league.matches during offseason');
  assert.ok(myJ18Match.analytics, 'J18 match must retain analytics in offseason');
  assert.ok(
    myJ18Match.analytics.playerRatings.length >= 22,
    `J18 must preserve >= 22 playerRatings in offseason (got ${myJ18Match.analytics.playerRatings.length})`
  );
  assert.ok(myJ18Match.lineups, 'J18 match must preserve exact lineups in offseason');

  // Also verify older rounds (e.g. J1..J16) ARE compacted (analytics undefined) so payloads stay tiny
  const myJ1Match = unpackedDiv.matches.find((m) => m.season === 1 && m.round === 1)!;
  assert.equal(myJ1Match.analytics, undefined, 'Older rounds (< J18) must still be compacted');

  // Verify 10-team single-division offseason payload with full J18 ratings STILL stays < 90 KiB
  let single10 = createNewLeagueLobby({
    leagueName: 'Liga 10x18 QA',
    gameMode: 'arcade',
    leagueStructure: 'draft',
    draftEnabled: false,
    maxTeams: 10,
    matchesPerDay: 1,
    marketSize: 16,
    adminId: 'u_s10',
    managerName: 'Rubén',
    clubName: 'Club Diez',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
  });
  single10 = startLeagueSeason(single10);
  for (let r = 1; r <= 18; r++) {
    single10 = completeCurrentRound(single10);
  }
  const packed10 = packStateSnapshot(single10);
  const bytes10 = Buffer.byteLength(packed10.json, 'utf8');
  assert.ok(
    bytes10 < 90 * 1024,
    `10-team × 18-round offseason snapshot with full J18 ratings must stay < 90 KiB (got ${(bytes10 / 1024).toFixed(1)} KiB)`
  );

  // Bug 2 check: Bot Summer Market did NOT run during J18 close — Bots keep their exact T1 players in offseason
  assert.equal(
    unpackedDiv.players.some((p) => p.id.startsWith('bsm_s')),
    false,
    'Bot Summer Market must NOT replace Bot rosters during J18 close / offseason'
  );
  const botSquadInOffseason = unpackedDiv.players.filter((p) => p.ownerClubId === sampleBotClub.id);
  const overlapCount = botSquadInOffseason.filter((p) => botPlayerIdsBeforeJ18.has(p.id)).length;
  assert.ok(
    overlapCount >= 11,
    `Bot club must retain its T1 players during offseason (found ${overlapCount} matching IDs)`
  );

  // Resolve participants + 2.5D pitch surnames on J18 match -> ZERO bare numeric fallbacks like "2" or "6"
  const j18HomeClub = unpackedDiv.clubs.find((c) => c.id === myJ18Match.homeClubId)!;
  const j18AwayClub = unpackedDiv.clubs.find((c) => c.id === myJ18Match.awayClubId)!;
  const j18HomePlayers = resolveMatchParticipantsForClub(myJ18Match, 'home', j18HomeClub, unpackedDiv.players);
  const j18AwayPlayers = resolveMatchParticipantsForClub(myJ18Match, 'away', j18AwayClub, unpackedDiv.players);
  assert.ok(j18HomePlayers.length >= 11 && j18AwayPlayers.length >= 11);
  for (const p of [...j18HomePlayers, ...j18AwayPlayers]) {
    assert.ok(
      !/^\d+$/.test(p.name.trim()) && p.name !== 'Jugador',
      `Every J18 participant must have a real name, got "${p.name}"`
    );
  }
  assert.equal(formatPitchSurname(undefined, 'UDA 2'), 'UDA', 'formatPitchSurname must strip bare numeric tokens');
  assert.equal(formatPitchSurname(undefined, 'RMA 6'), 'RMA', 'formatPitchSurname must strip bare numeric tokens');

  // Verify Bot Summer Market DOES run when starting T2 (`startLeagueSeason` from offseason)
  const startedT2 = startLeagueSeason(unpackedDiv);
  assert.equal(startedT2.status, 'active');
  assert.equal(startedT2.currentSeason, 2);
  assert.ok(
    startedT2.players.some((p) => p.id.startsWith('bsm_s2_')),
    'Bot Summer Market must execute cleanly on startLeagueSeason (offseason -> active T2)'
  );

  // Bug 3 check: Offseason Replay access in LeagueTab & DashboardTab before T2 starts
  const myClubOffseason = unpackedDiv.clubs.find((c) => c.id === myClubId)!;
  const dashOffseasonHtml = renderToStaticMarkup(
    React.createElement(DashboardTab, {
      league: unpackedDiv,
      myClub: myClubOffseason,
      isDemo: true,
      isAdmin: true,
      nowMs: Date.now(),
      onNavigate: () => {},
      onOpenMatch: () => {},
      onOpenLeagueAdmin: () => {},
    })
  );
  assert.ok(
    dashOffseasonHtml.includes('Diferido J18') && dashOffseasonHtml.includes('Resumen J18'),
    'DashboardTab offseason banner must expose direct Replay & Summary buttons for J18'
  );
  const leagueOffseasonHtml = renderToStaticMarkup(
    React.createElement(LeagueTab, {
      league: unpackedDiv,
      myClub: myClubOffseason,
      isDemo: true,
      isAdmin: true,
      nowMs: Date.now(),
      onOpenMatch: () => {},
    })
  );
  assert.ok(
    leagueOffseasonHtml.includes('Resumen Final Temporada 1') &&
      leagueOffseasonHtml.includes('Final T1'),
    'LeagueTab during offseason must show finished T1 recap instead of empty T2 calendar'
  );

  // Bug 4 check: ZERO spoiler in Frame 0 of MatchSimulatorModal for a finished 6 - 1 match
  const finishedSixOneMatch: MatchRecord = {
    ...myJ18Match,
    status: 'finished',
    homeScore: 6,
    awayScore: 1,
    forfeit: undefined,
  };
  for (const mode of ['broadcast', 'replay'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(MatchSimulatorModal, {
        match: finishedSixOneMatch,
        mode,
        homeClub: j18HomeClub,
        awayClub: j18AwayClub,
        homePlayers: j18HomePlayers,
        awayPlayers: j18AwayPlayers,
        homeRank: 1,
        awayRank: 5,
        currentRound: 18,
        myClubId,
        isDemo: true,
        isAdmin: true,
        isArcade: true,
        matchVisualMode: '25d',
        nowMs: Date.now(),
        onStartMatch: () => {},
        onAdjustLineup: () => {},
        onSettleRound: () => {},
        onClose: () => {},
      })
    );
    assert.ok(
      html.includes('data-testid="match-score">0 - 0<'),
      `MatchSimulatorModal in mode="${mode}" MUST render 0 - 0 on Frame 0 (zero spoiler of 6 - 1!)`
    );
    assert.ok(
      !html.includes('data-testid="match-score">6 - 1<') && !html.includes('Acta Final, Estadísticas y MVP'),
      `MatchSimulatorModal in mode="${mode}" must NEVER expose 6 - 1 or MatchSummaryView on Frame 0`
    );
  }

  // Neutral launching transition also renders 0 - 0 without leaking 6 - 1
  const launchingHtml = renderToStaticMarkup(
    React.createElement(MatchSimulatorModal, {
      match: finishedSixOneMatch,
      mode: 'default',
      homeClub: j18HomeClub,
      awayClub: j18AwayClub,
      homePlayers: j18HomePlayers,
      awayPlayers: j18AwayPlayers,
      homeRank: 1,
      awayRank: 5,
      currentRound: 18,
      myClubId,
      isDemo: true,
      isAdmin: true,
      isArcade: true,
      isLaunchingMatch: true,
      matchVisualMode: '25d',
      nowMs: Date.now(),
      onStartMatch: () => {},
      onAdjustLineup: () => {},
      onSettleRound: () => {},
      onClose: () => {},
    })
  );
  assert.ok(
    launchingHtml.includes('Preparando partido...') &&
      launchingHtml.includes('data-testid="match-score">0 - 0<') &&
      !launchingHtml.includes('data-testid="match-score">6 - 1<'),
    'Launching transition must show neutral "Preparando partido..." at 0 - 0 without leaking final score'
  );
});

test('Season Archive 1 — buildSeasonArchive captures complete Divisions (1ª & 2ª) and Draft seasons with exact standings, promos/relegs, rounds, goals & Pichichi', () => {
  // A) Divisions Mode (24 clubs = 12 + 12, 22 rounds)
  let divLeague = createNewLeagueLobby({
    leagueName: 'Liga Archivo Divisiones',
    adminId: 'u_arch_div',
    managerName: 'Rubén',
    clubName: 'Real Archivo',
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
    maxTeams: 24,
    matchesPerDay: 1,
    marketSize: 16,
    gameMode: 'arcade',
    leagueStructure: 'divisions',
    divisionSize: 12,
    humanStartDivision: 'first',
  });
  divLeague = startLeagueSeason(divLeague);
  let preClosePlayersDiv = divLeague.players;
  for (let r = 1; r <= 22; r++) {
    if (r === 22) preClosePlayersDiv = divLeague.players;
    divLeague = startCurrentRoundMatches(divLeague);
    divLeague = completeCurrentRound(divLeague);
  }
  assert.equal(divLeague.status, 'offseason');
  assert.equal(divLeague.currentSeason, 2);

  const divArchive = buildSeasonArchive(divLeague, 1_750_000_000_000, preClosePlayersDiv);
  assert.equal(divArchive.version, 1);
  assert.equal(divArchive.season, 1);
  assert.equal(divArchive.leagueStructure, 'divisions');
  assert.equal(divArchive.divisionSize, 12);
  assert.equal(divArchive.clubs.length, 24, 'All 24 clubs (12+12) must be archived');
  assert.equal(divArchive.clubs.filter((c) => c.division === 1).length, 12);
  assert.equal(divArchive.clubs.filter((c) => c.division === 2).length, 12);

  const st1 = divArchive.standings.filter((s) => s.division === 1);
  const st2 = divArchive.standings.filter((s) => s.division === 2);
  assert.equal(st1.length, 12);
  assert.equal(st2.length, 12);
  assert.equal(st1[0].zone, 'champion');
  assert.equal(st1[1].zone, 'europe');
  assert.equal(st1.filter((s) => s.zone === 'relegated').length, 3, '12-team 1ª Div has 3 relegations');
  assert.equal(st2[0].zone, 'champion');
  assert.equal(st2.filter((s) => s.zone === 'promoted').length, 2, 'Positions 2-3 in 2ª have promoted zone');
  assert.ok(divArchive.promotionsRelegations);
  assert.equal(divArchive.promotionsRelegations!.promotedClubIds.length, 3);
  assert.equal(divArchive.promotionsRelegations!.relegatedClubIds.length, 3);
  assert.deepEqual(
    divArchive.promotionsRelegations!.promotedClubIds,
    st2.slice(0, 3).map((r) => r.clubId)
  );
  assert.deepEqual(
    divArchive.promotionsRelegations!.relegatedClubIds,
    st1.slice(9).map((r) => r.clubId)
  );

  // Rounds & matches completeness
  assert.equal(divArchive.rounds.length, 22);
  const totalArchivedMatches = divArchive.rounds.reduce((sum, r) => sum + r.matches.length, 0);
  assert.equal(totalArchivedMatches, 22 * 12, '22 rounds × 12 matches = 264 archived matches');
  for (const r of divArchive.rounds) {
    for (const m of r.matches) {
      if (!m.forfeit) {
        assert.equal(
          m.goals.length,
          m.homeScore + m.awayScore,
          `Archived match ${m.id} goals count must equal homeScore + awayScore`
        );
      }
    }
  }

  // Top scorers per division (<= 25 each, descending)
  const sc1 = divArchive.topScorers.filter((s) => s.division === 1);
  const sc2 = divArchive.topScorers.filter((s) => s.division === 2);
  assert.ok(sc1.length > 0 && sc1.length <= 25);
  assert.ok(sc2.length > 0 && sc2.length <= 25);
  assert.ok(sc1[0].goals >= sc1[sc1.length - 1].goals);
  assert.ok(sc2[0].goals >= sc2[sc2.length - 1].goals);

  // Zero undefined values anywhere (Firestore tx.set compatibility)
  const assertNoUndefined = (val: unknown, path = 'root'): void => {
    if (val === undefined) throw new Error(`Found undefined at ${path}`);
    if (Array.isArray(val)) {
      val.forEach((item, idx) => assertNoUndefined(item, `${path}[${idx}]`));
    } else if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        assertNoUndefined(v, `${path}.${k}`);
      }
    }
  };
  assertNoUndefined(divArchive);

  // B) Franchise / Draft Mode (10 clubs, 18 rounds)
  let draftLeague = createDemoLeagueState('u_arch_dr', 'Rubén', 'arch_draft_seed');
  let preCloseDraftPlayers = draftLeague.players;
  for (let r = 1; r <= 18; r++) {
    if (r === 18) preCloseDraftPlayers = draftLeague.players;
    draftLeague = startCurrentRoundMatches(draftLeague);
    draftLeague = completeCurrentRound(draftLeague);
  }
  const draftArchive = buildSeasonArchive(draftLeague, 1_750_000_000_000, preCloseDraftPlayers);
  assert.equal(draftArchive.leagueStructure, 'draft');
  assert.equal(draftArchive.clubs.length, 10);
  assert.equal(draftArchive.standings.length, 10);
  assert.equal(draftArchive.standings[0].zone, 'champion');
  assert.equal(draftArchive.promotionsRelegations, undefined);
  assert.equal(draftArchive.rounds.length, 18);
  assert.equal(
    draftArchive.rounds.reduce((s, r) => s + r.matches.length, 0),
    90
  );
  assert.ok(draftArchive.topScorers.length > 0 && draftArchive.topScorers.length <= 25);
  assertNoUndefined(draftArchive);
});

test('Season Archive 2 — Firestore weight isolation: main league doc adds 0 bytes (<90 KiB / <350 KiB) & 24×22 SeasonArchive stays < 120 KiB', () => {
  // 10-team × 18-round main league doc remains < 90 KiB
  let lg10 = createDemoLeagueState('u_wt10', 'Rubén', 'wt_10_seed');
  for (let r = 1; r <= 18; r++) {
    lg10 = startCurrentRoundMatches(lg10);
    lg10 = completeCurrentRound(lg10);
  }
  const packed10 = packStateSnapshot(lg10);
  const bytes10 = Buffer.byteLength(packed10.json, 'utf8');
  assert.ok(bytes10 < 92_160, `10-team main league doc must stay < 90 KiB, got ${(bytes10 / 1024).toFixed(1)} KiB`);
  assert.ok(!packed10.json.includes('"seasonArchives"'), 'Main league doc must never embed seasonArchives');

  // 24-team × 22-round main league doc < 350 KiB AND SeasonArchive < 120 KiB
  let lg24 = createNewLeagueLobby({
    leagueName: 'Liga Peso 24',
    adminId: 'u_wt24',
    managerName: 'Admin',
    clubName: 'Atlético Peso',
    primaryColor: '#1D4ED8',
    secondaryColor: '#FEF08A',
    maxTeams: 24,
    matchesPerDay: 1,
    marketSize: 16,
    gameMode: 'arcade',
    leagueStructure: 'divisions',
    divisionSize: 12,
    humanStartDivision: 'first',
  });
  lg24 = startLeagueSeason(lg24);
  for (let r = 1; r <= 22; r++) {
    lg24 = startCurrentRoundMatches(lg24);
    lg24 = compactLeagueForStorage(completeCurrentRound(lg24));
  }
  const packed24 = packStateSnapshot(lg24);
  const bytes24 = Buffer.byteLength(packed24.json, 'utf8');
  assert.ok(bytes24 < 350 * 1024, `24-team main league doc must stay < 350 KiB, got ${(bytes24 / 1024).toFixed(1)} KiB`);

  const arch24 = buildSeasonArchive(lg24, 1_750_000_000_000);
  const archBytes = Buffer.byteLength(JSON.stringify(arch24), 'utf8');
  assert.ok(
    archBytes < 120 * 1024,
    `24-club × 22-round SeasonArchive must stay < 120 KiB, got ${(archBytes / 1024).toFixed(1)} KiB`
  );
});

test('Season Archive 3 — Demo multi-season persistence (T1, T2), memory cache hit, cleanup & legacy LeagueTab SSR fallback', async () => {
  clearAllDemoSeasonArchives();

  let lg = createNewLeagueLobby({
    leagueName: 'Demo Multi Temporada',
    adminId: 'u_demo_arch',
    managerName: 'Rubén',
    clubName: 'Real Histórico',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
    maxTeams: 20,
    matchesPerDay: 1,
    marketSize: 16,
    gameMode: 'arcade',
    leagueStructure: 'divisions',
    divisionSize: 10,
    humanStartDivision: 'first',
  });
  lg = startLeagueSeason(lg);
  // Simulate Season 1 and archive it
  for (let r = 1; r <= 18; r++) {
    lg = startCurrentRoundMatches(lg);
    lg = completeCurrentRound(lg);
  }
  const archT1 = buildSeasonArchive(lg, 1_750_000_000_000);
  saveDemoSeasonArchive(lg.id, archT1);

  // Start Season 2, simulate all 18 rounds, and archive Season 2
  lg = startLeagueSeason(lg);
  assert.equal(lg.currentSeason, 2);
  for (let r = 1; r <= 18; r++) {
    lg = startCurrentRoundMatches(lg);
    lg = completeCurrentRound(lg);
  }
  const archT2 = buildSeasonArchive(lg, 1_760_000_000_000);
  saveDemoSeasonArchive(lg.id, archT2);

  // Start Season 3 so T1 & T2 are historical and T3 is current
  lg = startLeagueSeason(lg);
  assert.equal(lg.currentSeason, 3);

  const fetchedT1 = await getSeasonArchive(lg.id, 1, true);
  const fetchedT2 = await getSeasonArchive(lg.id, 2, true);
  const fetchedMissing = await getSeasonArchive(lg.id, 99, true);
  assert.ok(fetchedT1 && fetchedT1.season === 1);
  assert.ok(fetchedT2 && fetchedT2.season === 2);
  assert.equal(fetchedMissing, null);
  assert.equal(getCachedSeasonArchive(lg.id, 1)?.season, 1, 'T1 must be served from memory cache');
  assert.equal(getCachedSeasonArchive(lg.id, 2)?.season, 2, 'T2 must be served from memory cache');

  // SSR render of LeagueTab viewing Archived T1 (no anti-spoiler veil, full standings + banner)
  const myClub = lg.clubs.find((c) => !c.isBot)!;
  const archivedHtml = renderToStaticMarkup(
    React.createElement(LeagueTab, {
      league: lg,
      myClub,
      isDemo: true,
      isAdmin: true,
      nowMs: Date.now(),
      spoilerFreeEnabled: true,
      spoilerProtectedRounds: new Set([1]),
      onOpenMatch: () => {},
      initialSelectedSeason: 1,
      preloadedArchive: fetchedT1,
    })
  );
  assert.ok(
    archivedHtml.includes('Archivo Histórico · Temporada 1') &&
      archivedHtml.includes('Volver a T3') &&
      archivedHtml.includes('data-testid="archive-standings-section"'),
    'LeagueTab must render historical archive banner and standings for T1'
  );
  assert.ok(
    !archivedHtml.includes('Clasificación oculta · Modo Sin Spoilers'),
    'Archived past seasons must NEVER be veiled by Anti-Spoiler shield'
  );

  // SSR render of legacy season without seasonArchive doc (null fallback using league.champions)
  const t1Champion = lg.champions.find((c) => c.season === 1)!;
  const legacyHtml = renderToStaticMarkup(
    React.createElement(LeagueTab, {
      league: lg,
      myClub,
      isDemo: false,
      isAdmin: true,
      nowMs: Date.now(),
      onOpenMatch: () => {},
      initialSelectedSeason: 1,
      preloadedArchive: null,
    })
  );
  assert.ok(
    legacyHtml.includes('data-testid="legacy-archive-fallback"') &&
      legacyHtml.includes(t1Champion.clubName) &&
      legacyHtml.includes('Archivo completo de jornadas y clasificación disponible para temporadas cerradas a partir de esta actualización'),
    'Legacy season without archive doc must gracefully render summary from league.champions'
  );

  // Cleanup verification
  clearLeagueSeasonArchiveCache(lg.id, true);
  assert.equal(getCachedSeasonArchive(lg.id, 1), undefined);
  clearAllDemoSeasonArchives();
});
