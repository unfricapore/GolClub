import type {
  Club,
  MatchAnalytics,
  MatchEconomicsBreakdown,
  MatchEvent,
  MatchPlayerRating,
  MatchRecord,
  MatchTeamStats,
  Mentality,
  Player,
  PlayerStats,
  Position,
} from '../types/game';
import {
  applyMatchPerformanceDeltaToPlayer,
  calculateAttendanceAndGateReceipts,
  calculateFanHappinessDelta,
  calculateProratedSalaryExpense,
  calculateProratedSponsorIncome,
  FORMATIONS,
  getEffectiveOvr,
  getMatchPerformanceStatChange,
  getPositionCompatibility,
  getPositionLine,
  getStatPriorityForPosition,
  getTierFromOvr,
  recordPlayerProgression,
  type PositionCompatibility,
} from './calculations';
import { createSeededRng } from './generators';

export const REAL_MATCH_DURATION_MS = 6 * 60 * 1000; // 6 real minutes (360s) = 94 match minutes (~3.83s/match min)
export const ARCADE_MATCH_DURATION_MS = 60 * 1000; // 1 real minute (60s) = 94 match minutes (~0.64s/match min)
export const TOTAL_MATCH_MINUTES = 94;

export interface MatchPerformanceChange {
  playerId: string;
  clubId: string;
  playerName: string;
  statKey: keyof PlayerStats;
  delta: number;
  ovrBefore: number;
  ovrAfter: number;
}

export interface StartingXISlot {
  slotIndex: number;
  slotPosition: Position;
  player: Player;
  compatibility: PositionCompatibility;
  effectiveOvr: number;
}

interface TeamRatings {
  atk: number;
  mid: number;
  def: number;
  gk: number;
  starters: Player[];
  outfield: Player[];
  attackers: Player[];
  defenders: Player[];
  keeper: Player | null;
  slotMultiplierByPlayerId: Map<string, number>;
}

function getMentalityMods(mentality: Mentality): { atk: number; def: number } {
  if (mentality === 'offensive') return { atk: 1.09, def: 0.92 };
  if (mentality === 'defensive') return { atk: 0.91, def: 1.09 };
  return { atk: 1.0, def: 1.0 };
}

export function getClubStartingXI(club: Club, clubPlayers: Player[]): Player[] {
  const byId = new Map(clubPlayers.map((p) => [p.id, p]));
  const ordered = club.tactics.starterIds
    .map((id) => byId.get(id))
    .filter((p): p is Player => Boolean(p));
  if (ordered.length >= 11) return ordered.slice(0, 11);
  const used = new Set(ordered.map((p) => p.id));
  const fill = clubPlayers
    .filter((p) => !used.has(p.id))
    .sort((a, b) => b.ovr - a.ovr);
  return [...ordered, ...fill].slice(0, 11);
}

export function getClubStartingXISlots(club: Club, clubPlayers: Player[]): StartingXISlot[] {
  const starters = getClubStartingXI(club, clubPlayers);
  const slots = FORMATIONS[club.tactics.formation].slots;
  return starters.map((player, idx) => {
    const slotPosition = slots[idx]?.position ?? player.position;
    const compatibility = getPositionCompatibility(player.position, slotPosition);
    const effectiveOvr = getEffectiveOvr(player, slotPosition);
    return {
      slotIndex: idx,
      slotPosition,
      player,
      compatibility,
      effectiveOvr,
    };
  });
}

