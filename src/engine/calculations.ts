import type {
  ActiveConsumableEffect,
  ActivePlayerConsumableEffect,
  BankId,
  BankRateStatus,
  Club,
  ClubDivision,
  ClubLoan,
  ClubMailMessage,
  ConsumableItem,
  CountryCode,
  DraftFormat,
  DraftTurnDurationHours,
  DynamicSponsorContract,
  FormationId,
  LeagueEconomyModules,
  LeagueState,
  MarketBid,
  MatchAnalytics,
  MatchAppealBreakdown,
  MatchAppealFactor,
  MatchAppealTier,
  MatchRecord,
  MinigameDailyScore,
  MinigameType,
  PendingConsumablePack,
  Player,
  PlayerHealthStatus,
  PlayerProgression,
  PlayerProgressionEvent,
  PlayerProgressionSource,
  PlayerStats,
  PlayerTier,
  Position,
  PositionLine,
  PostDraftMarketRotations,
  SponsorContract,
  SponsorDurationTier,
  StatKey,
  SuspensionReason,
  TicketPriceLevel,
  TransferOffer,
} from '../types/game';
import {
  inferCountryFromPlayerName,
  isValidCountryCode,
} from './nationalities';
import {
  isClubCrestConfigEqual,
  sanitizeClubCrestConfig,
} from './crestCatalog';
import {
  LEGACY_MIGRATED_DRAFT_SETTINGS,
  ROOKIE_SALARY_MULTIPLIER,
} from '../config/draftBalance';
import {
  CLUB_MAILBOX_MAX_MESSAGES,
  getEnergyFatiguePenaltyPct,
  getEnergyPerformanceMultiplier,
  getSeasonNaturalDecline,
  MATCH_PERFORMANCE_THRESHOLDS,
  SEASON_AGE_PROGRESSION,
} from '../config/careerBalance';
import {
  CONSUMABLE_DEF_MAP,
  CONSUMABLE_LOCKER_LIMIT,
  MAX_TEMP_CONSUMABLES_PER_MATCH,
} from '../config/consumableBalance';
import {
  BANK_CONSTRAINTS,
  BANK_MAP,
  DYNAMIC_SPONSOR_RULES,
  DYNAMIC_TICKET_TIERS,
  FEATURED_TV_BALANCE,
  interpolateTicketOccupancy,
  MATCH_APPEAL_CONFIG,
  MATCH_APPEAL_TIERS,
  MERCHANDISING_BALANCE,
  STADIUM_LEVEL_2_UPGRADE_COST,
} from '../config/economyBalance';
import {
  getClubStaffLevel,
  isClubStaffDefault,
  STAFF_EFFECT_TABLES,
} from '../config/staffBalance';

export {
  buildBalancedRandomCrest,
  CLUB_COLOR_PALETTE,
  CREST_ACCENT_OPTIONS,
  CREST_CROWNS,
  CREST_EMBLEMS,
  CREST_FRAMES,
  CREST_PATTERNS,
  CREST_SHAPES,
  CREST_TEXT_BANNERS,
  DEFAULT_CLUB_CREST_CONFIG,
  DEFAULT_CREST_PATTERN,
  DEFAULT_CREST_SHAPE,
  isClubCrestConfigEqual,
  isValidCrestAccentColor,
  isValidCrestCrown,
  isValidCrestEmblem,
  isValidCrestFrame,
  isValidCrestPattern,
  isValidCrestShape,
  isValidCrestStars,
  isValidCrestTextBanner,
  normalizeCrestPattern,
  normalizeCrestShape,
  REFERENCE_CREST_PRESETS,
  resolveAccentHex,
  resolveClubCrestConfig,
  sanitizeClubCrestConfig,
} from './crestCatalog';

export const TIER_THRESHOLDS = {
  bronzeMax: 59,
  silverMax: 75,
  goldMax: 90,
} as const;

export const DEFAULT_INITIAL_BUDGET = 2_500_000;

export function normalizeClubShortName(rawShortName: string | undefined, clubName: string): string {
  const fromShort = (rawShortName ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase();
  if (fromShort.length >= 2) return fromShort;

  const words = clubName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ''))
    .filter(Boolean);

  if (words.length >= 3) {
    return `${words[0][0]}${words[1][0]}${words[2][0]}`.toUpperCase();
  }
  if (words.length === 2) {
    return `${words[0].slice(0, 2)}${words[1][0]}`.slice(0, 3).toUpperCase();
  }
  const compact = (words[0] ?? '').slice(0, 3).toUpperCase();
  return compact.length >= 2 ? compact : 'CLB';
}

export const INITIAL_BUDGET_PRESETS = [
  { id: 'low', label: 'Bajo', amount: 1_500_000, desc: '€1.500.000 · Gestión exigente' },
  { id: 'standard', label: 'Estándar', amount: 2_500_000, desc: '€2.500.000 · Equilibrado' },
  { id: 'high', label: 'Alto', amount: 4_000_000, desc: '€4.000.000 · Mercado activo' },
] as const;

export const ALL_POSITIONS: readonly Position[] = [
  'POR',
  'DFC',
  'LI',
  'LD',
  'MCD',
  'MC',
  'MCO',
  'MI',
  'MD',
  'EI',
  'ED',
  'DC',
] as const;

export const POSITION_META: Record<
  Position,
  { label: string; line: PositionLine; tacticalOrder: number }
> = {
  POR: { label: 'Portero', line: 'POR', tacticalOrder: 0 },
  DFC: { label: 'Defensa Central', line: 'DEF', tacticalOrder: 1 },
  LI: { label: 'Lateral Izquierdo', line: 'DEF', tacticalOrder: 2 },
  LD: { label: 'Lateral Derecho', line: 'DEF', tacticalOrder: 3 },
  MCD: { label: 'Medio Centro Defensivo', line: 'MED', tacticalOrder: 4 },
  MC: { label: 'Medio Centro', line: 'MED', tacticalOrder: 5 },
  MCO: { label: 'Medio Centro Ofensivo', line: 'MED', tacticalOrder: 6 },
  MI: { label: 'Medio Izquierdo', line: 'MED', tacticalOrder: 7 },
  MD: { label: 'Medio Derecho', line: 'MED', tacticalOrder: 8 },
  EI: { label: 'Extremo Izquierdo', line: 'DEL', tacticalOrder: 9 },
  ED: { label: 'Extremo Derecho', line: 'DEL', tacticalOrder: 10 },
  DC: { label: 'Delantero Centro', line: 'DEL', tacticalOrder: 11 },
};

export const POSITION_TACTICAL_ORDER: Record<Position, number> = {
  POR: 0,
  DFC: 1,
  LI: 2,
  LD: 3,
  MCD: 4,
  MC: 5,
  MCO: 6,
  MI: 7,
  MD: 8,
  EI: 9,
  ED: 10,
  DC: 11,
};

export function isValidPosition(pos: string): pos is Position {
  return Object.prototype.hasOwnProperty.call(POSITION_META, pos);
}

export function getPositionLine(pos: Position | PositionLine | string): PositionLine {
  if (pos === 'POR' || pos === 'DEF' || pos === 'MED' || pos === 'DEL') {
    return pos;
  }
  if (isValidPosition(pos)) {
    return POSITION_META[pos].line;
  }
  return 'MED';
}

export function getPositionFullName(pos: Position | string): string {
  if (isValidPosition(pos)) {
    return POSITION_META[pos].label;
  }
  switch (pos) {
    case 'DEF':
      return 'Defensa';
    case 'MED':
      return 'Centrocampista';
    case 'DEL':
      return 'Delantero';
    default:
      return pos;
  }
}

export type PositionPenaltySeverity = 'none' | 'minor' | 'mild' | 'severe' | 'critical';

export interface PositionCompatibility {
  naturalPos: Position;
  slotPos: Position;
  multiplier: number; // 1.0 | 0.95 | 0.90 | 0.70 | 0.50
  penaltyPct: number; // 0 | 5 | 10 | 30 | 50
  isOutOfPosition: boolean;
  severity: PositionPenaltySeverity;
  lineDistance: number; // 0 = same line, 1 = adjacent outfield, 2 = DEF<->DEL, 3 = GK mismatch
}

const OUTFIELD_LINE_INDEX: Record<Exclude<PositionLine, 'POR'>, number> = {
  DEF: 0,
  MED: 1,
  DEL: 2,
};

/**
 * Pure centralized rule for out-of-position compatibility and penalty multiplier:
 * - Exact natural position (e.g. ED -> ED, DFC -> DFC): 0% penalty (1.00)
 * - Different role within same line (e.g. MI -> MD, DFC -> LD, DC -> EI): -5% penalty (0.95)
 *   — cancelled to 0% ONLY when `hasRoleFit` (Ajuste de Rol consumable) is active!
 * - 1 line distance (DEF <-> MED or MED <-> DEL): -10% penalty (0.90) — never cancelled by Ajuste de Rol
 * - 2 lines distance (DEF <-> DEL): -30% penalty (0.70) — never cancelled by Ajuste de Rol
 * - GK as outfield or outfield as GK: -50% penalty (0.50) — never cancelled by Ajuste de Rol
 */
export function getPositionCompatibility(
  naturalPos: Position,
  slotPos: Position,
  hasRoleFit = false,
  assistantCoachLevel = 0
): PositionCompatibility {
  if (naturalPos === slotPos) {
    return {
      naturalPos,
      slotPos,
      multiplier: 1,
      penaltyPct: 0,
      isOutOfPosition: false,
      severity: 'none',
      lineDistance: 0,
    };
  }

  const naturalLine = getPositionLine(naturalPos);
  const slotLine = getPositionLine(slotPos);

  if (naturalLine === 'POR' || slotLine === 'POR') {
    return {
      naturalPos,
      slotPos,
      multiplier: 0.5,
      penaltyPct: 50,
      isOutOfPosition: true,
      severity: 'critical',
      lineDistance: 3,
    };
  }

  if (naturalLine === slotLine) {
    if (hasRoleFit) {
      return {
        naturalPos,
        slotPos,
        multiplier: 1,
        penaltyPct: 0,
        isOutOfPosition: false,
        severity: 'none',
        lineDistance: 0,
      };
    }
    const clampedAssistant = Math.max(
      0,
      Math.min(STAFF_EFFECT_TABLES.assistantSameLinePenaltyPct.length - 1, Math.floor(assistantCoachLevel))
    );
    const penaltyPct = STAFF_EFFECT_TABLES.assistantSameLinePenaltyPct[clampedAssistant];
    return {
      naturalPos,
      slotPos,
      multiplier: 1 - penaltyPct / 100,
      penaltyPct,
      isOutOfPosition: true,
      severity: 'minor',
      lineDistance: 0,
    };
  }

  const dist = Math.abs(OUTFIELD_LINE_INDEX[naturalLine] - OUTFIELD_LINE_INDEX[slotLine]);
  if (dist === 1) {
    return {
      naturalPos,
      slotPos,
      multiplier: 0.9,
      penaltyPct: 10,
      isOutOfPosition: true,
      severity: 'mild',
      lineDistance: 1,
    };
  }

  return {
    naturalPos,
    slotPos,
    multiplier: 0.7,
    penaltyPct: 30,
    isOutOfPosition: true,
    severity: 'severe',
    lineDistance: 2,
  };
}

// ============================================================================
// CONSUMABLE EFFECT HELPERS (role_fit, stat_boost, ovr_boost, master_plan, double_progression)
// ============================================================================

export function getPlayerActiveConsumableEffects(
  playerId: string | undefined,
  activeEffects?: readonly ActiveConsumableEffect[]
): ActivePlayerConsumableEffect[] {
  if (!playerId || !activeEffects || activeEffects.length === 0) return [];
  return activeEffects.filter(
    (e): e is ActivePlayerConsumableEffect =>
      e.kind !== 'master_plan' && e.playerId === playerId && e.remainingMatches > 0
  );
}

export function hasActiveRoleFit(
  playerId: string | undefined,
  activeEffects?: readonly ActiveConsumableEffect[]
): boolean {
  if (!playerId || !activeEffects || activeEffects.length === 0) return false;
  return activeEffects.some(
    (e) => e.kind === 'role_fit' && e.playerId === playerId && e.remainingMatches > 0
  );
}

export function hasActiveMasterPlan(
  activeEffects?: readonly ActiveConsumableEffect[]
): boolean {
  if (!activeEffects || activeEffects.length === 0) return false;
  return activeEffects.some((e) => e.kind === 'master_plan' && e.remainingMatches > 0);
}

export function hasActiveDoubleProgression(
  playerId: string | undefined,
  activeEffects?: readonly ActiveConsumableEffect[]
): boolean {
  if (!playerId || !activeEffects || activeEffects.length === 0) return false;
  return activeEffects.some(
    (e) => e.kind === 'double_progression' && e.playerId === playerId && e.remainingMatches > 0
  );
}

export function hasActivePerformanceBoost(
  playerId: string | undefined,
  activeEffects?: readonly ActiveConsumableEffect[]
): boolean {
  if (!playerId || !activeEffects || activeEffects.length === 0) return false;
  return activeEffects.some(
    (e) =>
      (e.kind === 'stat_boost' || e.kind === 'ovr_boost' || e.kind === 'double_progression') &&
      e.playerId === playerId &&
      e.remainingMatches > 0
  );
}

/**
 * Returns the player's match-effective 5 stats after applying temporary match consumables
 * (`stat_boost` +3 on targetStat, `ovr_boost` +2 on all 5 stats, capped at 99).
 */
export function getEffectivePlayerStats(
  player: Pick<Player, 'id' | 'stats'>,
  activeEffects?: readonly ActiveConsumableEffect[]
): PlayerStats {
  const playerEffects = getPlayerActiveConsumableEffects(player.id, activeEffects);
  if (playerEffects.length === 0) return player.stats;

  let next: PlayerStats | null = null;
  for (const eff of playerEffects) {
    if (eff.kind === 'stat_boost' && eff.targetStat) {
      const amt = eff.amount ?? 3;
      const base: PlayerStats = next ?? { ...player.stats };
      base[eff.targetStat] = clampStat(base[eff.targetStat] + amt);
      next = base;
    } else if (eff.kind === 'ovr_boost') {
      const amt = eff.amount ?? 2;
      const base: PlayerStats = next ?? { ...player.stats };
      base.atk = clampStat(base.atk + amt);
      base.def = clampStat(base.def + amt);
      base.gk = clampStat(base.gk + amt);
      base.pas = clampStat(base.pas + amt);
      base.dri = clampStat(base.dri + amt);
      next = base;
    }
  }
  return next ?? player.stats;
}

/**
 * Returns the player's boosted base OVR (before out-of-position / knock / fatigue penalties)
 * incorporating active temporary `stat_boost` (+3 stat) or `ovr_boost` (+2 OVR).
 */
export function getBoostedPlayerBaseOvr(
  player: Pick<Player, 'position' | 'ovr'> & Partial<Pick<Player, 'id' | 'stats'>>,
  activeEffects?: readonly ActiveConsumableEffect[]
): number {
  if (!player.id || !activeEffects || activeEffects.length === 0) return player.ovr;
  const playerEffects = getPlayerActiveConsumableEffects(player.id, activeEffects);
  if (playerEffects.length === 0) return player.ovr;

  const ovrBoost = playerEffects.find((e) => e.kind === 'ovr_boost');
  if (ovrBoost) {
    return clampStat(player.ovr + (ovrBoost.amount ?? 2));
  }
  const statBoost = playerEffects.find((e) => e.kind === 'stat_boost' && e.targetStat);
  if (statBoost && player.stats) {
    const boostedStats = getEffectivePlayerStats(
      { id: player.id, stats: player.stats },
      activeEffects
    );
    return Math.max(player.ovr, calculatePlayerOvr(player.position, boostedStats));
  }
  return player.ovr;
}

/**
 * Preserves up to `CLUB_MAILBOX_MAX_MESSAGES` (25) permanent club letters (retirements, youth,
 * player pack rewards) while keeping active pending consumable pack mails alongside them so
 * unopened post-match consumable packs never evict permanent history.
 */
export function pruneClubMailbox(mailbox: readonly ClubMailMessage[] | undefined): ClubMailMessage[] {
  if (!Array.isArray(mailbox) || mailbox.length === 0) return [];
  const permanent: ClubMailMessage[] = [];
  const consumableMails: ClubMailMessage[] = [];
  const pendingDilemmas: ClubMailMessage[] = [];
  const resolvedDilemmasAndSponsors: ClubMailMessage[] = [];
  for (const msg of mailbox) {
    if (msg.consumablePackId) {
      consumableMails.push(msg);
    } else if (msg.category === 'dilemma') {
      if (msg.dilemma && !msg.dilemma.resolvedOptionId) {
        pendingDilemmas.push(msg);
      } else {
        resolvedDilemmasAndSponsors.push(msg);
      }
    } else if (msg.category === 'sponsor') {
      resolvedDilemmasAndSponsors.push(msg);
    } else {
      permanent.push(msg);
    }
  }
  const cappedPermanent = permanent.slice(0, CLUB_MAILBOX_MAX_MESSAGES);
  const cappedConsumable = consumableMails.slice(0, 25);
  const cappedPendingDilemmas = pendingDilemmas.slice(0, 10);
  const cappedEconomyHistory = resolvedDilemmasAndSponsors.slice(0, 4);
  return [
    ...cappedPendingDilemmas,
    ...cappedConsumable,
    ...cappedPermanent,
    ...cappedEconomyHistory,
  ].sort((a, b) => b.createdAt - a.createdAt);
}

export const KNOCK_OVR_MULTIPLIER = 0.88; // -12% effective OVR when playing with a knock ('Tocado')

export function getPlayerHealthStatus(
  player: Pick<Player, 'healthStatus' | 'injuryRoundsRemaining'>
): PlayerHealthStatus {
  if (player.healthStatus === 'injured' || (player.injuryRoundsRemaining ?? 0) > 0) {
    return 'injured';
  }
  if (player.healthStatus === 'knock') return 'knock';
  return 'healthy';
}

export function getPlayerInjuryRounds(
  player: Pick<Player, 'injuryRoundsRemaining' | 'healthStatus'>
): number {
  if (player.healthStatus === 'injured' || (player.injuryRoundsRemaining ?? 0) > 0) {
    return Math.max(1, Math.floor(player.injuryRoundsRemaining ?? 1));
  }
  return 0;
}

export function getPlayerSuspensionRounds(
  player: Pick<Player, 'suspensionRoundsRemaining'>
): number {
  return Math.max(0, Math.floor(player.suspensionRoundsRemaining ?? 0));
}

export function getPlayerYellowCards(player: Pick<Player, 'yellowCardsSeason'>): number {
  return Math.max(0, Math.floor(player.yellowCardsSeason ?? 0));
}

export function isPlayerAvailableForMatch(
  player: Pick<Player, 'healthStatus' | 'injuryRoundsRemaining' | 'suspensionRoundsRemaining'>
): boolean {
  return getPlayerHealthStatus(player) !== 'injured' && getPlayerSuspensionRounds(player) <= 0;
}

export function isPlayerKnocked(
  player: Pick<Player, 'healthStatus' | 'injuryRoundsRemaining'>
): boolean {
  return getPlayerHealthStatus(player) === 'knock';
}

export function getSuspensionReasonLabel(reason?: SuspensionReason): string {
  switch (reason) {
    case 'red_direct':
      return 'Roja directa';
    case 'double_yellow':
      return 'Doble amarilla';
    case 'yellow_accumulation':
      return 'Acumulación (5 amarillas)';
    default:
      return 'Sanción disciplinaria';
  }
}

/**
 * Applies realistic age-based recovery multiplier to base injury duration:
 * - <= 23 years: x0.85 (min 1)
 * - 24-29 years: x1.00
 * - 30-33 years: x1.25 (ceil)
 * - >= 34 years: x1.50 (ceil)
 * Optionally caps to remaining rounds in the current season.
 */
