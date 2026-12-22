import type {
  ActiveConsumableEffect,
  Club,
  ClubLoan,
  LeagueGameMode,
  LeagueState,
  MatchAnalytics,
  MatchEconomicsBreakdown,
  MatchEvent,
  MatchForfeitInfo,
  MatchPlayerRating,
  MatchRecord,
  MatchTeamStats,
  MatchVisualMode,
  Mentality,
  Player,
  PlayerStats,
  Position,
  SuspensionReason,
} from '../types/game';
import {
  applyAgeRecoveryMultiplier,
  applyMatchPerformanceDeltaToPlayer,
  calculateAttendanceAndGateReceipts,
  calculateClubMerchandising,
  calculateDynamicTicketing,
  calculateFanHappinessDelta,
  calculateMatchAppeal,
  calculateProratedSalaryExpense,
  FORMATIONS,
  getClubActiveSponsorPerRound,
  getEffectiveOvr,
  getEffectivePlayerStats,
  getFeaturedMatchTvBonus,
  getMatchPerformanceStatChange,
  getPlayerHealthStatus,
  getPlayerInjuryRounds,
  getPlayerSuspensionRounds,
  getPlayerYellowCards,
  getPositionCompatibility,
  getPositionLine,
  getStatPriorityForPosition,
  getSuspensionReasonLabel,
  getTierFromOvr,
  hasActiveDoubleProgression,
  hasActiveMasterPlan,
  hasActiveRoleFit,
  isPlayerAvailableForMatch,
  isPlayerKnocked,
  recordPlayerProgression,
  type PositionCompatibility,
} from './calculations';
import { createSeededRng } from './generators';
import {
  applyAgeWeightedStatGain,
  computeMatchStaminaDelta,
  ENERGY_BALANCE,
  getEnergyPerformanceMultiplier,
} from '../config/careerBalance';
import { getClubStaffLevel, STAFF_EFFECT_TABLES } from '../config/staffBalance';
import { DIVISIONS_CONFIG } from '../config/botScalingBalance';
import { getMatchDivision, isDivisionsLeague } from './calendarSlots';

export const CLASSIC_MATCH_DURATION_SEC = 360; // 6 real minutes = 94 match minutes (~3.83s/match min)
export const ARCADE_2D_MATCH_DURATION_SEC = 60; // 1 real minute in classic 2D tokens mode
export const ARCADE_25D_MATCH_DURATION_SEC = 120; // 2 real minutes in 2.5D pixel-art mode
export const ARCADE_MATCH_DURATION_SEC = ARCADE_25D_MATCH_DURATION_SEC;
export const REAL_MATCH_DURATION_MS = CLASSIC_MATCH_DURATION_SEC * 1000;
export const ARCADE_MATCH_DURATION_MS = ARCADE_MATCH_DURATION_SEC * 1000;

export type MatchDurationConfigLike =
  | Pick<LeagueState, 'gameMode' | 'matchVisualMode'>
  | {
      gameMode?: LeagueGameMode;
      matchVisualMode?: MatchVisualMode;
    }
  | null
  | undefined;

/**
 * Resolves the effective match visual simulation mode (`'2d'` or `'25d'`).
 * Legacy leagues without the field resolve cleanly to `'2d'`.
 */
export function getMatchVisualMode(config?: MatchDurationConfigLike): MatchVisualMode {
  return config?.matchVisualMode === '25d' ? '25d' : '2d';
}

/**
 * Returns the real-world broadcast duration in seconds for a league configuration:
 * - Classic mode: always 360s (6 min) in both '2d' and '25d'.
 * - Arcade mode: 60s (1 min) in '2d', 120s (2 min) in '25d'.
 */
export function getMatchDurationSec(config?: MatchDurationConfigLike): number {
  if (config?.gameMode !== 'arcade') {
    return CLASSIC_MATCH_DURATION_SEC;
  }
  return getMatchVisualMode(config) === '25d'
    ? ARCADE_25D_MATCH_DURATION_SEC
    : ARCADE_2D_MATCH_DURATION_SEC;
}

export function getMatchDurationMs(config?: MatchDurationConfigLike): number {
  return getMatchDurationSec(config) * 1000;
}

export function getMatchDurationMinutesLabel(config?: MatchDurationConfigLike): string {
  const mins = Math.round(getMatchDurationSec(config) / 60);
  return `${mins} min`;
}
export const TOTAL_MATCH_MINUTES = 94;
export const MAX_INJURY_SUBS_PER_TEAM = 5;
export const MIN_PLAYERS_TO_START_MATCH = 7;

export interface MatchPerformanceChange {
  playerId: string;
  clubId: string;
  playerName: string;
  statKey: keyof PlayerStats;
  delta: number;
  ovrBefore: number;
  ovrAfter: number;
}

export interface MatchSettlementIncident {
  kind: 'forfeit' | 'injury' | 'suspension';
  message: string;
}

export interface StartingXISlot {
  slotIndex: number;
  slotPosition: Position;
  player: Player;
  compatibility: PositionCompatibility;
  effectiveOvr: number;
}

export interface AutoReplacementRecord {
  slotIndex: number;
  slotPosition: Position;
  replacedPlayer: Player | null;
  replacementPlayer: Player;
}

