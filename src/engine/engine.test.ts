import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTrainingDeltaToPlayer,
  calculateDailyTrainingRanking,
  calculatePlayerTier,
  calculateProratedSalaryExpense,
  calculateProratedSponsorIncome,
  generateCpuOffer,
} from './calculations';
import {
  createDemoLeagueState,
  generateDailyMarketPlayers,
  generateInitialSquad,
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
  startCurrentRoundMatches,
  startLeagueSeason,
  togglePlayerForSale,
  upgradeClubStadium,
} from './leagueActions';
import {
  getSynchronizedMatchMinute,
  REAL_MATCH_DURATION_MS,
  simulateDeterministicMatch,
  TOTAL_MATCH_MINUTES,
} from './matchSimulator';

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

test('Initial squad generator outputs exactly 14 players with all positions and OVR strictly 40..65', () => {
  const squad = generateInitialSquad('club_test', 'seed_1');
  assert.equal(squad.length, 14);
  const positions = new Set(squad.map((p) => p.position));
  assert.ok(positions.has('POR'));
  assert.ok(positions.has('DEF'));
  assert.ok(positions.has('MED'));
  assert.ok(positions.has('DEL'));
  for (const p of squad) {
    assert.ok(p.ovr >= 40 && p.ovr <= 65, `Player ${p.name} OVR ${p.ovr} out of 40..65`);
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
    // c5 and c6 did not play -> tied at 0 points -> BOTH must get -1
  ];

  const ranking = calculateDailyTrainingRanking(humans, scores, '2026-12-02', 'regate');
  const byId = new Map(ranking.map((r) => [r.clubId, r]));

  assert.deepEqual({ m: byId.get('c1')?.mainDelta, o: byId.get('c1')?.otherDelta }, { m: 3, o: 1 });
  assert.deepEqual({ m: byId.get('c2')?.mainDelta, o: byId.get('c2')?.otherDelta }, { m: 2, o: 0 });
  assert.deepEqual({ m: byId.get('c3')?.mainDelta, o: byId.get('c3')?.otherDelta }, { m: 1, o: 0 });
  assert.deepEqual({ m: byId.get('c4')?.mainDelta, o: byId.get('c4')?.otherDelta }, { m: 0, o: 0 });
  assert.deepEqual({ m: byId.get('c5')?.mainDelta, o: byId.get('c5')?.otherDelta }, { m: -1, o: 0 });
  assert.deepEqual({ m: byId.get('c6')?.mainDelta, o: byId.get('c6')?.otherDelta }, { m: -1, o: 0 });

  // Verify stat update applies +3 to MED and +1 to DEL for 'regate'
  const squad = generateInitialSquad('c1', 'train_test');
  const med = squad.find((p) => p.position === 'MED')!;
  const del = squad.find((p) => p.position === 'DEL')!;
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

test('League creation, invite approval, bot fill to minimum 10 teams, and double round-robin calendar', () => {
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

  league = requestJoinLeague(league, 'u_friend', 'Laura', 'Atlético Café', '#B91C1C', '#FFFFFF');
  const pending = league.clubs.find((c) => c.status === 'pending')!;
  assert.ok(pending);

  league = approvePendingMember(league, pending.id);
  assert.equal(league.clubs.filter((c) => c.status === 'approved').length, 2);

  league = startLeagueSeason(league);
  assert.equal(league.status, 'active');
  assert.equal(league.clubs.length, 10); // 2 humans + 8 AI bots
  assert.equal(league.clubs.filter((c) => c.isBot).length, 8);
  assert.equal(league.totalRounds, 18); // (10 - 1) * 2
  assert.equal(league.matches.length, 90); // 5 matches/round * 18 rounds
  assert.equal(league.players.filter((p) => p.ownerClubId === null).length, 20);
});

test('Deterministic match simulation & 5-minute synchronization clock', () => {
  const demo = createDemoLeagueState('u1', 'Manager');
  const m = demo.matches[0];
  const home = demo.clubs.find((c) => c.id === m.homeClubId)!;
  const away = demo.clubs.find((c) => c.id === m.awayClubId)!;
  const hp = demo.players.filter((p) => p.ownerClubId === home.id);
  const ap = demo.players.filter((p) => p.ownerClubId === away.id);

  const runA = simulateDeterministicMatch(m, home, away, hp, ap);
  const runB = simulateDeterministicMatch(m, home, away, hp, ap);
  assert.equal(runA.homeScore, runB.homeScore);
  assert.equal(runA.awayScore, runB.awayScore);
  assert.equal(runA.timeline.length, runB.timeline.length);

  // Halfway through 5 real minutes -> minute 47
  const start = 1_000_000;
  assert.equal(getSynchronizedMatchMinute(start, start + REAL_MATCH_DURATION_MS / 2, 1), Math.floor(TOTAL_MATCH_MINUTES / 2));
  assert.equal(getSynchronizedMatchMinute(start, start + REAL_MATCH_DURATION_MS, 1), TOTAL_MATCH_MINUTES);
});

test('End-to-end market bids, CPU sale, stadium upgrade, training limit (max 3), and round settlement', () => {
  let league = createDemoLeagueState('u1', 'Rubén');
  const myClub = league.clubs[0];

  // Max 3 training attempts per day
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 120);
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 350);
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 210);
  league = recordMinigameAttempt(league, myClub.id, 'ataque', 999); // 4th ignored
  const atkScore = league.minigameScores.find(
    (s) => s.clubId === myClub.id && s.type === 'ataque' && s.date === league.activeDate
  )!;
  assert.equal(atkScore.attemptsUsed, 3);
  assert.equal(atkScore.bestScore, 350);

  // Training cutoff resolves and advances date
  const prevDate = league.activeDate;
  league = resolveDailyTrainingCutoff(league);
  assert.notEqual(league.activeDate, prevDate);

  // Market blind bid & resolution
  const freeAgent = league.players.find((p) => p.ownerClubId === null && p.marketValue < 3_000_000)!;
  const bidAmount = freeAgent.marketValue + 100_000;
  league = placeBlindMarketBid(league, myClub.id, freeAgent.id, bidAmount);
  league = resolveDailyMarketAndRotate(league);
  const bought = league.players.find((p) => p.id === freeAgent.id)!;
  assert.equal(bought.ownerClubId, myClub.id);

  // Sell a player to CPU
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

  // Upgrade stadium
  const lvlBefore = league.clubs.find((c) => c.id === myClub.id)!.stadiumLevel;
  league = upgradeClubStadium(league, myClub.id);
  assert.equal(league.clubs.find((c) => c.id === myClub.id)!.stadiumLevel, lvlBefore + 1);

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
