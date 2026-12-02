import type {
  Club,
  MatchEconomicsBreakdown,
  MatchEvent,
  MatchRecord,
  Mentality,
  Player,
} from '../types/game';
import {
  calculateAttendanceAndGateReceipts,
  calculateFanHappinessDelta,
  calculateProratedSalaryExpense,
  calculateProratedSponsorIncome,
} from './calculations';
import { createSeededRng } from './generators';

export const REAL_MATCH_DURATION_MS = 9 * 60 * 1000; // 9 real minutes = 94 match minutes (~10 min/real min)
export const TOTAL_MATCH_MINUTES = 94;

interface TeamRatings {
  atk: number;
  mid: number;
  def: number;
  gk: number;
  attackers: Player[];
  keeper: Player | null;
}

function getMentalityMods(mentality: Mentality): { atk: number; def: number } {
  if (mentality === 'offensive') return { atk: 1.09, def: 0.92 };
  if (mentality === 'defensive') return { atk: 0.91, def: 1.09 };
  return { atk: 1.0, def: 1.0 };
}

export function computeTeamRatings(club: Club, clubPlayers: Player[], isHome: boolean): TeamRatings {
  const starterSet = new Set(club.tactics.starterIds);
  const starters = clubPlayers.filter((p) => starterSet.has(p.id));
  const active = starters.length >= 7 ? starters : clubPlayers.slice(0, 11);

  const staminaFactor = (p: Player) => 0.72 + (Math.max(10, p.stamina) / 100) * 0.28;
  const homeBonus = isHome ? 1.02 + (club.fanHappiness / 100) * 0.05 : 1.0;
  const mods = getMentalityMods(club.tactics.mentality);

  const avg = (list: Player[], fn: (p: Player) => number, fallback: number) =>
    list.length === 0
      ? fallback
      : list.reduce((acc, p) => acc + fn(p) * staminaFactor(p), 0) / list.length;

  const gks = active.filter((p) => p.position === 'POR');
  const defs = active.filter((p) => p.position === 'DEF');
  const meds = active.filter((p) => p.position === 'MED');
  const dels = active.filter((p) => p.position === 'DEL');

  const baseOvr = avg(active, (p) => p.ovr, 48);

  const atk = avg([...dels, ...meds], (p) => p.stats.atk * 0.65 + p.stats.dri * 0.35, baseOvr) * mods.atk * homeBonus;
  const mid = avg(meds.length ? meds : active, (p) => p.stats.pas * 0.55 + p.stats.dri * 0.45, baseOvr) * homeBonus;
  const def = avg(defs.length ? defs : active, (p) => p.stats.def * 0.75 + p.stats.pas * 0.25, baseOvr) * mods.def * homeBonus;
  const gk = avg(gks.length ? gks : active, (p) => p.stats.gk, baseOvr * 0.85) * homeBonus;

  const attackers = [...dels, ...meds];
  return {
    atk,
    mid,
    def,
    gk,
    attackers: attackers.length ? attackers : active,
    keeper: gks[0] ?? active[0] ?? null,
  };
}

/**
 * Deterministic match simulator: same inputs always produce identical timeline & final score.
 */