export function computeTeamRatings(club: Club, clubPlayers: Player[], isHome: boolean): TeamRatings {
  const slotted = getClubStartingXISlots(club, clubPlayers);
  const active = slotted.map((s) => s.player);

  const staminaFactor = (p: Player) => 0.72 + (Math.max(10, p.stamina) / 100) * 0.28;
  const homeBonus = isHome ? 1.02 + (club.fanHappiness / 100) * 0.05 : 1.0;
  const mods = getMentalityMods(club.tactics.mentality);

  const avg = (list: StartingXISlot[], fn: (p: Player) => number, fallback: number) =>
    list.length === 0
      ? fallback
      : list.reduce(
          (acc, s) => acc + fn(s.player) * s.compatibility.multiplier * staminaFactor(s.player),
          0
        ) / list.length;

  const gks = slotted.filter((s) => getPositionLine(s.slotPosition) === 'POR');
  const defs = slotted.filter((s) => getPositionLine(s.slotPosition) === 'DEF');
  const meds = slotted.filter((s) => getPositionLine(s.slotPosition) === 'MED');
  const dels = slotted.filter((s) => getPositionLine(s.slotPosition) === 'DEL');

  const baseOvr = avg(slotted, (p) => p.ovr, 48);

  const atk =
    avg([...dels, ...meds], (p) => p.stats.atk * 0.65 + p.stats.dri * 0.35, baseOvr) *
    mods.atk *
    homeBonus;
  const mid =
    avg(meds.length ? meds : slotted, (p) => p.stats.pas * 0.55 + p.stats.dri * 0.45, baseOvr) *
    homeBonus;
  const def =
    avg(defs.length ? defs : slotted, (p) => p.stats.def * 0.75 + p.stats.pas * 0.25, baseOvr) *
    mods.def *
    homeBonus;
  const gk = avg(gks.length ? gks : slotted, (p) => p.stats.gk, baseOvr * 0.85) * homeBonus;

  const attackers = [...dels, ...meds].map((s) => s.player);
  const defenders = [...defs, ...meds].map((s) => s.player);
  const outfield = slotted.filter((s) => getPositionLine(s.slotPosition) !== 'POR').map((s) => s.player);
  const slotMultiplierByPlayerId = new Map(
    slotted.map((s) => [s.player.id, s.compatibility.multiplier])
  );

  return {
    atk,
    mid,
    def,
    gk,
    starters: active,
    outfield: outfield.length ? outfield : active,
    attackers: attackers.length ? attackers : active,
    defenders: defenders.length ? defenders : active,
    keeper: gks[0]?.player ?? active[0] ?? null,
    slotMultiplierByPlayerId,
  };
}

/**
 * Computes live or partial team statistics from a match timeline up to a given minute.
 */
export function computePartialMatchStats(
  timeline: MatchEvent[],
  upToMinute = TOTAL_MATCH_MINUTES
): { homeStats: MatchTeamStats; awayStats: MatchTeamStats } {
  const mkEmpty = (): MatchTeamStats => ({
    possessionPct: 50,
    shots: 0,
    shotsOnTarget: 0,
    fouls: 0,
    yellowCards: 0,
    redCards: 0,
    penaltiesWon: 0,
    penaltiesScored: 0,
    saves: 0,
  });

  const home = mkEmpty();
  const away = mkEmpty();
  let homeTicks = 0;
  let awayTicks = 0;

  for (const ev of timeline) {
    if (ev.minute > upToMinute) continue;
    if (ev.team === 'home') homeTicks++;
    else if (ev.team === 'away') awayTicks++;

    const side = ev.team === 'home' ? home : ev.team === 'away' ? away : null;
    const opp = ev.team === 'home' ? away : ev.team === 'away' ? home : null;
    if (!side || !opp) continue;

    switch (ev.kind) {
      case 'goal':
        side.shots += 1;
        side.shotsOnTarget += 1;
        break;
      case 'penalty_goal':
        side.shots += 1;
        side.shotsOnTarget += 1;
        side.penaltiesWon += 1;
        side.penaltiesScored += 1;
        break;
      case 'penalty_missed':
        side.shots += 1;
        side.penaltiesWon += 1;
        if (ev.keeperName) {
          side.shotsOnTarget += 1;
          opp.saves += 1;
        }
        break;
      case 'shot_saved':
        side.shots += 1;
        side.shotsOnTarget += 1;
        opp.saves += 1;
        break;
      case 'shot_missed':
        side.shots += 1;
        break;
      case 'yellow_card':
        side.yellowCards += 1;
        side.fouls += 1;
        break;
      case 'red_card':
        side.redCards += 1;
        if (ev.isSecondYellow) side.yellowCards += 1;
        side.fouls += 1;
        break;
      case 'foul':
        side.fouls += 1;
        break;
      default:
        break;
    }
  }

  const totalTicks = homeTicks + awayTicks;
  if (totalTicks > 0) {
    home.possessionPct = Math.max(25, Math.min(75, Math.round((homeTicks / totalTicks) * 100)));
    away.possessionPct = 100 - home.possessionPct;
  }

  return { homeStats: home, awayStats: away };
}

