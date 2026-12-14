import type { Club, MatchEvent, MatchRecord, Player } from '../types/game';
import { createSeededRng } from './generators';

/**
 * ============================================================================
 * GOLCLUB — DETERMINISTIC VISUAL CHANCES ENRICHER (0 BYTES IN FIRESTORE)
 * ============================================================================
 * Enriches any MatchRecord timeline on the fly when opening the Match Center
 * (Live or Replay) using an independent derived sub-seed (`_chances`):
 * - NEVER touches `simulateDeterministicMatch` PRNG or persisted stats/scores.
 * - NEVER gets written to Firestore (`syncCodec.ts` stays 0 bytes heavier).
 * - Adds 5..9 suspenseful non-goal chances coherent with the match's `shots`
 *   and `shotsOnTarget` (paradones, palos/largueros, ocasiones claras, córners
 *   y faltas frontales) so every match feels alive and unpredictable.
 */

export type VisualChanceKind =
  | 'chance_saved'
  | 'woodwork'
  | 'chance_missed'
  | 'corner'
  | 'free_kick';

export interface VisualMatchEvent extends MatchEvent {
  visualKind?: VisualChanceKind;
  isVisualDerived?: boolean;
}

const SAVE_LINES = [
  (shooter: string, keeper: string) =>
    `¡PARADÓN de ${keeper}! Voló a la escuadra para desviar el latigazo de ${shooter}.`,
  (shooter: string, keeper: string) =>
    `¡Mano salvadora de ${keeper}! ${shooter} ya cantaba el gol dentro del área.`,
  (shooter: string, keeper: string) =>
    `¡Qué reflejos de ${keeper}! Blocaje felino abajo ante el disparo raso de ${shooter}.`,
];

const WOODWORK_LINES = [
  (shooter: string) =>
    `¡AL PALO! ${shooter} estrella un zapatazo en la madera y el estadio contiene el aliento.`,
  (shooter: string) =>
    `¡AL LARGUERO! El disparo con rosca de ${shooter} sacude el travesaño.`,
];

const MISS_LINES = [
  (shooter: string) =>
    `¡Uy! Ocasión clarísima de ${shooter}, su remate cruzado se marcha rozando el poste.`,
  (shooter: string) =>
    `${shooter} arma el disparo desde la frontal y el balón pasa a centímetros de la escuadra.`,
];

const CORNER_LINES = [
  (clubName: string, taker: string) =>
    `Córner peligroso a favor de ${clubName}. ${taker} la pone cerrada al primer palo.`,
  (clubName: string, taker: string) =>
    `Saque de esquina para ${clubName}: ${taker} busca el remate aéreo en el punto de penalti.`,
];

const FREE_KICK_LINES = [
  (clubName: string, taker: string) =>
    `Falta frontal muy peligrosa para ${clubName}. ${taker} coloca el balón ante la barrera.`,
  (clubName: string, taker: string) =>
    `Oportunidad a balón parado para ${clubName}: ${taker} perfila un disparo por encima de la barrera.`,
];

function pickTeamActor(
  club: Club,
  players: Player[],
  rng: () => number,
  preferAttackers: boolean
): Player | undefined {
  const starterSet = new Set(club.tactics.starterIds);
  const starters = players.filter((p) => starterSet.has(p.id) && p.position !== 'POR');
  const pool = starters.length > 0 ? starters : players.filter((p) => p.position !== 'POR');
  if (pool.length === 0) return players[0];
  if (!preferAttackers) {
    return pool[Math.floor(rng() * pool.length)];
  }
  const attackers = pool.filter(
    (p) =>
      p.position === 'DC' ||
      p.position === 'EI' ||
      p.position === 'ED' ||
      p.position === 'MCO' ||
      p.position === 'MI' ||
      p.position === 'MD'
  );
  const weighted = attackers.length > 0 && rng() < 0.78 ? attackers : pool;
  return weighted[Math.floor(rng() * weighted.length)];
}

function pickTeamKeeper(club: Club, players: Player[]): Player | undefined {
  const firstId = club.tactics.starterIds[0];
  return (
    players.find((p) => p.id === firstId) ??
    players.find((p) => p.position === 'POR') ??
    players[0]
  );
}

/**
 * Deterministically enriches `baseTimeline` with 5..9 visual suspense events
 * (`chance_saved`, `woodwork`, `chance_missed`, `corner`, `free_kick`) aligned
 * with the match's persisted shots/shotsOnTarget while strictly avoiding collisions
 * with real goals, cards, injuries, halftime, or fulltime.
 */
