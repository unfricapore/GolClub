import type { Position } from '../types/game';

/**
 * ============================================================================
 * GOLCLUB — CENTRALIZED CAREER, AGING, TRAINING, RETIREMENT & YOUTH BALANCE
 * ============================================================================
 * Adjust any curve or probability below without hunting through engine files.
 */

/**
 * Annual probability (at season rollover, after aging +1) that an outfield player
 * announces this upcoming season will be their final season (`retiringAfterSeason = true`).
 * Ages >= 38 always announce their final season (1.00).
 */
export const RETIREMENT_NOTICE_PROB_OUTFIELD: Readonly<Record<number, number>> = {
  31: 0.05,
  32: 0.1,
  33: 0.18,
  34: 0.28,
  35: 0.45,
  36: 0.65,
  37: 0.85,
  38: 1.0,
};

/**
 * Annual probability for Goalkeepers ('POR') — longer career curve.
 * Ages >= 40 always announce their final season (1.00).
 */
export const RETIREMENT_NOTICE_PROB_GK: Readonly<Record<number, number>> = {
  31: 0.0,
  32: 0.05,
  33: 0.1,
  34: 0.18,
  35: 0.3,
  36: 0.48,
  37: 0.68,
  38: 0.85,
  39: 0.95,
  40: 1.0,
};

/**
 * Returns the probability (0..1) that a player of `age` and `position` announces
 * their final season upon entering a new season.
 */
export function getRetirementNoticeProbability(age: number, position: Position): number {
  const safeAge = Math.floor(age);
  if (position === 'POR') {
    if (safeAge < 31) return 0;
    if (safeAge >= 40) return 1;
    return RETIREMENT_NOTICE_PROB_GK[safeAge] ?? 0;
  }
  if (safeAge < 31) return 0;
  if (safeAge >= 38) return 1;
  return RETIREMENT_NOTICE_PROB_OUTFIELD[safeAge] ?? 0;
}

export interface AgeStatGainWeights {
  /** Probability (0..1) that an earned +1 stat gain actually applies. */
  gainProb: number;
  /** Probability (0..1) that an earned +1 converts into +2 (young prospects). */
  bonusExtraPointProb: number;
}

/**
 * Age-weighted stat progression curve applied whenever a player earns a positive
 * stat gain from Round Training (Classic) or Match Performance (Arcade).
 */
export const AGE_STAT_GAIN_CURVE = {
  prospect: { maxAgeExclusive: 23, gainProb: 1.0, bonusExtraPointProb: 0.3 }, // 17..22
  prime: { maxAgeInclusive: 29, gainProb: 1.0, bonusExtraPointProb: 0 }, // 23..29
  earlyThirty: { maxAgeInclusive: 31, gainProb: 0.75, bonusExtraPointProb: 0 }, // 30..31
  midThirty: { maxAgeInclusive: 33, gainProb: 0.5, bonusExtraPointProb: 0 }, // 32..33
  lateThirty: { maxAgeInclusive: 35, gainProb: 0.25, bonusExtraPointProb: 0 }, // 34..35
  veteran: { gainProb: 0.1, bonusExtraPointProb: 0 }, // 36+
} as const;

export function getAgeStatGainWeights(age: number): AgeStatGainWeights {
  if (age < AGE_STAT_GAIN_CURVE.prospect.maxAgeExclusive) {
    return {
      gainProb: AGE_STAT_GAIN_CURVE.prospect.gainProb,
      bonusExtraPointProb: AGE_STAT_GAIN_CURVE.prospect.bonusExtraPointProb,
    };
  }
  if (age <= AGE_STAT_GAIN_CURVE.prime.maxAgeInclusive) {
    return {
      gainProb: AGE_STAT_GAIN_CURVE.prime.gainProb,
      bonusExtraPointProb: AGE_STAT_GAIN_CURVE.prime.bonusExtraPointProb,
    };
  }
  if (age <= AGE_STAT_GAIN_CURVE.earlyThirty.maxAgeInclusive) {
    return {
      gainProb: AGE_STAT_GAIN_CURVE.earlyThirty.gainProb,
      bonusExtraPointProb: 0,
    };
  }
  if (age <= AGE_STAT_GAIN_CURVE.midThirty.maxAgeInclusive) {
    return {
      gainProb: AGE_STAT_GAIN_CURVE.midThirty.gainProb,
      bonusExtraPointProb: 0,
    };
  }
  if (age <= AGE_STAT_GAIN_CURVE.lateThirty.maxAgeInclusive) {
    return {
      gainProb: AGE_STAT_GAIN_CURVE.lateThirty.gainProb,
      bonusExtraPointProb: 0,
    };
  }
  return {
    gainProb: AGE_STAT_GAIN_CURVE.veteran.gainProb,
    bonusExtraPointProb: 0,
  };
}