/**
 * Deterministically computes full post-match analytics (team stats, 11-player 0.0-10.0 ratings per side, MVP).
 * Works both during match generation and as a pure fallback for previously saved matches.
 */
export function computeMatchAnalytics(
  match: MatchRecord,
  homeClub: Club,
  awayClub: Club,
  homePlayers: Player[],
  awayPlayers: Player[]
): MatchAnalytics {
  const { homeStats, awayStats } = computePartialMatchStats(match.timeline, TOTAL_MATCH_MINUTES);
  const homeSlots = getClubStartingXISlots(homeClub, homePlayers);
  const awaySlots = getClubStartingXISlots(awayClub, awayPlayers);

  const ratingRng = createSeededRng(`ratings_${match.id}_s${match.season}_r${match.round}`);

  const buildClubRatings = (
    club: Club,
    xiSlots: StartingXISlot[],
    side: 'home' | 'away',
    goalsFor: number,
    goalsAgainst: number
  ): MatchPlayerRating[] => {
    const won = goalsFor > goalsAgainst;
    const lost = goalsFor < goalsAgainst;
    const cleanSheet = goalsAgainst === 0;

    return xiSlots.map(({ player: p, slotPosition, effectiveOvr }) => {
      let goals = 0;
      let penaltyGoals = 0;
      let assists = 0;
      let saves = 0;
      let yellowCards = 0;
      let redCard = false;
      let injured = false;
      let penaltyMissed = false;

      for (const ev of match.timeline) {
        if (ev.team === side) {
          if (ev.kind === 'goal' && ev.playerId === p.id) goals += 1;
          if (ev.kind === 'penalty_goal' && ev.playerId === p.id) {
            goals += 1;
            penaltyGoals += 1;
          }
          if (ev.kind === 'goal' && ev.assistPlayerId === p.id) assists += 1;
          if (ev.kind === 'penalty_missed' && ev.playerId === p.id) penaltyMissed = true;
          if (ev.kind === 'yellow_card' && ev.playerId === p.id) yellowCards += 1;
          if (ev.kind === 'red_card' && ev.playerId === p.id) {
            redCard = true;
            if (ev.isSecondYellow) yellowCards += 1;
          }
          if (ev.kind === 'injury' && ev.playerId === p.id) injured = true;
        } else if (ev.team !== 'neutral') {
          // Saves credited to opposing goalkeeper (player assigned to POR slot)
          if (
            (ev.kind === 'shot_saved' || (ev.kind === 'penalty_missed' && ev.keeperId)) &&
            (ev.keeperId === p.id || (slotPosition === 'POR' && ev.keeperName === p.name))
          ) {
            saves += 1;
          }
        }
      }

      // Base rating around 6.0 with small realistic effective OVR + match-flow jitter
      const jitter = (ratingRng() - 0.42) * 0.7;
      const ovrInfluence = ((effectiveOvr - 55) / 100) * 0.5;
      let score = 6.0 + jitter + ovrInfluence;

      if (won) score += 0.55;
      else if (lost) score -= 0.35;
      else score += 0.1;

      const openPlayGoals = goals - penaltyGoals;
      score += openPlayGoals * 1.15 + penaltyGoals * 0.85;
      score += assists * 0.7;
      score += Math.min(2.4, saves * 0.38);

      const slotLine = getPositionLine(slotPosition);
      if (slotLine === 'POR' || slotLine === 'DEF') {
        if (cleanSheet) score += 0.65;
        else score -= Math.min(1.6, goalsAgainst * 0.32);
      }

      score -= yellowCards * 0.35;
      if (redCard) score -= 1.45;
      if (penaltyMissed) score -= 0.85;
      if (injured) score -= 0.15;

      const clamped = Math.max(3.0, Math.min(10.0, score));
      const rounded = Math.round(clamped * 10) / 10;

      return {
        playerId: p.id,
        clubId: club.id,
        name: p.name,
        nationality: p.nationality,
        age: p.age,
        position: p.position,
        avatarSeed: p.avatarSeed,
        ovr: p.ovr,
        tier: getTierFromOvr(p.ovr),
        goals,
        assists,
        saves,
        yellowCards,
        redCard,
        injured,
        penaltyMissed,
        rating: rounded,
      };
    });
  };

  const homeRatings = buildClubRatings(homeClub, homeSlots, 'home', match.homeScore, match.awayScore);
  const awayRatings = buildClubRatings(awayClub, awaySlots, 'away', match.awayScore, match.homeScore);
  const allRatings = [...homeRatings, ...awayRatings];

  const winnerClubId =
    match.homeScore > match.awayScore
      ? homeClub.id
      : match.awayScore > match.homeScore
      ? awayClub.id
      : null;

  const sortedForMvp = [...allRatings].sort((a, b) => {
    if (b.rating !== a.rating) return b.rating - a.rating;
    const aWin = a.clubId === winnerClubId ? 1 : 0;
    const bWin = b.clubId === winnerClubId ? 1 : 0;
    if (bWin !== aWin) return bWin - aWin;
    if (b.goals !== a.goals) return b.goals - a.goals;
    if (b.assists !== a.assists) return b.assists - a.assists;
    return b.ovr - a.ovr;
  });

  return {
    homeStats,
    awayStats,
    playerRatings: allRatings,
    mvpPlayerId: sortedForMvp[0]?.playerId ?? '',
  };
}