export interface EffectiveMatchLineup {
  /** Exactly 11 formation slots; null indicates an unfilled empty hole (0 effective OVR). */
  slots: (StartingXISlot | null)[];
  /** Remaining available bench players eligible for in-match injury auto-substitutions. */
  bench: Player[];
  /** Total healthy/knocked & non-suspended players in the club squad. */
  availableCount: number;
  /** Number of unavailable players found in club.tactics.starterIds that the Assistant Coach replaced. */
  autoReplacements: AutoReplacementRecord[];
  /** True when availableCount < 7 (triggers 0-3 technical forfeit). */
  isForfeit: boolean;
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

const SHORT_INJURIES = ['Sobrecarga', 'Contusión fuerte', 'Esguince leve'] as const;
const MEDIUM_INJURIES = ['Esguince de tobillo', 'Microrrotura fibrilar', 'Distensión muscular'] as const;
const LONG_INJURIES = ['Rotura muscular', 'Lesión de menisco'] as const;
const KNOCK_LABELS = ['Contusión', 'Sobrecarga leve', 'Molestias musculares'] as const;

export function getMentalityMods(
  mentality: Mentality,
  hasMasterPlan = false
): { atk: number; def: number } {
  if (mentality === 'offensive') {
    return { atk: 1.09, def: hasMasterPlan ? 1.0 : 0.92 };
  }
  if (mentality === 'defensive') {
    return { atk: hasMasterPlan ? 1.0 : 0.91, def: 1.09 };
  }
  return { atk: 1.0, def: 1.0 };
}

function getPlayerStaminaFactor(p: Player): number {
  return getEnergyPerformanceMultiplier(p.stamina);
}

export interface MatchSimOptions {
  dynamicTicketingEnabled?: boolean;
  clubStaffEnabled?: boolean;
}

function getDilemmaSumPct(
  club: Club,
  kind: NonNullable<Club['activeDilemmaEffects']>[number]['kind'],
  filter?: { playerId?: string; isHome?: boolean }
): number {
  const list = club.activeDilemmaEffects;
  if (!list || list.length === 0) return 0;
  let sum = 0;
  for (const eff of list) {
    if (eff.kind !== kind || eff.remainingMatches <= 0) continue;
    if (filter?.playerId && eff.playerId !== filter.playerId) continue;
    if (eff.homeOnly && filter?.isHome === false) continue;
    if (eff.awayOnly && filter?.isHome === true) continue;
    sum += eff.amount;
  }
  return sum;
}

function hasInfiltratedKnockEffect(club: Club, playerId: string): boolean {
  return Boolean(
    club.activeDilemmaEffects?.some(
      (e) => e.kind === 'infiltrated_knock' && e.playerId === playerId && e.remainingMatches > 0
    )
  );
}

function hasBonusProgressionDilemma(club: Club | undefined, playerId: string): boolean {
  return Boolean(
    club?.activeDilemmaEffects?.some(
      (e) => e.kind === 'bonus_progression' && e.playerId === playerId && e.remainingMatches > 0
    )
  );
}

/**
 * Picks the best available substitute from `bench` for a specific tactical slot position,
 * maximizing effective OVR (with out-of-position penalties, stamina factor, and -12% knock penalty),
 * with a slight preference for fully healthy players over knocked players on close ties.
 */
export function pickBestInjurySubstitute(
  bench: Player[],
  slotPosition: Position,
  activeEffects?: readonly ActiveConsumableEffect[],
  assistantCoachLevel = 0
): Player | null {
  const eligible = bench.filter((p) => isPlayerAvailableForMatch(p));
  if (eligible.length === 0) return null;

  let best: Player | null = null;
  let bestScore = -Infinity;

  for (const candidate of eligible) {
    const effOvr = getEffectiveOvr(candidate, slotPosition, activeEffects, assistantCoachLevel);
    const knockBias = isPlayerKnocked(candidate) ? -1.5 : 0;
    const score = effOvr + knockBias;
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

/**
 * Resolves a club's effective matchday lineup applying "Segundo Entrenador" (Option A):
 * - Any injured or suspended player left in `club.tactics.starterIds` is automatically replaced
 *   by the best available bench player maximizing effective OVR for that exact tactical slot.
 * - Incorporates active club consumables (`stat_boost`, `ovr_boost`, `role_fit`) and Assistant Coach level.
 * - If total available players are 7..10, unfilled slots remain `null` (0 effective OVR).
 * - If total available players < 7, `isForfeit` is true (triggers automatic 0-3 defeat).
 */
export function resolveEffectiveMatchLineup(
  club: Club,
  clubPlayers: Player[],
  options?: { clubStaffEnabled?: boolean }
): EffectiveMatchLineup {
  const slotsDef = FORMATIONS[club.tactics.formation].slots;
  const activeEffects = club.activeConsumableEffects;
  const assistantLvl = club.isBot
    ? 0
    : getClubStaffLevel(club.staff, 'assistantCoach', options?.clubStaffEnabled ?? true);
  const byId = new Map(clubPlayers.map((p) => [p.id, p]));
  const availablePlayers = clubPlayers.filter((p) => isPlayerAvailableForMatch(p));
  const availableCount = availablePlayers.length;
  const isForfeit = availableCount < MIN_PLAYERS_TO_START_MATCH;

  const assigned: (StartingXISlot | null)[] = new Array(slotsDef.length).fill(null);
  const usedIds = new Set<string>();
  const vacantSlotIndices: { slotIndex: number; replacedPlayer: Player | null }[] = [];

  for (let i = 0; i < slotsDef.length; i++) {
    const starterId = club.tactics.starterIds[i];
    const p = starterId ? byId.get(starterId) : undefined;
    const slotPosition = slotsDef[i].position;
    if (p && isPlayerAvailableForMatch(p) && !usedIds.has(p.id)) {
      usedIds.add(p.id);
      const roleFit = hasActiveRoleFit(p.id, activeEffects);
      assigned[i] = {
        slotIndex: i,
        slotPosition,
        player: p,
        compatibility: getPositionCompatibility(p.position, slotPosition, roleFit, assistantLvl),
        effectiveOvr: getEffectiveOvr(p, slotPosition, activeEffects, assistantLvl),
      };
    } else {
      vacantSlotIndices.push({ slotIndex: i, replacedPlayer: p ?? null });
    }
  }

  // Fill vacant slots using Assistant Coach logic (prioritize POR slot first so GK is covered if available)
  vacantSlotIndices.sort((a, b) => {
    const aGk = slotsDef[a.slotIndex].position === 'POR' ? 0 : 1;
    const bGk = slotsDef[b.slotIndex].position === 'POR' ? 0 : 1;
    return aGk - bGk || a.slotIndex - b.slotIndex;
  });

  const autoReplacements: AutoReplacementRecord[] = [];
  for (const vacant of vacantSlotIndices) {
    const slotPosition = slotsDef[vacant.slotIndex].position;
    const remainingPool = availablePlayers.filter((p) => !usedIds.has(p.id));
    const sub = pickBestInjurySubstitute(remainingPool, slotPosition, activeEffects, assistantLvl);
    if (!sub) continue;
    usedIds.add(sub.id);
    const roleFit = hasActiveRoleFit(sub.id, activeEffects);
    assigned[vacant.slotIndex] = {
      slotIndex: vacant.slotIndex,
      slotPosition,
      player: sub,
      compatibility: getPositionCompatibility(sub.position, slotPosition, roleFit, assistantLvl),
      effectiveOvr: getEffectiveOvr(sub, slotPosition, activeEffects, assistantLvl),
    };
    if (vacant.replacedPlayer) {
      autoReplacements.push({
        slotIndex: vacant.slotIndex,
        slotPosition,
        replacedPlayer: vacant.replacedPlayer,
        replacementPlayer: sub,
      });
    }
  }

  const bench = availablePlayers
    .filter((p) => !usedIds.has(p.id))
    .sort((a, b) => b.ovr - a.ovr || b.stamina - a.stamina);

  return {
    slots: assigned,
    bench,
    availableCount,
    autoReplacements,
    isForfeit,
  };
}

export function getClubStartingXI(club: Club, clubPlayers: Player[]): Player[] {
  const effective = resolveEffectiveMatchLineup(club, clubPlayers);
  return effective.slots
    .filter((s): s is StartingXISlot => s !== null)
    .map((s) => s.player);
}

export function getClubStartingXISlots(club: Club, clubPlayers: Player[]): StartingXISlot[] {
  const effective = resolveEffectiveMatchLineup(club, clubPlayers);
  return effective.slots.filter((s): s is StartingXISlot => s !== null);
}

/**
 * Computes team ratings from the 11 formation slots (null slots count as 0 effective OVR!).
 */
function computeRatingsFromSlots(
  club: Club,
  slots: (StartingXISlot | null)[],
  isHome: boolean,
  knockedRuntimeIds?: ReadonlySet<string>,
  options?: MatchSimOptions
): TeamRatings {
  const slotsDef = FORMATIONS[club.tactics.formation].slots;
  const activeEffects = club.activeConsumableEffects;
  // When Dynamic Ticketing is enabled, NO fan-happiness on-pitch home buff ("Efecto Caldera" excluded by design)
  const homeBonus = isHome
    ? options?.dynamicTicketingEnabled
      ? 1.02
      : 1.02 + (club.fanHappiness / 100) * 0.05
    : 1.0;

  // Club-level temporary dilemma performance modifiers
  const teamDilemmaPct =
    getDilemmaSumPct(club, 'team_perf_pct', { isHome }) +
    (isHome ? getDilemmaSumPct(club, 'home_perf_pct', { isHome: true }) : 0) +
    (!isHome ? getDilemmaSumPct(club, 'away_perf_pct', { isHome: false }) : 0);
  const teamDilemmaMult = Math.max(0.75, 1 + teamDilemmaPct / 100);
  const atkPasDilemmaMult = isHome
    ? Math.max(0.8, 1 + getDilemmaSumPct(club, 'home_atk_pas_pct', { isHome: true }) / 100)
    : 1.0;
  const defDilemmaMult = Math.max(0.8, 1 + getDilemmaSumPct(club, 'def_perf_pct', { isHome }) / 100);

  const mods = getMentalityMods(club.tactics.mentality, hasActiveMasterPlan(activeEffects));
  const statsOf = (p: Player) => getEffectivePlayerStats(p, activeEffects);

  const playerMult = (s: StartingXISlot) => {
    const isKnockedNow = isPlayerKnocked(s.player) || knockedRuntimeIds?.has(s.player.id);
    // Dilemma #42 (Infiltración): cancels -12% knock penalty for this match
    const infiltrated = isKnockedNow && hasInfiltratedKnockEffect(club, s.player.id);
    const knock = isKnockedNow && !infiltrated ? 0.88 : 1.0;
    const playerDilemmaPct = getDilemmaSumPct(club, 'player_perf_pct', {
      playerId: s.player.id,
      isHome,
    });
    const playerDilemmaMult = Math.max(0.8, 1 + playerDilemmaPct / 100);
    return s.compatibility.multiplier * knock * getPlayerStaminaFactor(s.player) * playerDilemmaMult;
  };

  // Average over ALL formation slots of that line (null slots count as 0!)
  const avgOverLine = (
    indices: number[],
    fn: (p: Player) => number
  ): number => {
    if (indices.length === 0) return 0;
    let sum = 0;
    for (const idx of indices) {
      const slot = slots[idx];
      if (slot) {
        sum += fn(slot.player) * playerMult(slot);
      }
    }
    return sum / indices.length;
  };

  const gkIndices: number[] = [];
  const defIndices: number[] = [];
  const medIndices: number[] = [];
  const delIndices: number[] = [];
  const allIndices: number[] = [];

  for (let i = 0; i < slotsDef.length; i++) {
    allIndices.push(i);
    const line = getPositionLine(slotsDef[i].position);
    if (line === 'POR') gkIndices.push(i);
    else if (line === 'DEF') defIndices.push(i);
    else if (line === 'MED') medIndices.push(i);
    else delIndices.push(i);
  }

  const activeSlots = slots.filter((s): s is StartingXISlot => s !== null);
  const active = activeSlots.map((s) => s.player);

  const atk =
    avgOverLine([...delIndices, ...medIndices], (p) => {
      const st = statsOf(p);
      return st.atk * 0.65 + st.dri * 0.35;
    }) *
    mods.atk *
    homeBonus *
    teamDilemmaMult *
    atkPasDilemmaMult;
  const mid =
    avgOverLine(medIndices.length ? medIndices : allIndices, (p) => {
      const st = statsOf(p);
      return st.pas * 0.55 + st.dri * 0.45;
    }) *
    homeBonus *
    teamDilemmaMult *
    atkPasDilemmaMult;
  const def =
    avgOverLine(defIndices.length ? defIndices : allIndices, (p) => {
      const st = statsOf(p);
      return st.def * 0.75 + st.pas * 0.25;
    }) *
    mods.def *
    homeBonus *
    teamDilemmaMult *
    defDilemmaMult;
  const gk =
    avgOverLine(gkIndices.length ? gkIndices : allIndices, (p) => statsOf(p).gk) *
    homeBonus *
    teamDilemmaMult *
    defDilemmaMult;

  const attackers = activeSlots
    .filter((s) => {
      const line = getPositionLine(s.slotPosition);
      return line === 'DEL' || line === 'MED';
    })
    .map((s) => s.player);
  const defenders = activeSlots
    .filter((s) => {
      const line = getPositionLine(s.slotPosition);
      return line === 'DEF' || line === 'MED';
    })
    .map((s) => s.player);
  const outfield = activeSlots
    .filter((s) => getPositionLine(s.slotPosition) !== 'POR')
    .map((s) => s.player);
  const gkSlot = activeSlots.find((s) => getPositionLine(s.slotPosition) === 'POR');

  const slotMultiplierByPlayerId = new Map(
    activeSlots.map((s) => [
      s.player.id,
      s.compatibility.multiplier *
        (isPlayerKnocked(s.player) || knockedRuntimeIds?.has(s.player.id) ? 0.88 : 1.0),
    ])
  );

  return {
    atk: Math.max(1, atk),
    mid: Math.max(1, mid),
    def: Math.max(1, def),
    gk: Math.max(1, gk),
    starters: active,
    outfield: outfield.length ? outfield : active,
    attackers: attackers.length ? attackers : active,
    defenders: defenders.length ? defenders : active,
    keeper: gkSlot?.player ?? active[0] ?? null,
    slotMultiplierByPlayerId,
  };
}

/**
 * Positional base weights for selecting who takes a shot / scores a goal within a team.
 * Ensures realistic football goal distribution (DC > EI/ED > MCO > MI/MD > MC > MCD/DEF)
 * without altering team strength, chance creation, or total goals per match.
 */
export function getScorerPositionWeight(position: Position, isPenalty = false): number {
  switch (position) {
    case 'DC':
      return isPenalty ? 6.0 : 4.6;
    case 'EI':
    case 'ED':
      return isPenalty ? 3.2 : 3.0;
    case 'MCO':
      return isPenalty ? 2.4 : 1.85;
    case 'MI':
    case 'MD':
      return isPenalty ? 1.1 : 1.25;
    case 'MC':
      return isPenalty ? 0.65 : 0.52;
    case 'MCD':
      return isPenalty ? 0.25 : 0.26;
    case 'DFC':
      return isPenalty ? 0.15 : 0.28;
    case 'LI':
    case 'LD':
      return isPenalty ? 0.12 : 0.2;
    case 'POR':
      return 0;
  }
}

function pickWeightedActiveScorer(
  slots: (StartingXISlot | null)[],
  club: Club,
  redSet: Set<string>,
  rng: () => number,
  isPenalty = false
): Player | undefined {
  const candidates: { player: Player; weight: number }[] = [];
  let totalWeight = 0;

  for (const s of slots) {
    if (!s || redSet.has(s.player.id)) continue;
    if (getPositionLine(s.slotPosition) === 'POR') continue;
    const posWeight = getScorerPositionWeight(s.slotPosition, isPenalty);
    if (posWeight <= 0) continue;
    const effAtk =
      getEffectivePlayerStats(s.player, club.activeConsumableEffects).atk *
      s.compatibility.multiplier;
    const atkWeight = 0.55 + (effAtk / 100) * 0.9;
    const weight = posWeight * atkWeight;
    candidates.push({ player: s.player, weight });
    totalWeight += weight;
  }

  if (candidates.length === 0 || totalWeight <= 0) {
    const fallback = slots
      .filter((s): s is StartingXISlot => s !== null && !redSet.has(s.player.id))
      .map((s) => s.player);
    return fallback.length > 0 ? fallback[Math.floor(rng() * fallback.length)] : undefined;
  }

  let roll = rng() * totalWeight;
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) return c.player;
  }
  return candidates[candidates.length - 1].player;
}

export function computeTeamRatings(
  club: Club,
  clubPlayers: Player[],
  isHome: boolean,
  options?: MatchSimOptions
): TeamRatings {
  const effective = resolveEffectiveMatchLineup(club, clubPlayers, options);
  return computeRatingsFromSlots(club, effective.slots, isHome, undefined, options);
}

/**
 * Weighted straight-red suspension duration:
 * 72% -> 1 round, 18% -> 2 rounds, 7% -> 3 rounds, 3% -> 4 rounds.
 */
export function rollStraightRedSuspensionRounds(rand01: number): 1 | 2 | 3 | 4 {
  const r = Math.max(0, Math.min(0.999999, rand01));
  if (r < 0.72) return 1;
  if (r < 0.9) return 2;
  if (r < 0.97) return 3;
  return 4;
}

export interface MedicalIncidentRoll {
  isKnock: boolean;
  injuryType: string;
  injuryRounds: number; // 0 for knock, >= 1 for injured
  forcedSub: boolean;
}

/**
 * Rolls a deterministic medical incident (knock vs short/medium/long/season-ending injury)
 * incorporating the player's age recovery multiplier and exact remaining season rounds for severe injuries.
 */
export function rollMedicalIncident(
  rng: () => number,
  player: Pick<Player, 'age'>,
  currentRound: number,
  totalRounds: number,
  forceRealInjury = false
): MedicalIncidentRoll {
  const remainingSeasonRounds = Math.max(1, totalRounds - currentRound);
  const r = forceRealInjury ? 0.4 + rng() * 0.6 : rng();

  if (r < 0.4) {
    // Knock ('Tocado', ~40%): stays on pitch in 75% of cases, subbed off if heavy knock (~25%)
    const label = KNOCK_LABELS[Math.floor(rng() * KNOCK_LABELS.length)];
    return {
      isKnock: true,
      injuryType: label,
      injuryRounds: 0,
      forcedSub: rng() < 0.25,
    };
  }
  if (r < 0.76) {
    // Short injury (~36%): 1-2 base rounds
    const base = rng() < 0.55 ? 1 : 2;
    const label = SHORT_INJURIES[Math.floor(rng() * SHORT_INJURIES.length)];
    return {
      isKnock: false,
      injuryType: label,
      injuryRounds: applyAgeRecoveryMultiplier(base, player.age, remainingSeasonRounds),
      forcedSub: true,
    };
  }
  if (r < 0.93) {
    // Medium injury (~17%): 3-5 base rounds
    const base = 3 + Math.floor(rng() * 3); // 3, 4, or 5
    const label = MEDIUM_INJURIES[Math.floor(rng() * MEDIUM_INJURIES.length)];
    return {
      isKnock: false,
      injuryType: label,
      injuryRounds: applyAgeRecoveryMultiplier(base, player.age, remainingSeasonRounds),
      forcedSub: true,
    };
  }
  if (r < 0.985) {
    // Long injury (~5.5%): 6-9 base rounds
    const base = 6 + Math.floor(rng() * 4); // 6..9
    const label = LONG_INJURIES[Math.floor(rng() * LONG_INJURIES.length)];
    return {
      isKnock: false,
      injuryType: label,
      injuryRounds: applyAgeRecoveryMultiplier(base, player.age, remainingSeasonRounds),
      forcedSub: true,
    };
  }
  // Severe / Season-ending (~1.5%): exact remaining rounds in the current season
  return {
    isKnock: false,
    injuryType: 'Rotura de ligamento cruzado',
    injuryRounds: remainingSeasonRounds,
    forcedSub: true,
  };
}

/**
 * Computes medical risk multiplier from low stamina and older age.
 */
export function getMedicalRiskMultiplier(player: Pick<Player, 'stamina' | 'age'>): number {
  let mult = 1.0;
  if (player.stamina < ENERGY_BALANCE.injuryRisk.highThreshold) {
    mult *= ENERGY_BALANCE.injuryRisk.highMultiplier;
  } else if (player.stamina < ENERGY_BALANCE.injuryRisk.moderateThreshold) {
    mult *= ENERGY_BALANCE.injuryRisk.moderateMultiplier;
  }

  if (player.age >= 34) mult *= 1.65;
  else if (player.age >= 31) mult *= 1.35;

  return mult;
}

/**
 * Computes exact minutes played (0..90), minuteIn and minuteOut for all participants of a match
 * using its recorded starting lineups and timeline (substitutions, forced injuries without sub, red cards).
 */
export function computeMatchParticipation(
  match: MatchRecord,
  homeClub: Club,
  awayClub: Club,
  homePlayers: Player[],
  awayPlayers: Player[]
): Map<string, { clubId: string; side: 'home' | 'away'; slotPosition: Position; minuteIn: number; minuteOut: number; minutesPlayed: number }> {
  const result = new Map<
    string,
    { clubId: string; side: 'home' | 'away'; slotPosition: Position; minuteIn: number; minuteOut: number; minutesPlayed: number }
  >();

  if (match.forfeit) return result;

  const homeById = new Map(homePlayers.map((p) => [p.id, p]));
  const awayById = new Map(awayPlayers.map((p) => [p.id, p]));
  const homeSlotsDef = FORMATIONS[homeClub.tactics.formation].slots;
  const awaySlotsDef = FORMATIONS[awayClub.tactics.formation].slots;

  const seedSide = (
    club: Club,
    side: 'home' | 'away',
    byId: Map<string, Player>,
    slotsDef: { position: Position }[],
    recordedIds?: (string | null)[]
  ) => {
    if (recordedIds) {
      recordedIds.forEach((id, idx) => {
        if (!id) return;
        const p = byId.get(id);
        if (!p) return;
        result.set(p.id, {
          clubId: club.id,
          side,
          slotPosition: slotsDef[idx]?.position ?? p.position,
          minuteIn: 0,
          minuteOut: 90,
          minutesPlayed: 90,
        });
      });
    } else {
      const fallback = getClubStartingXISlots(club, Array.from(byId.values()));
      for (const s of fallback) {
        result.set(s.player.id, {
          clubId: club.id,
          side,
          slotPosition: s.slotPosition,
          minuteIn: 0,
          minuteOut: 90,
          minutesPlayed: 90,
        });
      }
    }
  };

  seedSide(homeClub, 'home', homeById, homeSlotsDef, match.lineups?.home);
  seedSide(awayClub, 'away', awayById, awaySlotsDef, match.lineups?.away);

  for (const ev of match.timeline) {
    const clampedMin = Math.max(1, Math.min(90, ev.minute));
    if (ev.kind === 'red_card' && ev.playerId) {
      const rec = result.get(ev.playerId);
      if (rec) {
        rec.minuteOut = Math.min(rec.minuteOut, clampedMin);
      }
    } else if (ev.kind === 'injury' && ev.forcedSub && ev.playerId) {
      const rec = result.get(ev.playerId);
      if (rec) {
        rec.minuteOut = Math.min(rec.minuteOut, clampedMin);
      }
    } else if (ev.kind === 'substitution') {
      if (ev.playerId) {
        const outRec = result.get(ev.playerId);
        if (outRec) {
          outRec.minuteOut = Math.min(outRec.minuteOut, clampedMin);
        }
      }
      if (ev.subInPlayerId) {
        const side = ev.team === 'away' ? 'away' : 'home';
        const club = side === 'home' ? homeClub : awayClub;
        const byId = side === 'home' ? homeById : awayById;
        const slotsDef = side === 'home' ? homeSlotsDef : awaySlotsDef;
        const subPlayer = byId.get(ev.subInPlayerId);
        const slotPos =
          ev.slotIndex !== undefined && slotsDef[ev.slotIndex]
            ? slotsDef[ev.slotIndex].position
            : subPlayer?.position ?? 'MC';
        result.set(ev.subInPlayerId, {
          clubId: club.id,
          side,
          slotPosition: slotPos,
          minuteIn: clampedMin,
          minuteOut: 90,
          minutesPlayed: Math.max(1, 90 - clampedMin),
        });
      }
    }
  }

  for (const rec of result.values()) {
    rec.minutesPlayed = Math.max(1, Math.min(90, rec.minuteOut - rec.minuteIn));
  }

  return result;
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
 * Deterministically computes full post-match analytics (team stats, ratings for EVERY participant
 * including injury substitutes with minuteIn/minuteOut/minutesPlayed, and MVP).
 */
export function computeMatchAnalytics(
  match: MatchRecord,
  homeClub: Club,
  awayClub: Club,
  homePlayers: Player[],
  awayPlayers: Player[]
): MatchAnalytics {
  const { homeStats, awayStats } = computePartialMatchStats(match.timeline, TOTAL_MATCH_MINUTES);
  if (match.forfeit) {
    return {
      homeStats,
      awayStats,
      playerRatings: [],
      mvpPlayerId: '',
    };
  }

  const participation = computeMatchParticipation(match, homeClub, awayClub, homePlayers, awayPlayers);
  const allPlayersById = new Map([...homePlayers, ...awayPlayers].map((p) => [p.id, p]));
  const ratingRng = createSeededRng(`ratings_${match.id}_s${match.season}_r${match.round}`);

  const buildRatingsForSide = (
    club: Club,
    side: 'home' | 'away',
    goalsFor: number,
    goalsAgainst: number,
    teamStats: MatchTeamStats,
    opponentStats: MatchTeamStats
  ): MatchPlayerRating[] => {
    const won = goalsFor > goalsAgainst;
    const lost = goalsFor < goalsAgainst;
    const cleanSheet = goalsAgainst === 0;

    const sideParticipants = Array.from(participation.entries()).filter(
      ([, info]) => info.side === side
    );

    return sideParticipants
      .map(([playerId, info]) => {
        const p = allPlayersById.get(playerId);
        if (!p) return null;
        const effectiveOvr = getEffectiveOvr(p, info.slotPosition, club.activeConsumableEffects);

        let goals = 0;
        let penaltyGoals = 0;
        let assists = 0;
        let saves = 0;
        let yellowCards = 0;
        let redCard = false;
        let injured = false;
        let knocked = false;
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
            if (ev.kind === 'injury' && ev.playerId === p.id) {
              if (ev.isKnock) knocked = true;
              else injured = true;
            }
          } else if (ev.team !== 'neutral') {
            if (
              (ev.kind === 'shot_saved' || (ev.kind === 'penalty_missed' && ev.keeperId)) &&
              (ev.keeperId === p.id || (info.slotPosition === 'POR' && ev.keeperName === p.name))
            ) {
              saves += 1;
            }
          }
        }

        const slotLine = getPositionLine(info.slotPosition);
        const goalDiff = goalsFor - goalsAgainst;

        // Defenders have slightly wider individual form variance (representing duels,
        // tackles & clearances) so the back line differentiates instead of moving as a block.
        const jitterWidth = slotLine === 'DEF' ? 1.0 : 0.85;
        const jitter = (ratingRng() - 0.45) * jitterWidth;
        const ovrInfluence = ((effectiveOvr - 55) / 100) * 0.45;
        let score = 6.08 + jitter + ovrInfluence;

        // Scale team-level result & goals-conceded impact for short substitute cameos
        const participationFactor = Math.max(0.35, Math.min(1, info.minutesPlayed / 60));

        if (won) score += 0.48 * participationFactor;
        else if (lost) score -= 0.3 * participationFactor;
        else score += 0.08 * participationFactor;

        // Additional team-wide dip only on heavy defeats (lost by 3+ goals)
        if (goalDiff <= -3) {
          score -= Math.min(0.3, (Math.abs(goalDiff) - 2) * 0.14) * participationFactor;
        }

        const openPlayGoals = goals - penaltyGoals;
        score += openPlayGoals * 1.08 + penaltyGoals * 0.8;
        score += assists * 0.68;

        // Position-specific match impact (saves, defensive lockdown/duels, midfield control, attacking conversion)
        const impactRoll = ratingRng();
        if (slotLine === 'POR') {
          score += Math.min(1.65, saves * 0.23);
          // Heroic goalkeeping shift (4+ saves while conceding <= 1) unlocks 8.0+ / +2 ceiling
          if (saves >= 4 && goalsAgainst <= 1) {
            score += Math.min(0.5, (saves - 3) * 0.2) * participationFactor;
          }
          if (cleanSheet) score += 0.32 * participationFactor;
          else score -= Math.min(1.1, goalsAgainst * 0.23) * participationFactor;
        } else if (slotLine === 'DEF') {
          if (cleanSheet) score += 0.56 * participationFactor;
          else if (goalsAgainst === 1) score += 0.06 * participationFactor;
          else score -= Math.min(0.68, (goalsAgainst - 1) * 0.16) * participationFactor;

          // Defensive lockdown bonus when restricting opponent shots on target
          if (opponentStats.shotsOnTarget <= 1) score += 0.18 * participationFactor;
          else if (opponentStats.shotsOnTarget === 2) score += 0.07 * participationFactor;

          // Standout defensive masterclass (interceptions, last-ditch tackles, aerial duels)
          // gives defenders an authentic 8.2–8.9 ceiling comparable to goals/assists
          if (goalsAgainst <= 1 && impactRoll < 0.12) {
            score += (0.6 + (impactRoll / 0.12) * 0.55) * participationFactor;
          } else if (goalsAgainst === 2 && won && impactRoll < 0.08) {
            score += 0.42 * participationFactor;
          }
        } else if (slotLine === 'MED') {
          // Midfield possession control bonus / dip
          if (teamStats.possessionPct >= 56) score += 0.2 * participationFactor;
          else if (teamStats.possessionPct <= 43 && lost) score -= 0.14 * participationFactor;

          // Defensive midfielders (MCD) also get credit for shielding the back line
          if (info.slotPosition === 'MCD') {
            if (cleanSheet) score += 0.14 * participationFactor;
            else if (goalsAgainst === 1) score += 0.04 * participationFactor;
          }

          // Midfield engine masterclass (key passes, ball recoveries, tempo control) even without G/A
          if (!lost && goals === 0 && assists === 0 && impactRoll < 0.12) {
            score += (0.45 + (impactRoll / 0.12) * 0.3) * participationFactor;
          }
          if (lost && goalsFor === 0 && goals === 0 && assists === 0) {
            score -= 0.16 * participationFactor;
          }
        } else if (slotLine === 'DEL') {
          // Forwards share accountability when blanking in a defeat
          if (lost && goals === 0 && assists === 0) {
            score -= (goalsFor === 0 ? 0.36 : 0.18) * participationFactor;
          }
        }

        // Avoid double-counting yellow cards on top of a second-yellow red card
        if (redCard) {
          score -= 1.55;
        } else {
          score -= yellowCards * 0.26;
        }
        if (penaltyMissed) score -= 0.9;
        if (injured) score -= 0.15;

        const clamped = Math.max(3.0, Math.min(10.0, score));
        const rounded = Math.round(clamped * 10) / 10;

        const ratingObj: MatchPlayerRating = {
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
          ...(knocked ? { knocked: true } : {}),
          penaltyMissed,
          minutesPlayed: info.minutesPlayed,
          ...(info.minuteIn > 0 ? { minuteIn: info.minuteIn } : {}),
          ...(info.minuteOut < 90 ? { minuteOut: info.minuteOut } : {}),
          rating: rounded,
        };
        return ratingObj;
      })
      .filter((r): r is MatchPlayerRating => r !== null);
  };

