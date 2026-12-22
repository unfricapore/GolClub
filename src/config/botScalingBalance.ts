import type { DivisionSize, HumanStartDivision, LeagueStructure } from '../types/game';

/**
 * ============================================================================
 * FOOTBITO — CENTRALIZED AUTOMATIC AI BOT SCALING & DIVISIONS BALANCE
 * ============================================================================
 * Every tunable parameter for:
 *  1) Automatic Offseason AI Bot Scaling ("Mercado de Verano de Bots") — ALWAYS ACTIVE
 *     across Divisions, Draft, and migrated legacy leagues.
 *  2) Two-Division Mode (1ª & 2ª División): sizes, promotion/relegation spots,
 *     differentiated prizes, promotion bonuses, and 2ª División gate receipts factor.
 */

export const BOT_SCALING_CONFIG = {
  /** Fraction of the Human-vs-Bot XI OVR gap closed each offseason (both up & down). */
  scalingFactor: 0.7,
  /** Absolute floor & ceiling for AI Bot target XI OVR. */
  ovrMin: 48,
  ovrMax: 92,
  /**
   * Anti-rookie safeguard: exclude a newly joined human club (`joinedSeason === completedSeason`)
   * from `avgHumanOvr` when its XI OVR lags more than this margin below the veteran human average.
   */
  newcomerLagThresholdOvr: 4,
  /** Deterministic performance/profile tier modifiers applied around each Bot's scaled base OVR. */
  profileModifiers: {
    topZoneMin: 2,
    topZoneMax: 3,
    midZone: 0,
    bottomZoneMin: -3,
    bottomZoneMax: -2,
  },
  /** In Divisions Mode, 2ª División Bots anchor 7..9 OVR below 1ª División average. */
  secondDivisionGapMin: 7,
  secondDivisionGapMax: 9,
  /**
   * Realistic "Summer Market" execution parameters:
   * - Replace weakest/veteran (>= 31y) non-protected players with realistic signings (19..30y).
   * - Young core players (<= 26y) receive small organic stat nudges (±1..±3) instead of +18 jumps.
   */
  veteranReplacementMinAge: 31,
  signingMinAge: 19,
  signingMaxAge: 30,
  youngOrganicMaxAge: 26,
  youngOrganicMaxDelta: 3,
  minTransfersPerBot: 2,
  maxTransfersPerBot: 6,
  targetSquadSize: 16,
  /** Minimum positional coverage enforced on every Bot squad after Summer Market. */
  minCoverageByLine: {
    POR: 2,
    DEF: 5,
    MED: 5,
    DEL: 3,
  },
} as const;

export const DIVISIONS_CONFIG = {
  defaultStructure: 'draft' as LeagueStructure,
  defaultDivisionSize: 10 as DivisionSize,
  defaultHumanStartDivision: 'first' as HumanStartDivision,
  /** Direct promotion / relegation slots per division size. */
  promoRelegCountBySize: {
    10: 2,
    12: 3,
  } as Record<DivisionSize, number>,
  /** European qualification slots highlighted in 1ª División table (Top 4). */
  europeTopSlots: 4,
  /** 2ª División prize scale relative to 1ª División standing prizes (~45%). */
  secondDivisionPrizeRatio: 0.45,
  /** Minimum standing prize in 1ª División and 2ª División. */
  firstDivisionMinPrize: 500_000,
  secondDivisionMinPrize: 250_000,
  /** Special promotion bonus awarded to every club promoted from 2ª to 1ª División. */
  promotionBonusPrize: 1_200_000,
  /** Gate receipts multiplier in 2ª División (~0.85× vs 1ª División). */
  secondDivisionGateMultiplier: 0.85,
  /** Pack reward for 2ª División champion (1 Elite Pack). */
  secondDivisionChampionPack: 'elite' as const,
} as const;

export const LEAGUE_TROPHY_SPRITE_PATH = '/trophies/trophy-league.webp';