/**
 * Deterministic age-weighting for positive stat gains (`baseGain > 0`):
 * - For `< 23` years: each earned point always applies (`1.00`), with a `30%` chance of `+1` bonus extra point.
 * - For `23–29` years: always applies cleanly (`1.00`).
 * - For `30+` years: each earned point succeeds with `gainProb` (`0.75 -> 0.50 -> 0.25 -> 0.10`), otherwise stays `0`.
 * - Negative deltas (`baseGain <= 0`) pass through untouched.
 */
export function applyAgeWeightedStatGain(
  baseGain: number,
  age: number,
  rng: () => number
): number {
  if (baseGain <= 0) return baseGain;
  const { gainProb, bonusExtraPointProb } = getAgeStatGainWeights(age);

  let total = 0;
  for (let i = 0; i < baseGain; i++) {
    if (gainProb >= 1 || rng() < gainProb) {
      total += 1;
    }
  }
  if (total > 0 && bonusExtraPointProb > 0 && rng() < bonusExtraPointProb) {
    total += 1;
  }
  return total;
}

/**
 * Natural season-end career progression & steep veteran decline curves.
 */
export const SEASON_AGE_PROGRESSION = {
  prospectMaxAge: 21,
  prospectStatGain: 1,
  declineFloor: 40,
  /** Number of top position-weighted stats reduced on veteran decline. */
  declineTopStatCount: 2,
  outfieldDecline: {
    mild: { minAge: 33, maxAge: 35, delta: -1 },
    moderate: { minAge: 36, maxAge: 37, delta: -2 },
    steep: { minAge: 38, delta: -3 },
  },
  gkDecline: {
    mild: { minAge: 34, maxAge: 36, delta: -1 },
    moderate: { minAge: 37, maxAge: 38, delta: -2 },
    steep: { minAge: 39, delta: -3 },
  },
} as const;

/**
 * Returns the natural season-end stat decline delta (`0`, `-1`, `-2`, or `-3`)
 * applied to a veteran's 2 most relevant position attributes.
 */
export function getSeasonNaturalDecline(age: number, position: Position): number {
  if (position === 'POR') {
    const cfg = SEASON_AGE_PROGRESSION.gkDecline;
    if (age >= cfg.steep.minAge) return cfg.steep.delta;
    if (age >= cfg.moderate.minAge) return cfg.moderate.delta;
    if (age >= cfg.mild.minAge) return cfg.mild.delta;
    return 0;
  }
  const cfg = SEASON_AGE_PROGRESSION.outfieldDecline;
  if (age >= cfg.steep.minAge) return cfg.steep.delta;
  if (age >= cfg.moderate.minAge) return cfg.moderate.delta;
  if (age >= cfg.mild.minAge) return cfg.mild.delta;
  return 0;
}

/**
 * Youth Academy automatic promotion settings when a club drops below 11 players.
 */
export const YOUTH_ACADEMY_CONFIG = {
  minSquadSize: 11,
  minAge: 17,
  maxAge: 19,
  minOvr: 42,
  maxOvr: 55,
} as const;

/**
 * Maximum number of persistent messages stored in each club's mailbox (bounds Firestore document size).
 */
export const CLUB_MAILBOX_MAX_MESSAGES = 25;