/**
 * Deterministic match simulator: same inputs always produce identical timeline, score & analytics.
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

  const yellowSet = new Set<string>();
  const redSet = new Set<string>();
  const injuredSet = new Set<string>();

  const pickActive = (list: Player[], fallback: Player[]): Player | undefined => {
    const avail = list.filter((p) => !redSet.has(p.id) && !injuredSet.has(p.id));
    const pool = avail.length > 0 ? avail : fallback.filter((p) => !redSet.has(p.id));
    if (pool.length === 0) return fallback[0];
    return pool[Math.floor(rng() * pool.length)];
  };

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

    // Red-card numerical disadvantage slightly affects possession share
    const homeReds = homeR.starters.filter((p) => redSet.has(p.id)).length;
    const awayReds = awayR.starters.filter((p) => redSet.has(p.id)).length;
    const adjMidShare = Math.max(
      0.22,
      Math.min(0.78, homeMidShare + (awayReds - homeReds) * 0.07)
    );

    const homeHasBall = rng() < adjMidShare * 0.92 + 0.04;
    const attackingTeam: 'home' | 'away' = homeHasBall ? 'home' : 'away';
    const defendingTeam: 'home' | 'away' = homeHasBall ? 'away' : 'home';
    const atkR = homeHasBall ? homeR : awayR;
    const defR = homeHasBall ? awayR : homeR;
    const atkClub = homeHasBall ? homeClub : awayClub;
    const defClub = homeHasBall ? awayClub : homeClub;

    const dir = homeHasBall ? 1 : -1;
    const zoneShift = (0.18 + rng() * 0.42) * dir;
    ballZone = Math.max(-0.92, Math.min(0.92, ballZone * 0.45 + zoneShift));
    const ballY = 0.18 + rng() * 0.64;

    const chanceProb = 0.088 + Math.max(-0.03, Math.min(0.05, (atkR.atk - defR.def) / 360));
    const roll = rng();

    if (roll < 0.0022) {
      // Rare Penalty kick (~18-20% of matches)
      const taker = pickActive(atkR.attackers, atkR.starters);
      const keeper = defR.keeper;
      const takerName = taker?.name ?? atkClub.shortName;
      const keeperName = keeper?.name ?? `Portero ${defClub.shortName}`;
      const takerMult = taker ? (atkR.slotMultiplierByPlayerId.get(taker.id) ?? 1) : 1;
      const keeperMult = keeper ? (defR.slotMultiplierByPlayerId.get(keeper.id) ?? 1) : 1;
      const effTakerAtk = (taker?.stats.atk ?? 60) * takerMult;
      const effKeeperGk = (keeper?.stats.gk ?? 58) * keeperMult;
      const convProb = Math.max(0.64, Math.min(0.88, 0.76 + (effTakerAtk - effKeeperGk) / 220));

      if (rng() < convProb) {
        if (homeHasBall) homeScore++;
        else awayScore++;
        timeline.push({
          minute,
          kind: 'penalty_goal',
          team: attackingTeam,
          ballZone: dir * 0.95,
          ballY: 0.46 + rng() * 0.08,
          playerId: taker?.id,
          playerName: takerName,
          keeperId: keeper?.id,
          keeperName,
          isPenalty: true,
          text: `¡PENALTI Y GOL! ${takerName} engaña a ${keeperName} desde los once metros (${homeScore}-${awayScore}).`,
          homeScore,
          awayScore,
        });
        ballZone = 0;
      } else {
        const saved = rng() < 0.68;
        timeline.push({
          minute,
          kind: 'penalty_missed',
          team: attackingTeam,
          ballZone: dir * 0.9,
          ballY: 0.4 + rng() * 0.2,
          playerId: taker?.id,
          playerName: takerName,
          keeperId: saved ? keeper?.id : undefined,
          keeperName: saved ? keeperName : undefined,
          isPenalty: true,
          text: saved
            ? `¡PENALTI PARADO! ${keeperName} adivina las intenciones de ${takerName} y evita el gol.`
            : `¡PENALTI FALLADO! ${takerName} estrella su lanzamiento contra la madera.`,
          homeScore,
          awayScore,
        });
      }
    } else if (roll < chanceProb) {
      const shooter = pickActive(atkR.attackers, atkR.starters);
      const keeper = defR.keeper;
      const shooterName = shooter?.name ?? atkClub.shortName;
      const keeperName = keeper?.name ?? `Portero ${defClub.shortName}`;

      const shooterMult = shooter ? (atkR.slotMultiplierByPlayerId.get(shooter.id) ?? 1) : 1;
      const effShooterAtk = (shooter?.stats.atk ?? 55) * shooterMult;
      const shotQuality = (atkR.atk + effShooterAtk) / 2;
      const defenseWall = defR.def * 0.45 + defR.gk * 0.55;
      const goalProb = Math.max(0.14, Math.min(0.45, 0.25 + (shotQuality - defenseWall) / 145));
      const outcomeRoll = rng();

      if (outcomeRoll < goalProb) {
        if (homeHasBall) homeScore++;
        else awayScore++;

        // Pick realistic assistant (~72% of open-play goals)
        const assistCandidates = atkR.outfield.filter((p) => p.id !== shooter?.id && !redSet.has(p.id));
        const assister =
          assistCandidates.length > 0 && rng() < 0.72
            ? assistCandidates[Math.floor(rng() * assistCandidates.length)]
            : undefined;

        timeline.push({
          minute,
          kind: 'goal',
          team: attackingTeam,
          ballZone: dir * 0.96,
          ballY: 0.42 + rng() * 0.16,
          playerId: shooter?.id,
          playerName: shooterName,
          assistPlayerId: assister?.id,
          assistPlayerName: assister?.name,
          keeperId: keeper?.id,
          keeperName,
          text: assister
            ? `¡GOL de ${atkClub.clubName}! ${shooterName} define tras gran asistencia de ${assister.name} (${homeScore}-${awayScore}).`
            : `¡GOL de ${atkClub.clubName}! ${shooterName} define con precisión imparable (${homeScore}-${awayScore}).`,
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
          keeperId: keeper?.id,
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
    } else if (roll < chanceProb + 0.024) {
      // Disciplinary card (yellow, second yellow -> red, or rare straight red)
      const offender = pickActive(defR.defenders, defR.outfield);
      const offenderName = offender?.name ?? defClub.shortName;
      const straightRed = rng() < 0.05 && redSet.size < 2;

      if (offender && (straightRed || yellowSet.has(offender.id)) && redSet.size < 3) {
        const isSecond = yellowSet.has(offender.id);
        redSet.add(offender.id);
        timeline.push({
          minute,
          kind: 'red_card',
          team: defendingTeam,
          ballZone,
          ballY,
          playerId: offender.id,
          playerName: offenderName,
          isSecondYellow: isSecond,
          text: isSecond
            ? `¡Segunda amarilla y ROJA para ${offenderName} (${defClub.shortName})! Su equipo queda con uno menos.`
            : `¡TARJETA ROJA directa para ${offenderName} (${defClub.shortName}) por entrada muy dura!`,
          homeScore,
          awayScore,
        });
      } else {
        if (offender) yellowSet.add(offender.id);
        timeline.push({
          minute,
          kind: 'yellow_card',
          team: defendingTeam,
          ballZone,
          ballY,
          playerId: offender?.id,
          playerName: offenderName,
          text: `Tarjeta amarilla para ${offenderName} (${defClub.shortName}) por cortar la contra.`,
          homeScore,
          awayScore,
        });
      }
    } else if (roll < chanceProb + 0.0255 && injuredSet.size < 1 && minute > 15 && minute < 85) {
      // Occasional injury (~10-12% of matches)
      const hurt = pickActive(atkR.outfield, atkR.starters);
      if (hurt) {
        injuredSet.add(hurt.id);
        timeline.push({
          minute,
          kind: 'injury',
          team: attackingTeam,
          ballZone,
          ballY,
          playerId: hurt.id,
          playerName: hurt.name,
          text: `Lesión muscular de ${hurt.name} (${atkClub.shortName}). Recibe asistencia en la banda.`,
          homeScore,
          awayScore,
        });
      }
    } else if (roll < chanceProb + 0.115) {
      // Tactical foul (tracks team foul stats cleanly)
      const offender = pickActive(defR.defenders, defR.outfield);
      timeline.push({
        minute,
        kind: 'foul',
        team: defendingTeam,
        ballZone,
        ballY,
        playerId: offender?.id,
        playerName: offender?.name ?? defClub.shortName,
        text: `Falta táctica de ${offender?.name ?? defClub.shortName} en la medular.`,
        homeScore,
        awayScore,
      });
    } else {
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

  const baseRecord: MatchRecord = {
    ...match,
    status: 'live',
    homeScore,
    awayScore,
    timeline,
  };

  const analytics = computeMatchAnalytics(
    baseRecord,
    homeClub,
    awayClub,
    homePlayers,
    awayPlayers
  );

  return {
    ...baseRecord,
    analytics,
  };
}

/**
 * Computes the synchronized match minute for all clients from match start timestamp.
 * 1x speed = 6 real minutes (360s) for 94 game minutes (~3.83s per match minute, ~15.7 match min / real min).
 */