export function simulateDeterministicMatch(
  match: MatchRecord,
  homeClub: Club,
  awayClub: Club,
  homePlayers: Player[],
  awayPlayers: Player[]
): MatchRecord {
  const rng = createSeededRng(
    `match_${match.id}_s${match.season}_r${match.round}_${homeClub.id}_${awayClub.id}`
  );
  const homeR = computeTeamRatings(homeClub, homePlayers, true);
  const awayR = computeTeamRatings(awayClub, awayPlayers, false);

  const timeline: MatchEvent[] = [];
  let homeScore = 0;
  let awayScore = 0;
  let ballZone = 0;

  timeline.push({
    minute: 0,
    kind: 'kickoff',
    team: 'neutral',
    ballZone: 0,
    ballY: 0.5,
    text: `¡Arranca el partido! ${homeClub.clubName} recibe a ${awayClub.clubName}.`,
    homeScore: 0,
    awayScore: 0,
  });

  const homeMidShare = homeR.mid / (homeR.mid + awayR.mid);

  for (let minute = 1; minute <= TOTAL_MATCH_MINUTES; minute++) {
    if (minute === 46) {
      timeline.push({
        minute: 45,
        kind: 'halftime',
        team: 'neutral',
        ballZone: 0,
        ballY: 0.5,
        text: `Descanso en el estadio. Marcador: ${homeClub.shortName} ${homeScore} - ${awayScore} ${awayClub.shortName}.`,
        homeScore,
        awayScore,
      });
    }

    const homeHasBall = rng() < homeMidShare * 0.92 + 0.04;
    const attackingTeam: 'home' | 'away' = homeHasBall ? 'home' : 'away';
    const atkR = homeHasBall ? homeR : awayR;
    const defR = homeHasBall ? awayR : homeR;
    const atkClub = homeHasBall ? homeClub : awayClub;
    const defClub = homeHasBall ? awayClub : homeClub;

    const dir = homeHasBall ? 1 : -1;
    const zoneShift = (0.18 + rng() * 0.42) * dir;
    ballZone = Math.max(-0.92, Math.min(0.92, ballZone * 0.45 + zoneShift));
    const ballY = 0.18 + rng() * 0.64;

    // Chance generation (~12% per minute -> ~10-12 key moments per match)
    const chanceProb = 0.085 + Math.max(-0.03, Math.min(0.05, (atkR.atk - defR.def) / 380));
    const roll = rng();

    if (roll < chanceProb) {
      const shooter = atkR.attackers[Math.floor(rng() * atkR.attackers.length)];
      const keeper = defR.keeper;
      const shooterName = shooter?.name ?? atkClub.shortName;
      const keeperName = keeper?.name ?? `Portero ${defClub.shortName}`;

      const shotQuality = (atkR.atk + (shooter?.stats.atk ?? 55)) / 2;
      const defenseWall = (defR.def * 0.45 + defR.gk * 0.55);
      const goalProb = Math.max(0.14, Math.min(0.46, 0.26 + (shotQuality - defenseWall) / 140));
      const outcomeRoll = rng();

      if (outcomeRoll < goalProb) {
        if (homeHasBall) homeScore++;
        else awayScore++;
        timeline.push({
          minute,
          kind: 'goal',
          team: attackingTeam,
          ballZone: dir * 0.96,
          ballY: 0.42 + rng() * 0.16,
          playerId: shooter?.id,
          playerName: shooterName,
          keeperName,
          text: `¡GOL de ${atkClub.clubName}! ${shooterName} define con precisión imparable (${homeScore}-${awayScore}).`,
          homeScore,
          awayScore,
        });
        ballZone = 0;
      } else if (outcomeRoll < goalProb + 0.44) {
        timeline.push({
          minute,
          kind: 'shot_saved',
          team: attackingTeam,
          ballZone: dir * 0.88,
          ballY: 0.38 + rng() * 0.24,
          playerId: shooter?.id,
          playerName: shooterName,
          keeperName,
          text: `¡Paradón de ${keeperName}! Desvía el remate peligroso de ${shooterName}.`,
          homeScore,
          awayScore,
        });
      } else {
        timeline.push({
          minute,
          kind: 'shot_missed',
          team: attackingTeam,
          ballZone: dir * 0.86,
          ballY: rng() > 0.5 ? 0.24 : 0.76,
          playerId: shooter?.id,
          playerName: shooterName,
          text: `Ocasión clara de ${shooterName} (${atkClub.shortName}), el disparo roza el poste.`,
          homeScore,
          awayScore,
        });
      }
    } else if (roll < chanceProb + 0.022) {
      const defenderList = defR.attackers;
      const offender = defenderList[Math.floor(rng() * defenderList.length)];
      timeline.push({
        minute,
        kind: 'yellow_card',
        team: attackingTeam === 'home' ? 'away' : 'home',
        ballZone,
        ballY,
        playerId: offender?.id,
        playerName: offender?.name ?? defClub.shortName,
        text: `Tarjeta amarilla para ${offender?.name ?? defClub.shortName} por cortar la contra.`,
        homeScore,
        awayScore,
      });
    } else {
      // Quiet possession frame for smooth 2D zone movement
      timeline.push({
        minute,
        kind: 'possession',
        team: attackingTeam,
        ballZone,
        ballY,
        text: `${atkClub.shortName} mueve el balón en ${Math.abs(ballZone) < 0.3 ? 'mediocampo' : ballZone * dir > 0 ? 'campo rival' : 'salida propia'}.`,
        homeScore,
        awayScore,
      });
    }
  }

  timeline.push({
    minute: TOTAL_MATCH_MINUTES,
    kind: 'fulltime',
    team: 'neutral',
    ballZone: 0,
    ballY: 0.5,
    text: `¡Final del partido! ${homeClub.clubName} ${homeScore} - ${awayScore} ${awayClub.clubName}.`,
    homeScore,
    awayScore,
  });

  return {
    ...match,
    status: 'live',
    homeScore,
    awayScore,
    timeline,
  };
}

/**
 * Computes the synchronized match minute for all clients from match start timestamp.
 * 1x speed = 9 real minutes (540s) for 94 game minutes (~5.74s per match minute, ~10 match min / real min).
 */
