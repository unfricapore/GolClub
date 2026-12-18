import type { Club, MatchEvent, MatchRecord, Player } from '../types/game';
import { createSeededRng } from './generators';
import { getPositionLine } from './calculations';

/**
 * ============================================================================
 * FOOTBITO — DETERMINISTIC VISUAL CHANCES ENRICHER (0 BYTES IN FIRESTORE)
 * ============================================================================
 * Enriches any MatchRecord timeline on the fly when opening the Match Center
 * (Live or Replay) using an independent derived sub-seed (`_chances`):
 * - NEVER touches `simulateDeterministicMatch` PRNG or persisted stats/scores.
 * - NEVER gets written to Firestore (`syncCodec.ts` stays 0 bytes heavier).
 * - Adds 5..9 suspenseful non-goal chances coherent with the match's `shots`
 *   and `shotsOnTarget` (paradones, palos/largueros, ocasiones claras, córners
 *   y faltas frontales) strictly respecting substitutions & red cards at every
 *   minute (`getActivePlayersAtMinute`).
 * - Deterministically classifies ~15%–22% of real non-penalty goals as set-piece
 *   goals (`corner_goal` / `free_kick_goal`) so corners & free kicks carry real
 *   goal suspense in the 2.5D broadcast without altering match scores.
 */

export type VisualChanceKind =
  | 'chance_saved'
  | 'woodwork'
  | 'chance_missed'
  | 'corner'
  | 'free_kick';

export type SetPieceGoalKind = 'corner_goal' | 'free_kick_goal';

export interface VisualMatchEvent extends MatchEvent {
  visualKind?: VisualChanceKind;
  /** Purely visual classification for ~15-22% of real non-penalty goals (0 score impact) */
  setPieceGoalKind?: SetPieceGoalKind;
  isVisualDerived?: boolean;
}