export function getSynchronizedMatchMinute(
  startMs: number,
  nowMs: number,
  speedMultiplier = 1,
  durationMs = REAL_MATCH_DURATION_MS
): number {
  const safeDuration = Math.max(1000, durationMs);
  const elapsedMs = Math.max(0, (nowMs - startMs) * speedMultiplier);
  const ratio = Math.min(1, elapsedMs / safeDuration);
  return Math.floor(ratio * TOTAL_MATCH_MINUTES);
}

/**
 * Settles a finished match: gate receipts (home), prorated sponsors, prorated salaries,
 * fan happiness, standings, stamina drain/recovery, and (in Arcade Mode) performance-based stat evolution.
 */
export function applyMatchSettlement(
  match: MatchRecord,
  clubs: Club[],
  players: Player[],
  totalRounds: number,
  options?: { applyPerformanceStats?: boolean }
): {
  updatedMatch: MatchRecord;
  updatedClubs: Club[];
  updatedPlayers: Player[];
  performanceChanges: MatchPerformanceChange[];
} {
  const home = clubs.find((c) => c.id === match.homeClubId);
  const away = clubs.find((c) => c.id === match.awayClubId);
  if (!home || !away) {
    return {
      updatedMatch: { ...match, status: 'finished' },
      updatedClubs: clubs,
      updatedPlayers: players,
      performanceChanges: [],
    };
  }

  const homeOutcome: 'win' | 'draw' | 'loss' =
    match.homeScore > match.awayScore ? 'win' : match.homeScore === match.awayScore ? 'draw' : 'loss';
  const awayOutcome: 'win' | 'draw' | 'loss' =
    match.awayScore > match.homeScore ? 'win' : match.awayScore === match.homeScore ? 'draw' : 'loss';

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

  const analytics =
    match.analytics ?? computeMatchAnalytics(match, home, away, homePlayers, awayPlayers);

  // Build performance-based stat deltas for Arcade Mode (replaces daily minigame training)
  const perfDeltaByPlayerId = new Map<
    string,
    { statKey: keyof PlayerStats; delta: number; rating: number }
  >();
  if (options?.applyPerformanceStats) {
    for (const r of analytics.playerRatings) {
      const change = getMatchPerformanceStatChange(
        r.rating,
        r.position,
        r.playerId === analytics.mvpPlayerId
      );
      if (change) {
        perfDeltaByPlayerId.set(r.playerId, { ...change, rating: r.rating });
      }
    }
  }

  // Stamina drain for starters (-14), recovery for bench (+18), plus optional Arcade performance stats
  const starterIds = new Set([...home.tactics.starterIds, ...away.tactics.starterIds]);
  const involvedClubIds = new Set([home.id, away.id]);
  const performanceChanges: MatchPerformanceChange[] = [];

  const updatedPlayers = players.map((p) => {
    if (!p.ownerClubId || !involvedClubIds.has(p.ownerClubId)) return p;
    const staminaDelta = starterIds.has(p.id) ? -14 : 18;
    let nextPlayer: Player = {
      ...p,
      stamina: Math.max(25, Math.min(100, p.stamina + staminaDelta)),
    };

    const perfChange = perfDeltaByPlayerId.get(p.id);
    if (perfChange) {
      const ovrBefore = nextPlayer.ovr;
      const evolvedRaw = applyMatchPerformanceDeltaToPlayer(
        nextPlayer,
        perfChange.statKey,
        perfChange.delta
      );
      const evolved = recordPlayerProgression(nextPlayer, evolvedRaw, {
        season: match.season,
        round: match.round,
        source: 'match',
        statKey: perfChange.statKey,
        matchRating: perfChange.rating,
      });
      const statKeys: (keyof PlayerStats)[] = [
        perfChange.statKey,
        ...getStatPriorityForPosition(nextPlayer.position).filter((k) => k !== perfChange.statKey),
      ];
      for (const statKey of statKeys) {
        const appliedDelta = evolved.stats[statKey] - nextPlayer.stats[statKey];
        if (appliedDelta !== 0) {
          performanceChanges.push({
            playerId: p.id,
            clubId: p.ownerClubId,
            playerName: p.name,
            statKey,
            delta: appliedDelta,
            ovrBefore,
            ovrAfter: evolved.ovr,
          });
        }
      }
      nextPlayer = evolved;
    }

    return nextPlayer;
  });

  return {
    updatedMatch: {
      ...match,
      status: 'finished',
      analytics,
      economics: { home: homeEcon, away: awayEcon },
    },
    updatedClubs,
    updatedPlayers,
    performanceChanges,
  };
}