  const homeRatings = buildRatingsForSide(homeClub, 'home', match.homeScore, match.awayScore, homeStats, awayStats);
  const awayRatings = buildRatingsForSide(awayClub, 'away', match.awayScore, match.homeScore, awayStats, homeStats);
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
 * Deterministic match simulator:
 * - Resolves effective lineups via Assistant Coach (Option A) and handles < 7 player forfeits (0-3).
 * - Handles realistic yellow cards, double yellow (1 round), weighted straight reds (72/18/7/3%).
 * - Handles realistic medical incidents (knocks + short/medium/long/season-ending injuries),
 *   low-stamina & age risk modifiers, knock relapse (~30%), and intelligent auto-subs (max 5/side).
 */
export function simulateDeterministicMatch(
  match: MatchRecord,
  homeClub: Club,
  awayClub: Club,
  homePlayers: Player[],
  awayPlayers: Player[],
  totalRounds = 18,
  options?: MatchSimOptions
): MatchRecord {
  const rng = createSeededRng(
    `match_${match.id}_s${match.season}_r${match.round}_${homeClub.id}_${awayClub.id}`
  );
  const staffEnabled = Boolean(options?.clubStaffEnabled);

  const homeEff = resolveEffectiveMatchLineup(homeClub, homePlayers, options);
  const awayEff = resolveEffectiveMatchLineup(awayClub, awayPlayers, options);

  const recordedLineups = {
    home: homeEff.slots.map((s) => s?.player.id ?? null),
    away: awayEff.slots.map((s) => s?.player.id ?? null),
  };

  // Technical forfeit if either club has fewer than 7 available players
  if (homeEff.isForfeit || awayEff.isForfeit) {
    const bothForfeit = homeEff.isForfeit && awayEff.isForfeit;
    const homeScore = bothForfeit ? 0 : homeEff.isForfeit ? 0 : 3;
    const awayScore = bothForfeit ? 0 : awayEff.isForfeit ? 0 : 3;
    const reason = bothForfeit
      ? `Doble incomparecencia técnica (${homeClub.shortName}: ${homeEff.availableCount} disp., ${awayClub.shortName}: ${awayEff.availableCount} disp.; mínimo 7). Sin puntos para ambos clubes.`
      : homeEff.isForfeit
        ? `Derrota técnica 0–3 de ${homeClub.clubName} por incomparecencia (${homeEff.availableCount} jugadores disponibles; mínimo 7).`
        : `Derrota técnica 3–0 de ${awayClub.clubName} por incomparecencia (${awayEff.availableCount} jugadores disponibles; mínimo 7).`;

    const forfeit: MatchForfeitInfo = {
      homeForfeit: homeEff.isForfeit,
      awayForfeit: awayEff.isForfeit,
      homeAvailable: homeEff.availableCount,
      awayAvailable: awayEff.availableCount,
      reason,
    };

    const timeline: MatchEvent[] = [
      {
        minute: 0,
        kind: 'kickoff',
        team: 'neutral',
        ballZone: 0,
        ballY: 0.5,
        text: reason,
        homeScore,
        awayScore,
      },
      {
        minute: TOTAL_MATCH_MINUTES,
        kind: 'fulltime',
        team: 'neutral',
        ballZone: 0,
        ballY: 0.5,
        text: `Acta cerrada: ${homeClub.clubName} ${homeScore} - ${awayScore} ${awayClub.clubName}. ${reason}`,
        homeScore,
        awayScore,
      },
    ];

    const forfeitRecord: MatchRecord = {
      ...match,
      status: 'finished',
      homeScore,
      awayScore,
      timeline,
      lineups: recordedLineups,
      forfeit,
    };
    return {
      ...forfeitRecord,
      analytics: computeMatchAnalytics(forfeitRecord, homeClub, awayClub, homePlayers, awayPlayers),
    };
  }

  // Mutable live pitch state (11 slots per team + remaining available bench)
  const homeSlots: (StartingXISlot | null)[] = [...homeEff.slots];
  const awaySlots: (StartingXISlot | null)[] = [...awayEff.slots];
  const homeBench: Player[] = [...homeEff.bench];
  const awayBench: Player[] = [...awayEff.bench];
  const subsUsed = { home: 0, away: 0 };

  const yellowSet = new Set<string>();
  const redSet = new Set<string>();
  const hurtThisMatchSet = new Set<string>();
  const knockedRuntimeIds = new Set<string>();

  const getKnockRelapseProbFor = (club: Club, playerId: string): number => {
    if (hasInfiltratedKnockEffect(club, playerId)) return 0.55;
    if (!club.isBot && staffEnabled) {
      const medicLvl = getClubStaffLevel(club.staff, 'chiefMedic', true);
      return STAFF_EFFECT_TABLES.medicKnockRelapseProb[medicLvl];
    }
    return 0.3;
  };

  // Pre-schedule knock relapse risk for any player entering the match already 'Tocado'
  const scheduledRelapseMinute = new Map<string, number>();
  for (const [club, slotsArr] of [
    [homeClub, homeSlots] as const,
    [awayClub, awaySlots] as const,
  ]) {
    for (const s of slotsArr) {
      if (s && isPlayerKnocked(s.player) && rng() < getKnockRelapseProbFor(club, s.player.id)) {
        scheduledRelapseMinute.set(s.player.id, 18 + Math.floor(rng() * 65)); // min 18..82
      }
    }
  }

  let homeR = computeRatingsFromSlots(homeClub, homeSlots, true, knockedRuntimeIds, options);
  let awayR = computeRatingsFromSlots(awayClub, awaySlots, false, knockedRuntimeIds, options);

  const refreshRatings = () => {
    homeR = computeRatingsFromSlots(homeClub, homeSlots, true, knockedRuntimeIds, options);
    awayR = computeRatingsFromSlots(awayClub, awaySlots, false, knockedRuntimeIds, options);
  };

  const timeline: MatchEvent[] = [];
  let homeScore = 0;
  let awayScore = 0;
  let ballZone = 0;

  const pickActive = (list: Player[], fallback: Player[]): Player | undefined => {
    const avail = list.filter((p) => !redSet.has(p.id));
    const pool = avail.length > 0 ? avail : fallback.filter((p) => !redSet.has(p.id));
    if (pool.length === 0) return undefined;
    return pool[Math.floor(rng() * pool.length)];
  };

  const triggerInjuryOnSlot = (
    side: 'home' | 'away',
    slotIdx: number,
    minute: number,
    forceRealInjury: boolean
  ) => {
    const slotsArr = side === 'home' ? homeSlots : awaySlots;
    const benchArr = side === 'home' ? homeBench : awayBench;
    const club = side === 'home' ? homeClub : awayClub;
    const slot = slotsArr[slotIdx];
    if (!slot || redSet.has(slot.player.id) || hurtThisMatchSet.has(slot.player.id)) return;

    const hurt = slot.player;
    const incident = rollMedicalIncident(rng, hurt, match.round, totalRounds, forceRealInjury);
    hurtThisMatchSet.add(hurt.id);

    if (incident.isKnock) {
      knockedRuntimeIds.add(hurt.id);
    }

    const relapsePrefix = forceRealInjury ? '¡Recaída! ' : '';
    const injuryText = incident.isKnock
      ? `${hurt.name} (${club.shortName}) queda tocado (${incident.injuryType}).${incident.forcedSub ? ' No puede seguir.' : ' Aguanta sobre el césped.'}`
      : `${relapsePrefix}Lesión de ${hurt.name} (${club.shortName}): ${incident.injuryType} (${incident.injuryRounds} jor.).`;

    timeline.push({
      minute,
      kind: 'injury',
      team: side,
      ballZone,
      ballY: 0.5,
      playerId: hurt.id,
      playerName: hurt.name,
      slotIndex: slotIdx,
      isKnock: incident.isKnock,
      injuryType: incident.injuryType,
      injuryRounds: incident.injuryRounds,
      forcedSub: incident.forcedSub,
      text: injuryText,
      homeScore,
      awayScore,
    });

    if (incident.forcedSub) {
      if (subsUsed[side] < MAX_INJURY_SUBS_PER_TEAM) {
        const assistantLvl = club.isBot
          ? 0
          : getClubStaffLevel(club.staff, 'assistantCoach', staffEnabled);
        const sub = pickBestInjurySubstitute(
          benchArr,
          slot.slotPosition,
          club.activeConsumableEffects,
          assistantLvl
        );
        if (sub) {
          const bIdx = benchArr.findIndex((b) => b.id === sub.id);
          if (bIdx >= 0) benchArr.splice(bIdx, 1);
          subsUsed[side] += 1;
          const subRoleFit = hasActiveRoleFit(sub.id, club.activeConsumableEffects);
          slotsArr[slotIdx] = {
            slotIndex: slotIdx,
            slotPosition: slot.slotPosition,
            player: sub,
            compatibility: getPositionCompatibility(
              sub.position,
              slot.slotPosition,
              subRoleFit,
              assistantLvl
            ),
            effectiveOvr: getEffectiveOvr(
              sub,
              slot.slotPosition,
              club.activeConsumableEffects,
              assistantLvl
            ),
          };
          if (isPlayerKnocked(sub) && minute < 78 && rng() < getKnockRelapseProbFor(club, sub.id)) {
            scheduledRelapseMinute.set(
              sub.id,
              Math.min(88, minute + 6 + Math.floor(rng() * Math.max(1, 82 - minute)))
            );
          }
          timeline.push({
            minute,
            kind: 'substitution',
            team: side,
            ballZone,
            ballY: 0.5,
            playerId: hurt.id,
            playerName: hurt.name,
            subInPlayerId: sub.id,
            subInPlayerName: sub.name,
            slotIndex: slotIdx,
            text: `Cambio automático (${club.shortName}): entra ${sub.name} por ${hurt.name}.`,
            homeScore,
            awayScore,
          });
        } else {
          // No available bench players left -> team plays short-handed
          slotsArr[slotIdx] = null;
        }
      } else {
        // Already used all 5 substitutions -> team plays short-handed
        slotsArr[slotIdx] = null;
      }
    }

    refreshRatings();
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

    // Check scheduled knock relapses for players currently on the pitch
    for (const side of ['home', 'away'] as const) {
      const slotsArr = side === 'home' ? homeSlots : awaySlots;
      for (let i = 0; i < slotsArr.length; i++) {
        const s = slotsArr[i];
        if (!s) continue;
        if (scheduledRelapseMinute.get(s.player.id) === minute) {
          scheduledRelapseMinute.delete(s.player.id);
          triggerInjuryOnSlot(side, i, minute, true);
        }
      }
    }

    // Count active players on pitch per team (accounts for red cards AND empty slots)
    const homeActiveCount = homeSlots.filter((s) => s !== null && !redSet.has(s.player.id)).length;
    const awayActiveCount = awaySlots.filter((s) => s !== null && !redSet.has(s.player.id)).length;
    const homeMidShare = homeR.mid / (homeR.mid + awayR.mid);
    const adjMidShare = Math.max(
      0.18,
      Math.min(0.82, homeMidShare + (homeActiveCount - awayActiveCount) * 0.06)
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

    const defCardMult = Math.max(
      0.35,
      1 + getDilemmaSumPct(defClub, 'card_risk_pct', { isHome: defendingTeam === 'home' }) / 100
    );
    const cardWindow = 0.036 * defCardMult;
    const injuryWindow = 0.0032;

    const atkSlots = homeHasBall ? homeSlots : awaySlots;

    if (roll < 0.0022) {
      // Rare Penalty kick (~18-20% of matches)
      const taker = pickWeightedActiveScorer(atkSlots, atkClub, redSet, rng, true);
      const keeper = defR.keeper && !redSet.has(defR.keeper.id) ? defR.keeper : undefined;
      const takerName = taker?.name ?? atkClub.shortName;
      const keeperName = keeper?.name ?? `Portero ${defClub.shortName}`;
      const takerMult = taker ? (atkR.slotMultiplierByPlayerId.get(taker.id) ?? 1) : 1;
      const keeperMult = keeper ? (defR.slotMultiplierByPlayerId.get(keeper.id) ?? 1) : 1;
      const takerAtkStat = taker
        ? getEffectivePlayerStats(taker, atkClub.activeConsumableEffects).atk
        : 60;
      const keeperGkStat = keeper
        ? getEffectivePlayerStats(keeper, defClub.activeConsumableEffects).gk
        : 50;
      const effTakerAtk = takerAtkStat * takerMult;
      const effKeeperGk = keeperGkStat * keeperMult;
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
      const shooter = pickWeightedActiveScorer(atkSlots, atkClub, redSet, rng, false);
      const keeper = defR.keeper && !redSet.has(defR.keeper.id) ? defR.keeper : undefined;
      const shooterName = shooter?.name ?? atkClub.shortName;
      const keeperName = keeper?.name ?? `Portero ${defClub.shortName}`;

      const shooterMult = shooter ? (atkR.slotMultiplierByPlayerId.get(shooter.id) ?? 1) : 1;
      const shooterAtkStat = shooter
        ? getEffectivePlayerStats(shooter, atkClub.activeConsumableEffects).atk
        : 55;
      const effShooterAtk = shooterAtkStat * shooterMult;
      const shotQuality = (atkR.atk + effShooterAtk) / 2;
      const defenseWall = defR.def * 0.45 + defR.gk * 0.55;
      const goalProb = Math.max(0.14, Math.min(0.45, 0.25 + (shotQuality - defenseWall) / 145));
      const outcomeRoll = rng();

      if (outcomeRoll < goalProb) {
        if (homeHasBall) homeScore++;
        else awayScore++;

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
    } else if (roll < chanceProb + cardWindow) {
      // Realistic card frequency (~3-4 yellows total per match; ~0.13-0.15 reds including double yellows)
      const offender = pickActive(defR.defenders, defR.outfield);
      const offenderName = offender?.name ?? defClub.shortName;
      const alreadyYellow = offender ? yellowSet.has(offender.id) : false;
      const straightRed = rng() < 0.022 && redSet.size < 2;
      // Avoid excessive double yellows while keeping them realistically present
      const triggerSecondYellow = alreadyYellow && rng() < 0.32 && redSet.size < 3;

      if (offender && (straightRed || triggerSecondYellow) && redSet.size < 3) {
        const isSecond = triggerSecondYellow && !straightRed;
        const suspRounds = isSecond ? 1 : rollStraightRedSuspensionRounds(rng());
        redSet.add(offender.id);
        // Remove sent-off player from live slot (cannot be substituted)
        const defSlotsArr = defendingTeam === 'home' ? homeSlots : awaySlots;
        const offSlotIdx = defSlotsArr.findIndex((s) => s?.player.id === offender.id);
        if (offSlotIdx >= 0) defSlotsArr[offSlotIdx] = null;
        refreshRatings();

        timeline.push({
          minute,
          kind: 'red_card',
          team: defendingTeam,
          ballZone,
          ballY,
          playerId: offender.id,
          playerName: offenderName,
          slotIndex: offSlotIdx >= 0 ? offSlotIdx : undefined,
          isSecondYellow: isSecond,
          suspensionRounds: suspRounds,
          text: isSecond
            ? `¡Segunda amarilla y ROJA para ${offenderName} (${defClub.shortName})! Sanción: 1 jornada.`
            : `¡TARJETA ROJA directa para ${offenderName} (${defClub.shortName})! (${suspRounds} ${suspRounds === 1 ? 'jornada' : 'jornadas'}).`,
          homeScore,
          awayScore,
        });
      } else if (offender && !alreadyYellow) {
        yellowSet.add(offender.id);
        timeline.push({
          minute,
          kind: 'yellow_card',
          team: defendingTeam,
          ballZone,
          ballY,
          playerId: offender.id,
          playerName: offenderName,
          text: `Tarjeta amarilla para ${offenderName} (${defClub.shortName}) por cortar la contra.`,
          homeScore,
          awayScore,
        });
      } else if (offender) {
        // Already on a yellow and spared a second booking -> warning foul
        timeline.push({
          minute,
          kind: 'foul',
          team: defendingTeam,
          ballZone,
          ballY,
          playerId: offender.id,
          playerName: offenderName,
          text: `Falta de ${offenderName} (${defClub.shortName}); el árbitro le advierte al tener amarilla.`,
          homeScore,
          awayScore,
        });
      }
    } else if (roll < chanceProb + cardWindow + injuryWindow && hurtThisMatchSet.size < 3 && minute > 8 && minute < 88) {
      // Medical incident (~0.18-0.22/match base, dynamically weighted by low stamina, age, Chief Medic & dilemmas)
      const side: 'home' | 'away' = rng() < 0.5 ? attackingTeam : defendingTeam;
      const targetClub = side === 'home' ? homeClub : awayClub;
      const slotsArr = side === 'home' ? homeSlots : awaySlots;
      const candidateIndices = slotsArr
        .map((s, idx) => (s && !redSet.has(s.player.id) && !hurtThisMatchSet.has(s.player.id) ? idx : -1))
        .filter((idx) => idx >= 0);

      if (candidateIndices.length > 0) {
        // Weighted pick favoring tired (<50% / <30%) and older (>=31) players
        const weights = candidateIndices.map((idx) => getMedicalRiskMultiplier(slotsArr[idx]!.player));
        const totalWeight = weights.reduce((a, b) => a + b, 0);
        const avgMult = totalWeight / weights.length;
        const medicLvl = targetClub.isBot
          ? 0
          : getClubStaffLevel(targetClub.staff, 'chiefMedic', staffEnabled);
        const medicMult = STAFF_EFFECT_TABLES.medicInjuryRiskMultiplier[medicLvl];
        const dilemmaInjMult = Math.max(
          0.35,
          1 + getDilemmaSumPct(targetClub, 'injury_risk_pct', { isHome: side === 'home' }) / 100
        );
        // Base acceptance scales gently with team fatigue/age average, Chief Medic & dilemmas
        if (rng() < Math.min(1, 0.65 * avgMult * medicMult * dilemmaInjMult)) {
          let target = rng() * totalWeight;
          let chosenIdx = candidateIndices[0];
          for (let k = 0; k < candidateIndices.length; k++) {
            target -= weights[k];
            if (target <= 0) {
              chosenIdx = candidateIndices[k];
              break;
            }
          }
          triggerInjuryOnSlot(side, chosenIdx, minute, false);
        }
      }
    } else if (roll < chanceProb + 0.125) {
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
    lineups: recordedLineups,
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
 * Settles a finished match:
 * - Standings (including 0-3 forfeit & 0-pt double forfeit), gate receipts, sponsors, salaries, fan happiness.
 * - Ticks down existing pre-match injuries & suspensions (-1 round).
 * - Heals pre-match 'Tocado' players who rested (0 minutes played).
 * - Applies proportional stamina drain (-14 * minutesPlayed / 90) and bench recovery (+18 for 0 min).
 * - Applies NEW yellow cards (5 yellows -> 1 round + reset), double yellows (1 round, no yellow cycle add),
 *   straight reds (1-4 rounds), and NEW knocks/injuries earned during this match.
 * - Applies Arcade Mode performance-based stat evolution when enabled.
 */
export function applyMatchSettlement(
  match: MatchRecord,
  clubs: Club[],
  players: Player[],
  totalRounds: number,
  options?: {
    applyPerformanceStats?: boolean;
    leagueContext?: LeagueState;
  }
): {
  updatedMatch: MatchRecord;
  updatedClubs: Club[];
  updatedPlayers: Player[];
  performanceChanges: MatchPerformanceChange[];
  incidents: MatchSettlementIncident[];
} {
  const home = clubs.find((c) => c.id === match.homeClubId);
  const away = clubs.find((c) => c.id === match.awayClubId);
  if (!home || !away) {
    return {
      updatedMatch: { ...match, status: 'finished' },
      updatedClubs: clubs,
      updatedPlayers: players,
      performanceChanges: [],
      incidents: [],
    };
  }

  const lgCtx = options?.leagueContext;
  const dynamicTicketing = Boolean(lgCtx?.dynamicTicketingEnabled);
  const dynamicSponsors = Boolean(lgCtx?.dynamicSponsorsEnabled);
  const extraRevenue = Boolean(lgCtx?.extraRevenueEnabled);
  const bankLoans = Boolean(lgCtx?.bankLoansEnabled);
  const clubStaff = Boolean(lgCtx?.clubStaffEnabled);

  const doubleForfeit = Boolean(match.forfeit?.homeForfeit && match.forfeit?.awayForfeit);
  const homeOutcome: 'win' | 'draw' | 'loss' = doubleForfeit
    ? 'loss'
    : match.homeScore > match.awayScore
      ? 'win'
      : match.homeScore === match.awayScore
        ? 'draw'
        : 'loss';
  const awayOutcome: 'win' | 'draw' | 'loss' = doubleForfeit
    ? 'loss'
    : match.awayScore > match.homeScore
      ? 'win'
      : match.awayScore === match.homeScore
        ? 'draw'
        : 'loss';

  const homePlayers = players.filter((p) => p.ownerClubId === home.id);
  const awayPlayers = players.filter((p) => p.ownerClubId === away.id);

  // 1. Gate receipts (Dynamic Ticketing vs Classic) + home dilemma modifiers + 2ª División (~0.85x) scaling
  const homeAttendancePctDelta = getDilemmaSumPct(home, 'attendance_pct', { isHome: true });
  const homeTicketRevPctDelta = getDilemmaSumPct(home, 'ticket_revenue_pct', { isHome: true });
  const isSecondDivisionMatch =
    Boolean(lgCtx && isDivisionsLeague(lgCtx)) &&
    (match.division === 2 || home.division === 2 || getMatchDivision(match) === 2);
  const divisionGateMultiplier = isSecondDivisionMatch
    ? DIVISIONS_CONFIG.secondDivisionGateMultiplier
    : 1;
  let matchAppealScore: number | undefined;
  let homeGate: { attendance: number; gateReceipts: number };

  if (match.forfeit) {
    homeGate = { attendance: 0, gateReceipts: 0 };
  } else if (dynamicTicketing && lgCtx) {
    const appeal = calculateMatchAppeal(lgCtx, home, away, match.id);
    matchAppealScore = appeal.score;
    const dyn = calculateDynamicTicketing(
      home.stadiumLevel,
      home.ticketPrice,
      home.fanHappiness,
      appeal.score,
      {
        attendancePctDelta: homeAttendancePctDelta,
        ticketRevenuePctDelta: homeTicketRevPctDelta,
      }
    );
    homeGate = {
      attendance: Math.round(dyn.attendance * divisionGateMultiplier),
      gateReceipts: Math.round(dyn.gateReceipts * divisionGateMultiplier),
    };
  } else {
    const baseGate = calculateAttendanceAndGateReceipts(
      home.stadiumLevel,
      home.ticketPrice,
      home.fanHappiness
    );
    const att = homeAttendancePctDelta
      ? Math.max(0, Math.min(baseGate.capacity, Math.round(baseGate.attendance * (1 + homeAttendancePctDelta / 100))))
      : baseGate.attendance;
    const scaledRev = baseGate.attendance > 0 ? Math.round((baseGate.gateReceipts / baseGate.attendance) * att) : 0;
    const finalRev = homeTicketRevPctDelta
      ? Math.max(0, Math.round(scaledRev * Math.max(0.1, 1 + homeTicketRevPctDelta / 100)))
      : scaledRev;
    homeGate = {
      attendance: Math.round(att * divisionGateMultiplier),
      gateReceipts: Math.round(finalRev * divisionGateMultiplier),
    };
  }

  // 2. Sponsors, Salaries, Merchandising, Partidazo TV & Bank Loan Installments
  const homeSponsor = getClubActiveSponsorPerRound(home, totalRounds, dynamicSponsors);
  const homeSalary = calculateProratedSalaryExpense(homePlayers, totalRounds);
  const homeMarketingLvl = home.isBot
    ? 0
    : getClubStaffLevel(home.staff, 'marketingDirector', clubStaff);
  const homeHappyDelta = calculateFanHappinessDelta(homeOutcome, home.ticketPrice, true, {
    dynamicTicketingEnabled: dynamicTicketing,
    marketingDirectorLevel: homeMarketingLvl,
  });

  const awaySponsor = getClubActiveSponsorPerRound(away, totalRounds, dynamicSponsors);
  const awaySalary = calculateProratedSalaryExpense(awayPlayers, totalRounds);
  const awayMarketingLvl = away.isBot
    ? 0
    : getClubStaffLevel(away.staff, 'marketingDirector', clubStaff);
  const awayHappyDelta = calculateFanHappinessDelta(awayOutcome, away.ticketPrice, false, {
    dynamicTicketingEnabled: dynamicTicketing,
    marketingDirectorLevel: awayMarketingLvl,
  });

  const homeMerch =
    extraRevenue && lgCtx ? calculateClubMerchandising(lgCtx, home, homePlayers).total : 0;
  const awayMerch =
    extraRevenue && lgCtx ? calculateClubMerchandising(lgCtx, away, awayPlayers).total : 0;

  const isFeaturedTvMatch = Boolean(extraRevenue && lgCtx?.featuredMatchId === match.id);
  const tvBonus = isFeaturedTvMatch && lgCtx ? getFeaturedMatchTvBonus(lgCtx) : 0;

  const computeLoanTick = (club: Club): { payment: number; nextLoan: ClubLoan | null | undefined } => {
    if (!bankLoans || club.isBot || !club.loan || club.loan.remainingInstallments <= 0) {
      return { payment: 0, nextLoan: club.loan };
    }
    const loan = club.loan;
    const totalLeft = loan.remainingPrincipal + loan.remainingInterest;
    const payment = Math.min(loan.installmentAmount, totalLeft);
    const interestRatio = totalLeft > 0 ? loan.remainingInterest / totalLeft : 0;
    const interestPart = Math.min(loan.remainingInterest, Math.round(payment * interestRatio));
    const principalPart = Math.min(loan.remainingPrincipal, Math.max(0, payment - interestPart));
    const nextRemPrincipal = Math.max(0, loan.remainingPrincipal - principalPart);
    const nextRemInterest = Math.max(0, loan.remainingInterest - interestPart);
    const nextRemInstallments = Math.max(0, loan.remainingInstallments - 1);

    if (nextRemInstallments <= 0 || nextRemPrincipal + nextRemInterest <= 0) {
      return { payment, nextLoan: undefined };
    }
    return {
      payment,
      nextLoan: {
        ...loan,
        remainingInstallments: nextRemInstallments,
        remainingPrincipal: nextRemPrincipal,
        remainingInterest: nextRemInterest,
      },
    };
  };

  const homeLoanTick = computeLoanTick(home);
  const awayLoanTick = computeLoanTick(away);

  const homeEcon: MatchEconomicsBreakdown = {
    clubId: home.id,
    gateReceipts: homeGate.gateReceipts,
    attendance: homeGate.attendance,
    sponsorIncome: homeSponsor,
    salaryExpense: homeSalary,
    ...(extraRevenue ? { merchandisingIncome: homeMerch } : {}),
    ...(tvBonus > 0 ? { tvBonusIncome: tvBonus } : {}),
    ...(homeLoanTick.payment > 0 ? { loanPaymentExpense: homeLoanTick.payment } : {}),
    ...(typeof matchAppealScore === 'number' ? { matchAppeal: matchAppealScore } : {}),
    netBalance:
      homeGate.gateReceipts + homeSponsor + homeMerch + tvBonus - homeSalary - homeLoanTick.payment,
    fanHappinessDelta: homeHappyDelta,
  };

  const awayEcon: MatchEconomicsBreakdown = {
    clubId: away.id,
    gateReceipts: 0,
    attendance: 0,
    sponsorIncome: awaySponsor,
    salaryExpense: awaySalary,
    ...(extraRevenue ? { merchandisingIncome: awayMerch } : {}),
    ...(tvBonus > 0 ? { tvBonusIncome: tvBonus } : {}),
    ...(awayLoanTick.payment > 0 ? { loanPaymentExpense: awayLoanTick.payment } : {}),
    netBalance: awaySponsor + awayMerch + tvBonus - awaySalary - awayLoanTick.payment,
    fanHappinessDelta: awayHappyDelta,
  };

  const updateStanding = (
    club: Club,
    gf: number,
    ga: number,
    econ: MatchEconomicsBreakdown,
    isDoubleForfeit: boolean,
    nextLoan: ClubLoan | null | undefined
  ): Club => {
    const win = !isDoubleForfeit && gf > ga ? 1 : 0;
    const draw = !isDoubleForfeit && gf === ga ? 1 : 0;
    const loss = isDoubleForfeit || gf < ga ? 1 : 0;
    const nextClub: Club = {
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
    if (nextLoan) nextClub.loan = nextLoan;
    else delete nextClub.loan;
    return nextClub;
  };

  const updatedClubs = clubs.map((c) => {
    if (c.id === home.id) {
      return updateStanding(c, match.homeScore, match.awayScore, homeEcon, doubleForfeit, homeLoanTick.nextLoan);
    }
    if (c.id === away.id) {
      return updateStanding(c, match.awayScore, match.homeScore, awayEcon, doubleForfeit, awayLoanTick.nextLoan);
    }
    return c;
  });

  const analytics =
    match.analytics ?? computeMatchAnalytics(match, home, away, homePlayers, awayPlayers);

  // Extract minutes played and in-match disciplinary / medical events
  const participation = computeMatchParticipation(match, home, away, homePlayers, awayPlayers);

  const singleYellowIds = new Set<string>();
  const redCardByPlayerId = new Map<string, { reason: SuspensionReason; rounds: number }>();
  const injuryByPlayerId = new Map<
    string,
    { isKnock: boolean; injuryType: string; injuryRounds: number }
  >();

  if (!match.forfeit) {
    for (const ev of match.timeline) {
      if (ev.kind === 'yellow_card' && ev.playerId) {
        singleYellowIds.add(ev.playerId);
      } else if (ev.kind === 'red_card' && ev.playerId) {
        if (ev.isSecondYellow) {
          // Double yellow does NOT add to the 5-yellow accumulation cycle
          singleYellowIds.delete(ev.playerId);
          redCardByPlayerId.set(ev.playerId, {
            reason: 'double_yellow',
            rounds: Math.max(1, ev.suspensionRounds ?? 1),
          });
        } else {
          redCardByPlayerId.set(ev.playerId, {
            reason: 'red_direct',
            rounds: Math.max(1, ev.suspensionRounds ?? 1),
          });
        }
      } else if (ev.kind === 'injury' && ev.playerId) {
        const isKnock = Boolean(ev.isKnock);
        injuryByPlayerId.set(ev.playerId, {
          isKnock,
          injuryType: ev.injuryType ?? (isKnock ? 'Molestias' : 'Lesión muscular'),
          injuryRounds: isKnock ? 0 : Math.max(1, ev.injuryRounds ?? 1),
        });
      }
    }
  }

  // Build performance-based stat deltas for Arcade Mode
  const perfDeltaByPlayerId = new Map<
    string,
    { statKey: keyof PlayerStats; delta: number; rating: number }
  >();
  if (options?.applyPerformanceStats && !match.forfeit) {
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

  const involvedClubIds = new Set([home.id, away.id]);
  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const performanceChanges: MatchPerformanceChange[] = [];
  const incidents: MatchSettlementIncident[] = [];

  if (match.forfeit) {
    incidents.push({
      kind: 'forfeit',
      message: match.forfeit.reason,
    });
  }

  const updatedPlayers = players.map((p) => {
    if (!p.ownerClubId || !involvedClubIds.has(p.ownerClubId)) return p;

    const part = participation.get(p.id);
    const minutesPlayed = part?.minutesPlayed ?? 0;

    // 1. Proportional stamina drain (~3.5% per 90', scaled multiplicatively by Fitness Coach) or bench recovery (+17%)
    const ownerForStamina = clubById.get(p.ownerClubId);
    const fitnessLvl =
      ownerForStamina && !ownerForStamina.isBot
        ? getClubStaffLevel(ownerForStamina.staff, 'fitnessCoach', clubStaff)
        : 0;
    const drainMult = STAFF_EFFECT_TABLES.fitnessDrainMultiplier[fitnessLvl];
    const staminaDelta = computeMatchStaminaDelta(minutesPlayed, drainMult);
    const nextStamina = Math.max(
      ENERGY_BALANCE.minStamina,
      Math.min(ENERGY_BALANCE.maxStamina, p.stamina + staminaDelta)
    );

    // 2. Tick down PRE-MATCH injuries and suspensions (-1 round served during this round)
    let healthStatus = getPlayerHealthStatus(p);
    let injuryRounds = getPlayerInjuryRounds(p);
    let injuryType = p.injuryType;

    if (healthStatus === 'injured' && injuryRounds > 0) {
      injuryRounds = Math.max(0, injuryRounds - 1);
      if (injuryRounds === 0) {
        healthStatus = 'healthy';
        injuryType = undefined;
      }
    } else if (healthStatus === 'knock' && minutesPlayed === 0) {
      // Rested 'Tocado' players heal automatically to healthy after 0 minutes played
      healthStatus = 'healthy';
      injuryType = undefined;
    }

    let suspRounds = getPlayerSuspensionRounds(p);
    let suspReason = p.suspensionReason;
    if (suspRounds > 0) {
      suspRounds = Math.max(0, suspRounds - 1);
      if (suspRounds === 0) {
        suspReason = undefined;
      }
    }

    let yellows = getPlayerYellowCards(p);

    // 3. Apply NEW disciplinary sanctions earned during this match (served starting next round)
    const redCard = redCardByPlayerId.get(p.id);
    if (redCard) {
      suspRounds = Math.max(suspRounds, redCard.rounds);
      suspReason = redCard.reason;
      if (redCard.rounds >= 2) {
        const clubName = clubById.get(p.ownerClubId)?.shortName ?? '';
        incidents.push({
          kind: 'suspension',
          message: `🟥 ${p.name} (${clubName}) sancionado ${redCard.rounds} jornadas (${getSuspensionReasonLabel(redCard.reason)}).`,
        });
      }
    }

    if (singleYellowIds.has(p.id)) {
      yellows += 1;
      if (yellows >= 5) {
        yellows = 0;
        if (!redCard) {
          suspRounds = Math.max(suspRounds, 1);
          suspReason = 'yellow_accumulation';
        }
      }
    }

    // 4. Apply NEW medical incidents suffered during this match (served starting next round)
    const newInjury = injuryByPlayerId.get(p.id);
    if (newInjury) {
      if (newInjury.isKnock) {
        healthStatus = 'knock';
        injuryRounds = 0;
        injuryType = newInjury.injuryType;
      } else {
        healthStatus = 'injured';
        injuryRounds = newInjury.injuryRounds;
        injuryType = newInjury.injuryType;
        if (newInjury.injuryRounds >= 3) {
          const clubName = clubById.get(p.ownerClubId)?.shortName ?? '';
          incidents.push({
            kind: 'injury',
            message: `🚑 ${p.name} (${clubName}): ${newInjury.injuryType} (${newInjury.injuryRounds} jornadas de baja).`,
          });
        }
      }
    }

    let nextPlayer: Player = {
      ...p,
      stamina: nextStamina,
      healthStatus,
      injuryRoundsRemaining: injuryRounds,
      yellowCardsSeason: yellows,
      suspensionRoundsRemaining: suspRounds,
    };
    if (injuryType && healthStatus !== 'healthy') nextPlayer.injuryType = injuryType;
    else delete nextPlayer.injuryType;
    if (suspReason && suspRounds > 0) nextPlayer.suspensionReason = suspReason;
    else delete nextPlayer.suspensionReason;

    // 5. Arcade Mode match performance stat progression (positive gains weighted by age curve + Assistant Coach U23 bonus;
    //    Doble Progresión consumable bypasses 30+ age penalty and adds +1 guaranteed when earning a positive gain)
    const perfChange = perfDeltaByPlayerId.get(p.id);
    if (perfChange) {
      const perfAgeRng = createSeededRng(`perf_age_${match.id}_s${match.season}_r${match.round}_${p.id}`);
      const ownerClub = clubById.get(p.ownerClubId);
      const hasDoubleProg = hasActiveDoubleProgression(p.id, ownerClub?.activeConsumableEffects);
      const hasDilemmaProg = hasBonusProgressionDilemma(ownerClub, p.id);
      const assistantLvl =
        ownerClub && !ownerClub.isBot
          ? getClubStaffLevel(ownerClub.staff, 'assistantCoach', clubStaff)
          : 0;
      const u23BonusProb = STAFF_EFFECT_TABLES.assistantU23BonusProb[assistantLvl];
      let effectiveDelta: number;
      if (perfChange.delta > 0) {
        if (hasDoubleProg) {
          // Bypass 30+ age attenuation (effective age <= 29 keeps 100% base gain + young <23 bonus) and add +1 guaranteed
          const baseWeighted =
            nextPlayer.age >= 30
              ? perfChange.delta
              : applyAgeWeightedStatGain(perfChange.delta, nextPlayer.age, perfAgeRng, u23BonusProb);
          effectiveDelta = baseWeighted + 1;
        } else {
          effectiveDelta = applyAgeWeightedStatGain(
            perfChange.delta,
            nextPlayer.age,
            perfAgeRng,
            u23BonusProb
          );
        }
        if (hasDilemmaProg && effectiveDelta > 0) {
          effectiveDelta += 1;
        }
      } else {
        effectiveDelta = perfChange.delta;
      }
      if (effectiveDelta !== 0) {
        const ovrBefore = nextPlayer.ovr;
        const evolvedRaw = applyMatchPerformanceDeltaToPlayer(
          nextPlayer,
          perfChange.statKey,
          effectiveDelta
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
    incidents,
  };
}

/**
 * Builds a complete, broadcast-ready replay timeline strictly faithful to a persisted `MatchRecord`.
 * - NEVER re-simulates a different score or alters any persisted goals, minutes, cards, injuries,
 *   substitutions, saves, ratings, or MVP.
 * - If the match was compacted for Firestore storage (retaining only key events or goals),
 *   deterministically weaves smooth 2D pitch possession frames, kickoff (0'), halftime (45'),
 *   and fulltime (94') around the exact persisted events using `match.id` as seed.
 */
export function buildReplayTimelineForMatch(
  match: MatchRecord,
  homeClub: Club,
  awayClub: Club
): MatchEvent[] {
  if (match.forfeit) return match.timeline;

  const hasKickoff = match.timeline.some((ev) => ev.kind === 'kickoff');
  const hasHalftime = match.timeline.some((ev) => ev.kind === 'halftime');
  const hasFulltime = match.timeline.some((ev) => ev.kind === 'fulltime');
  const hasAmbient = match.timeline.some((ev) => ev.kind === 'possession');

  if (hasKickoff && hasHalftime && hasFulltime && hasAmbient && match.timeline.length >= 25) {
    return match.timeline;
  }

  const rng = createSeededRng(`replay_${match.id}_s${match.season}_r${match.round}`);
  const homePossShare = (match.analytics?.homeStats.possessionPct ?? 50) / 100;

  // Preserve every persisted non-structural event verbatim, filling visual coordinates/text if compacted
  const persistedEvents = match.timeline
    .filter((ev) => ev.kind !== 'kickoff' && ev.kind !== 'halftime' && ev.kind !== 'fulltime')
    .sort((a, b) => a.minute - b.minute);

  const enrichedPersisted: MatchEvent[] = persistedEvents.map((ev) => {
    const isGoal = ev.kind === 'goal' || ev.kind === 'penalty_goal';
    const clubName = ev.team === 'home' ? homeClub.clubName : awayClub.clubName;
    const ballZone =
      ev.ballZone !== 0
        ? ev.ballZone
        : isGoal
          ? ev.team === 'home'
            ? 0.92
            : -0.92
          : ev.team === 'home'
            ? 0.45
            : -0.45;
    const ballY =
      ev.ballZone !== 0
        ? ev.ballY
        : isGoal
          ? +(0.38 + rng() * 0.24).toFixed(2)
          : +(0.2 + rng() * 0.6).toFixed(2);
    const text =
      ev.text && ev.text.trim().length > 0
        ? ev.text
        : ev.kind === 'penalty_goal'
          ? `¡GOL de penalti de ${clubName}! ${ev.playerName ?? 'El lanzador'} engaña al portero desde los once metros.`
          : ev.kind === 'goal'
            ? `¡GOL de ${clubName}! ${ev.playerName ?? 'El delantero'} culmina la jugada${ev.assistPlayerName ? ` tras asistencia de ${ev.assistPlayerName}` : ''}.`
            : `${clubName} protagoniza una acción clave en el minuto ${ev.minute}'.`;
    return {
      ...ev,
      ballZone,
      ballY,
      text,
    };
  });

  const busyMinutes = new Set<number>([0, 45, TOTAL_MATCH_MINUTES]);
  for (const ev of enrichedPersisted) {
    busyMinutes.add(ev.minute);
  }

  const ambientPhrasesHome = [
    `${homeClub.clubName} toca en mediocampo buscando espacios entre líneas.`,
    `Circulación paciente de ${homeClub.clubName} por banda para abrir la defensa.`,
    `${homeClub.clubName} presiona arriba y recupera rápido en campo rival.`,
    `Balón filtrado de ${homeClub.clubName} hacia tres cuartos de campo.`,
  ];
  const ambientPhrasesAway = [
    `${awayClub.clubName} construye desde atrás buscando salida limpia.`,
    `${awayClub.clubName} avanza por el costado intentando sorprender a la contra.`,
    `Buena posesión de ${awayClub.clubName} enfriando el ritmo del encuentro.`,
    `${awayClub.clubName} gana metros en la medular y merodea el área local.`,
  ];

  // Weave smooth ambient possession frames roughly every 3 minutes for continuous 2D pitch motion
  const ambientEvents: MatchEvent[] = [];
  for (let m = 2; m < TOTAL_MATCH_MINUTES; m += 3) {
    if (busyMinutes.has(m)) continue;
    const isHome = rng() < homePossShare;
    const team: 'home' | 'away' = isHome ? 'home' : 'away';
    const zone = isHome ? +(0.05 + rng() * 0.65).toFixed(2) : +(-0.05 - rng() * 0.65).toFixed(2);
    const y = +(0.18 + rng() * 0.64).toFixed(2);
    const phrases = isHome ? ambientPhrasesHome : ambientPhrasesAway;
    ambientEvents.push({
      minute: m,
      kind: 'possession',
      team,
      ballZone: zone,
      ballY: y,
      text: phrases[Math.floor(rng() * phrases.length)],
      homeScore: 0,
      awayScore: 0,
    });
  }

  // Merge all events chronologically and compute exact running scores strictly from persisted goals
  const combined: MatchEvent[] = [
    {
      minute: 0,
      kind: 'kickoff',
      team: 'neutral',
      ballZone: 0,
      ballY: 0.5,
      text: `¡Comienza el partido en el estadio de ${homeClub.clubName}!`,
      homeScore: 0,
      awayScore: 0,
    },
    ...enrichedPersisted,
    ...ambientEvents,
    {
      minute: 45,
      kind: 'halftime',
      team: 'neutral',
      ballZone: 0,
      ballY: 0.5,
      text: 'Pitido del árbitro: descanso tras los primeros 45 minutos.',
      homeScore: 0,
      awayScore: 0,
    },
    {
      minute: TOTAL_MATCH_MINUTES,
      kind: 'fulltime',
      team: 'neutral',
      ballZone: 0,
      ballY: 0.5,
      text: `Final del encuentro: ${homeClub.clubName} ${match.homeScore} - ${match.awayScore} ${awayClub.clubName}.`,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
    },
  ];

  const kindPriority = (k: MatchEvent['kind']): number => {
    if (k === 'kickoff') return 0;
    if (k === 'halftime') return 50;
    if (k === 'fulltime') return 99;
    if (k === 'possession') return 10;
    return 20;
  };
  combined.sort((a, b) => a.minute - b.minute || kindPriority(a.kind) - kindPriority(b.kind));

  let runningHome = 0;
  let runningAway = 0;
  return combined.map((ev) => {
    if (ev.kind === 'goal' || ev.kind === 'penalty_goal') {
      if (ev.team === 'home') runningHome += 1;
      else if (ev.team === 'away') runningAway += 1;
    }
    if (ev.kind === 'fulltime') {
      return {
        ...ev,
        homeScore: match.homeScore,
        awayScore: match.awayScore,
      };
    }
    return {
      ...ev,
      homeScore: runningHome,
      awayScore: runningAway,
    };
  });
}

/**
 * Resolves the exact list of `Player` participants for one side (`home` or `away`) of a match.
 * - For `scheduled` matches (Previa): returns the club's current squad.
 * - For `live` or `finished` matches: builds participants strictly from the recorded
 *   `match.lineups`, `match.analytics.playerRatings`, and `match.timeline`, searching across ALL
 *   league players (so a player sold or transferred right after the match still renders with their
 *   real avatar/nationality/name) and synthesizing a deterministic fallback from `playerRatings` /
 *   `timeline` if the player was purged/retired. Never leaks new post-match signings into a
 *   previously played match!
 */
export function resolveMatchParticipantsForClub(
  match: MatchRecord,
  side: 'home' | 'away',
  club: Club,
  allLeaguePlayers: Player[]
): Player[] {
  if (match.status === 'scheduled') {
    return allLeaguePlayers.filter((p) => p.ownerClubId === club.id);
  }

  const byId = new Map<string, Player>();
  for (const p of allLeaguePlayers) {
    byId.set(p.id, p);
  }

  const orderedIds: string[] = [];
  const seenIds = new Set<string>();
  const addId = (id: string | null | undefined) => {
    if (!id || seenIds.has(id)) return;
    seenIds.add(id);
    orderedIds.push(id);
  };

  // 1. Exact starting XI recorded on the match
  const recordedLineup = match.lineups?.[side];
  if (Array.isArray(recordedLineup)) {
    for (const id of recordedLineup) addId(id);
  }

  // 2. All rated participants for this club (covers starters + injury auto-substitutes)
  const ratingsByPlayerId = new Map<string, MatchPlayerRating>();
  if (match.analytics?.playerRatings) {
    for (const r of match.analytics.playerRatings) {
      if (r.clubId === club.id) {
        ratingsByPlayerId.set(r.playerId, r);
        addId(r.playerId);
      }
    }
  }

  // 3. Any additional participants referenced in the match timeline
  const timelineNameById = new Map<string, string>();
  const timelinePosById = new Map<string, Position>();
  for (const ev of match.timeline) {
    if (ev.team === side) {
      if (ev.playerId) {
        addId(ev.playerId);
        if (ev.playerName) timelineNameById.set(ev.playerId, ev.playerName);
      }
      if (ev.assistPlayerId) {
        addId(ev.assistPlayerId);
        if (ev.assistPlayerName) timelineNameById.set(ev.assistPlayerId, ev.assistPlayerName);
      }
      if (ev.subInPlayerId) {
        addId(ev.subInPlayerId);
        if (ev.subInPlayerName) timelineNameById.set(ev.subInPlayerId, ev.subInPlayerName);
      }
    } else if (ev.team !== 'neutral' && ev.keeperId) {
      addId(ev.keeperId);
      if (ev.keeperName) timelineNameById.set(ev.keeperId, ev.keeperName);
      timelinePosById.set(ev.keeperId, 'POR');
    }
  }

  // Legacy fallback if a forfeit or ancient match had no recorded participant IDs
  if (orderedIds.length === 0) {
    return allLeaguePlayers.filter((p) => p.ownerClubId === club.id);
  }

  const formationSlots = (FORMATIONS[club.tactics.formation] ?? FORMATIONS['4-4-2']).slots;
  const slotPosById = new Map<string, Position>();
  if (Array.isArray(recordedLineup)) {
    recordedLineup.forEach((id, idx) => {
      if (id && formationSlots[idx]) slotPosById.set(id, formationSlots[idx].position);
    });
  }

  return orderedIds.map((id) => {
    const livePlayer = byId.get(id);
    if (livePlayer) return livePlayer;

    const rating = ratingsByPlayerId.get(id);
    const pos: Position =
      rating?.position ?? slotPosById.get(id) ?? timelinePosById.get(id) ?? 'MC';
    const name = rating?.name ?? timelineNameById.get(id) ?? 'Jugador';
    const fallbackOvr = rating?.ovr ?? 62;
    return {
      id,
      ownerClubId: club.id,
      name,
      position: pos,
      nationality: rating?.nationality ?? 'ES',
      age: rating?.age ?? 24,
      avatarSeed: rating?.avatarSeed ?? `match_arch_${id}`,
      stats: {
        gk: pos === 'POR' ? fallbackOvr : 40,
        def: fallbackOvr,
        pas: fallbackOvr,
        dri: fallbackOvr,
        atk: fallbackOvr,
      },
      ovr: fallbackOvr,
      tier: rating?.tier ?? 'silver',
      marketValue: 500_000,
      seasonSalary: 100_000,
      stamina: 80,
      isForSale: false,
      cpuOfferAmount: null,
    };
  });
}