export function applyAgeRecoveryMultiplier(
  baseRounds: number,
  age: number,
  remainingSeasonRounds?: number
): number {
  const safeBase = Math.max(1, Math.round(baseRounds));
  let adjusted = safeBase;
  if (age <= 23) {
    adjusted = Math.max(1, Math.round(safeBase * 0.85));
  } else if (age >= 34) {
    adjusted = Math.ceil(safeBase * 1.5);
  } else if (age >= 30) {
    adjusted = Math.ceil(safeBase * 1.25);
  }
  if (typeof remainingSeasonRounds === 'number' && remainingSeasonRounds > 0) {
    return Math.max(1, Math.min(adjusted, remainingSeasonRounds));
  }
  return Math.max(1, adjusted);
}

/**
 * Resets all injuries, knocks, suspensions, and season yellow cards when rolling into a new season.
 */
export function clearPlayerMedicalAndDisciplineForNewSeason(player: Player): Player {
  const next: Player = {
    ...player,
    healthStatus: 'healthy',
    injuryRoundsRemaining: 0,
    yellowCardsSeason: 0,
    suspensionRoundsRemaining: 0,
  };
  delete next.injuryType;
  delete next.suspensionReason;
  return next;
}

export interface EffectiveOvrBreakdownLine {
  kind: 'base' | 'position' | 'fatigue' | 'knock' | 'consumable' | 'final';
  label: string;
  value: string;
  tone: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface EffectiveOvrBreakdown {
  baseOvr: number;
  boostedBaseOvr: number;
  consumableOvrDelta: number;
  consumableDetails: string[];
  naturalPos: Position;
  slotPos: Position;
  positionPenaltyPct: number;
  positionRawPenaltyPct: number;
  positionSeverity: PositionPenaltySeverity;
  isOutOfPosition: boolean;
  roleFitActive: boolean;
  staminaPct: number | null;
  fatiguePenaltyPct: number;
  isKnocked: boolean;
  knockPenaltyPct: number;
  effectiveOvr: number;
  hasAnyModifier: boolean;
  lines: EffectiveOvrBreakdownLine[];
}

/**
 * Pure line-by-line breakdown of a player's effective OVR in a tactical slot.
 * Always keeps Position penalty, Fatigue penalty, Knock (-12%) and Active Consumables
 * as strictly independent entries — never hiding or masking one behind another.
 */
export function getEffectiveOvrBreakdown(
  player: Pick<Player, 'position' | 'ovr'> &
    Partial<Pick<Player, 'id' | 'stats' | 'healthStatus' | 'injuryRoundsRemaining' | 'stamina'>>,
  slotPos: Position,
  activeEffects?: readonly ActiveConsumableEffect[],
  assistantCoachLevel = 0
): EffectiveOvrBreakdown {
  const roleFit = hasActiveRoleFit(player.id, activeEffects);
  const rawCompat = getPositionCompatibility(player.position, slotPos, false, assistantCoachLevel);
  const compat = getPositionCompatibility(player.position, slotPos, roleFit, assistantCoachLevel);
  const roleFitActive = roleFit && rawCompat.severity === 'minor';

  const boostedBaseOvr = getBoostedPlayerBaseOvr(player, activeEffects);
  const consumableOvrDelta = boostedBaseOvr - player.ovr;
  const playerEffects = getPlayerActiveConsumableEffects(player.id, activeEffects);

  const consumableDetails: string[] = [];
  for (const eff of playerEffects) {
    const defName = CONSUMABLE_DEF_MAP[eff.defId]?.name;
    if (eff.kind === 'ovr_boost') {
      const amt = eff.amount ?? 2;
      consumableDetails.push(defName ? `+${amt} OVR · ${defName}` : `+${amt} OVR`);
    } else if (eff.kind === 'stat_boost' && eff.targetStat) {
      const amt = eff.amount ?? 3;
      const statLbl = STAT_SHORT_LABELS[eff.targetStat];
      consumableDetails.push(defName ? `+${amt} ${statLbl} · ${defName}` : `+${amt} ${statLbl}`);
    }
  }

  const staminaPct =
    player.stamina !== undefined && Number.isFinite(player.stamina)
      ? Math.round(Math.max(0, Math.min(100, player.stamina)))
      : null;
  const fatiguePenaltyPct = getEnergyFatiguePenaltyPct(player.stamina);
  const energyMult = getEnergyPerformanceMultiplier(player.stamina);

  const isKnocked = getPlayerHealthStatus(player) === 'knock';
  const knockPenaltyPct = isKnocked ? 12 : 0;
  const knockMult = isKnocked ? KNOCK_OVR_MULTIPLIER : 1;

  const totalMult = compat.multiplier * knockMult * energyMult;
  const effectiveOvr =
    totalMult === 1 ? boostedBaseOvr : Math.max(1, Math.round(boostedBaseOvr * totalMult));

  const lines: EffectiveOvrBreakdownLine[] = [
    {
      kind: 'base',
      label: 'OVR base',
      value: String(player.ovr),
      tone: 'neutral',
    },
  ];

  if (compat.isOutOfPosition) {
    lines.push({
      kind: 'position',
      label: 'Posición',
      value: `-${compat.penaltyPct}% (${player.position} → ${slotPos})`,
      tone:
        compat.severity === 'severe' || compat.severity === 'critical' ? 'danger' : 'warning',
    });
  } else if (roleFitActive) {
    lines.push({
      kind: 'position',
      label: 'Posición',
      value: '0% · Ajuste de Rol',
      tone: 'positive',
    });
  }

  if (fatiguePenaltyPct > 0) {
    lines.push({
      kind: 'fatigue',
      label: 'Fatiga',
      value: `${staminaPct ?? 0}% energía · -${fatiguePenaltyPct}%`,
      tone: (staminaPct ?? 100) < 30 ? 'danger' : 'warning',
    });
  }

  if (isKnocked) {
    lines.push({
      kind: 'knock',
      label: 'Estado Tocado',
      value: '-12%',
      tone: 'warning',
    });
  }

  if (consumableDetails.length > 0 || consumableOvrDelta > 0) {
    const value =
      consumableOvrDelta > 0 && consumableDetails.length > 0
        ? `+${consumableOvrDelta} OVR (${consumableDetails.join(', ')})`
        : consumableOvrDelta > 0
          ? `+${consumableOvrDelta} OVR`
          : consumableDetails.join(', ');
    lines.push({
      kind: 'consumable',
      label: 'Consumibles activos',
      value,
      tone: 'positive',
    });
  }

  const finalTone: EffectiveOvrBreakdownLine['tone'] =
    effectiveOvr > player.ovr
      ? 'positive'
      : effectiveOvr < player.ovr
        ? compat.severity === 'severe' ||
          compat.severity === 'critical' ||
          (staminaPct !== null && staminaPct < 30)
          ? 'danger'
          : 'warning'
        : 'neutral';

  lines.push({
    kind: 'final',
    label: 'OVR efectivo final',
    value: String(effectiveOvr),
    tone: finalTone,
  });

  const hasAnyModifier =
    compat.isOutOfPosition ||
    roleFitActive ||
    fatiguePenaltyPct > 0 ||
    isKnocked ||
    consumableDetails.length > 0 ||
    consumableOvrDelta > 0;

  return {
    baseOvr: player.ovr,
    boostedBaseOvr,
    consumableOvrDelta,
    consumableDetails,
    naturalPos: player.position,
    slotPos,
    positionPenaltyPct: compat.penaltyPct,
    positionRawPenaltyPct: rawCompat.penaltyPct,
    positionSeverity: compat.severity,
    isOutOfPosition: compat.isOutOfPosition,
    roleFitActive,
    staminaPct,
    fatiguePenaltyPct,
    isKnocked,
    knockPenaltyPct,
    effectiveOvr,
    hasAnyModifier,
    lines,
  };
}

/**
 * Computes the effective OVR of a player when deployed in a given tactical slot.
 * Delegates directly to `getEffectiveOvrBreakdown` so both can never diverge.
 */
export function getEffectiveOvr(
  player: Pick<Player, 'position' | 'ovr'> &
    Partial<Pick<Player, 'id' | 'stats' | 'healthStatus' | 'injuryRoundsRemaining' | 'stamina'>>,
  slotPos: Position,
  activeEffects?: readonly ActiveConsumableEffect[],
  assistantCoachLevel = 0
): number {
  return getEffectiveOvrBreakdown(player, slotPos, activeEffects, assistantCoachLevel).effectiveOvr;
}

/**
 * Computes the effective average OVR of a starting XI ordered by formation slots.
 * Empty slots (`null`) contribute 0 over the 11 formation positions when fewer than 11 players are fielded.
 */
export function getEffectiveTeamOvr(
  starters: (
    | (Pick<Player, 'position' | 'ovr'> &
        Partial<Pick<Player, 'id' | 'stats' | 'healthStatus' | 'injuryRoundsRemaining' | 'stamina'>>)
    | null
  )[],
  formation: FormationId,
  activeEffects?: readonly ActiveConsumableEffect[],
  assistantCoachLevel = 0
): number {
  if (starters.length === 0) return 0;
  const slots = FORMATIONS[formation].slots;
  const hasNullSlots = starters.some((s) => s === null);
  const denom = hasNullSlots ? slots.length : Math.min(starters.length, slots.length);
  if (denom === 0) return 0;
  let total = 0;
  const limit = Math.min(starters.length, slots.length);
  for (let i = 0; i < limit; i++) {
    const p = starters[i];
    if (p) total += getEffectiveOvr(p, slots[i].position, activeEffects, assistantCoachLevel);
  }
  return Math.round(total / denom);
}

/**
 * Builds a clear Spanish explanatory tooltip for out-of-position, knock, fatigue, and/or active consumable boosts.
 */
export function getOutOfPositionTooltip(
  player: Pick<Player, 'position' | 'ovr'> &
    Partial<Pick<Player, 'id' | 'stats' | 'healthStatus' | 'injuryRoundsRemaining' | 'stamina'>>,
  slotPos: Position,
  activeEffects?: readonly ActiveConsumableEffect[],
  assistantCoachLevel = 0
): string | null {
  const roleFit = hasActiveRoleFit(player.id, activeEffects);
  const rawCompat = getPositionCompatibility(player.position, slotPos, false, assistantCoachLevel);
  const compat = getPositionCompatibility(player.position, slotPos, roleFit, assistantCoachLevel);
  const fatiguePct = getEnergyFatiguePenaltyPct(player.stamina);
  const isKnocked = getPlayerHealthStatus(player) === 'knock';
  const boostedBaseOvr = getBoostedPlayerBaseOvr(player, activeEffects);
  const hasOvrBoost = boostedBaseOvr > player.ovr;
  const roleFitCancelled = roleFit && rawCompat.severity === 'minor';

  if (!compat.isOutOfPosition && fatiguePct === 0 && !isKnocked && !hasOvrBoost && !roleFitCancelled) {
    return null;
  }

  const effOvr = getEffectiveOvr(player, slotPos, activeEffects, assistantCoachLevel);
  if (compat.isOutOfPosition && fatiguePct === 0 && !isKnocked && !hasOvrBoost) {
    const label =
      compat.severity === 'minor'
        ? `Posición secundaria (natural: ${player.position})`
        : `Fuera de posición (natural: ${player.position})`;
    return `${label} · Media ${player.ovr} → ${effOvr} (-${compat.penaltyPct}%)`;
  }

  const reasons: string[] = [];
  if (hasOvrBoost) {
    reasons.push(`Potenciador activo (+${boostedBaseOvr - player.ovr} OVR)`);
  }
  if (roleFitCancelled) {
    reasons.push(`Ajuste de Rol activo (anula -${rawCompat.penaltyPct}% en ${slotPos})`);
  }
  if (compat.isOutOfPosition) {
    const label =
      compat.severity === 'minor'
        ? `Posición secundaria (natural: ${player.position}, -${compat.penaltyPct}%)`
        : `Fuera de posición (natural: ${player.position}, -${compat.penaltyPct}%)`;
    reasons.push(label);
  }
  if (fatiguePct > 0 && player.stamina !== undefined) {
    reasons.push(`Fatiga (${Math.round(player.stamina)}% energía, -${fatiguePct}%)`);
  }
  if (isKnocked) {
    reasons.push('Tocado (-12%)');
  }
  return `${reasons.join(' · ')} → Media efectiva ${player.ovr} → ${effOvr}`;
}

/**
 * Builds a short Spanish tooltip explaining low-energy fatigue impact (for squad roster / bench).
 */
export function getFatigueTooltip(
  player: Pick<Player, 'ovr' | 'stamina'>
): string | null {
  const penaltyPct = getEnergyFatiguePenaltyPct(player.stamina);
  if (penaltyPct <= 0) return null;
  const effOvr = Math.max(1, Math.round(player.ovr * (1 - penaltyPct / 100)));
  const riskNote =
    player.stamina < 30
      ? ' · Riesgo alto de lesión'
      : player.stamina < 50
        ? ' · Riesgo moderado de lesión'
        : '';
  return `Fatiga (${Math.round(player.stamina)}% energía): -${penaltyPct}% media efectiva (${player.ovr} → ${effOvr})${riskNote}. Conviene rotar.`;
}

export const FORMATIONS: Record<
  FormationId,
  { label: string; slots: { position: Position; x: number; y: number }[] }
> = {
  '4-4-2': {
    label: '4-4-2 Clásico',
    slots: [
      { position: 'POR', x: 50, y: 91 },
      { position: 'LI', x: 15, y: 70 },
      { position: 'DFC', x: 38, y: 72 },
      { position: 'DFC', x: 62, y: 72 },
      { position: 'LD', x: 85, y: 70 },
      { position: 'MI', x: 15, y: 44 },
      { position: 'MC', x: 38, y: 46 },
      { position: 'MC', x: 62, y: 46 },
      { position: 'MD', x: 85, y: 44 },
      { position: 'DC', x: 35, y: 15 },
      { position: 'DC', x: 65, y: 15 },
    ],
  },
  '4-3-3': {
    label: '4-3-3 Ofensivo',
    slots: [
      { position: 'POR', x: 50, y: 91 },
      { position: 'LI', x: 15, y: 70 },
      { position: 'DFC', x: 38, y: 72 },
      { position: 'DFC', x: 62, y: 72 },
      { position: 'LD', x: 85, y: 70 },
      { position: 'MC', x: 24, y: 44 },
      { position: 'MC', x: 50, y: 47 },
      { position: 'MC', x: 76, y: 44 },
      { position: 'EI', x: 18, y: 18 },
      { position: 'DC', x: 50, y: 13 },
      { position: 'ED', x: 82, y: 18 },
    ],
  },
  '3-5-2': {
    label: '3-5-2 Control',
    slots: [
      { position: 'POR', x: 50, y: 91 },
      { position: 'DFC', x: 23, y: 70 },
      { position: 'DFC', x: 50, y: 70 },
      { position: 'DFC', x: 77, y: 70 },
      { position: 'MI', x: 12, y: 46 },
      { position: 'MC', x: 33, y: 51 },
      { position: 'MC', x: 67, y: 51 },
      { position: 'MCO', x: 50, y: 34 },
      { position: 'MD', x: 88, y: 46 },
      { position: 'DC', x: 35, y: 13 },
      { position: 'DC', x: 65, y: 13 },
    ],
  },
  '5-3-2': {
    label: '5-3-2 Cerrojazo',
    slots: [
      { position: 'POR', x: 50, y: 91 },
      { position: 'LI', x: 11, y: 61 },
      { position: 'DFC', x: 30, y: 69 },
      { position: 'DFC', x: 50, y: 70 },
      { position: 'DFC', x: 70, y: 69 },
      { position: 'LD', x: 89, y: 61 },
      { position: 'MCD', x: 50, y: 47 },
      { position: 'MC', x: 25, y: 35 },
      { position: 'MC', x: 75, y: 35 },
      { position: 'DC', x: 35, y: 13 },
      { position: 'DC', x: 65, y: 13 },
    ],
  },
  '4-2-3-1': {
    label: '4-2-3-1 Equilibrio',
    slots: [
      { position: 'POR', x: 50, y: 91 },
      { position: 'LI', x: 15, y: 72 },
      { position: 'DFC', x: 38, y: 73 },
      { position: 'DFC', x: 62, y: 73 },
      { position: 'LD', x: 85, y: 72 },
      { position: 'MCD', x: 34, y: 53 },
      { position: 'MCD', x: 66, y: 53 },
      { position: 'MI', x: 17, y: 33 },
      { position: 'MCO', x: 50, y: 33 },
      { position: 'MD', x: 83, y: 33 },
      { position: 'DC', x: 50, y: 12 },
    ],
  },
};

export const MINIGAME_META: Record<
  MinigameType,
  {
    name: string;
    statKey: keyof PlayerStats;
    statLabel: string;
    mainPositions: PositionLine[];
    shortDesc: string;
    controlsHint: string;
  }
> = {
  regate: {
    name: 'Regate',
    statKey: 'dri',
    statLabel: 'Regate',
    mainPositions: ['MED'],
    shortDesc: 'Sin tiempo y a un fallo. Esquiva defensas rivales moviéndote carril a carril.',
    controlsHint: 'Flechas ◀ / ▶ o teclas A / D (paso a paso)',
  },
  ataque: {
    name: 'Ataque',
    statKey: 'atk',
    statLabel: 'Ataque',
    mainPositions: ['DEL'],
    shortDesc: '35s contrarreloj. Dispara a las escuadras superando al portero con la barra de precisión.',
    controlsHint: 'Espacio o clic/tap en la zona verde',
  },
  defensa: {
    name: 'Defensa',
    statKey: 'def',
    statLabel: 'Defensa',
    mainPositions: ['DEF'],
    shortDesc: 'Sin tiempo y a un fallo. Corta a cada delantero justo al pisar la zona amarilla.',
    controlsHint: 'Teclas 1, 2, 3 o botones de carril',
  },
  pases: {
    name: 'Pases',
    statKey: 'pas',
    statLabel: 'Pases',
    mainPositions: ['MED', 'DEF'],
    shortDesc: 'Sin tiempo y a un fallo. Conecta pases antes de que cierre el anillo y evita rivales.',
    controlsHint: 'Clic/tap rápido sobre compañeros del club',
  },
  porteria: {
    name: 'Portería',
    statKey: 'gk',
    statLabel: 'Portería',
    mainPositions: ['POR'],
    shortDesc: 'Sin tiempo y a un fallo. Cada vez más balones simultáneos y círculos más rápidos.',
    controlsHint: 'Teclas 1-6 o clic/tap sobre cada balón',
  },
};

export const TICKET_PRICES: Record<
  TicketPriceLevel,
  { label: string; euro: number; attendanceFactor: number; happinessMod: number; desc: string }
> = {
  low: {
    label: 'Bajo',
    euro: 12,
    attendanceFactor: 1.0,
    happinessMod: 3,
    desc: 'Estadio lleno y afición feliz',
  },
  normal: {
    label: 'Normal',
    euro: 22,
    attendanceFactor: 0.86,
    happinessMod: 0,
    desc: 'Equilibrio entre taquilla y ambiente',
  },
  high: {
    label: 'Alto',
    euro: 36,
    attendanceFactor: 0.65,
    happinessMod: -3,
    desc: 'Mayor ingreso por asiento, menos público',
  },
  abusive: {
    label: 'Abusivo',
    euro: 55,
    attendanceFactor: 0.42,
    happinessMod: -7,
    desc: 'Taquilla agresiva que enfada a la grada',
  },
};

export const SPONSOR_CATALOG: Omit<SponsorContract, 'signedSeason'>[] = [
  {
    id: 'sp_panaderia',
    name: 'Hornos del Estadio',
    tagline: 'Patrocinador de barrio fiable',
    seasonPayout: 1_800_000,
    minStadiumLevel: 1,
  },
  {
    id: 'sp_refresco',
    name: 'Cítrico Sport',
    tagline: 'Bebida isotónica oficial',
    seasonPayout: 3_200_000,
    minStadiumLevel: 1,
  },
  {
    id: 'sp_botas',
    name: 'TacoPro Calzado',
    tagline: 'Equipamiento técnico retro',
    seasonPayout: 5_400_000,
    minStadiumLevel: 2,
  },
  {
    id: 'sp_motor',
    name: 'Motores Iberia',
    tagline: 'Patrocinio principal de camiseta',
    seasonPayout: 8_500_000,
    minStadiumLevel: 4,
  },
  {
    id: 'sp_aereo',
    name: 'VueloGlobal Air',
    tagline: 'Naming rights del estadio',
    seasonPayout: 13_500_000,
    minStadiumLevel: 6,
  },
  {
    id: 'sp_tech',
    name: 'NubeNova Data',
    tagline: 'Socio tecnológico global',
    seasonPayout: 19_000_000,
    minStadiumLevel: 8,
  },
];

export function clampStat(val: number): number {
  return Math.max(1, Math.min(99, Math.round(val)));
}

export const MIN_PLAYER_AGE = 17;
export const MAX_PLAYER_AGE = 42;

export type AgeStage = 'prospect' | 'prime' | 'veteran' | 'legend';

export function clampPlayerAge(age: number): number {
  if (!Number.isFinite(age)) return 24;
  return Math.max(MIN_PLAYER_AGE, Math.min(MAX_PLAYER_AGE, Math.round(age)));
}

export function getPlayerAgeStage(age: number): {
  stage: AgeStage;
  label: string;
  shortLabel: string;
} {
  const safeAge = clampPlayerAge(age);
  if (safeAge <= 21) {
    return { stage: 'prospect', label: 'Promesa', shortLabel: 'Joven' };
  }
  if (safeAge <= 29) {
    return { stage: 'prime', label: 'Plenitud', shortLabel: 'Plenitud' };
  }
  if (safeAge <= 33) {
    return { stage: 'veteran', label: 'Veterano', shortLabel: 'Vet.' };
  }
  return { stage: 'legend', label: 'Leyenda', shortLabel: 'Leyenda' };
}

/**
 * Generates a realistic football player age (17..36 outfield, 18..37 GK)
 * shaped by position and OVR tier using a smooth triangular bell distribution.
 */
export function generatePlayerAge(
  position: Position,
  targetOvr: number,
  rng: () => number
): number {
  const isGk = position === 'POR';
  const tier = calculatePlayerTier(targetOvr);

  let minAge: number;
  let maxAge: number;
  let modeAge: number;

  if (tier === 'diamond') {
    minAge = isGk ? 21 : 19;
    maxAge = isGk ? 36 : 34;
    modeAge = isGk ? 28 : 26;
  } else if (tier === 'gold') {
    minAge = isGk ? 20 : 18;
    maxAge = isGk ? 36 : 35;
    modeAge = isGk ? 28 : 26;
  } else if (tier === 'silver') {
    minAge = isGk ? 19 : 18;
    maxAge = isGk ? 37 : 35;
    modeAge = isGk ? 27 : 25;
  } else {
    // Bronze: realistic mix of young academy prospects and experienced journeymen
    minAge = isGk ? 18 : 17;
    maxAge = isGk ? 37 : 36;
    modeAge = isGk ? 25 : 23;
  }

  // Inverse-CDF triangular distribution centered on modeAge
  const u = Math.max(0, Math.min(0.999999, rng()));
  const fc = (modeAge - minAge) / (maxAge - minAge);
  const raw =
    u < fc
      ? minAge + Math.sqrt(u * (maxAge - minAge) * (modeAge - minAge))
      : maxAge - Math.sqrt((1 - u) * (maxAge - minAge) * (maxAge - modeAge));

  return Math.max(minAge, Math.min(maxAge, Math.round(raw)));
}

/**
 * Ordered stat priority per position, sorted descending by OVR weight
 * (matching `calculatePlayerOvr`). Used to spill excess positive progression
 * above 99 into the next most impactful stat for the player's role.
 */
export const POSITION_STAT_PRIORITY: Record<Position, readonly (keyof PlayerStats)[]> = {
  POR: ['gk', 'def', 'pas', 'dri', 'atk'],
  DFC: ['def', 'pas', 'dri', 'atk', 'gk'],
  LI: ['def', 'pas', 'dri', 'atk', 'gk'],
  LD: ['def', 'pas', 'dri', 'atk', 'gk'],
  MCD: ['def', 'pas', 'dri', 'atk', 'gk'],
  MC: ['pas', 'dri', 'def', 'atk', 'gk'],
  MCO: ['pas', 'dri', 'atk', 'def', 'gk'],
  MI: ['dri', 'pas', 'atk', 'def', 'gk'],
  MD: ['dri', 'pas', 'atk', 'def', 'gk'],
  EI: ['atk', 'dri', 'pas', 'def', 'gk'],
  ED: ['atk', 'dri', 'pas', 'def', 'gk'],
  DC: ['atk', 'dri', 'pas', 'def', 'gk'],
};

export function getStatPriorityForPosition(position: Position): readonly (keyof PlayerStats)[] {
  return POSITION_STAT_PRIORITY[position];
}

export function getPrimaryStatKeyForPosition(position: Position): keyof PlayerStats {
  return POSITION_STAT_PRIORITY[position][0];
}

/**
 * Applies a stat delta starting at `preferredStatKey`.
 * - Positive deltas that exceed the 99 cap spill over into the next
 *   highest-weighted non-99 stat for the player's position.
 * - Negative deltas only affect `preferredStatKey`, clamped at `minFloor`
 *   (or the current value if already below `minFloor`).
 */
export function applyStatDeltaWithSpillover(
  stats: PlayerStats,
  position: Position,
  preferredStatKey: keyof PlayerStats,
  delta: number,
  minFloor = 1
): { updatedStats: PlayerStats; appliedChanges: { statKey: keyof PlayerStats; delta: number }[] } {
  const roundedDelta = Math.round(delta);
  if (roundedDelta === 0) {
    return { updatedStats: stats, appliedChanges: [] };
  }

  if (roundedDelta < 0) {
    const currentVal = stats[preferredStatKey];
    const effectiveFloor = Math.min(currentVal, minFloor);
    const nextVal = clampStat(Math.max(effectiveFloor, currentVal + roundedDelta));
    const actualDelta = nextVal - currentVal;
    if (actualDelta === 0) {
      return { updatedStats: stats, appliedChanges: [] };
    }
    return {
      updatedStats: { ...stats, [preferredStatKey]: nextVal },
      appliedChanges: [{ statKey: preferredStatKey, delta: actualDelta }],
    };
  }

  const priority = getStatPriorityForPosition(position);
  const order: (keyof PlayerStats)[] = [
    preferredStatKey,
    ...priority.filter((k) => k !== preferredStatKey),
  ];

  const updatedStats: PlayerStats = { ...stats };
  const appliedChanges: { statKey: keyof PlayerStats; delta: number }[] = [];
  let remaining = roundedDelta;

  for (const key of order) {
    if (remaining <= 0) break;
    const room = 99 - updatedStats[key];
    if (room <= 0) continue;
    const applied = Math.min(remaining, room);
    updatedStats[key] = clampStat(updatedStats[key] + applied);
    appliedChanges.push({ statKey: key, delta: applied });
    remaining -= applied;
  }

  return { updatedStats, appliedChanges };
}

/**
 * Balanced permanent +1 OVR jump for "Salto de Calidad" (Diamond):
 * Increments the player's key position-weighted stats minimally in round-robin order
 * (cap 99) until `calculatePlayerOvr(position, stats)` reaches exactly `ovr + 1`.
 */
export function applyBalancedOvrJump(
  player: Pick<Player, 'position' | 'stats' | 'ovr'>
): {
  updatedStats: PlayerStats;
  ovrAfter: number;
  appliedChanges: { statKey: StatKey; delta: number }[];
} {
  const currentOvr = calculatePlayerOvr(player.position, player.stats);
  const targetOvr = Math.min(99, Math.max(player.ovr, currentOvr) + 1);
  if (player.ovr >= 99 || currentOvr >= 99) {
    return { updatedStats: player.stats, ovrAfter: player.ovr, appliedChanges: [] };
  }

  const priority = getStatPriorityForPosition(player.position);
  const updatedStats: PlayerStats = { ...player.stats };
  const changeMap = new Map<StatKey, number>();

  let guard = 0;
  while (calculatePlayerOvr(player.position, updatedStats) < targetOvr && guard < 25) {
    let progressed = false;
    // Cycle across the top key stats (skipping stats already at 99)
    for (const key of priority) {
      if (updatedStats[key] >= 99) continue;
      updatedStats[key] = clampStat(updatedStats[key] + 1);
      changeMap.set(key, (changeMap.get(key) ?? 0) + 1);
      progressed = true;
      if (calculatePlayerOvr(player.position, updatedStats) >= targetOvr) {
        break;
      }
    }
    if (!progressed) break;
    guard++;
  }

  const ovrAfter = calculatePlayerOvr(player.position, updatedStats);
  const appliedChanges = priority
    .filter((k) => (changeMap.get(k) ?? 0) > 0)
    .map((k) => ({ statKey: k, delta: changeMap.get(k)! }));

  return { updatedStats, ovrAfter, appliedChanges };
}

export const STAT_SHORT_LABELS: Record<keyof PlayerStats, string> = {
  atk: 'ATQ',
  def: 'DEF',
  gk: 'POR',
  pas: 'PAS',
  dri: 'REG',
};

export const MAX_PLAYER_PROGRESSION_EVENTS = 6;

export function recordPlayerProgression(
  prevPlayer: Player,
  nextPlayer: Player,
  meta: {
    season: number;
    round: number;
    source: PlayerProgressionSource;
    statKey?: keyof PlayerStats;
    matchRating?: number;
  }
): Player {
  const priority = getStatPriorityForPosition(nextPlayer.position);
  const orderedKeys: (keyof PlayerStats)[] = meta.statKey
    ? [meta.statKey, ...priority.filter((k) => k !== meta.statKey)]
    : [...priority];

  const changes: { statKey: keyof PlayerStats; delta: number }[] = [];
  for (const key of orderedKeys) {
    const d = nextPlayer.stats[key] - prevPlayer.stats[key];
    if (d !== 0) {
      changes.push({ statKey: key, delta: d });
    }
  }
  if (changes.length === 0) return nextPlayer;

  const existing: PlayerProgression = prevPlayer.progression ?? {
    baseOvr: prevPlayer.ovr,
    statDeltas: { atk: 0, def: 0, gk: 0, pas: 0, dri: 0 },
    events: [],
  };

  const nextStatDeltas: PlayerStats = { ...existing.statDeltas };
  const addedEvents: PlayerProgressionEvent[] = [];
  const runningStats: PlayerStats = { ...prevPlayer.stats };
  let runningOvr = prevPlayer.ovr;

  for (let i = 0; i < changes.length; i++) {
    const ch = changes[i];
    nextStatDeltas[ch.statKey] += ch.delta;
    runningStats[ch.statKey] = nextPlayer.stats[ch.statKey];
    const stepOvrAfter =
      i === changes.length - 1
        ? nextPlayer.ovr
        : calculatePlayerOvr(nextPlayer.position, runningStats);

    addedEvents.push({
      season: meta.season,
      round: meta.round,
      source: meta.source,
      statKey: ch.statKey,
      delta: ch.delta,
      ovrBefore: runningOvr,
      ovrAfter: stepOvrAfter,
      ...(typeof meta.matchRating === 'number'
        ? { matchRating: Math.round(meta.matchRating * 10) / 10 }
        : {}),
    });
    runningOvr = stepOvrAfter;
  }

  const nextEvents = [...existing.events, ...addedEvents].slice(-MAX_PLAYER_PROGRESSION_EVENTS);

  return {
    ...nextPlayer,
    progression: {
      baseOvr: existing.baseOvr,
      statDeltas: nextStatDeltas,
      events: nextEvents,
    },
  };
}

/**
 * Arcade Mode performance-based progression/regression from match rating (3.0..10.0).
 * Replaces daily minigame training so players evolve organically from on-pitch form:
 * - >= 8.5 (or MVP >= 8.0): +2 primary stat
 * - >= 7.5 (or MVP >= 7.2): +1 primary stat
 * - 5.0..7.4: neutral (0)
 * - <= 4.9: -1 primary stat (< 5.0 failing grade)
 * - <= 3.5: -2 primary stat (very rare disaster)
 */
export function getMatchPerformanceStatChange(
  rating: number,
  position: Position,
  isMvp = false
): { statKey: keyof PlayerStats; delta: number } | null {
  const statKey = getPrimaryStatKeyForPosition(position);
  if (
    rating >= MATCH_PERFORMANCE_THRESHOLDS.plusTwo ||
    (isMvp && rating >= MATCH_PERFORMANCE_THRESHOLDS.plusTwoMvp)
  ) {
    return { statKey, delta: 2 };
  }
  if (
    rating >= MATCH_PERFORMANCE_THRESHOLDS.plusOne ||
    (isMvp && rating >= MATCH_PERFORMANCE_THRESHOLDS.plusOneMvp)
  ) {
    return { statKey, delta: 1 };
  }
  if (rating <= MATCH_PERFORMANCE_THRESHOLDS.minusTwo) {
    return { statKey, delta: -2 };
  }
  if (rating <= MATCH_PERFORMANCE_THRESHOLDS.minusOne) {
    return { statKey, delta: -1 };
  }
  return null;
}

export function applyMatchPerformanceDeltaToPlayer(
  player: Player,
  statKey: keyof PlayerStats,
  delta: number
): Player {
  if (delta === 0) return player;
  const { updatedStats, appliedChanges } = applyStatDeltaWithSpillover(
    player.stats,
    player.position,
    statKey,
    delta,
    30
  );

  if (appliedChanges.length === 0) return player;

  const ovr = calculatePlayerOvr(player.position, updatedStats);
  return {
    ...player,
    stats: updatedStats,
    ovr,
    tier: calculatePlayerTier(ovr),
    marketValue: calculateMarketValue(ovr),
    seasonSalary: calculatePlayerEffectiveSeasonSalary(ovr, player),
  };
}

/**
 * Advances a player by +1 year at season end with career curves from `careerBalance.ts`:
 * - Prospects (new age <= 21): +1 natural development in primary stat (spilling over by position weight if at 99).
 * - Veterans (steep decline curve): -1 / -2 / -3 in their 2 most relevant position attributes (floor 40).
 * - Draft Rookies: decrements `rookieSeasonsLeft` (at 0 they lose Rookie status, become transferable, and their salary recalculates to 100%).
 */
export function agePlayerForNewSeason(player: Player, season = 1): Player {
  const nextAge = clampPlayerAge((player.age || 24) + 1);
  const priorityStats = getStatPriorityForPosition(player.position);
  const primaryKey = priorityStats[0];

  // Handle Draft Rookie contract expiration/decrement at season rollover
  const wasRookie = isPlayerProtectedRookie(player);
  const nextRookieSeasonsLeft = wasRookie
    ? Math.max(0, (player.rookieSeasonsLeft ?? 1) - 1)
    : 0;
  const stillRookie = nextRookieSeasonsLeft > 0;

  const finalizeRookieFields = (candidate: Player): Player => {
    const out: Player = { ...candidate };
    if (stillRookie) {
      out.isRookie = true;
      out.rookieSeasonsLeft = nextRookieSeasonsLeft;
      out.seasonSalary = calculateRookieSeasonSalary(out.ovr);
    } else if (wasRookie || out.isRookie || out.rookieSeasonsLeft !== undefined) {
      delete out.isRookie;
      delete out.rookieSeasonsLeft;
      out.seasonSalary = calculateSeasonSalary(out.ovr);
    }
    return out;
  };

  if (nextAge <= SEASON_AGE_PROGRESSION.prospectMaxAge) {
    const { updatedStats, appliedChanges } = applyStatDeltaWithSpillover(
      player.stats,
      player.position,
      primaryKey,
      SEASON_AGE_PROGRESSION.prospectStatGain,
      SEASON_AGE_PROGRESSION.declineFloor
    );
    if (appliedChanges.length === 0) {
      return finalizeRookieFields({ ...player, age: nextAge });
    }
    const ovr = calculatePlayerOvr(player.position, updatedStats);
    const agedPlayer = finalizeRookieFields({
      ...player,
      age: nextAge,
      stats: updatedStats,
      ovr,
      tier: calculatePlayerTier(ovr),
      marketValue: calculateMarketValue(ovr),
      seasonSalary: calculateSeasonSalary(ovr),
    });
    return recordPlayerProgression(player, agedPlayer, {
      season,
      round: 0,
      source: 'age',
      statKey: primaryKey,
    });
  }

  const declineDelta = getSeasonNaturalDecline(nextAge, player.position);
  if (declineDelta === 0) {
    return finalizeRookieFields({ ...player, age: nextAge });
  }

  // Apply steep veteran decline to the 2 most relevant attributes for this position (floor 40)
  const targetStats = priorityStats.slice(0, SEASON_AGE_PROGRESSION.declineTopStatCount);
  const updatedStats: PlayerStats = { ...player.stats };
  let anyChanged = false;
  for (const key of targetStats) {
    const prev = updatedStats[key];
    const nextVal = Math.max(SEASON_AGE_PROGRESSION.declineFloor, prev + declineDelta);
    if (nextVal !== prev) {
      updatedStats[key] = nextVal;
      anyChanged = true;
    }
  }

  if (!anyChanged) {
    return finalizeRookieFields({ ...player, age: nextAge });
  }

  const ovr = calculatePlayerOvr(player.position, updatedStats);
  const agedPlayer = finalizeRookieFields({
    ...player,
    age: nextAge,
    stats: updatedStats,
    ovr,
    tier: calculatePlayerTier(ovr),
    marketValue: calculateMarketValue(ovr),
    seasonSalary: calculateSeasonSalary(ovr),
  });

  return recordPlayerProgression(player, agedPlayer, {
    season,
    round: 0,
    source: 'age',
    statKey: primaryKey,
  });
}

export function calculatePlayerTier(ovr: number): PlayerTier {
  if (ovr <= TIER_THRESHOLDS.bronzeMax) return 'bronze';
  if (ovr <= TIER_THRESHOLDS.silverMax) return 'silver';
  if (ovr <= TIER_THRESHOLDS.goldMax) return 'gold';
  return 'diamond';
}

/** Shared canonical helper mapping any OVR / stat (0-99) to its PlayerTier. */
export const getTierFromOvr = calculatePlayerTier;

export function getTierLabel(tier: PlayerTier): string {
  switch (tier) {
    case 'bronze':
      return 'Bronce';
    case 'silver':
      return 'Plata';
    case 'gold':
      return 'Oro';
    case 'diamond':
      return 'Diamante';
  }
}

export function calculatePlayerOvr(position: Position, stats: PlayerStats): number {
  let weighted = 0;
  switch (position) {
    case 'POR':
      weighted =
        stats.gk * 0.62 + stats.def * 0.16 + stats.pas * 0.14 + stats.dri * 0.04 + stats.atk * 0.04;
      break;
    case 'DFC':
      weighted =
        stats.def * 0.58 + stats.pas * 0.20 + stats.dri * 0.09 + stats.atk * 0.09 + stats.gk * 0.04;
      break;
    case 'LI':
    case 'LD':
      weighted =
        stats.def * 0.44 + stats.pas * 0.24 + stats.dri * 0.18 + stats.atk * 0.11 + stats.gk * 0.03;
      break;
    case 'MCD':
      weighted =
        stats.def * 0.36 + stats.pas * 0.34 + stats.dri * 0.18 + stats.atk * 0.10 + stats.gk * 0.02;
      break;
    case 'MC':
      weighted =
        stats.pas * 0.36 + stats.dri * 0.30 + stats.def * 0.17 + stats.atk * 0.15 + stats.gk * 0.02;
      break;
    case 'MCO':
      weighted =
        stats.pas * 0.34 + stats.dri * 0.30 + stats.atk * 0.28 + stats.def * 0.06 + stats.gk * 0.02;
      break;
    case 'MI':
    case 'MD':
      weighted =
        stats.dri * 0.34 + stats.pas * 0.32 + stats.atk * 0.20 + stats.def * 0.12 + stats.gk * 0.02;
      break;
    case 'EI':
    case 'ED':
      weighted =
        stats.atk * 0.40 + stats.dri * 0.34 + stats.pas * 0.19 + stats.def * 0.05 + stats.gk * 0.02;
      break;
    case 'DC':
      weighted =
        stats.atk * 0.56 + stats.dri * 0.22 + stats.pas * 0.14 + stats.def * 0.06 + stats.gk * 0.02;
      break;
  }
  return clampStat(weighted);
}

function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function expBand(t: number, minVal: number, maxVal: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return minVal * Math.pow(maxVal / minVal, clamped);
}

/**
 * Exponential market value curve calibrated per OVR tier:
 * - Bronce   (40-59): €150.000  - €550.000
 * - Plata    (60-75): €650.000  - €2.400.000
 * - Oro      (76-90): €3.000.000 - €9.500.000
 * - Diamante (91-99): €11.000.000 - €24.000.000
 */
export function calculateMarketValue(ovr: number): number {
  const c = clampStat(ovr);
  if (c < 40) {
    return Math.max(50_000, roundToStep(expBand(c / 40, 50_000, 150_000), 10_000));
  }
  if (c <= 59) {
    const raw = expBand((c - 40) / 19, 150_000, 550_000);
    return Math.max(150_000, Math.min(550_000, roundToStep(raw, 10_000)));
  }
  if (c <= 75) {
    const raw = expBand((c - 60) / 15, 650_000, 2_400_000);
    const step = raw >= 2_000_000 ? 50_000 : 10_000;
    return Math.max(650_000, Math.min(2_400_000, roundToStep(raw, step)));
  }
  if (c <= 90) {
    const raw = expBand((c - 76) / 14, 3_000_000, 9_500_000);
    return Math.max(3_000_000, Math.min(9_500_000, roundToStep(raw, 50_000)));
  }
  const raw = expBand((c - 91) / 8, 11_000_000, 24_000_000);
  return Math.max(11_000_000, Math.min(24_000_000, roundToStep(raw, 50_000)));
}

/**
 * Season salary proportional to market value per tier:
 * Bronce ~15% · Plata ~18% · Oro ~22% · Diamante ~25%
 */
export function calculateSeasonSalary(ovr: number): number {
  const value = calculateMarketValue(ovr);
  const tier = calculatePlayerTier(ovr);
  const rate =
    tier === 'diamond' ? 0.25 : tier === 'gold' ? 0.22 : tier === 'silver' ? 0.18 : 0.15;
  const step = value >= 3_000_000 ? 50_000 : 10_000;
  return Math.max(20_000, roundToStep(value * rate, step));
}

export function isPlayerProtectedRookie(
  player?: Pick<Player, 'isRookie' | 'rookieSeasonsLeft'> | null
): boolean {
  if (!player) return false;
  if (!player.isRookie) return false;
  return typeof player.rookieSeasonsLeft === 'number' ? player.rookieSeasonsLeft > 0 : true;
}

export function calculateRookieSeasonSalary(ovr: number): number {
  const full = calculateSeasonSalary(ovr);
  return Math.max(10_000, Math.round((full * ROOKIE_SALARY_MULTIPLIER) / 1_000) * 1_000);
}

export function calculatePlayerEffectiveSeasonSalary(
  ovr: number,
  player?: Pick<Player, 'isRookie' | 'rookieSeasonsLeft'> | null
): number {
  return isPlayerProtectedRookie(player)
    ? calculateRookieSeasonSalary(ovr)
    : calculateSeasonSalary(ovr);
}

export function calculateProratedSponsorIncome(
  sponsors: SponsorContract[],
  totalRounds: number
): number {
  if (totalRounds <= 0) return 0;
  const totalSeason = sponsors.reduce((acc, s) => acc + s.seasonPayout, 0);
  return Math.round(totalSeason / totalRounds);
}

export function calculateProratedSalaryExpense(players: Player[], totalRounds: number): number {
  if (totalRounds <= 0) return 0;
  const totalSeason = players.reduce((acc, p) => acc + p.seasonSalary, 0);
  return Math.round(totalSeason / totalRounds);
}

export function calculateStadiumCapacity(level: number): number {
  const clamped = Math.max(1, Math.min(10, level));
  return 4_500 + (clamped - 1) * 4_500; // Lv1: 4,500 -> Lv10: 45,000
}

export function calculateStadiumUpgradeCost(currentLevel: number): number {
  if (currentLevel >= 10) return 0;
  if (currentLevel === 1) return STADIUM_LEVEL_2_UPGRADE_COST;
  return Math.round((1_200_000 * Math.pow(1.48, currentLevel - 1)) / 50_000) * 50_000;
}

export function calculateMaxSponsorSlots(stadiumLevel: number): number {
  if (stadiumLevel >= 7) return 4;
  if (stadiumLevel >= 4) return 3;
  if (stadiumLevel >= 2) return 2;
  return 1;
}

export function calculateAttendanceAndGateReceipts(
  stadiumLevel: number,
  ticketPrice: TicketPriceLevel,
  fanHappiness: number
): { attendance: number; capacity: number; gateReceipts: number } {
  const capacity = calculateStadiumCapacity(stadiumLevel);
  const priceMeta = TICKET_PRICES[ticketPrice];
  const happinessFactor = 0.45 + (Math.max(0, Math.min(100, fanHappiness)) / 100) * 0.6;
  const fillRatio = Math.min(1, Math.max(0.15, priceMeta.attendanceFactor * happinessFactor));
  const attendance = Math.round(capacity * fillRatio);
  const gateReceipts = attendance * priceMeta.euro;
  return { attendance, capacity, gateReceipts };
}

export function calculateFanHappinessDelta(
  matchOutcome: 'win' | 'draw' | 'loss',
  ticketPrice: TicketPriceLevel,
  isHome: boolean,
  options?: {
    dynamicTicketingEnabled?: boolean;
    marketingDirectorLevel?: number;
  }
): number {
  let resultDelta = matchOutcome === 'win' ? 6 : matchOutcome === 'draw' ? 1 : -6;
  if (matchOutcome === 'loss' && options?.marketingDirectorLevel) {
    const clamped = Math.max(
      0,
      Math.min(
        STAFF_EFFECT_TABLES.marketingLossHappinessCushion.length - 1,
        Math.floor(options.marketingDirectorLevel)
      )
    );
    const cushion = STAFF_EFFECT_TABLES.marketingLossHappinessCushion[clamped];
    resultDelta = Math.min(0, resultDelta + cushion);
  }
  const ticketDelta = isHome
    ? options?.dynamicTicketingEnabled
      ? DYNAMIC_TICKET_TIERS[ticketPrice].happinessMod
      : TICKET_PRICES[ticketPrice].happinessMod
    : 0;
  return resultDelta + ticketDelta;
}

export interface DailyTrainingRankingEntry {
  clubId: string;
  score: number;
  attemptsUsed: number;
  rank: number;
  mainDelta: number;
  otherDelta: number;
}

/** Canonical training cycle key bound 1:1 to a season and round (e.g. "T1-J3"). */
export function getTrainingRoundKey(season: number, round: number): string {
  const safeSeason = Math.max(1, Math.floor(season || 1));
  const safeRound = Math.max(1, Math.floor(round || 1));
  return `T${safeSeason}-J${safeRound}`;
}

const LEGACY_ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TRAINING_ROUND_KEY_RE = /^T(\d+)-J(\d+)$/;

export function isLegacyIsoDateKey(key: string): boolean {
  return LEGACY_ISO_DATE_RE.test(key);
}

function compareTrainingCycleKeys(a: string, b: string): number {
  const ma = TRAINING_ROUND_KEY_RE.exec(a);
  const mb = TRAINING_ROUND_KEY_RE.exec(b);
  if (ma && mb) {
    const sDiff = Number(ma[1]) - Number(mb[1]);
    return sDiff !== 0 ? sDiff : Number(ma[2]) - Number(mb[2]);
  }
  if (ma && !mb) return 1;
  if (!ma && mb) return -1;
  return a.localeCompare(b);
}

/**
 * Computes the round minigame ranking & base stat rewards among human clubs ONLY:
 * - Top half (`Math.floor(totalHumans / 2)`, safeguard `1` when `totalHumans === 1`) earns `+1` base
 *   EXCLUSIVELY for players in the discipline's main positions (`otherDelta` is always `0`).
 * - Must have actively played (`score > 0` and `attemptsUsed > 0`) to claim a reward slot.
 * - Everyone else earns `0` (NEVER subtracts `-1`).
 */
export function calculateDailyTrainingRanking(
  humanClubIds: string[],
  scores: MinigameDailyScore[],
  cycleKey: string,
  type: MinigameType
): DailyTrainingRankingEntry[] {
  if (humanClubIds.length === 0) return [];

  const scoreMap = new Map<string, { score: number; attemptsUsed: number }>();
  for (const clubId of humanClubIds) {
    scoreMap.set(clubId, { score: 0, attemptsUsed: 0 });
  }
  for (const s of scores) {
    if (s.date === cycleKey && s.type === type && scoreMap.has(s.clubId)) {
      scoreMap.set(s.clubId, { score: s.bestScore, attemptsUsed: s.attemptsUsed });
    }
  }

  const sorted = humanClubIds
    .map((clubId) => ({
      clubId,
      score: scoreMap.get(clubId)!.score,
      attemptsUsed: scoreMap.get(clubId)!.attemptsUsed,
    }))
    .sort((a, b) => b.score - a.score || a.clubId.localeCompare(b.clubId));

  const rewardSlots =
    humanClubIds.length === 1 ? 1 : Math.floor(humanClubIds.length / 2);

  // Competition ranking (1, 1, 3...) — top half with score > 0 gets +1 main, 0 other; zero penalties
  const entries: DailyTrainingRankingEntry[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    const prev = i > 0 ? sorted[i - 1] : null;
    const rank = prev && prev.score === item.score ? entries[i - 1].rank : i + 1;

    const playedAndScored = item.score > 0 && item.attemptsUsed > 0;
    const mainDelta = playedAndScored && rank <= rewardSlots ? 1 : 0;

    entries.push({
      clubId: item.clubId,
      score: item.score,
      attemptsUsed: item.attemptsUsed,
      rank,
      mainDelta,
      otherDelta: 0,
    });
  }

  return entries;
}

export function applyTrainingDeltaToPlayer(
  player: Player,
  type: MinigameType,
  mainDelta: number,
  otherDelta: number
): Player {
  const meta = MINIGAME_META[type];
  const isMain = meta.mainPositions.includes(getPositionLine(player.position));
  const delta = isMain ? mainDelta : otherDelta;
  if (delta === 0) return player;

  const { updatedStats, appliedChanges } = applyStatDeltaWithSpillover(
    player.stats,
    player.position,
    meta.statKey,
    delta,
    1
  );
  if (appliedChanges.length === 0) return player;

  const ovr = calculatePlayerOvr(player.position, updatedStats);
  return {
    ...player,
    stats: updatedStats,
    ovr,
    tier: calculatePlayerTier(ovr),
    marketValue: calculateMarketValue(ovr),
    seasonSalary: calculatePlayerEffectiveSeasonSalary(ovr, player),
  };
}

/**
 * Generates a CPU purchase offer around marketValue (+/- 5%), applying a realistic
 * medical discount when the player is knocked ('Tocado') or injured.
 */
export function generateCpuOffer(
  marketValue: number,
  rand01: number,
  medical?: Pick<Player, 'healthStatus' | 'injuryRoundsRemaining'>
): number {
  // +/- 5% variation around market value
  const factor = 0.95 + Math.max(0, Math.min(1, rand01)) * 0.1;
  let medicalMultiplier = 1.0;

  if (medical) {
    const status = getPlayerHealthStatus(medical);
    if (status === 'knock') {
      medicalMultiplier = 0.95; // -5%
    } else if (status === 'injured') {
      const rounds = getPlayerInjuryRounds(medical);
      if (rounds === 1) medicalMultiplier = 0.9; // -10%
      else if (rounds === 2) medicalMultiplier = 0.85; // -15%
      else if (rounds === 3) medicalMultiplier = 0.8; // -20%
      else if (rounds === 4) medicalMultiplier = 0.75; // -25%
      else if (rounds === 5) medicalMultiplier = 0.7; // -30%
      else if (rounds <= 9) {
        // 6..9 rounds: -35% to -45%
        medicalMultiplier = 0.65 - ((rounds - 6) / 3) * 0.1;
      } else {
        // 10+ rounds / season-ending: -50% to -60%
        medicalMultiplier = Math.max(0.4, 0.5 - Math.min(10, rounds - 10) * 0.01);
      }
    }
  }

  const raw = Math.round((marketValue * factor * medicalMultiplier) / 10_000) * 10_000;
  // Reasonable floor so severely injured low-OVR players never receive a €0 offer
  return Math.max(30_000, raw);
}

/** Formats any integer with '.' thousands separators (es-ES style: 3.050.000, 650.000, 5.000). */
export function formatThousandsDots(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(Math.abs(value)) : 0;
  return String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Formats an exact Euro amount with '.' thousands separators (e.g. €1.450.000, -€50.000). */
export function formatExactMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}€${formatThousandsDots(safe)}`;
}

/** Formats raw input digits or numeric amount for controlled currency inputs (e.g. "3.050.000"). */
export function formatMoneyInputValue(value: number | string): string {
  const digits =
    typeof value === 'number'
      ? Number.isFinite(value) && value >= 0
        ? String(Math.round(value))
        : ''
      : value.replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Strips thousands separators and parses an integer Euro amount from a formatted input string. */
export function parseFormattedMoneyInput(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const num = Number.parseInt(digits, 10);
  return Number.isFinite(num) ? num : 0;
}

export function formatMoney(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    return `${sign}€${(abs / 1_000_000).toFixed(2).replace('.', ',')}M`;
  }
  if (abs >= 1_000) {
    return `${sign}€${formatThousandsDots(abs)}`;
  }
  return `${sign}€${Math.round(abs)}`;
}

export const LINE_SUBPOSITIONS: Record<Exclude<PositionLine, 'POR'>, readonly Position[]> = {
  DEF: ['DFC', 'LI', 'LD'],
  MED: ['MCD', 'MC', 'MCO', 'MI', 'MD'],
  DEL: ['EI', 'ED', 'DC'],
} as const;

export function getClubCommittedBids(
  bids: MarketBid[],
  clubId: string,
  excludePlayerId?: string
): number {
  return bids.reduce((acc, b) => {
    if (b.clubId !== clubId) return acc;
    if (excludePlayerId && b.playerId === excludePlayerId) return acc;
    return acc + b.amount;
  }, 0);
}

export function getClubCommittedDirectOffers(
  transferOffers: TransferOffer[] | undefined,
  clubId: string,
  excludePlayerId?: string
): number {
  if (!Array.isArray(transferOffers) || transferOffers.length === 0) return 0;
  return transferOffers.reduce((acc, o) => {
    if (o.fromClubId !== clubId || o.status !== 'pending') return acc;
    if (excludePlayerId && o.playerId === excludePlayerId) return acc;
    return acc + o.amount;
  }, 0);
}

export function getClubCommittedFunds(
  bids: MarketBid[],
  transferOffers: TransferOffer[] | undefined,
  clubId: string,
  options?: {
    excludeBidPlayerId?: string;
    excludeOfferPlayerId?: string;
  }
): number {
  return (
    getClubCommittedBids(bids, clubId, options?.excludeBidPlayerId) +
    getClubCommittedDirectOffers(transferOffers, clubId, options?.excludeOfferPlayerId)
  );
}

export function getClubAvailableBidBudget(
  club: Pick<Club, 'id' | 'budget'>,
  bids: MarketBid[],
  excludePlayerId?: string,
  transferOffers?: TransferOffer[],
  excludeOfferPlayerId?: string
): number {
  const committed = getClubCommittedFunds(bids, transferOffers, club.id, {
    excludeBidPlayerId: excludePlayerId,
    excludeOfferPlayerId,
  });
  return Math.max(0, club.budget - committed);
}

export interface MarketFilterCriteria {
  line: 'ALL' | PositionLine;
  position: 'ALL' | Position;
  tier: 'ALL' | PlayerTier;
  withinBudgetOnly: boolean;
  availableBudget: number;
  minPrice?: number | null;
  maxPrice: number | null;
  minAge?: number | null;
  maxAge?: number | null;
  /** When true, includes club players marked as `isForSale` alongside free agents. */
  includeClubListed?: boolean;
  /** Optional pool filter when club-listed players are included. */
  source?: 'all' | 'free' | 'listed';
  /** Optional allow-list of approved club IDs for club-listed players. */
  approvedClubIds?: ReadonlySet<string>;
}

/**
 * Pure filter for Mercado Diario players (free agents and optionally club-listed players)
 * supporting line, specific 12-position, player tier, available budget, min–max price range,
 * and min–max age range.
 */
export function filterMarketPlayers(
  players: Player[],
  criteria: MarketFilterCriteria
): Player[] {
  const includeClubListed = Boolean(criteria.includeClubListed);
  const source = criteria.source ?? 'all';
  const minPrice = criteria.minPrice ?? null;
  const minAge = criteria.minAge ?? null;
  const maxAge = criteria.maxAge ?? null;

  return players
    .filter((p) => {
      const isFree = p.ownerClubId === null;
      const isListedByClub =
        !isFree &&
        p.isForSale &&
        (!criteria.approvedClubIds || criteria.approvedClubIds.has(p.ownerClubId!));

      if (!includeClubListed) return isFree;
      if (source === 'free') return isFree;
      if (source === 'listed') return isListedByClub;
      return isFree || isListedByClub;
    })
    .filter((p) => (criteria.line === 'ALL' ? true : getPositionLine(p.position) === criteria.line))
    .filter((p) => (criteria.position === 'ALL' ? true : p.position === criteria.position))
    .filter((p) => (criteria.tier === 'ALL' ? true : p.tier === criteria.tier))
    .filter((p) => {
      if (!criteria.withinBudgetOnly) return true;
      return p.ownerClubId === null
        ? p.marketValue < criteria.availableBudget
        : p.marketValue <= criteria.availableBudget;
    })
    .filter((p) => (minPrice !== null ? p.marketValue >= minPrice : true))
    .filter((p) => (criteria.maxPrice !== null ? p.marketValue <= criteria.maxPrice : true))
    .filter((p) => (minAge !== null ? (p.age ?? 24) >= minAge : true))
    .filter((p) => (maxAge !== null ? (p.age ?? 24) <= maxAge : true))
    .sort((a, b) => b.ovr - a.ovr || b.marketValue - a.marketValue);
}

function deterministicHash(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const LEGACY_LINE_SUBPOSITIONS: Record<Exclude<PositionLine, 'POR'>, readonly Position[]> = {
  DEF: ['DFC', 'DFC', 'LI', 'LD'],
  MED: ['MCD', 'MC', 'MCO', 'MI', 'MD'],
  DEL: ['DC', 'EI', 'ED'],
};

/**
 * Deterministically maps legacy 4-position values ('DEF' | 'MED' | 'DEL') to a specific
 * 12-position role of the same line using player id/seed and optional club-slot index.
 */
export function mapLegacyPositionDeterministic(
  rawPosition: string,
  seedKey: string,
  clubLineCounter = 0
): Position {
  if (isValidPosition(rawPosition)) return rawPosition;
  if (rawPosition === 'DEF' || rawPosition === 'MED' || rawPosition === 'DEL') {
    const pool = LEGACY_LINE_SUBPOSITIONS[rawPosition];
    const idx = (deterministicHash(seedKey) + clubLineCounter) % pool.length;
    return pool[idx];
  }
  return 'MC';
}

const KEY_HISTORY_EVENT_KINDS = new Set([
  'goal',
  'penalty_goal',
  'penalty_missed',
  'yellow_card',
  'red_card',
  'injury',
  'substitution',
  'halftime',
  'fulltime',
]);

/**
 * Compacts finished matches and bounded logs so the persisted LeagueState stays well under
 * Firestore's 1 MiB document size ceiling even in maximum-size leagues (20 teams × 38 rounds
 * across multiple seasons):
 * - Removes minute-by-minute filler ('possession', 'foul', 'shot_missed', 'shot_saved') from
 *   finished matches while preserving goals, cards, penalties, injuries, halftime & fulltime
 * - For the most recent finished round (<= 1 round behind currentRound), retains key events,
 *   economics, homeStats/awayStats, and the MVP card (MatchSummaryView rebuilds all 22 player
 *   ratings on demand).
 * - For older rounds (> 1 round behind currentRound), keeps only compact goal events (for
 *   Pichichi & goalscorer strip), omitting redundant commentary text, already-settled match
 *   economics, and analytics (reconstructed on demand).
 * - Bounds feed (45), transferHistory (100), resolved transferOffers (20), and minigameScores
 *   (last 7 active dates).
 */
export function compactLeagueForStorage(league: LeagueState): LeagueState {
  const currentSeason = league.currentSeason;
  const currentRound = league.currentRound;

  // Determine the latest actually played (season, round) so that during 'offseason'
  // (when `currentSeason` has already advanced to T+1), the just-finished final round
  // (e.g. J18 / J22 of T) is STILL preserved with full lineups, economics & >= 22 playerRatings!
  let latestPlayedSeason = 0;
  let latestPlayedRound = 0;
  for (const m of league.matches) {
    if (m.status !== 'finished') continue;
    if (
      m.season > latestPlayedSeason ||
      (m.season === latestPlayedSeason && m.round > latestPlayedRound)
    ) {
      latestPlayedSeason = m.season;
      latestPlayedRound = m.round;
    }
  }

  const compactedMatches = league.matches.map((m) => {
    if (m.status !== 'finished') return m;

    const isLatestPlayedRound =
      latestPlayedSeason > 0 &&
      m.season === latestPlayedSeason &&
      m.round === latestPlayedRound;

    const isRecentActiveMatch =
      league.status === 'active' &&
      m.season === currentSeason &&
      currentRound - m.round <= 1;

    const keepRichMatch = isLatestPlayedRound || isRecentActiveMatch;
    const isOldMatch = !keepRichMatch;

    const prunedTimeline =
      m.timeline.length > 0
        ? isOldMatch
          ? m.timeline
              .filter((ev) => ev.kind === 'goal' || ev.kind === 'penalty_goal')
              .map((ev) => ({
                minute: ev.minute,
                kind: ev.kind,
                team: ev.team,
                playerId: ev.playerId,
                playerName: ev.playerName,
                isPenalty: ev.isPenalty,
                homeScore: ev.homeScore,
                awayScore: ev.awayScore,
                ballZone: 0,
                ballY: 0.5,
                text: '',
              }))
          : m.timeline.filter((ev) => KEY_HISTORY_EVENT_KINDS.has(ev.kind))
        : m.timeline;

    // Keep full >= 22 playerRatings ONLY on the latest played round (even in offseason!) so
    // MatchSummaryView & MatchPitchCanvas always have 100% real names, ratings & deltas.
    // For older kept matches (e.g. round N-1 while round N is active), keep MVP only to stay compact.
    let compactedAnalytics = isOldMatch ? undefined : m.analytics;
    if (!isOldMatch && !isLatestPlayedRound && m.analytics && m.analytics.playerRatings.length > 1) {
      const mvpEntry = m.analytics.playerRatings.find(
        (r) => r.playerId === m.analytics!.mvpPlayerId
      );
      compactedAnalytics = {
        ...m.analytics,
        playerRatings: mvpEntry ? [mvpEntry] : [],
      };
    }

    return {
      ...m,
      timeline: prunedTimeline,
      lineups: isOldMatch ? undefined : m.lineups,
      analytics: compactedAnalytics,
      economics: isOldMatch ? undefined : m.economics,
    };
  });

// Bound minigameScores to the active round + most recent cycle key (at most 2 keys);
// outside active seasons ('lobby' / 'offseason') competitive scores are empty.
const allScores = league.minigameScores ?? [];
let boundedMinigameScores: MinigameDailyScore[] = [];
if (league.status === 'active') {
  const activeRoundKey = getTrainingRoundKey(currentSeason, currentRound);
  const recentKeys = Array.from(new Set(allScores.map((s) => s.date)))
    .sort(compareTrainingCycleKeys)
    .slice(-2);
  const allowedKeys = new Set(recentKeys);
  if (allScores.some((s) => s.date === activeRoundKey)) {
    allowedKeys.add(activeRoundKey);
  }
  boundedMinigameScores = allScores.filter((s) => allowedKeys.has(s.date));
}

// Keep all pending transfer offers + at most 20 most recent resolved offers
const allOffers = league.transferOffers ?? [];
const pendingOffers = allOffers.filter((o) => o.status === 'pending');
const resolvedOffers = allOffers.filter((o) => o.status !== 'pending').slice(0, 20);

// Cap player progression ring buffer to MAX_PLAYER_PROGRESSION_EVENTS
const compactedPlayers = (league.players ?? []).map((p) => {
  if (!p.progression || p.progression.events.length <= MAX_PLAYER_PROGRESSION_EVENTS) {
    return p;
  }
  return {
    ...p,
    progression: {
      ...p.progression,
      events: p.progression.events.slice(-MAX_PLAYER_PROGRESSION_EVENTS),
    },
  };
});

// Cap transferHistory to 60 entries, omit redundant club colors when live club exists, and retain detailed bids on the 25 most recent
const liveClubIds = new Set((league.clubs ?? []).map((c) => c.id));
const compactedTransferHistory = (league.transferHistory ?? []).slice(0, 60).map((entry, idx) => {
  const cleaned = { ...entry };
  if (cleaned.fromClubId && liveClubIds.has(cleaned.fromClubId)) {
    delete cleaned.fromShortName;
    delete cleaned.fromPrimaryColor;
    delete cleaned.fromSecondaryColor;
  }
  if (cleaned.toClubId && liveClubIds.has(cleaned.toClubId)) {
    delete cleaned.toShortName;
    delete cleaned.toPrimaryColor;
    delete cleaned.toSecondaryColor;
  }
  if (!cleaned.bids || cleaned.bids.length === 0) return cleaned;
  if (idx >= 25) {
    delete cleaned.bids;
    return cleaned;
  }
  if (cleaned.bids.length > 5) {
    cleaned.bids = cleaned.bids.slice(0, 5);
  }
  return cleaned;
});

const compactedClubs = (league.clubs ?? []).map((c) => {
  const prunedMail = pruneClubMailbox(c.mailbox);
  const mailChanged = c.mailbox ? prunedMail.length !== c.mailbox.length : false;
  if (!mailChanged) return c;
  return {
    ...c,
    mailbox: prunedMail,
  };
});

return {
  ...league,
  clubs: compactedClubs,
  players: compactedPlayers,
  matches: compactedMatches,
  feed: (league.feed ?? []).slice(0, 35),
  transferHistory: compactedTransferHistory,
  transferOffers: [...pendingOffers, ...resolvedOffers],
  minigameScores: boundedMinigameScores,
};
}

/**
 * Retrocompatible state migration for previously saved Demo or Firestore leagues:
 * - Upgrades any legacy DEF/MED/DEL player positions deterministically into the 12-position system.
 * - Backfills missing player nationality (inferred from COUNTRY_CATALOG by player name) and age.
 * - Ensures transferHistory array, initialBudget, and stateVersion exist.
 */
export function migrateLeagueState(league: LeagueState): LeagueState {
  let changed = false;
  const clubLineCounters = new Map<string, number>();

  const migratedPlayers = (league.players ?? []).map((p) => {
    const rawPos = String(p.position);
    let nextPos: Position = p.position;
    let playerChanged = false;

    if (!isValidPosition(rawPos)) {
      playerChanged = true;
      const lineKey = `${p.ownerClubId ?? 'free'}__${rawPos}`;
      const counter = clubLineCounters.get(lineKey) ?? 0;
      clubLineCounters.set(lineKey, counter + 1);
      nextPos = mapLegacyPositionDeterministic(rawPos, `${p.id}_${p.avatarSeed}`, counter);
    }

    let nextNationality: CountryCode = p.nationality;
    if (String(nextNationality) === 'GB') {
      playerChanged = true;
      nextNationality = 'EN';
    } else if (!isValidCountryCode(nextNationality)) {
      playerChanged = true;
      nextNationality = inferCountryFromPlayerName(p.name, `${p.id}_${p.avatarSeed}`);
    }

    let nextAge: number = p.age;
    if (typeof nextAge !== 'number' || !Number.isFinite(nextAge) || nextAge < MIN_PLAYER_AGE || nextAge > MAX_PLAYER_AGE) {
      playerChanged = true;
      const h = deterministicHash(`age_${p.id}_${p.avatarSeed}_${p.name}`);
      const pseudoRng = () => (h % 10000) / 10000;
      nextAge = generatePlayerAge(nextPos, p.ovr, pseudoRng);
    }

    let nextForSale = Boolean(p.isForSale);
    if (typeof p.isForSale !== 'boolean') {
      playerChanged = true;
    }
    let nextCpuOffer: number | null =
      typeof p.cpuOfferAmount === 'number' && Number.isFinite(p.cpuOfferAmount) && p.cpuOfferAmount > 0
        ? Math.round(p.cpuOfferAmount)
        : null;
    if (!nextForSale && nextCpuOffer !== null) {
      nextCpuOffer = null;
      playerChanged = true;
    } else if (p.cpuOfferAmount === undefined || (p.cpuOfferAmount !== null && p.cpuOfferAmount !== nextCpuOffer)) {
      playerChanged = true;
    }

    // Retrocompatible medical & disciplinary defaults
    const validHealth: PlayerHealthStatus =
      p.healthStatus === 'injured' || p.healthStatus === 'knock' || p.healthStatus === 'healthy'
        ? p.healthStatus
        : 'healthy';
    let nextInjuryRounds =
      typeof p.injuryRoundsRemaining === 'number' && Number.isFinite(p.injuryRoundsRemaining) && p.injuryRoundsRemaining > 0
        ? Math.floor(p.injuryRoundsRemaining)
        : 0;
    let nextHealth: PlayerHealthStatus = nextInjuryRounds > 0 ? 'injured' : validHealth;
    if (nextHealth === 'injured' && nextInjuryRounds === 0) {
      nextInjuryRounds = 1;
    }
    const nextInjuryType =
      nextHealth !== 'healthy' && typeof p.injuryType === 'string' && p.injuryType.trim().length > 0
        ? p.injuryType.trim()
        : undefined;
    const nextYellows =
      typeof p.yellowCardsSeason === 'number' && Number.isFinite(p.yellowCardsSeason) && p.yellowCardsSeason >= 0
        ? Math.min(4, Math.floor(p.yellowCardsSeason))
        : 0;
    const nextSuspRounds =
      typeof p.suspensionRoundsRemaining === 'number' && Number.isFinite(p.suspensionRoundsRemaining) && p.suspensionRoundsRemaining > 0
        ? Math.floor(p.suspensionRoundsRemaining)
        : 0;
    const nextSuspReason: SuspensionReason | undefined =
      nextSuspRounds > 0 &&
      (p.suspensionReason === 'red_direct' ||
        p.suspensionReason === 'double_yellow' ||
        p.suspensionReason === 'yellow_accumulation')
        ? p.suspensionReason
        : nextSuspRounds > 0
          ? 'red_direct'
          : undefined;

    if (
      p.healthStatus !== nextHealth ||
      p.injuryRoundsRemaining !== nextInjuryRounds ||
      p.injuryType !== nextInjuryType ||
      p.yellowCardsSeason !== nextYellows ||
      p.suspensionRoundsRemaining !== nextSuspRounds ||
      p.suspensionReason !== nextSuspReason
    ) {
      playerChanged = true;
    }

    if (!playerChanged) return p;
    changed = true;
    const migratedPlayer: Player = {
      ...p,
      position: nextPos,
      nationality: nextNationality,
      age: nextAge,
      isForSale: nextForSale,
      cpuOfferAmount: nextCpuOffer,
      healthStatus: nextHealth,
      injuryRoundsRemaining: nextInjuryRounds,
      yellowCardsSeason: nextYellows,
      suspensionRoundsRemaining: nextSuspRounds,
    };
    if (nextInjuryType) migratedPlayer.injuryType = nextInjuryType;
    else delete migratedPlayer.injuryType;
    if (nextSuspReason) migratedPlayer.suspensionReason = nextSuspReason;
    else delete migratedPlayer.suspensionReason;
    return migratedPlayer;
  });

  let clubsChanged = false;
  const migratedClubs = (league.clubs ?? []).map((c) => {
    const sanitized = sanitizeClubCrestConfig(c.crest, c.crestShape, c.crestPattern);
    const prunedMail = pruneClubMailbox(c.mailbox);
    const hasValidMailbox =
      Array.isArray(c.mailbox) && c.mailbox.length === prunedMail.length;
    const hasValidPacks = Array.isArray(c.pendingPacks);

    const sanitizeConsumablesList = (raw?: ConsumableItem[]): ConsumableItem[] =>
      Array.isArray(raw)
        ? raw
            .filter((item) => item && typeof item.id === 'string' && Boolean(CONSUMABLE_DEF_MAP[item.defId]))
            .slice(0, CONSUMABLE_LOCKER_LIMIT)
        : [];

    const sanitizePendingConsumablePacks = (raw?: PendingConsumablePack[]): PendingConsumablePack[] =>
      Array.isArray(raw)
        ? raw
            .filter((pk) => pk && typeof pk.id === 'string' && typeof pk.matchday === 'number')
            .map((pk) => {
              const validChoices = Array.isArray(pk.revealedChoices)
                ? pk.revealedChoices.filter(
                    (it) => it && typeof it.id === 'string' && Boolean(CONSUMABLE_DEF_MAP[it.defId])
                  )
                : undefined;
              return validChoices && validChoices.length > 0
                ? { ...pk, revealedChoices: validChoices }
                : { id: pk.id, season: pk.season, matchday: pk.matchday, resultContext: pk.resultContext };
            })
        : [];

    const sanitizeActiveEffects = (raw?: ActiveConsumableEffect[]): ActiveConsumableEffect[] =>
      Array.isArray(raw)
        ? raw
            .filter(
              (eff) =>
                eff &&
                typeof eff.id === 'string' &&
                Boolean(CONSUMABLE_DEF_MAP[eff.defId]) &&
                typeof eff.remainingMatches === 'number' &&
                eff.remainingMatches > 0
            )
            .slice(0, MAX_TEMP_CONSUMABLES_PER_MATCH)
        : [];

    const cleanConsumables = c.isBot ? [] : sanitizeConsumablesList(c.consumables);
    const cleanPendingConsPacks = c.isBot ? [] : sanitizePendingConsumablePacks(c.pendingConsumablePacks);
    const cleanActiveEffects = c.isBot ? [] : sanitizeActiveEffects(c.activeConsumableEffects);

    const hasBotEconomyJunk =
      c.isBot &&
      Boolean(
        c.staff ||
          c.loan ||
          c.youthTrial ||
          c.scoutPrivateOffer ||
          c.seenDilemmaIds?.length ||
          c.activeDilemmaEffects?.length ||
          c.pendingDilemmaBets?.length ||
          c.dynamicSponsors?.length
      );
    const hasDefaultStaff = !c.isBot && Boolean(c.staff && isClubStaffDefault(c.staff));

    const hasValidConsumables =
      c.isBot
        ? !c.consumables?.length && !c.pendingConsumablePacks?.length && !c.activeConsumableEffects?.length
        : (c.consumables === undefined || c.consumables.length === cleanConsumables.length) &&
          (c.pendingConsumablePacks === undefined ||
            c.pendingConsumablePacks.length === cleanPendingConsPacks.length) &&
          (c.activeConsumableEffects === undefined ||
            c.activeConsumableEffects.length === cleanActiveEffects.length);

    const hasValidDivision = c.division === 1 || c.division === 2;
    const hasValidJoinedSeason =
      typeof c.joinedSeason === 'number' && Number.isFinite(c.joinedSeason) && c.joinedSeason >= 1;

    const alreadySynced =
      Boolean(c.crest) &&
      isClubCrestConfigEqual(c.crest!, sanitized) &&
      c.crestShape === sanitized.shape &&
      c.crestPattern === sanitized.pattern &&
      hasValidMailbox &&
      hasValidPacks &&
      hasValidConsumables &&
      hasValidDivision &&
      hasValidJoinedSeason &&
      !hasBotEconomyJunk &&
      !hasDefaultStaff;
    if (alreadySynced) return c;
    clubsChanged = true;
    const nextClub: Club = {
      ...c,
      division: c.division === 2 ? 2 : 1,
      joinedSeason: hasValidJoinedSeason ? Math.floor(c.joinedSeason!) : 1,
      crest: sanitized,
      crestShape: sanitized.shape,
      crestPattern: sanitized.pattern,
      mailbox: prunedMail,
      pendingPacks: Array.isArray(c.pendingPacks) ? c.pendingPacks : [],
    };
    if (cleanConsumables.length > 0) nextClub.consumables = cleanConsumables;
    else delete nextClub.consumables;
    if (cleanPendingConsPacks.length > 0) nextClub.pendingConsumablePacks = cleanPendingConsPacks;
    else delete nextClub.pendingConsumablePacks;
    if (cleanActiveEffects.length > 0) nextClub.activeConsumableEffects = cleanActiveEffects;
    else delete nextClub.activeConsumableEffects;
    if (c.isBot) {
      delete nextClub.staff;
      delete nextClub.loan;
      delete nextClub.youthTrial;
      delete nextClub.youthTrialTriggersDone;
      delete nextClub.nextYouthTrialOvrBonus;
      delete nextClub.scoutPrivateOffer;
      delete nextClub.seenDilemmaIds;
      delete nextClub.roundsSinceLastDilemma;
      delete nextClub.activeDilemmaEffects;
      delete nextClub.pendingDilemmaBets;
      delete nextClub.dynamicSponsors;
    } else if (hasDefaultStaff) {
      delete nextClub.staff;
    }
    return nextClub;
  });

  const hasHistory = Array.isArray(league.transferHistory);
  const hasOffers = Array.isArray(league.transferOffers);
  const hasInitialBudget = typeof league.initialBudget === 'number' && league.initialBudget > 0;
  const hasFranchiseFlag = typeof league.franchisePlayerEnabled === 'boolean';
  const hasDraftSettings =
    typeof league.draftEnabled === 'boolean' &&
    (league.draftFormat === 'single_turn' || league.draftFormat === 'snake_rounds') &&
    (league.draftTurnDurationHours === 1 ||
      league.draftTurnDurationHours === 12 ||
      league.draftTurnDurationHours === 24) &&
    (league.postDraftMarketRotations === 0 ||
      league.postDraftMarketRotations === 2 ||
      league.postDraftMarketRotations === 3);
  const hasEconomyFlags =
    typeof league.dynamicTicketingEnabled === 'boolean' &&
    typeof league.dynamicSponsorsEnabled === 'boolean' &&
    typeof league.extraRevenueEnabled === 'boolean' &&
    typeof league.bankLoansEnabled === 'boolean' &&
    typeof league.clubStaffEnabled === 'boolean' &&
    typeof league.randomDilemmasEnabled === 'boolean';
  const hasStateVersion =
    typeof league.stateVersion === 'number' &&
    Number.isFinite(league.stateVersion) &&
    league.stateVersion >= 1;
  const hasGameMode = league.gameMode === 'classic' || league.gameMode === 'arcade';
  const hasMatchVisualMode = league.matchVisualMode === '2d' || league.matchVisualMode === '25d';
  const hasLeagueStructure =
    league.leagueStructure === 'draft' || league.leagueStructure === 'divisions';
  const hasCupFlags =
    typeof league.nationalCupEnabled === 'boolean' &&
    typeof league.europeanCupEnabled === 'boolean';
  const hasReadyIds = Array.isArray(league.arcadeReadyClubIds);

  // Retrocompatibility: recover any legacy Arcade league saved mid-old-2-phase ('live' unsettled round)
  // cleanly back into 'scheduled' prep state with cleared Ready flags so it works with 1-Ready-Check without losing the round.
  const hasLegacyArcadeLiveMatches =
    league.gameMode === 'arcade' &&
    league.status === 'active' &&
    Array.isArray(league.matches) &&
    league.matches.some(
      (m) =>
        m.season === league.currentSeason &&
        m.round === league.currentRound &&
        m.status === 'live'
    );
  const migratedMatches = hasLegacyArcadeLiveMatches
    ? league.matches.map((m) => {
        if (
          m.season === league.currentSeason &&
          m.round === league.currentRound &&
          m.status === 'live'
        ) {
          return {
            id: m.id,
            season: m.season,
            round: m.round,
            homeClubId: m.homeClubId,
            awayClubId: m.awayClubId,
            scheduledAt: m.scheduledAt,
            status: 'scheduled' as const,
            homeScore: 0,
            awayScore: 0,
            timeline: [],
          };
        }
        return m;
      })
    : league.matches;

  // Migrate legacy ISO calendar-date minigameScores (YYYY-MM-DD) to round-based keys ("T{season}-J{round}")
  const rawScores = Array.isArray(league.minigameScores) ? league.minigameScores : [];
  const hasLegacyDateScores = rawScores.some((s) => isLegacyIsoDateKey(s.date));
  let migratedMinigameScores = rawScores;
  let scoresChanged = !Array.isArray(league.minigameScores);

  if (hasLegacyDateScores) {
    scoresChanged = true;
    const currentRoundKey = getTrainingRoundKey(league.currentSeason || 1, league.currentRound || 1);
    const legacyDates = Array.from(
      new Set(rawScores.filter((s) => isLegacyIsoDateKey(s.date)).map((s) => s.date))
    ).sort();
    const activeLegacyDate =
      league.activeDate && legacyDates.includes(league.activeDate)
        ? league.activeDate
        : legacyDates[legacyDates.length - 1];

    const dedupMap = new Map<string, MinigameDailyScore>();
    for (const entry of rawScores) {
      let targetKey: string | null = entry.date;
      if (isLegacyIsoDateKey(entry.date)) {
        if (league.status === 'active' && entry.date === activeLegacyDate) {
          targetKey = currentRoundKey;
        } else {
          targetKey = null;
        }
      }
      if (!targetKey) continue;
      const mapKey = `${entry.clubId}__${targetKey}__${entry.type}`;
      const existing = dedupMap.get(mapKey);
      if (existing) {
        dedupMap.set(mapKey, {
          ...existing,
          bestScore: Math.max(existing.bestScore, entry.bestScore),
          attemptsUsed: Math.min(3, Math.max(existing.attemptsUsed, entry.attemptsUsed)),
        });
      } else {
        dedupMap.set(mapKey, {
          ...entry,
          date: targetKey,
          attemptsUsed: Math.min(3, Math.max(0, entry.attemptsUsed)),
        });
      }
    }
    migratedMinigameScores = Array.from(dedupMap.values());
  }

  if (
    !changed &&
    !clubsChanged &&
    !scoresChanged &&
    !hasLegacyArcadeLiveMatches &&
    hasHistory &&
    hasOffers &&
    hasInitialBudget &&
    hasFranchiseFlag &&
    hasDraftSettings &&
    hasEconomyFlags &&
    hasStateVersion &&
    hasGameMode &&
    hasMatchVisualMode &&
    hasLeagueStructure &&
    hasCupFlags &&
    hasReadyIds
  ) {
    return league;
  }

  const normalizedDraftFormat: DraftFormat =
    league.draftFormat === 'snake_rounds' ? 'snake_rounds' : LEGACY_MIGRATED_DRAFT_SETTINGS.draftFormat;
  const normalizedDraftHours: DraftTurnDurationHours =
    league.draftTurnDurationHours === 12 || league.draftTurnDurationHours === 24
      ? league.draftTurnDurationHours
      : LEGACY_MIGRATED_DRAFT_SETTINGS.draftTurnDurationHours;
  const normalizedPostDraftRotations: PostDraftMarketRotations =
    league.postDraftMarketRotations === 2 || league.postDraftMarketRotations === 3
      ? league.postDraftMarketRotations
      : league.postDraftMarketRotations === 0
        ? 0
        : LEGACY_MIGRATED_DRAFT_SETTINGS.postDraftMarketRotations;

  const normalizedLeagueStructure =
    league.leagueStructure === 'divisions' ? ('divisions' as const) : ('draft' as const);
  const migrated: LeagueState = {
    ...league,
    gameMode: league.gameMode === 'arcade' ? 'arcade' : 'classic',
    matchVisualMode: league.matchVisualMode === '25d' ? '25d' : '2d',
    leagueStructure: normalizedLeagueStructure,
    ...(normalizedLeagueStructure === 'divisions'
      ? {
          divisionSize: league.divisionSize === 12 ? (12 as const) : (10 as const),
          humanStartDivision:
            league.humanStartDivision === 'second' ? ('second' as const) : ('first' as const),
        }
      : {}),
    nationalCupEnabled: Boolean(league.nationalCupEnabled),
    europeanCupEnabled: Boolean(league.europeanCupEnabled),
    arcadeReadyClubIds: hasLegacyArcadeLiveMatches
      ? []
      : hasReadyIds
        ? league.arcadeReadyClubIds
        : [],
    matches: migratedMatches,
    initialBudget: hasInitialBudget ? league.initialBudget : DEFAULT_INITIAL_BUDGET,
    franchisePlayerEnabled: hasFranchiseFlag ? league.franchisePlayerEnabled : false,
    draftEnabled:
      normalizedLeagueStructure === 'divisions'
        ? false
        : typeof league.draftEnabled === 'boolean'
          ? league.draftEnabled
          : LEGACY_MIGRATED_DRAFT_SETTINGS.draftEnabled,
    draftFormat: normalizedDraftFormat,
    draftTurnDurationHours: normalizedDraftHours,
    postDraftMarketRotations: normalizedPostDraftRotations,
    dynamicTicketingEnabled: typeof league.dynamicTicketingEnabled === 'boolean' ? league.dynamicTicketingEnabled : false,
    dynamicSponsorsEnabled: typeof league.dynamicSponsorsEnabled === 'boolean' ? league.dynamicSponsorsEnabled : false,
    extraRevenueEnabled: typeof league.extraRevenueEnabled === 'boolean' ? league.extraRevenueEnabled : false,
    bankLoansEnabled: typeof league.bankLoansEnabled === 'boolean' ? league.bankLoansEnabled : false,
    clubStaffEnabled: typeof league.clubStaffEnabled === 'boolean' ? league.clubStaffEnabled : false,
    randomDilemmasEnabled: typeof league.randomDilemmasEnabled === 'boolean' ? league.randomDilemmasEnabled : false,
    stateVersion: hasStateVersion ? Math.floor(league.stateVersion) : 1,
    clubs: clubsChanged ? migratedClubs : league.clubs,
    players: changed ? migratedPlayers : league.players,
    minigameScores: scoresChanged ? migratedMinigameScores : league.minigameScores,
    transferOffers: hasOffers ? league.transferOffers : [],
    transferHistory: hasHistory ? league.transferHistory : [],
  };
  if (!migrated.lastDraftFirstPickClubId) {
    delete migrated.lastDraftFirstPickClubId;
  }
  if (!migrated.draftState) {
    delete migrated.draftState;
  }
  if (!migrated.preseasonMarketState) {
    delete migrated.preseasonMarketState;
  }
  return migrated;
}

export function sortStandings(clubs: Club[]): Club[] {
  return [...clubs]
    .filter((c) => c.status === 'approved')
    .sort((a, b) => {
      if (b.standing.points !== a.standing.points) return b.standing.points - a.standing.points;
      const gdA = a.standing.goalsFor - a.standing.goalsAgainst;
      const gdB = b.standing.goalsFor - b.standing.goalsAgainst;
      if (gdB !== gdA) return gdB - gdA;
      if (b.standing.goalsFor !== a.standing.goalsFor) return b.standing.goalsFor - a.standing.goalsFor;
      return a.clubName.localeCompare(b.clubName);
    });
}

export function sortStandingsByDivision(clubs: Club[], division: ClubDivision): Club[] {
  return sortStandings(clubs.filter((c) => (c.division === 2 ? 2 : 1) === division));
}

export interface TopScorerEntry {
  key: string;
  playerId?: string;
  playerName: string;
  nationality?: CountryCode;
  age?: number;
  clubId: string;
  clubName: string;
  clubShortName: string;
  primaryColor: string;
  secondaryColor: string;
  position: Position;
  tier: PlayerTier;
  avatarSeed: string;
  ovr: number;
  goals: number;
  matchesScoredIn: number;
}

export function calculateTopScorers(
  matches: MatchRecord[],
  clubs: Club[],
  players: Player[],
  season: number,
  divisionFilter?: ClubDivision
): TopScorerEntry[] {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const playerById = new Map(players.map((p) => [p.id, p]));
  const playerByClubAndName = new Map<string, Player>();
  for (const p of players) {
    if (p.ownerClubId) {
      playerByClubAndName.set(`${p.ownerClubId}__${p.name}`, p);
    }
  }

  const acc = new Map<string, { entry: TopScorerEntry; matchIds: Set<string> }>();

  for (const m of matches) {
    if (m.season !== season || m.status !== 'finished') continue;
    if (divisionFilter !== undefined) {
      const mDiv: ClubDivision =
        m.division === 2 || (!m.division && clubMap.get(m.homeClubId)?.division === 2) ? 2 : 1;
      if (mDiv !== divisionFilter) continue;
    }
    for (const ev of m.timeline) {
      if ((ev.kind !== 'goal' && ev.kind !== 'penalty_goal') || ev.team === 'neutral') continue;
      const clubId = ev.team === 'home' ? m.homeClubId : m.awayClubId;
      const club = clubMap.get(clubId);
      if (!club) continue;
      const matchedPlayer =
        (ev.playerId ? playerById.get(ev.playerId) : undefined) ??
        (ev.playerName ? playerByClubAndName.get(`${clubId}__${ev.playerName}`) : undefined);
      const name = matchedPlayer?.name ?? ev.playerName ?? 'Jugador';
      const key = matchedPlayer?.id ?? `${clubId}__${name}`;

      const existing = acc.get(key);
      if (existing) {
        existing.entry.goals += 1;
        existing.matchIds.add(m.id);
        existing.entry.matchesScoredIn = existing.matchIds.size;
      } else {
        const matchIds = new Set<string>([m.id]);
        acc.set(key, {
          matchIds,
          entry: {
            key,
            playerId: matchedPlayer?.id,
            playerName: name,
            nationality: matchedPlayer?.nationality,
            age: matchedPlayer?.age,
            clubId: club.id,
            clubName: club.clubName,
            clubShortName: club.shortName,
            primaryColor: club.primaryColor,
            secondaryColor: club.secondaryColor,
            position: matchedPlayer?.position ?? 'DC',
            tier: matchedPlayer?.tier ?? 'bronze',
            avatarSeed: matchedPlayer?.avatarSeed ?? key,
            ovr: matchedPlayer?.ovr ?? 55,
            goals: 1,
            matchesScoredIn: 1,
          },
        });
      }
    }
  }

  return Array.from(acc.values())
    .map((v) => v.entry)
    .sort((a, b) => b.goals - a.goals || b.ovr - a.ovr || a.playerName.localeCompare(b.playerName));
}

export interface PlayerSeasonStats {
  playerId: string;
  goals: number;
  assists: number;
  matchesPlayed: number;
  averageRating: number | null;
  ratingSum: number;
  ratingCount: number;
  saves: number;
  cleanSheets: number;
}

/**
 * Pure zero-write season statistics aggregator for every player in `clubId` during `season`.
 * - Goals use the exact same event-resolution rules as `calculateTopScorers` (Pichichi).
 * - Assists, appearances (PJ), average rating, saves and clean sheets match `MatchSummaryView`
 *   ("Notas de Jugadores"), supporting both full persisted analytics and optional on-demand
 *   reconstruction for compacted historical matches.
 * - In preseason / before Round 1, returns clean 0 / null values with zero `NaN`.
 */
export function getSquadSeasonStats(
  matches: readonly MatchRecord[],
  _clubs: readonly Club[],
  players: readonly Player[],
  clubId: string,
  season: number,
  reconstructAnalytics?: (match: MatchRecord) => MatchAnalytics | null
): Record<string, PlayerSeasonStats> {
  const clubPlayers = players.filter((p) => p.ownerClubId === clubId);
  const statsById: Record<string, PlayerSeasonStats> = {};
  for (const p of clubPlayers) {
    statsById[p.id] = {
      playerId: p.id,
      goals: 0,
      assists: 0,
      matchesPlayed: 0,
      averageRating: null,
      ratingSum: 0,
      ratingCount: 0,
      saves: 0,
      cleanSheets: 0,
    };
  }

  if (clubPlayers.length === 0 || matches.length === 0) {
    return statsById;
  }

  const playerById = new Map(players.map((p) => [p.id, p]));
  const playerByClubAndName = new Map<string, Player>();
  for (const p of players) {
    if (p.ownerClubId) {
      playerByClubAndName.set(`${p.ownerClubId}__${p.name}`, p);
    }
  }

  for (const m of matches) {
    if (m.season !== season || m.status !== 'finished') continue;

    const hasTimeline = Array.isArray(m.timeline) && m.timeline.length > 0;
    if (hasTimeline) {
      for (const ev of m.timeline) {
        if ((ev.kind !== 'goal' && ev.kind !== 'penalty_goal') || ev.team === 'neutral') continue;
        const evClubId = ev.team === 'home' ? m.homeClubId : m.awayClubId;

        const scorer =
          (ev.playerId ? playerById.get(ev.playerId) : undefined) ??
          (ev.playerName ? playerByClubAndName.get(`${evClubId}__${ev.playerName}`) : undefined);
        if (scorer && statsById[scorer.id]) {
          statsById[scorer.id].goals += 1;
        }

        if (ev.kind === 'goal') {
          const assister =
            (ev.assistPlayerId ? playerById.get(ev.assistPlayerId) : undefined) ??
            (ev.assistPlayerName
              ? playerByClubAndName.get(`${evClubId}__${ev.assistPlayerName}`)
              : undefined);
          if (assister && statsById[assister.id]) {
            statsById[assister.id].assists += 1;
          }
        }
      }
    }

    if (m.forfeit) continue;

    let ratings = m.analytics?.playerRatings;
    const involvesClub = m.homeClubId === clubId || m.awayClubId === clubId;
    if ((!ratings || ratings.length <= 1) && involvesClub && reconstructAnalytics) {
      const rebuilt = reconstructAnalytics(m);
      if (rebuilt && rebuilt.playerRatings.length > 0) {
        ratings = rebuilt.playerRatings;
      }
    }

    if (ratings && ratings.length > 0) {
      const seenInMatch = new Set<string>();
      for (const r of ratings) {
        const entry = statsById[r.playerId];
        if (!entry || seenInMatch.has(r.playerId)) continue;
        if (typeof r.minutesPlayed === 'number' && r.minutesPlayed <= 0) continue;
        seenInMatch.add(r.playerId);

        entry.matchesPlayed += 1;
        if (Number.isFinite(r.rating)) {
          entry.ratingSum += r.rating;
          entry.ratingCount += 1;
        }
        entry.saves += Math.max(0, r.saves ?? 0);
        const conceded = r.clubId === m.homeClubId ? m.awayScore : m.homeScore;
        if (conceded === 0) {
          entry.cleanSheets += 1;
        }
        if (!hasTimeline) {
          entry.goals += Math.max(0, r.goals ?? 0);
          entry.assists += Math.max(0, r.assists ?? 0);
        }
      }
    } else if (m.lineups && involvesClub) {
      const sideLineup = m.homeClubId === clubId ? m.lineups.home : m.lineups.away;
      const conceded = m.homeClubId === clubId ? m.awayScore : m.homeScore;
      const seenInMatch = new Set<string>();
      for (const pid of sideLineup) {
        if (!pid || seenInMatch.has(pid)) continue;
        const entry = statsById[pid];
        if (!entry) continue;
        seenInMatch.add(pid);
        entry.matchesPlayed += 1;
        if (conceded === 0) {
          entry.cleanSheets += 1;
        }
      }
    }
  }

  for (const entry of Object.values(statsById)) {
    entry.averageRating =
      entry.ratingCount > 0 ? Math.round((entry.ratingSum / entry.ratingCount) * 10) / 10 : null;
  }

  return statsById;
}

export interface PlayerSeasonProgressionSummary {
  ovrDelta: number;
  netStatSum: number;
  statChips: { statKey: StatKey; label: string; delta: number }[];
  hasSeasonChange: boolean;
  hasCareerProgression: boolean;
}

const PROGRESSION_STAT_KEYS: readonly StatKey[] = ['atk', 'def', 'gk', 'pas', 'dri'];

/**
 * Computes inline season progression summary for `Vista Detallada` without opening popovers.
 * Uses full cumulative deltas when all progression belongs to `season` (e.g. T1 or single-season),
 * and filters by `season` events when multi-season history is present.
 */
export function getPlayerSeasonProgressionSummary(
  player: Pick<Player, 'ovr' | 'progression'>,
  season: number
): PlayerSeasonProgressionSummary {
  const prog = player.progression;
  if (!prog) {
    return {
      ovrDelta: 0,
      netStatSum: 0,
      statChips: [],
      hasSeasonChange: false,
      hasCareerProgression: false,
    };
  }

  const careerOvrDelta = player.ovr - prog.baseOvr;
  const careerStatSum = PROGRESSION_STAT_KEYS.reduce((acc, k) => acc + (prog.statDeltas[k] ?? 0), 0);
  const hasCareerProgression =
    prog.events.length > 0 ||
    careerOvrDelta !== 0 ||
    PROGRESSION_STAT_KEYS.some((k) => (prog.statDeltas[k] ?? 0) !== 0);

  if (!hasCareerProgression) {
    return {
      ovrDelta: 0,
      netStatSum: 0,
      statChips: [],
      hasSeasonChange: false,
      hasCareerProgression: false,
    };
  }

  const hasEventsFromOtherSeason = prog.events.some((ev) => ev.season !== season);
  if (!hasEventsFromOtherSeason && (season <= 1 || prog.events.length === 0 || prog.events.every((ev) => ev.season === season))) {
    const statChips = PROGRESSION_STAT_KEYS.map((k) => ({
      statKey: k,
      label: STAT_SHORT_LABELS[k],
      delta: prog.statDeltas[k] ?? 0,
    }))
      .filter((c) => c.delta !== 0)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

    return {
      ovrDelta: careerOvrDelta,
      netStatSum: careerStatSum,
      statChips,
      hasSeasonChange: careerOvrDelta !== 0 || statChips.length > 0,
      hasCareerProgression: true,
    };
  }

  const seasonEvents = prog.events.filter((ev) => ev.season === season);
  const statMap: Record<StatKey, number> = { atk: 0, def: 0, gk: 0, pas: 0, dri: 0 };
  let ovrDelta = 0;
  for (const ev of seasonEvents) {
    statMap[ev.statKey] += ev.delta;
    ovrDelta += ev.ovrAfter - ev.ovrBefore;
  }
  const statChips = PROGRESSION_STAT_KEYS.map((k) => ({
    statKey: k,
    label: STAT_SHORT_LABELS[k],
    delta: statMap[k],
  }))
    .filter((c) => c.delta !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const netStatSum = statChips.reduce((acc, c) => acc + c.delta, 0);

  return {
    ovrDelta,
    netStatSum,
    statChips,
    hasSeasonChange: ovrDelta !== 0 || statChips.length > 0,
    hasCareerProgression: true,
  };
}


// ============================================================================
// MODULAR ECONOMY HELPERS (TICKETING, SPONSORS, MERCH, TV, BANK, SCOUT)
// ============================================================================

export function resolveLeagueEconomyModules(
  league?: Partial<LeagueEconomyModules> | null
): LeagueEconomyModules {
  return {
    dynamicTicketingEnabled: Boolean(league?.dynamicTicketingEnabled),
    dynamicSponsorsEnabled: Boolean(league?.dynamicSponsorsEnabled),
    extraRevenueEnabled: Boolean(league?.extraRevenueEnabled),
    bankLoansEnabled: Boolean(league?.bankLoansEnabled),
    clubStaffEnabled: Boolean(league?.clubStaffEnabled),
    randomDilemmasEnabled: Boolean(league?.randomDilemmasEnabled),
  };
}

export function shouldShowClubTab(league?: Partial<LeagueEconomyModules> | null): boolean {
  return Boolean(league?.clubStaffEnabled || league?.bankLoansEnabled);
}

/**
 * Returns consecutive win/loss streak for `clubId` in the current season's finished matches.
 */
export function getClubRecentStreak(
  league: Pick<LeagueState, 'currentSeason' | 'matches'>,
  clubId: string
): { winStreak: number; lossStreak: number } {
  const played = league.matches
    .filter(
      (m) =>
        m.season === league.currentSeason &&
        m.status === 'finished' &&
        (m.homeClubId === clubId || m.awayClubId === clubId)
    )
    .sort((a, b) => b.round - a.round);

  let winStreak = 0;
  let lossStreak = 0;
  for (const m of played) {
    const isHome = m.homeClubId === clubId;
    const doubleForfeit = Boolean(m.forfeit?.homeForfeit && m.forfeit?.awayForfeit);
    const gf = isHome ? m.homeScore : m.awayScore;
    const ga = isHome ? m.awayScore : m.homeScore;
    const won = !doubleForfeit && gf > ga;
    const lost = doubleForfeit || gf < ga;
    if (winStreak === 0 && lossStreak === 0) {
      if (won) winStreak = 1;
      else if (lost) lossStreak = 1;
      else break;
    } else if (winStreak > 0) {
      if (won) winStreak += 1;
      else break;
    } else if (lossStreak > 0) {
      if (lost) lossStreak += 1;
      else break;
    }
  }
  return { winStreak, lossStreak };
}

/**
 * Computes the Match Appeal Index (0..100) for a home match with full explainable factor breakdown.
 */
export function calculateMatchAppeal(
  league: Pick<LeagueState, 'clubs' | 'matches' | 'currentSeason' | 'extraRevenueEnabled' | 'featuredMatchId'>,
  homeClub: Club,
  awayClub?: Club | null,
  matchId?: string
): MatchAppealBreakdown {
  const factors: MatchAppealFactor[] = [];
  let score = MATCH_APPEAL_CONFIG.baseScore;

  // 1. Fan happiness (-28..+28)
  const happinessDelta = Math.round(
    (Math.max(0, Math.min(100, homeClub.fanHappiness)) - 50) * MATCH_APPEAL_CONFIG.happinessSlope
  );
  score += happinessDelta;
  if (happinessDelta !== 0) {
    factors.push({ label: 'Afición', delta: happinessDelta });
  }

  const standings = sortStandings(league.clubs);
  const totalTeams = standings.length;
  const hasTableSpread = standings.some((c) => c.standing.played > 0 || c.standing.points > 0);
  const rankOf = (id: string) => standings.findIndex((c) => c.id === id) + 1;

  // 2. Rival stature
  if (awayClub) {
    const awayRank = rankOf(awayClub.id);
    const awayIsTop3 = hasTableSpread && awayRank >= 1 && awayRank <= 3;
    const awayIsBottom3 = hasTableSpread && totalTeams >= 6 && awayRank > totalTeams - 3;
    let rivalDelta = 0;
    let rivalLabel = 'Rival';
    if (!awayClub.isBot) {
      if (awayIsTop3) {
        rivalDelta = MATCH_APPEAL_CONFIG.rivalBonus.humanTop3;
        rivalLabel = 'Rival humano Top 3';
      } else {
        rivalDelta = MATCH_APPEAL_CONFIG.rivalBonus.humanOther;
        rivalLabel = 'Rival humano';
      }
    } else if (awayIsTop3) {
      rivalDelta = MATCH_APPEAL_CONFIG.rivalBonus.botTop3;
      rivalLabel = 'Rival Top 3';
    } else if (awayIsBottom3) {
      rivalDelta = MATCH_APPEAL_CONFIG.rivalBonus.botBottom3;
      rivalLabel = 'Rival zona baja';
    }
    score += rivalDelta;
    if (rivalDelta !== 0) {
      factors.push({ label: rivalLabel, delta: rivalDelta });
    }
  }

  // 3. Own standing
  if (hasTableSpread) {
    const homeRank = rankOf(homeClub.id);
    if (homeRank >= 1 && homeRank <= 3) {
      score += MATCH_APPEAL_CONFIG.ownStandingBonus.top3;
      factors.push({ label: 'Tu puesto (Top 3)', delta: MATCH_APPEAL_CONFIG.ownStandingBonus.top3 });
    } else if (totalTeams >= 6 && homeRank > totalTeams - 3) {
      score += MATCH_APPEAL_CONFIG.ownStandingBonus.bottom3;
      factors.push({
        label: 'Zona baja propia',
        delta: MATCH_APPEAL_CONFIG.ownStandingBonus.bottom3,
      });
    }
  }

  // 4. Own consecutive streak
  const streak = getClubRecentStreak(league, homeClub.id);
  if (streak.winStreak > 0) {
    const delta = Math.min(
      MATCH_APPEAL_CONFIG.streakBonus.winMax,
      streak.winStreak * MATCH_APPEAL_CONFIG.streakBonus.winStep
    );
    score += delta;
    factors.push({ label: `Racha (${streak.winStreak}V)`, delta });
  } else if (streak.lossStreak > 0) {
    const delta = Math.max(
      MATCH_APPEAL_CONFIG.streakBonus.lossMin,
      streak.lossStreak * MATCH_APPEAL_CONFIG.streakBonus.lossStep
    );
    score += delta;
    factors.push({ label: `Mala racha (${streak.lossStreak}D)`, delta });
  }

  // 5. Partidazo TV bonus (+10 only when extraRevenueEnabled === true)
  const isFeaturedTv = Boolean(
    league.extraRevenueEnabled && matchId && league.featuredMatchId === matchId
  );
  if (isFeaturedTv) {
    score += MATCH_APPEAL_CONFIG.featuredTvBonus;
    factors.push({ label: 'Partidazo TV', delta: MATCH_APPEAL_CONFIG.featuredTvBonus });
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const tierMeta =
    MATCH_APPEAL_TIERS.find((t) => clamped >= t.minScore && clamped <= t.maxScore) ??
    MATCH_APPEAL_TIERS[1];

  return {
    score: clamped,
    tier: tierMeta.tier as MatchAppealTier,
    tierLabel: tierMeta.label,
    factors,
    isBoycott: homeClub.fanHappiness < MATCH_APPEAL_CONFIG.boycottHappinessThreshold,
    isFeaturedTv,
  };
}

export interface DynamicTicketingResult {
  attendance: number;
  capacity: number;
  occupancyPct: number;
  gateReceipts: number;
  perSeatEuro: number;
  happinessMod: number;
  isBoycott: boolean;
}

/**
 * Calculates attendance and gate receipts under Dynamic Ticketing (`dynamicTicketingEnabled === true`),
 * applying smooth linear elasticity + <20% fan boycott (-35% on High/Abusive) + optional dilemma modifiers.
 */
export function calculateDynamicTicketing(
  stadiumLevel: number,
  ticketPrice: TicketPriceLevel,
  fanHappiness: number,
  matchAppeal: number,
  dilemmaModifiers?: {
    attendancePctDelta?: number;
    ticketRevenuePctDelta?: number;
  }
): DynamicTicketingResult {
  const capacity = calculateStadiumCapacity(stadiumLevel);
  const cfg = DYNAMIC_TICKET_TIERS[ticketPrice];
  let occ = interpolateTicketOccupancy(ticketPrice, matchAppeal);
  const isBoycott = fanHappiness < MATCH_APPEAL_CONFIG.boycottHappinessThreshold;

  if (isBoycott && cfg.affectedByBoycott) {
    occ *= MATCH_APPEAL_CONFIG.boycottAttendanceMultiplier;
  }

  if (dilemmaModifiers?.attendancePctDelta) {
    occ *= Math.max(0.1, 1 + dilemmaModifiers.attendancePctDelta / 100);
  }

  occ = Math.max(0.01, Math.min(1, occ));
  const attendance = Math.round(capacity * occ);
  let gateReceipts = attendance * cfg.euro;
  if (dilemmaModifiers?.ticketRevenuePctDelta) {
    gateReceipts = Math.max(
      0,
      Math.round(gateReceipts * Math.max(0.1, 1 + dilemmaModifiers.ticketRevenuePctDelta / 100))
    );
  }
  const perSeatEuro = capacity > 0 ? Math.round((gateReceipts / capacity) * 100) / 100 : 0;

  return {
    attendance,
    capacity,
    occupancyPct: Math.round(occ * 100),
    gateReceipts,
    perSeatEuro,
    happinessMod: cfg.happinessMod,
    isBoycott: isBoycott && cfg.affectedByBoycott,
  };
}

/**
 * Scales dynamic sponsor contract length to league size (<=22 rounds vs >22 rounds)
 * and ensures all contracts expire cleanly by the end of the current season.
 */
export function calculateDynamicSponsorDuration(
  tier: SponsorDurationTier,
  totalRounds: number,
  currentRound: number
): number {
  const safeTotal = Math.max(1, totalRounds || 18);
  const safeRound = Math.max(1, currentRound || 1);
  const remainingInSeason = Math.max(1, safeTotal - safeRound + 1);
  if (tier === 'season') {
    return remainingInSeason;
  }
  const isShortLeague = safeTotal <= DYNAMIC_SPONSOR_RULES.shortLeagueMaxRounds;
  const raw =
    tier === 'short'
      ? isShortLeague
        ? DYNAMIC_SPONSOR_RULES.shortDurationShortLeague
        : DYNAMIC_SPONSOR_RULES.shortDurationLongLeague
      : isShortLeague
        ? DYNAMIC_SPONSOR_RULES.mediumDurationShortLeague
        : DYNAMIC_SPONSOR_RULES.mediumDurationLongLeague;
  return Math.min(raw, remainingInSeason);
}

export function calculateSponsorTerminationPenalty(
  contract: Pick<DynamicSponsorContract, 'perRoundPayout'>
): number {
  return Math.round(contract.perRoundPayout * DYNAMIC_SPONSOR_RULES.terminationPenaltyRounds);
}

export interface DynamicSponsorMissionDisplayContext {
  currentRank?: number;
  totalTeams?: number;
  currentFanHappiness?: number;
  hasGoldOrDiamondStarter?: boolean;
}

export interface DynamicSponsorMissionDisplay {
  /** Progress bar fill percentage (0..100). */
  pct: number;
  /** Compact right-aligned progress label. */
  label: string;
  /** Optional secondary breakdown line for multi-part, ratio, or streak missions. */
  detail?: string;
  /** Visual state for badge & bar color. */
  status: 'completed' | 'on_track' | 'in_progress' | 'failed';
}

function formatDecimalEs(val: number): string {
  return val.toFixed(1).replace('.', ',');
}

/**
 * Computes an accurate progress bar percentage, label, detail, and visual status
 * for every one of the 18 Dynamic Sponsor mini-mission kinds.
 */
export function getDynamicSponsorMissionDisplay(
  contract: DynamicSponsorContract,
  ctx?: DynamicSponsorMissionDisplayContext
): DynamicSponsorMissionDisplay {
  const totalContractRounds = Math.max(
    1,
    contract.durationRounds || contract.missionRoundsTracked + contract.roundsRemaining
  );
  const tracked = Math.max(0, contract.missionRoundsTracked ?? 0);
  const remaining = Math.max(0, contract.roundsRemaining ?? 0);
  const target = contract.missionTarget;
  const progress = contract.missionProgress ?? 0;

  switch (contract.missionKind) {
    case 'u23_starters_ratio': {
      const requiredMatches = Math.max(1, Math.floor((totalContractRounds * target + 99) / 100));
      const pct = Math.min(100, Math.round((progress / requiredMatches) * 100));
      const label = `${progress}/${requiredMatches} jor.`;
      const guaranteed = progress >= requiredMatches;
      const impossible = !contract.missionCompleted && progress + remaining < requiredMatches;
      const status: DynamicSponsorMissionDisplay['status'] = contract.missionCompleted
        ? 'completed'
        : impossible
          ? 'failed'
          : guaranteed
            ? 'on_track'
            : 'in_progress';
      let detail: string;
      if (guaranteed || contract.missionCompleted) {
        detail = `Objetivo asegurado (${progress}/${totalContractRounds} jor. · mín. ${target}%)`;
      } else if (impossible) {
        detail = `Imposible alcanzar ${requiredMatches} de ${totalContractRounds} jor. (${target}%)`;
      } else if (tracked > 0) {
        const currentPct = Math.round((progress / tracked) * 100);
        detail = `${progress}/${tracked} jugadas (${currentPct}%) · mín. ${requiredMatches} de ${totalContractRounds} jor. (${target}%)`;
      } else {
        detail = `Mín. ${requiredMatches} de ${totalContractRounds} jor. (${target}%)`;
      }
      return { pct, label, detail, status };
    }

    case 'end_happiness_min': {
      const happiness = ctx?.currentFanHappiness ?? (tracked > 0 ? progress : 0);
      const safeTarget = Math.max(1, target);
      const pct = Math.min(100, Math.round((happiness / safeTarget) * 100));
      const status: DynamicSponsorMissionDisplay['status'] = contract.missionCompleted
        ? 'completed'
        : happiness >= target
          ? 'on_track'
          : 'in_progress';
      return { pct, label: `${happiness}%/${target}%`, status };
    }

    case 'zero_red_cards': {
      const failed = Boolean(contract.missionFailed) || progress > 0;
      if (failed) {
        return {
          pct: 100,
          label: `${progress} ${progress === 1 ? 'roja' : 'rojas'}`,
          status: 'failed',
        };
      }
      const pct = contract.missionCompleted
        ? 100
        : Math.min(100, Math.round((tracked / totalContractRounds) * 100));
      return {
        pct,
        label: `0 rojas (${tracked}/${totalContractRounds} jor.)`,
        status: contract.missionCompleted ? 'completed' : 'on_track',
      };
    }

    case 'finish_top_half': {
      const totalTeams = Math.max(2, ctx?.totalTeams ?? 0);
      const rank = ctx?.currentRank;
      if (rank !== undefined && rank > 0 && ctx?.totalTeams) {
        const cutoff = Math.ceil(totalTeams / 2);
        const inTopHalf = rank <= cutoff;
        const pct = inTopHalf ? 100 : Math.max(10, Math.round((cutoff / rank) * 100));
        return {
          pct,
          label: `${rank}º (Top ${cutoff})`,
          status: contract.missionCompleted ? 'completed' : inTopHalf ? 'on_track' : 'in_progress',
        };
      }
      const inTopHalf = progress >= 1;
      return {
        pct: inTopHalf ? 100 : 0,
        label: inTopHalf ? 'Mitad sup.' : 'Fuera',
        status: contract.missionCompleted ? 'completed' : inTopHalf ? 'on_track' : 'in_progress',
      };
    }

    case 'finish_podium': {
      const rank = ctx?.currentRank ?? (tracked > 0 && progress > 0 ? progress : undefined);
      const safeTarget = Math.max(1, target);
      if (rank !== undefined && rank > 0) {
        const inPodium = rank <= safeTarget;
        const pct = inPodium ? 100 : Math.max(10, Math.round((safeTarget / rank) * 100));
        return {
          pct,
          label: `${rank}º (Top ${safeTarget})`,
          status: contract.missionCompleted ? 'completed' : inPodium ? 'on_track' : 'in_progress',
        };
      }
      return {
        pct: 0,
        label: `— (Top ${safeTarget})`,
        status: contract.missionCompleted ? 'completed' : 'in_progress',
      };
    }

    case 'avg_goals_per_match': {
      const targetAvg = target / 10;
      const requiredTotalGoals = Math.max(1, Math.floor((totalContractRounds * target + 9) / 10));
      if (tracked > 0) {
        const currentAvg = progress / tracked;
        const pct =
          targetAvg > 0 ? Math.min(100, Math.round((currentAvg / targetAvg) * 100)) : 100;
        const meeting = progress * 10 >= target * tracked;
        return {
          pct,
          label: `${formatDecimalEs(currentAvg)}/${formatDecimalEs(targetAvg)} g/p`,
          detail: `${progress} goles en ${tracked} jor. · obj. ${requiredTotalGoals} en ${totalContractRounds} jor.`,
          status: contract.missionCompleted ? 'completed' : meeting ? 'on_track' : 'in_progress',
        };
      }
      return {
        pct: 0,
        label: `0,0/${formatDecimalEs(targetAvg)} g/p`,
        detail: `0 goles en 0 jor. · obj. ${requiredTotalGoals} en ${totalContractRounds} jor.`,
        status: contract.missionCompleted ? 'completed' : 'in_progress',
      };
    }

    case 'wins_and_clean_sheets': {
      const winsTarget = Math.max(1, target);
      const csTarget = Math.max(1, contract.missionSecondaryTarget ?? 3);
      const csProgress = contract.missionSecondaryProgress ?? 0;
      const winsRatio = Math.min(1, progress / winsTarget);
      const csRatio = Math.min(1, csProgress / csTarget);
      const pct = Math.round(((winsRatio + csRatio) / 2) * 100);
      const done =
        Boolean(contract.missionCompleted) || (progress >= winsTarget && csProgress >= csTarget);
      return {
        pct: done ? 100 : pct,
        label: `${progress}/${winsTarget} V · ${csProgress}/${csTarget} P0`,
        status: done ? 'completed' : 'in_progress',
      };
    }

    case 'lead_rounds_and_top2': {
      const roundsTarget = Math.max(1, target);
      const topTarget = Math.max(1, contract.missionSecondaryTarget ?? 2);
      const rank = ctx?.currentRank;
      const inTop2 = rank !== undefined && rank > 0 && rank <= topTarget;
      const roundsMet = progress >= roundsTarget;
      const impossible = !contract.missionCompleted && progress + remaining < roundsTarget;
      const pct = contract.missionCompleted
        ? 100
        : roundsMet
          ? inTop2
            ? 100
            : 80
          : Math.min(90, Math.round((progress / roundsTarget) * 90));
      const label =
        rank !== undefined && rank > 0
          ? `${progress}/${roundsTarget} líd. · ${rank}º`
          : `${progress}/${roundsTarget} líd.`;
      const detail = impossible
        ? `Imposible alcanzar ${roundsTarget} jor. líder`
        : rank !== undefined && rank > 0
          ? `Posición actual: ${rank}º (obj. Top ${topTarget})`
          : undefined;
      const status: DynamicSponsorMissionDisplay['status'] = contract.missionCompleted
        ? 'completed'
        : impossible
          ? 'failed'
          : roundsMet && inTop2
            ? 'on_track'
            : 'in_progress';
      return { pct, label, detail, status };
    }

    case 'podium_happiness_and_star': {
      const podiumTarget = Math.max(1, target);
      const hapTarget = contract.missionSecondaryTarget ?? 75;
      const rank = ctx?.currentRank;
      const rankOk = rank !== undefined && rank > 0 && rank <= podiumTarget;
      const avgHap = tracked > 0 ? progress : (ctx?.currentFanHappiness ?? 0);
      const hapOk = avgHap >= hapTarget;
      const starOk = ctx?.hasGoldOrDiamondStarter ?? (contract.missionSecondaryProgress ?? 0) >= 1;
      const metCount = (rankOk ? 1 : 0) + (hapOk ? 1 : 0) + (starOk ? 1 : 0);
      const pct = contract.missionCompleted ? 100 : Math.round((metCount / 3) * 100);
      const rankText = rank !== undefined && rank > 0 ? `${rank}º` : '—';
      const label = `${rankText} · ${avgHap}% · ${starOk ? '★ OK' : 'Sin ★'}`;
      const detail = `Top ${podiumTarget}: ${rankText}${rankOk ? ' ✓' : ''} · Afición media ${avgHap}%/${hapTarget}%${hapOk ? ' ✓' : ''} · Titular Oro/Diamante${starOk ? ' ✓' : ' ✗'}`;
      const status: DynamicSponsorMissionDisplay['status'] = contract.missionCompleted
        ? 'completed'
        : metCount === 3
          ? 'on_track'
          : 'in_progress';
      return { pct, label, detail, status };
    }

    case 'unbeaten_streak':
    case 'win_streak': {
      const safeTarget = Math.max(1, target);
      const done = Boolean(contract.missionCompleted) || progress >= safeTarget;
      const pct = done ? 100 : Math.min(100, Math.round((progress / safeTarget) * 100));
      const curStreak = contract.missionCurrentStreak ?? 0;
      const detail =
        !done && progress > 0 && curStreak !== progress
          ? `Racha actual: ${curStreak} · Mejor: ${progress}`
          : undefined;
      return {
        pct,
        label: `${progress}/${safeTarget}`,
        detail,
        status: done ? 'completed' : 'in_progress',
      };
    }

    case 'home_wins':
    case 'goals_scored_stretch':
    case 'clean_sheets':
    case 'points_vs_top3_or_human':
    case 'wins_by_2plus':
    case 'away_wins':
    case 'wins_vs_human_or_tv': {
      const safeTarget = Math.max(1, target);
      const done = Boolean(contract.missionCompleted) || progress >= safeTarget;
      const pct = done ? 100 : Math.min(100, Math.round((progress / safeTarget) * 100));
      return {
        pct,
        label: `${progress}/${safeTarget}`,
        status: done ? 'completed' : 'in_progress',
      };
    }
  }
}

export function getClubActiveSponsorPerRound(
  club: Pick<Club, 'isBot' | 'sponsors' | 'dynamicSponsors'>,
  totalRounds: number,
  dynamicSponsorsEnabled: boolean
): number {
  if (dynamicSponsorsEnabled && !club.isBot) {
    return (club.dynamicSponsors ?? []).reduce((acc, s) => acc + s.perRoundPayout, 0);
  }
  return calculateProratedSponsorIncome(club.sponsors, totalRounds);
}

export function getClubActiveSponsorCount(
  club: Pick<Club, 'isBot' | 'sponsors' | 'dynamicSponsors'>,
  dynamicSponsorsEnabled: boolean
): number {
  if (dynamicSponsorsEnabled && !club.isBot) {
    return (club.dynamicSponsors ?? []).length;
  }
  return club.sponsors.length;
}

export interface MerchandisingBreakdown {
  total: number;
  squadBase: number;
  franchiseBonus: number;
  pichichiBonus: number;
  happinessMult: number;
  standingMult: number;
  marketingMult: number;
  dilemmaMult: number;
  hasPichichi: boolean;
}

/**
 * Calculates per-round Merchandising income (paid both home & away when `extraRevenueEnabled === true`).
 */
export function calculateClubMerchandising(
  league: Pick<
    LeagueState,
    'clubs' | 'players' | 'matches' | 'currentSeason' | 'extraRevenueEnabled' | 'clubStaffEnabled'
  >,
  club: Club,
  clubPlayers: Player[],
  options?: { ignoreModuleFlag?: boolean }
): MerchandisingBreakdown {
  if (!options?.ignoreModuleFlag && !league.extraRevenueEnabled) {
    return {
      total: 0,
      squadBase: 0,
      franchiseBonus: 0,
      pichichiBonus: 0,
      happinessMult: 1,
      standingMult: 1,
      marketingMult: 1,
      dilemmaMult: 1,
      hasPichichi: false,
    };
  }

  let squadBase = 0;
  let franchiseBonus = 0;
  for (const p of clubPlayers) {
    const tierBase = MERCHANDISING_BALANCE.perTierBase[getTierFromOvr(p.ovr)];
    squadBase += tierBase;
    if (p.isFranchisePlayer) {
      franchiseBonus += Math.round(tierBase * MERCHANDISING_BALANCE.franchiseExtraRatio);
    }
  }

  const topScorers = calculateTopScorers(
    league.matches,
    league.clubs,
    league.players,
    league.currentSeason
  );
  const pichichi = topScorers[0];
  const hasPichichi = Boolean(pichichi && pichichi.goals > 0 && pichichi.clubId === club.id);
  const pichichiBonus = hasPichichi ? MERCHANDISING_BALANCE.pichichiBonusPerRound : 0;

  const clampedHappy = Math.max(0, Math.min(100, club.fanHappiness));
  const happinessMult =
    MERCHANDISING_BALANCE.happinessMinMult +
    (clampedHappy / 100) *
      (MERCHANDISING_BALANCE.happinessMaxMult - MERCHANDISING_BALANCE.happinessMinMult);

  const standings = sortStandings(league.clubs);
  const totalTeams = Math.max(1, standings.length);
  const hasTableSpread = standings.some((c) => c.standing.played > 0 || c.standing.points > 0);
  const rank = standings.findIndex((c) => c.id === club.id) + 1;
  let standingMult: number = MERCHANDISING_BALANCE.standingMultipliers.topHalf;
  if (hasTableSpread && rank >= 1) {
    if (rank <= 3) standingMult = MERCHANDISING_BALANCE.standingMultipliers.top3;
    else if (rank <= Math.ceil(totalTeams / 2))
      standingMult = MERCHANDISING_BALANCE.standingMultipliers.topHalf;
    else standingMult = MERCHANDISING_BALANCE.standingMultipliers.bottomHalf;
  }

  const marketingLvl = club.isBot
    ? 0
    : getClubStaffLevel(club.staff, 'marketingDirector', Boolean(league.clubStaffEnabled));
  const marketingMult = 1 + marketingLvl * STAFF_EFFECT_TABLES.marketingMerchBonusPerLevel;

  const merchBonusPct = (club.activeDilemmaEffects ?? [])
    .filter((e) => e.kind === 'merch_bonus_pct' && e.remainingMatches > 0)
    .reduce((acc, e) => acc + e.amount, 0);
  const dilemmaMult = Math.max(0.25, 1 + merchBonusPct / 100);

  const rawBase = squadBase + franchiseBonus + pichichiBonus;
  const total = Math.round(rawBase * happinessMult * standingMult * marketingMult * dilemmaMult);

  return {
    total,
    squadBase,
    franchiseBonus,
    pichichiBonus,
    happinessMult: Math.round(happinessMult * 100) / 100,
    standingMult,
    marketingMult: Math.round(marketingMult * 100) / 100,
    dilemmaMult: Math.round(dilemmaMult * 100) / 100,
    hasPichichi,
  };
}

/**
 * Deterministically picks exactly 1 match in `targetRound` as "Partidazo TV":
 * - Priority 1: Highest-ranked Human vs Human clash (lowest rank sum; tie-break Top-4 count & streak).
 * - Priority 2: Human vs highest-ranked AI Bot (or title clash).
 * - Priority 3: Fallback lowest rank sum if no human clubs exist.
 */
export function selectFeaturedMatchId(
  league: Pick<LeagueState, 'clubs' | 'matches' | 'currentSeason' | 'extraRevenueEnabled' | 'leagueStructure'>,
  targetRound: number
): string | undefined {
  if (!league.extraRevenueEnabled) return undefined;
  const roundMatches = league.matches.filter(
    (m) => m.season === league.currentSeason && m.round === targetRound
  );
  if (roundMatches.length === 0) return undefined;

  const isDivisions = league.leagueStructure === 'divisions';
  const rankById = new Map<string, number>();
  if (isDivisions) {
    sortStandingsByDivision(league.clubs, 1).forEach((c, idx) => rankById.set(c.id, idx + 1));
    sortStandingsByDivision(league.clubs, 2).forEach((c, idx) => rankById.set(c.id, idx + 1));
  } else {
    sortStandings(league.clubs).forEach((c, idx) => rankById.set(c.id, idx + 1));
  }
  const clubById = new Map(league.clubs.map((c) => [c.id, c]));

  const scoreMatch = (m: MatchRecord) => {
    const home = clubById.get(m.homeClubId);
    const away = clubById.get(m.awayClubId);
    const hHuman = Boolean(home && !home.isBot);
    const aHuman = Boolean(away && !away.isBot);
    const hRank = rankById.get(m.homeClubId) ?? 99;
    const aRank = rankById.get(m.awayClubId) ?? 99;
    const mDiv = m.division === 2 || (!m.division && home?.division === 2) ? 2 : 1;
    // Priority: H vs H (1ª Div -> 0, 2ª Div -> 1) > H vs Bot (1ª Div -> 2, 2ª Div -> 3) > Bot vs Bot (4/5)
    const basePriority = hHuman && aHuman ? 0 : hHuman || aHuman ? 2 : 4;
    const priority = isDivisions ? basePriority + (mDiv === 2 ? 1 : 0) : basePriority;
    const top4Count = (hRank <= 4 ? 1 : 0) + (aRank <= 4 ? 1 : 0);
    const streakSum =
      getClubRecentStreak(league, m.homeClubId).winStreak +
      getClubRecentStreak(league, m.awayClubId).winStreak;
    const botRank = basePriority === 2 ? (hHuman ? aRank : hRank) : 99;
    return {
      matchId: m.id,
      priority,
      basePriority,
      rankSum: hRank + aRank,
      botRank,
      top4Count,
      streakSum,
    };
  };

  const scored = roundMatches.map(scoreMatch).sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.basePriority === 0) {
      if (a.rankSum !== b.rankSum) return a.rankSum - b.rankSum;
      if (b.top4Count !== a.top4Count) return b.top4Count - a.top4Count;
      if (b.streakSum !== a.streakSum) return b.streakSum - a.streakSum;
      return a.matchId.localeCompare(b.matchId);
    }
    if (a.basePriority === 2) {
      if (a.botRank !== b.botRank) return a.botRank - b.botRank;
      if (a.rankSum !== b.rankSum) return a.rankSum - b.rankSum;
      if (b.streakSum !== a.streakSum) return b.streakSum - a.streakSum;
      return a.matchId.localeCompare(b.matchId);
    }
    return a.rankSum - b.rankSum || a.matchId.localeCompare(b.matchId);
  });

  return scored[0]?.matchId;
}

/**
 * TV payout credited to both clubs participating in Partidazo TV (€180K..€300K).
 */
export function getFeaturedMatchTvBonus(
  league: Pick<LeagueState, 'currentSeason' | 'players' | 'extraRevenueEnabled'>
): number {
  if (!league.extraRevenueEnabled) return 0;
  const owned = league.players.filter((p) => p.ownerClubId !== null);
  const avgOvr =
    owned.length > 0 ? owned.reduce((acc, p) => acc + p.ovr, 0) / owned.length : FEATURED_TV_BALANCE.ovrBaseline;
  const seasonAdd = Math.max(0, (league.currentSeason || 1) - 1) * FEATURED_TV_BALANCE.perSeasonStep;
  const ovrAdd = Math.max(0, avgOvr - FEATURED_TV_BALANCE.ovrBaseline) * FEATURED_TV_BALANCE.perOvrStep;
  const raw = FEATURED_TV_BALANCE.basePayout + seasonAdd + ovrAdd;
  const rounded = Math.round(raw / 5_000) * 5_000;
  return Math.max(FEATURED_TV_BALANCE.basePayout, Math.min(FEATURED_TV_BALANCE.maxPayout, rounded));
}

// ============================================================================
// BANKING HELPERS (FLUCTUATING RATES + 5 EQUILIBRIUM LOCKS)
// ============================================================================

export function getBankInterestRateForRound(
  leagueId: string,
  season: number,
  round: number,
  bankId: BankId
): { ratePct: number; status: BankRateStatus; statusLabel: string } {
  const bank = BANK_MAP[bankId];
  const bucket = Math.floor(Math.max(0, (round || 1) - 1) / BANK_CONSTRAINTS.interestFluctuationRounds);
  const hash = deterministicHash(`bank_rate_${leagueId}_s${season}_b${bucket}_${bankId}`);
  const span = bank.maxInterestPct - bank.minInterestPct;
  const stepOffset = span > 0 ? hash % (span + 1) : 0;
  const ratePct = bank.minInterestPct + stepOffset;
  const ratio = span > 0 ? stepOffset / span : 0.5;
  if (ratio <= 0.34) {
    return { ratePct, status: 'favorable', statusLabel: 'Favorable' };
  }
  if (ratio >= 0.67) {
    return { ratePct, status: 'high', statusLabel: 'Alto' };
  }
  return { ratePct, status: 'standard', statusLabel: 'Estándar' };
}

export function calculateClubEstimatedRecurringIncomePerRound(
  league: LeagueState,
  club: Club,
  clubPlayers: Player[]
): number {
  const totalRounds = league.totalRounds || 18;
  const sponsorsPerRound = getClubActiveSponsorPerRound(
    club,
    totalRounds,
    Boolean(league.dynamicSponsorsEnabled)
  );
  const merchPerRound = league.extraRevenueEnabled
    ? calculateClubMerchandising(league, club, clubPlayers).total
    : 0;

  let avgHomeGate: number;
  if (league.dynamicTicketingEnabled) {
    // Estimate average home gate using current appeal baseline (~50 adjusted by happiness)
    const neutralAppeal = Math.max(
      0,
      Math.min(100, Math.round(50 + (club.fanHappiness - 50) * MATCH_APPEAL_CONFIG.happinessSlope))
    );
    avgHomeGate = calculateDynamicTicketing(
      club.stadiumLevel,
      club.ticketPrice,
      club.fanHappiness,
      neutralAppeal
    ).gateReceipts;
  } else {
    avgHomeGate = calculateAttendanceAndGateReceipts(
      club.stadiumLevel,
      club.ticketPrice,
      club.fanHappiness
    ).gateReceipts;
  }

  return sponsorsPerRound + merchPerRound + Math.round(avgHomeGate * 0.5);
}

export interface LoanOfferEvaluation {
  eligible: boolean;
  reason?: string;
  interestRatePct: number;
  rateStatus: BankRateStatus;
  rateStatusLabel: string;
  principal: number;
  totalInterest: number;
  totalRepayable: number;
  installments: number;
  installmentAmount: number;
  estimatedRecurringIncome: number;
  maxAllowedInstallment: number;
}

export function evaluateLoanOffer(
  league: LeagueState,
  club: Club,
  clubPlayers: Player[],
  bankId: BankId,
  principal: number
): LoanOfferEvaluation {
  const bank = BANK_MAP[bankId];
  const rateInfo = getBankInterestRateForRound(
    league.id,
    league.currentSeason,
    league.currentRound || 1,
    bankId
  );
  const cleanPrincipal = Math.round(principal);
  const totalInterest = Math.round((cleanPrincipal * rateInfo.ratePct) / 100);
  const totalRepayable = cleanPrincipal + totalInterest;
  const installmentAmount = Math.ceil(totalRepayable / bank.installments);
  const estimatedRecurringIncome = calculateClubEstimatedRecurringIncomePerRound(
    league,
    club,
    clubPlayers
  );
  const maxAllowedInstallment = Math.floor(
    estimatedRecurringIncome * BANK_CONSTRAINTS.solvencyMaxInstallmentRatio
  );

  let reason: string | undefined;
  if (!league.bankLoansEnabled) {
    reason = 'Módulo de Banca desactivado en esta liga.';
  } else if (club.isBot) {
    reason = 'Los Bots IA no pueden contratar créditos.';
  } else if (club.loan) {
    reason = 'Ya tienes un crédito activo. Liquídalo antes de solicitar otro.';
  } else if (club.stadiumLevel < bank.minStadiumLevel) {
    reason = `Requiere Estadio Nivel ${bank.minStadiumLevel}.`;
  } else if (cleanPrincipal < bank.minAmount || cleanPrincipal > bank.maxAmount) {
    reason = `Importe fuera de rango (${formatExactMoney(bank.minAmount)} – ${formatExactMoney(bank.maxAmount)}).`;
  } else if (
    league.status === 'active' &&
    league.totalRounds > 0 &&
    league.totalRounds - league.currentRound <= BANK_CONSTRAINTS.finalSprintRemainingRoundsLock &&
    !bank.allowedInFinalSprint
  ) {
    reason = `Bloqueado en las últimas ${BANK_CONSTRAINTS.finalSprintRemainingRoundsLock} jornadas (solo Caja Vecinal disponible).`;
  } else if (installmentAmount > maxAllowedInstallment) {
    reason = 'Ingresos insuficientes para asumir esta cuota';
  }

  return {
    eligible: !reason,
    reason,
    interestRatePct: rateInfo.ratePct,
    rateStatus: rateInfo.status,
    rateStatusLabel: rateInfo.statusLabel,
    principal: cleanPrincipal,
    totalInterest,
    totalRepayable,
    installments: bank.installments,
    installmentAmount,
    estimatedRecurringIncome,
    maxAllowedInstallment,
  };
}

export function calculateEarlyRepaymentAmount(loan: ClubLoan): {
  payoffAmount: number;
  interestPaid: number;
  interestSaved: number;
} {
  const interestPaid = Math.round(
    loan.remainingInterest * BANK_CONSTRAINTS.earlyRepaymentInterestShare
  );
  const interestSaved = Math.max(0, loan.remainingInterest - interestPaid);
  const payoffAmount = Math.max(0, Math.round(loan.remainingPrincipal + interestPaid));
  return { payoffAmount, interestPaid, interestSaved };
}

export interface ClubPerRoundCashflowSummary {
  sponsorIncome: number;
  merchandisingIncome: number;
  salaryExpense: number;
  loanPayment: number;
  netBase: number;
}

/**
 * Unified per-round recurring cashflow summary (excluding variable home gate receipts & TV bonus)
 * conditioned strictly on which modules are active in `league`.
 */
export function getClubRecurringPerRoundBreakdown(
  league: LeagueState,
  club: Club,
  clubPlayers: Player[]
): ClubPerRoundCashflowSummary {
  const totalRounds = league.totalRounds || 18;
  const sponsorIncome = getClubActiveSponsorPerRound(
    club,
    totalRounds,
    Boolean(league.dynamicSponsorsEnabled)
  );
  const merchandisingIncome = league.extraRevenueEnabled
    ? calculateClubMerchandising(league, club, clubPlayers).total
    : 0;
  const salaryExpense = calculateProratedSalaryExpense(clubPlayers, totalRounds);
  const loanPayment =
    league.bankLoansEnabled && club.loan && club.loan.remainingInstallments > 0
      ? Math.min(
          club.loan.installmentAmount,
          club.loan.remainingPrincipal + club.loan.remainingInterest
        )
      : 0;

  return {
    sponsorIncome,
    merchandisingIncome,
    salaryExpense,
    loanPayment,
    netBase: sponsorIncome + merchandisingIncome - salaryExpense - loanPayment,
  };
}

// ============================================================================
// CHIEF SCOUT HELPERS (MIN BID 95%, COMPETITION THERMOMETER)
// ============================================================================

export function getClubMinBidAmount(
  player: Pick<Player, 'marketValue'>,
  club: Pick<Club, 'isBot' | 'staff'>,
  clubStaffEnabled: boolean
): number {
  if (!club.isBot && getClubStaffLevel(club.staff, 'chiefScout', clubStaffEnabled) >= STAFF_EFFECT_TABLES.scout.transferDiscountMinLevel) {
    return Math.round(player.marketValue * STAFF_EFFECT_TABLES.scout.minBidRatio);
  }
  return player.marketValue;
}

export function getAuctionCompetitionThermometer(
  bids: readonly MarketBid[],
  playerId: string
): { count: number; level: 'calm' | 'interest' | 'hot'; label: string } {
  const uniqueClubs = new Set<string>();
  for (const b of bids) {
    if (b.playerId === playerId) uniqueClubs.add(b.clubId);
  }
  const count = uniqueClubs.size;
  if (count >= 2) return { count, level: 'hot', label: 'Caliente 🔥' };
  if (count === 1) return { count, level: 'interest', label: 'Con interés' };
  return { count: 0, level: 'calm', label: 'Tranquilo' };
}