export function buildEnrichedVisualTimeline(
  match: MatchRecord,
  baseTimeline: MatchEvent[],
  homeClub: Club,
  awayClub: Club,
  homePlayers: Player[],
  awayPlayers: Player[]
): VisualMatchEvent[] {
  if (match.forfeit || baseTimeline.length === 0) {
    return baseTimeline.map((e) => ({ ...e }));
  }

  const rng = createSeededRng(`${match.id}_s${match.season}_r${match.round}_chances`);

  // Collect busy minutes where major persisted events already happen (+/- 1 min buffer)
  const majorMinutes = new Set<number>([0, 1, 44, 45, 46, 91, 92, 93, 94]);
  let existingNonGoalSaves = 0;
  for (const ev of baseTimeline) {
    if (
      ev.kind === 'goal' ||
      ev.kind === 'penalty_goal' ||
      ev.kind === 'penalty_missed' ||
      ev.kind === 'red_card' ||
      ev.kind === 'yellow_card' ||
      ev.kind === 'injury' ||
      ev.kind === 'substitution' ||
      ev.kind === 'halftime' ||
      ev.kind === 'fulltime'
    ) {
      majorMinutes.add(ev.minute);
      majorMinutes.add(ev.minute - 1);
      majorMinutes.add(ev.minute + 1);
    } else if (ev.kind === 'shot_saved') {
      majorMinutes.add(ev.minute);
      existingNonGoalSaves++;
    }
  }

  const homeStats = match.analytics?.homeStats;
  const awayStats = match.analytics?.awayStats;
  const homeTotalShots = homeStats?.shots ?? Math.max(4, match.homeScore + 4);
  const awayTotalShots = awayStats?.shots ?? Math.max(4, match.awayScore + 4);
  const homeOnTarget = homeStats?.shotsOnTarget ?? Math.max(2, match.homeScore + 2);
  const awayOnTarget = awayStats?.shotsOnTarget ?? Math.max(2, match.awayScore + 2);

  const homeNonGoalShots = Math.max(2, homeTotalShots - match.homeScore);
  const awayNonGoalShots = Math.max(2, awayTotalShots - match.awayScore);
  const homeNonGoalSaved = Math.max(1, homeOnTarget - match.homeScore);
  const awayNonGoalSaved = Math.max(1, awayOnTarget - match.awayScore);

  // Target 5..9 total non-goal suspense moments across the 90 minutes (proportional to shot volume)
  const rawTotal = Math.round((homeNonGoalShots + awayNonGoalShots) * 0.45);
  const targetCount = Math.max(5, Math.min(9, rawTotal - Math.min(2, existingNonGoalSaves)));

  const homeShare = homeNonGoalShots / Math.max(1, homeNonGoalShots + awayNonGoalShots);
  const homeKeeper = pickTeamKeeper(homeClub, homePlayers);
  const awayKeeper = pickTeamKeeper(awayClub, awayPlayers);

  // Build candidate free minutes spread across both halves
  const candidateMinutes: number[] = [];
  for (let m = 4; m <= 89; m++) {
    if (!majorMinutes.has(m)) candidateMinutes.push(m);
  }

  // Pick well-spaced minutes deterministically
  const chosenMinutes: number[] = [];
  const step = Math.max(4, Math.floor(82 / Math.max(1, targetCount)));
  for (let i = 0; i < targetCount && candidateMinutes.length > 0; i++) {
    const ideal = 6 + i * step + Math.floor((rng() - 0.5) * Math.min(6, step - 1));
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let j = 0; j < candidateMinutes.length; j++) {
      const m = candidateMinutes[j];
      const tooClose = chosenMinutes.some((cm) => Math.abs(cm - m) < 3);
      if (tooClose) continue;
      const dist = Math.abs(m - ideal);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = j;
      }
    }
    const picked = candidateMinutes[bestIdx];
    if (picked !== undefined && !chosenMinutes.some((cm) => Math.abs(cm - picked) < 3)) {
      chosenMinutes.push(picked);
      candidateMinutes.splice(bestIdx, 1);
    }
  }
  chosenMinutes.sort((a, b) => a - b);

  // Helper to get running score strictly BEFORE minute `m` from persisted timeline
  const scoreAtMinute = (minute: number): { homeScore: number; awayScore: number } => {
    let hs = 0;
    let as = 0;
    for (const ev of baseTimeline) {
      if (ev.minute <= minute) {
        hs = ev.homeScore;
        as = ev.awayScore;
      } else {
        break;
      }
    }
    return { homeScore: hs, awayScore: as };
  };

  let woodworkUsed = 0;
  let cornersUsed = 0;
  let freeKicksUsed = 0;
  const derivedEvents: VisualMatchEvent[] = [];

  for (const minute of chosenMinutes) {
    const isHome = rng() < homeShare;
    const team: 'home' | 'away' = isHome ? 'home' : 'away';
    const atkClub = isHome ? homeClub : awayClub;
    const atkPlayers = isHome ? homePlayers : awayPlayers;
    const defKeeper = isHome ? awayKeeper : homeKeeper;

    const shooter = pickTeamActor(atkClub, atkPlayers, rng, true);
    const shooterName = shooter?.name ?? atkClub.shortName;
    const keeperName = defKeeper?.name ?? 'el portero';

    // Decide chance kind respecting shotsOnTarget coherence
    const onTargetRatio = isHome
      ? homeNonGoalSaved / Math.max(1, homeNonGoalShots)
      : awayNonGoalSaved / Math.max(1, awayNonGoalShots);

    const roll = rng();
    let visualKind: VisualChanceKind;
    if (roll < Math.min(0.45, onTargetRatio * 0.65)) {
      visualKind = 'chance_saved';
    } else if (roll < 0.58 && woodworkUsed < 2) {
      visualKind = 'woodwork';
      woodworkUsed++;
    } else if (roll < 0.74 && cornersUsed < 2) {
      visualKind = 'corner';
      cornersUsed++;
    } else if (roll < 0.86 && freeKicksUsed < 2) {
      visualKind = 'free_kick';
      freeKicksUsed++;
    } else {
      visualKind = 'chance_missed';
    }

    const { homeScore, awayScore } = scoreAtMinute(minute);
    const ballZone = isHome ? 0.82 + rng() * 0.14 : -(0.82 + rng() * 0.14);
    const ballY =
      visualKind === 'corner'
        ? rng() < 0.5
          ? 0.08
          : 0.92
        : visualKind === 'free_kick'
          ? 0.34 + rng() * 0.32
          : 0.28 + rng() * 0.44;

    let text = '';
    let baseKind: MatchEvent['kind'] = 'shot_missed';
    if (visualKind === 'chance_saved') {
      baseKind = 'shot_saved';
      text = SAVE_LINES[Math.floor(rng() * SAVE_LINES.length)](shooterName, keeperName);
    } else if (visualKind === 'woodwork') {
      baseKind = 'shot_missed';
      text = WOODWORK_LINES[Math.floor(rng() * WOODWORK_LINES.length)](shooterName);
    } else if (visualKind === 'corner') {
      baseKind = 'possession';
      text = CORNER_LINES[Math.floor(rng() * CORNER_LINES.length)](atkClub.clubName, shooterName);
    } else if (visualKind === 'free_kick') {
      baseKind = 'foul';
      text = FREE_KICK_LINES[Math.floor(rng() * FREE_KICK_LINES.length)](atkClub.clubName, shooterName);
    } else {
      baseKind = 'shot_missed';
      text = MISS_LINES[Math.floor(rng() * MISS_LINES.length)](shooterName);
    }

    derivedEvents.push({
      minute,
      kind: baseKind,
      visualKind,
      isVisualDerived: true,
      team,
      ballZone,
      ballY,
      playerId: shooter?.id,
      playerName: shooterName,
      keeperId: visualKind === 'chance_saved' ? defKeeper?.id : undefined,
      keeperName: visualKind === 'chance_saved' ? keeperName : undefined,
      text,
      homeScore,
      awayScore,
    });
  }

  // Merge cleanly without removing persisted major events; replace ambient possession on same minute if needed
  const derivedByMin = new Map<number, VisualMatchEvent>();
  for (const d of derivedEvents) derivedByMin.set(d.minute, d);

  const merged: VisualMatchEvent[] = [];
  for (const ev of baseTimeline) {
    if (ev.kind === 'possession' && derivedByMin.has(ev.minute)) {
      continue;
    }
    merged.push({ ...ev });
  }
  for (const d of derivedEvents) {
    merged.push(d);
  }

  merged.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    const rank = (e: VisualMatchEvent) => {
      if (e.kind === 'kickoff') return 0;
      if (e.kind === 'halftime') return 1;
      if (e.kind === 'fulltime') return 9;
      return e.isVisualDerived ? 3 : 4;
    };
    return rank(a) - rank(b);
  });

  return merged;
}