export function getSynchronizedMatchMinute(
  startMs: number,
  nowMs: number,
  speedMultiplier = 1
): number {
  const elapsedMs = Math.max(0, (nowMs - startMs) * speedMultiplier);
  const ratio = Math.min(1, elapsedMs / REAL_MATCH_DURATION_MS);
  return Math.floor(ratio * TOTAL_MATCH_MINUTES);
}

/**
 * Settles a finished match: gate receipts (home), prorated sponsors, prorated salaries,
 * fan happiness, standings, and stamina drain/recovery.
 */
export function applyMatchSettlement(
  match: MatchRecord,
  clubs: Club[],
  players: Player[],
  totalRounds: number
): {
  updatedMatch: MatchRecord;
  updatedClubs: Club[];
  updatedPlayers: Player[];
} {
  const home = clubs.find((c) => c.id === match.homeClubId);
  const away = clubs.find((c) => c.id === match.awayClubId);
  if (!home || !away) {
    return { updatedMatch: { ...match, status: 'finished' }, updatedClubs: clubs, updatedPlayers: players };
  }

  const homeOutcome: 'win' | 'draw' | 'loss' =
    match.homeScore > match.awayScore ? 'win' : match.homeScore === match.awayScore ? 'draw' : 'loss';
  const awayOutcome: 'win' | 'draw' | 'loss' =
    match.awayScore > match.homeScore ? 'win' : match.homeScore === match.awayScore ? 'draw' : 'loss';

  const homePlayers = players.filter((p) => p.ownerClubId === home.id);
  const awayPlayers = players.filter((p) => p.ownerClubId === away.id);

  const homeGate = calculateAttendanceAndGateReceipts(
    home.stadiumLevel,
    home.ticketPrice,
    home.fanHappiness
  );
  const homeSponsor = calculateProratedSponsorIncome(home.sponsors, totalRounds);
  const homeSalary = calculateProratedSalaryExpense(homePlayers, totalRounds);
  const homeHappyDelta = calculateFanHappinessDelta(homeOutcome, home.ticketPrice, true);

  const awaySponsor = calculateProratedSponsorIncome(away.sponsors, totalRounds);
  const awaySalary = calculateProratedSalaryExpense(awayPlayers, totalRounds);
  const awayHappyDelta = calculateFanHappinessDelta(awayOutcome, away.ticketPrice, false);

  const homeEcon: MatchEconomicsBreakdown = {
    clubId: home.id,
    gateReceipts: homeGate.gateReceipts,
    attendance: homeGate.attendance,
    sponsorIncome: homeSponsor,
    salaryExpense: homeSalary,
    netBalance: homeGate.gateReceipts + homeSponsor - homeSalary,
    fanHappinessDelta: homeHappyDelta,
  };

  const awayEcon: MatchEconomicsBreakdown = {
    clubId: away.id,
    gateReceipts: 0,
    attendance: 0,
    sponsorIncome: awaySponsor,
    salaryExpense: awaySalary,
    netBalance: awaySponsor - awaySalary,
    fanHappinessDelta: awayHappyDelta,
  };

  const updateStanding = (club: Club, gf: number, ga: number, econ: MatchEconomicsBreakdown): Club => {
    const win = gf > ga ? 1 : 0;
    const draw = gf === ga ? 1 : 0;
    const loss = gf < ga ? 1 : 0;
    return {
      ...club,
      budget: Math.round(club.budget + econ.netBalance),
      fanHappiness: Math.max(0, Math.min(100, club.fanHappiness + econ.fanHappinessDelta)),
      standing: {
        played: club.standing.played + 1,
        wins: club.standing.wins + win,
        draws: club.standing.draws + draw,
        losses: club.standing.losses + loss,
        goalsFor: club.standing.goalsFor + gf,
        goalsAgainst: club.standing.goalsAgainst + ga,
        points: club.standing.points + win * 3 + draw,
      },
    };
  };

  const updatedClubs = clubs.map((c) => {
    if (c.id === home.id) return updateStanding(c, match.homeScore, match.awayScore, homeEcon);
    if (c.id === away.id) return updateStanding(c, match.awayScore, match.homeScore, awayEcon);
    return c;
  });

  // Stamina drain for starters (-14), recovery for bench (+18)
  const starterIds = new Set([...home.tactics.starterIds, ...away.tactics.starterIds]);
  const involvedClubIds = new Set([home.id, away.id]);
  const updatedPlayers = players.map((p) => {
    if (!p.ownerClubId || !involvedClubIds.has(p.ownerClubId)) return p;
    const delta = starterIds.has(p.id) ? -14 : 18;
    return {
      ...p,
      stamina: Math.max(25, Math.min(100, p.stamina + delta)),
    };
  });

  return {
    updatedMatch: {
      ...match,
      status: 'finished',
      economics: { home: homeEcon, away: awayEcon },
    },
    updatedClubs,
    updatedPlayers,
  };
}
