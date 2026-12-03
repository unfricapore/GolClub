import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_POSITIONS,
  applyTrainingDeltaToPlayer,
  calculateDailyTrainingRanking,
  calculateMarketValue,
  calculatePlayerTier,
  calculateProratedSalaryExpense,
  calculateProratedSponsorIncome,
  calculateSeasonSalary,
  DEFAULT_INITIAL_BUDGET,
  formatExactMoney,
  formatMoneyInputValue,
  generateCpuOffer,
  getClubAvailableBidBudget,
  getEffectiveOvr,
  getEffectiveTeamOvr,
  getOutOfPositionTooltip,
  getPositionCompatibility,
  getPositionLine,
  isValidPosition,
  migrateLeagueState,
  parseFormattedMoneyInput,
  POSITION_TACTICAL_ORDER,
} from './calculations';
import {
  buildAutoLineup,
  createDemoLeagueState,
  createSeededRng,
  generateDailyMarketPlayers,
  generateInitialSquad,
  generatePlayerForTargetOvr,
  generateRoundRobinSchedule,
} from './generators';
import {
  approvePendingMember,
  completeCurrentRound,
  createNewLeagueLobby,
  placeBlindMarketBid,
  recordMinigameAttempt,
  requestJoinLeague,
  resolveDailyMarketAndRotate,
  resolveDailyTrainingCutoff,
  respondCpuOffer,
  sendDirectTransferOffer,
  startCurrentRoundMatches,
  startLeagueSeason,
  togglePlayerForSale,
  upgradeClubStadium,
} from './leagueActions';
import {
  computeTeamRatings,
  getSynchronizedMatchMinute,
  REAL_MATCH_DURATION_MS,
  simulateDeterministicMatch,
  TOTAL_MATCH_MINUTES,
} from './matchSimulator';
import type { LeagueState, Position } from '../types/game';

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

test('Initial squad generator outputs 14 players covering all 12 specific positions with OVR strictly 40..65', () => {
  const squad = generateInitialSquad('club_test', 'seed_1');
  assert.equal(squad.length, 14);
  const positions = new Set(squad.map((p) => p.position));
  for (const pos of ALL_POSITIONS) {
    assert.ok(positions.has(pos), `Initial squad missing specific position ${pos}`);
  }
  const lines = new Set(squad.map((p) => getPositionLine(p.position)));
  assert.deepEqual(lines, new Set(['POR', 'DEF', 'MED', 'DEL']));
  for (const p of squad) {
    assert.ok(p.ovr >= 40 && p.ovr <= 65, `Player ${p.name} OVR ${p.ovr} out of 40..65`);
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

test('Daily training ranking applies +3/+1, +2, +1, 0 and shared -1 penalty on 0-point ties (bots excluded)', () => {
  const humans = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
  const scores = [
    { clubId: 'c1', date: '2026-12-02', type: 'regate' as const, bestScore: 500, attemptsUsed: 3 },
    { clubId: 'c2', date: '2026-12-02', type: 'regate' as const, bestScore: 400, attemptsUsed: 2 },
    { clubId: 'c3', date: '2026-12-02', type: 'regate' as const, bestScore: 300, attemptsUsed: 1 },
    { clubId: 'c4', date: '2026-12-02', type: 'regate' as const, bestScore: 200, attemptsUsed: 1 },
  ];

  const ranking = calculateDailyTrainingRanking(humans, scores, '2026-12-02', 'regate');
  const byId = new Map(ranking.map((r) => [r.clubId, r]));

  assert.deepEqual({ m: byId.get('c1')?.mainDelta, o: byId.get('c1')?.otherDelta }, { m: 3, o: 1 });
  assert.deepEqual({ m: byId.get('c2')?.mainDelta, o: byId.get('c2')?.otherDelta }, { m: 2, o: 0 });
  assert.deepEqual({ m: byId.get('c3')?.mainDelta, o: byId.get('c3')?.otherDelta }, { m: 1, o: 0 });
  assert.deepEqual({ m: byId.get('c4')?.mainDelta, o: byId.get('c4')?.otherDelta }, { m: 0, o: 0 });
  assert.deepEqual({ m: byId.get('c5')?.mainDelta, o: byId.get('c5')?.otherDelta }, { m: -1, o: 0 });
  assert.deepEqual({ m: byId.get('c6')?.mainDelta, o: byId.get('c6')?.otherDelta }, { m: -1, o: 0 });

  // Verify stat update applies +3 to MED-line (MCO/MC) and +1 to DEL-line (DC) for 'regate'
  const squad = generateInitialSquad('c1', 'train_test');
  const med = squad.find((p) => getPositionLine(p.position) === 'MED')!;
  const del = squad.find((p) => getPositionLine(p.position) === 'DEL')!;
  const boostedMed = applyTrainingDeltaToPlayer(med, 'regate', 3, 1);
  const boostedDel = applyTrainingDeltaToPlayer(del, 'regate', 3, 1);
  assert.equal(boostedMed.stats.dri, Math.min(99, med.stats.dri + 3));
  assert.equal(boostedDel.stats.dri, Math.min(99, del.stats.dri + 1));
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
  assert.equal(league.clubs.length, 10);
  assert.equal(league.clubs.filter((c) => c.isBot).length, 8);
  assert.equal(league.totalRounds, 18);
  assert.equal(league.matches.length, 90);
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

  // Max 3 training attempts per day
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 120);
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 350);
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 210);
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 999);
  const atkScore = league.minigameScores.find(
    (s) => s.clubId === myClub.id && s.type === 'ataque' && s.date === league.activeDate
  )!;
  assert.equal(atkScore.attemptsUsed, 3);
  assert.equal(atkScore.bestScore, 350);

  // Snapshot bot stats before training cutoff -> organic Bot training should improve Bots
  const botClubs = league.clubs.filter((c) => c.isBot);
  const botStatSumBefore = league.players
    .filter((p) => botClubs.some((b) => b.id === p.ownerClubId))
    .reduce((acc, p) => acc + p.stats.atk + p.stats.def + p.stats.gk + p.stats.pas + p.stats.dri, 0);

  const prevDate = league.activeDate;
  league = resolveDailyTrainingCutoff(league);
  assert.notEqual(league.activeDate, prevDate);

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

  // Sell a player to CPU -> logged in transferHistory as cpu_sale
  const sellable = league.players.find((p) => p.ownerClubId === myClub.id)!;
  league = togglePlayerForSale(league, myClub.id, sellable.id);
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

  // Direct transfer to a rival bot -> logged in transferHistory as direct_transfer
  const rivalBot = league.clubs.find((c) => c.isBot)!;
  const rivalPlayer = league.players
    .filter((p) => p.ownerClubId === rivalBot.id)
    .sort((a, b) => a.marketValue - b.marketValue)[0];
  const offerAmt = Math.round((rivalPlayer.marketValue * 1.2) / 10_000) * 10_000;
  league = sendDirectTransferOffer(league, myClub.id, rivalBot.id, rivalPlayer.id, offerAmt);
  assert.ok(
    league.transferHistory.some(
      (t) =>
        t.kind === 'direct_transfer' &&
        t.fromClubId === rivalBot.id &&
        t.toClubId === myClub.id &&
        t.playerId === rivalPlayer.id
    ),
    'Direct transfer must be logged in transferHistory'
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