export interface ActiveLineupAtMinute {
  slots: (Player | null)[];
  slotIds: (string | null)[];
  activePlayers: Player[];
  activeOutfield: Player[];
  activeKeeper: Player | undefined;
  inactiveIds: Set<string>;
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

/**
 * Reconstructs the exact 11 on-pitch players (slots 0..10), active goalkeeper,
 * active outfielders, and excluded (subbed-off or sent-off) player IDs for `team`
 * at a given `minute` by processing all substitutions, forced injuries, and red
 * cards chronologically up to `minute`.
 */
export function getActivePlayersAtMinute(
  timeline: MatchEvent[],
  club: Club,
  clubPlayers: Player[],
  team: 'home' | 'away',
  minute: number,
  startingLineupIds?: (string | null)[]
): ActiveLineupAtMinute {
  const byId = new Map(clubPlayers.map((p) => [p.id, p]));
  const baseIds: (string | null)[] = startingLineupIds
    ? Array.from({ length: 11 }, (_, i) => startingLineupIds[i] ?? null)
    : Array.from({ length: 11 }, (_, i) => club.tactics.starterIds[i] ?? null);

  const slotIds: (string | null)[] = [...baseIds];
  const inactiveIds = new Set<string>();

  const findSlotIndex = (ev: MatchEvent): number => {
    if (typeof ev.slotIndex === 'number' && ev.slotIndex >= 0 && ev.slotIndex < 11) {
      return ev.slotIndex;
    }
    if (ev.playerId) {
      const idx = slotIds.indexOf(ev.playerId);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  for (const ev of timeline) {
    if (ev.minute > minute) continue;
    if (ev.team !== team) continue;

    if (ev.kind === 'red_card') {
      if (ev.playerId) inactiveIds.add(ev.playerId);
      const idx = findSlotIndex(ev);
      if (idx >= 0) slotIds[idx] = null;
    } else if (ev.kind === 'injury' && ev.forcedSub) {
      if (ev.playerId) inactiveIds.add(ev.playerId);
      const idx = findSlotIndex(ev);
      if (idx >= 0) slotIds[idx] = null;
    } else if (ev.kind === 'substitution') {
      if (ev.playerId) inactiveIds.add(ev.playerId);
      const idx = findSlotIndex(ev);
      if (ev.subInPlayerId) {
        inactiveIds.delete(ev.subInPlayerId);
        if (idx >= 0) {
          slotIds[idx] = ev.subInPlayerId;
        } else {
          const emptyIdx = slotIds.indexOf(null);
          if (emptyIdx >= 0) slotIds[emptyIdx] = ev.subInPlayerId;
        }
      }
    }
  }

  const slots: (Player | null)[] = slotIds.map((id) =>
    id && !inactiveIds.has(id) ? byId.get(id) ?? null : null
  );
  const activePlayers = slots.filter((p): p is Player => p !== null);
  const activeKeeper =
    slots[0] ??
    activePlayers.find((p) => p.position === 'POR') ??
    activePlayers[0];
  const activeOutfieldRaw = slots
    .slice(1)
    .filter((p): p is Player => p !== null && p.id !== activeKeeper?.id);
  const activeOutfield =
    activeOutfieldRaw.length > 0
      ? activeOutfieldRaw
      : activePlayers.filter((p) => p.id !== activeKeeper?.id);

  return {
    slots,
    slotIds,
    activePlayers,
    activeOutfield,
    activeKeeper,
    inactiveIds,
  };
}

function pickWeightedVisualActor(
  active: ActiveLineupAtMinute,
  rng: () => number,
  preferAttackers: boolean
): Player | undefined {
  const pool = active.activeOutfield.length > 0 ? active.activeOutfield : active.activePlayers;
  if (pool.length === 0) return undefined;
  if (!preferAttackers) {
    return pool[Math.floor(rng() * pool.length)];
  }
  const forwards = pool.filter(
    (p) => p.position === 'DC' || p.position === 'EI' || p.position === 'ED'
  );
  const attackingMids = pool.filter(
    (p) => p.position === 'MCO' || p.position === 'MI' || p.position === 'MD'
  );
  const r = rng();
  if (forwards.length > 0 && r < 0.62) {
    return forwards[Math.floor(rng() * forwards.length)];
  }
  if (attackingMids.length > 0 && r < 0.86) {
    return attackingMids[Math.floor(rng() * attackingMids.length)];
  }
  return pool[Math.floor(rng() * pool.length)];
}

function pickVisualSetPieceTaker(
  active: ActiveLineupAtMinute,
  rng: () => number,
  excludeId?: string
): Player | undefined {
  const pool = active.activeOutfield.filter((p) => p.id !== excludeId);
  if (pool.length === 0) return active.activeOutfield[0] ?? active.activePlayers[0];
  const specialists = pool.filter(
    (p) =>
      p.position === 'MCO' ||
      p.position === 'MI' ||
      p.position === 'MD' ||
      p.position === 'EI' ||
      p.position === 'ED' ||
      p.position === 'MC'
  );
  const targetPool = specialists.length > 0 && rng() < 0.85 ? specialists : pool;
  return targetPool[Math.floor(rng() * targetPool.length)];
}

/**
 * Deterministically classifies ~15-22% of real non-penalty goals as `corner_goal`
 * or `free_kick_goal` based on scorer position & visual sub-seed (never alters score!).
 */
function classifySetPieceGoal(
  ev: MatchEvent,
  scorer: Player | undefined,
  rng: () => number
): SetPieceGoalKind | undefined {
  if (ev.kind !== 'goal' || ev.isPenalty) return undefined;
  const pos = scorer?.position;
  const line = pos ? getPositionLine(pos) : 'DEL';

  let cornerProb = 0.12;
  let fkProb = 0.05;

  if (line === 'DEF' || pos === 'MCD') {
    // Center backs & holding mids score predominantly from corners
    cornerProb = 0.42;
    fkProb = 0.04;
  } else if (pos === 'MCO' || pos === 'MI' || pos === 'MD' || pos === 'MC') {
    cornerProb = ev.assistPlayerId ? 0.11 : 0.06;
    fkProb = ev.assistPlayerId ? 0.08 : 0.18;
  } else if (pos === 'EI' || pos === 'ED') {
    cornerProb = ev.assistPlayerId ? 0.1 : 0.06;
    fkProb = ev.assistPlayerId ? 0.08 : 0.14;
  } else if (pos === 'DC') {
    cornerProb = ev.assistPlayerId ? 0.14 : 0.08;
    fkProb = ev.assistPlayerId ? 0.02 : 0.06;
  }

  const roll = rng();
  if (roll < cornerProb) return 'corner_goal';
  if (roll < cornerProb + fkProb) return 'free_kick_goal';
  return undefined;
}

/**
 * Deterministically enriches `baseTimeline` with:
 * 1. 5..9 visual suspense events (`chance_saved`, `woodwork`, `chance_missed`, `corner`,
 *    `free_kick`) strictly choosing from players actively on the pitch at each minute.
 * 2. ~15–22% visual set-piece goal classification (`corner_goal`, `free_kick_goal`) on
 *    real non-penalty goals (0 impact on score, stats, or persisted MatchRecord).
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
  const spGoalRng = createSeededRng(`${match.id}_s${match.season}_r${match.round}_spgoals`);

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
    const defTeam: 'home' | 'away' = isHome ? 'away' : 'home';
    const atkClub = isHome ? homeClub : awayClub;
    const defClub = isHome ? awayClub : homeClub;
    const atkPlayers = isHome ? homePlayers : awayPlayers;
    const defPlayers = isHome ? awayPlayers : homePlayers;

    // Strictly resolve active on-pitch players at `minute` (respecting all subs & red cards!)
    const atkActive = getActivePlayersAtMinute(
      baseTimeline,
      atkClub,
      atkPlayers,
      team,
      minute,
      match.lineups?.[team]
    );
    const defActive = getActivePlayersAtMinute(
      baseTimeline,
      defClub,
      defPlayers,
      defTeam,
      minute,
      match.lineups?.[defTeam]
    );

    const defKeeper = defActive.activeKeeper;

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

    const shooter =
      visualKind === 'corner' || visualKind === 'free_kick'
        ? pickVisualSetPieceTaker(atkActive, rng)
        : pickWeightedVisualActor(atkActive, rng, true);
    const shooterName = shooter?.name ?? atkClub.shortName;
    const keeperName = defKeeper?.name ?? `Portero ${defClub.shortName}`;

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

  const homeById = new Map(homePlayers.map((p) => [p.id, p]));
  const awayById = new Map(awayPlayers.map((p) => [p.id, p]));

  const merged: VisualMatchEvent[] = [];
  for (const ev of baseTimeline) {
    if (ev.kind === 'possession' && derivedByMin.has(ev.minute)) {
      continue;
    }

    // Visually classify ~15–22% of real non-penalty goals as Corner or Direct Free Kick goals
    if (ev.kind === 'goal' && !ev.isPenalty && (ev.team === 'home' || ev.team === 'away')) {
      const team = ev.team;
      const atkClub = team === 'home' ? homeClub : awayClub;
      const atkPlayers = team === 'home' ? homePlayers : awayPlayers;
      const byId = team === 'home' ? homeById : awayById;
      const scorer = ev.playerId ? byId.get(ev.playerId) : undefined;
      const spKind = classifySetPieceGoal(ev, scorer, spGoalRng);

      if (spKind === 'corner_goal') {
        const atkActive = getActivePlayersAtMinute(
          baseTimeline,
          atkClub,
          atkPlayers,
          team,
          ev.minute,
          match.lineups?.[team]
        );
        const existingAssisterActive =
          ev.assistPlayerId &&
          ev.assistPlayerId !== ev.playerId &&
          !atkActive.inactiveIds.has(ev.assistPlayerId)
            ? byId.get(ev.assistPlayerId)
            : undefined;
        const cornerTaker =
          existingAssisterActive ?? pickVisualSetPieceTaker(atkActive, spGoalRng, ev.playerId);
        const scorerLabel = ev.playerName ?? scorer?.name ?? atkClub.shortName;
        const takerLabel = cornerTaker?.name;

        merged.push({
          ...ev,
          setPieceGoalKind: 'corner_goal',
          ballY: spGoalRng() < 0.5 ? 0.08 : 0.92,
          assistPlayerId: ev.assistPlayerId ?? cornerTaker?.id,
          assistPlayerName: ev.assistPlayerName ?? takerLabel,
          text: takerLabel
            ? `¡GOL tras saque de esquina! ${scorerLabel} remata el córner de ${takerLabel} al fondo de la red (${ev.homeScore}-${ev.awayScore}).`
            : `¡GOL tras saque de esquina! ${scorerLabel} cabecea el córner al fondo de la red (${ev.homeScore}-${ev.awayScore}).`,
        });
        continue;
      }

      if (spKind === 'free_kick_goal') {
        const scorerLabel = ev.playerName ?? scorer?.name ?? atkClub.shortName;
        merged.push({
          ...ev,
          setPieceGoalKind: 'free_kick_goal',
          ballY: 0.36 + spGoalRng() * 0.28,
          text: `¡GOLAZO de falta directa! ${scorerLabel} supera la barrera y clava el balón en la escuadra (${ev.homeScore}-${ev.awayScore}).`,
        });
        continue;
      }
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
