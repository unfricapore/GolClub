import type {
  Club,
  ClubDivision,
  DivisionSize,
  HumanStartDivision,
  LeagueState,
  LeagueStructure,
  MatchRecord,
  SeasonSlot,
} from '../types/game';
import { DIVISIONS_CONFIG } from '../config/botScalingBalance';

/**
 * ============================================================================
 * FOOTBITO — UNIFIED SEASON CALENDAR (`SeasonSlot`) & DIVISIONS HELPERS
 * ============================================================================
 * Phase 1 generates pure `'league'` slots (`J1..J18` / `J1..J22`), keeping 100%
 * parity with `currentRound`/`totalRounds`, Classic real-clock auto-advance,
 * Arcade 1-Ready-Check, Replay and Anti-Spoiler.
 * Phase 2 will interleave `'cup'` and `'europe'` slots through this exact API.
 */

export function getLeagueStructure(
  league?: Pick<LeagueState, 'leagueStructure'> | null
): LeagueStructure {
  return league?.leagueStructure === 'divisions' ? 'divisions' : 'draft';
}

export function isDivisionsLeague(
  league?: Pick<LeagueState, 'leagueStructure'> | null
): boolean {
  return getLeagueStructure(league) === 'divisions';
}

export function getDivisionSize(
  league?: Pick<LeagueState, 'divisionSize'> | null
): DivisionSize {
  return league?.divisionSize === 12 ? 12 : 10;
}

export function getHumanStartDivision(
  league?: Pick<LeagueState, 'humanStartDivision'> | null
): HumanStartDivision {
  return league?.humanStartDivision === 'second' ? 'second' : 'first';
}

export function getClubDivision(club?: Pick<Club, 'division'> | null): ClubDivision {
  return club?.division === 2 ? 2 : 1;
}

export function getMatchDivision(
  match?: Pick<MatchRecord, 'division'> | null,
  clubMap?: ReadonlyMap<string, Pick<Club, 'division'>>
): ClubDivision {
  if (match?.division === 2) return 2;
  if (match?.division === 1) return 1;
  if (match && clubMap) {
    const homeDiv = clubMap.get((match as MatchRecord).homeClubId)?.division;
    if (homeDiv === 2) return 2;
  }
  return 1;
}

export function getDivisionPromoRelegCount(divisionSize: DivisionSize): number {
  return DIVISIONS_CONFIG.promoRelegCountBySize[divisionSize] ?? 2;
}

export function getTotalClubsForLeagueConfig(
  leagueStructure: LeagueStructure,
  maxTeams: number,
  divisionSize: DivisionSize = 10
): number {
  if (leagueStructure === 'divisions') {
    return divisionSize * 2;
  }
  const clamped = Math.max(10, Math.min(20, Math.round(maxTeams || 10)));
  return clamped % 2 === 0 ? clamped : Math.min(20, clamped + 1);
}

/**
 * Generates the unified `SeasonSlot[]` sequence for a pure league season (Phase 1).
 * `scheduledAtByRound` optionally populates each slot's kickoff timestamp from the round fixtures.
 */
export function buildSeasonLeagueSlots(
  totalRounds: number,
  scheduledAtByRound?: ReadonlyMap<number, number>
): SeasonSlot[] {
  const safeRounds = Math.max(0, Math.floor(totalRounds));
  const slots: SeasonSlot[] = [];
  for (let r = 1; r <= safeRounds; r++) {
    const scheduledAt = scheduledAtByRound?.get(r);
    slots.push({
      index: r - 1,
      type: 'league',
      roundNumber: r,
      label: `Jornada ${r}`,
      ...(typeof scheduledAt === 'number' && Number.isFinite(scheduledAt) ? { scheduledAt } : {}),
    });
  }
  return slots;
}

/**
 * Resolves the active season's slot list, falling back cleanly to synthesized league slots
 * for legacy/migrated leagues where `seasonSlots` is omitted on wire.
 */
export function resolveSeasonSlots(
  league: Pick<LeagueState, 'seasonSlots' | 'totalRounds' | 'currentSeason' | 'matches'>
): SeasonSlot[] {
  if (Array.isArray(league.seasonSlots) && league.seasonSlots.length > 0) {
    return league.seasonSlots;
  }
  const scheduledByRound = new Map<number, number>();
  for (const m of league.matches ?? []) {
    if (m.season !== league.currentSeason) continue;
    const prev = scheduledByRound.get(m.round);
    if (prev === undefined || m.scheduledAt < prev) {
      scheduledByRound.set(m.round, m.scheduledAt);
    }
  }
  return buildSeasonLeagueSlots(league.totalRounds || 0, scheduledByRound);
}

export function getCurrentSeasonSlot(
  league: Pick<LeagueState, 'seasonSlots' | 'currentSlotIndex' | 'currentRound' | 'totalRounds' | 'currentSeason' | 'matches'>
): SeasonSlot | null {
  const slots = resolveSeasonSlots(league);
  if (slots.length === 0) return null;
  const idx =
    typeof league.currentSlotIndex === 'number' &&
    league.currentSlotIndex >= 0 &&
    league.currentSlotIndex < slots.length
      ? league.currentSlotIndex
      : Math.max(0, Math.min(slots.length - 1, (league.currentRound || 1) - 1));
  return slots[idx] ?? null;
}

export function getNextSeasonSlot(
  league: Pick<LeagueState, 'seasonSlots' | 'currentSlotIndex' | 'currentRound' | 'totalRounds' | 'currentSeason' | 'matches'>
): SeasonSlot | null {
  const slots = resolveSeasonSlots(league);
  const current = getCurrentSeasonSlot(league);
  if (!current) return null;
  return slots[current.index + 1] ?? null;
}

export function isLeagueSlot(slot: SeasonSlot | null | undefined): boolean {
  return slot?.type === 'league';
}
