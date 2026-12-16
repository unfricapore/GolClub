import type { Position } from '../types/game';

/**
 * ============================================================================
 * FOOTBITO — CENTRALIZED CAREER, AGING, TRAINING, RETIREMENT & YOUTH BALANCE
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
  rng: () => number,
  youngBonusProbOverride?: number
): number {
  if (baseGain <= 0) return baseGain;
  const { gainProb, bonusExtraPointProb } = getAgeStatGainWeights(age);
  const effectiveBonusProb =
    age < AGE_STAT_GAIN_CURVE.prospect.maxAgeExclusive &&
    typeof youngBonusProbOverride === 'number'
      ? Math.max(0, Math.min(1, youngBonusProbOverride))
      : bonusExtraPointProb;

  let total = 0;
  for (let i = 0; i < baseGain; i++) {
    if (gainProb >= 1 || rng() < gainProb) {
      total += 1;
    }
  }
  if (total > 0 && effectiveBonusProb > 0 && rng() < effectiveBonusProb) {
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

/**
 * ============================================================================
 * ENERGY / STAMINA BALANCE (Centralized & ready for future Fitness Coach staff)
 * ============================================================================
 */
export const ENERGY_BALANCE = {
  /** Base stamina drained by playing a full 90-minute match (~3.5%, proportional to minutesPlayed / 90). */
  FULL_MATCH_ENERGY_DRAIN: 3.5,
  /** Legacy alias kept in lockstep with FULL_MATCH_ENERGY_DRAIN. */
  fullMatchDrain: 3.5,
  /** Stamina recovered when resting for 0 minutes played. */
  benchRecovery: 17,
  /** Minimum stamina floor. */
  minStamina: 15,
  /** Maximum stamina cap. */
  maxStamina: 100,
  /** Stamina >= this value incurs 0% fatigue penalty on effective OVR. */
  freshThreshold: 70,
  /**
   * Progressive effective OVR fatigue penalty bands:
   * - 70%–100%: 0%
   * - 50%–69%: -4% to -8% progressive
   * - 30%–49%: -10% to -18% progressive (+ moderate injury risk)
   * - < 30%:   -22% to -32% progressive (at 15% stamina -> ~-28% effective OVR + high injury risk)
   */
  fatigueBands: {
    mild: { minStamina: 50, maxStamina: 69, minPenaltyPct: 4, maxPenaltyPct: 8 },
    moderate: { minStamina: 30, maxStamina: 49, minPenaltyPct: 10, maxPenaltyPct: 18 },
    severe: { minStamina: 5, maxStamina: 29, minPenaltyPct: 22, maxPenaltyPct: 32 },
  },
  injuryRisk: {
    moderateThreshold: 50,
    moderateMultiplier: 1.55,
    highThreshold: 30,
    highMultiplier: 2.35,
  },
} as const;

/**
 * Returns the progressive effective OVR penalty percentage (0..32) caused by low energy.
 * Returns 0 when stamina is undefined or >= 70%.
 */
export function getEnergyFatiguePenaltyPct(stamina?: number): number {
  if (stamina === undefined || !Number.isFinite(stamina)) return 0;
  const s = Math.max(0, Math.min(100, stamina));
  if (s >= ENERGY_BALANCE.freshThreshold) return 0;

  const { mild, moderate, severe } = ENERGY_BALANCE.fatigueBands;
  if (s >= mild.minStamina) {
    const t = (mild.maxStamina - s) / (mild.maxStamina - mild.minStamina);
    return Math.round(
      mild.minPenaltyPct + Math.max(0, Math.min(1, t)) * (mild.maxPenaltyPct - mild.minPenaltyPct)
    );
  }
  if (s >= moderate.minStamina) {
    const t = (moderate.maxStamina - s) / (moderate.maxStamina - moderate.minStamina);
    return Math.round(
      moderate.minPenaltyPct +
        Math.max(0, Math.min(1, t)) * (moderate.maxPenaltyPct - moderate.minPenaltyPct)
    );
  }
  const t = (severe.maxStamina - s) / Math.max(1, severe.maxStamina - severe.minStamina);
  return Math.round(
    severe.minPenaltyPct +
      Math.max(0, Math.min(1, t)) * (severe.maxPenaltyPct - severe.minPenaltyPct)
  );
}

/**
 * Multiplier (0.68..1.00) applied to effective OVR and on-pitch performance due to energy/fatigue.
 */
export function getEnergyPerformanceMultiplier(stamina?: number): number {
  const penaltyPct = getEnergyFatiguePenaltyPct(stamina);
  return 1 - penaltyPct / 100;
}

export type EnergyBandId = 'fresh' | 'mild' | 'moderate' | 'severe';

export interface EnergyBandInfo {
  band: EnergyBandId;
  /** Integer stamina clamped to 0..100 for display and progress width. */
  clampedPct: number;
  /** Real effective OVR penalty percentage from `getEnergyFatiguePenaltyPct` (0..32). */
  penaltyPct: number;
  /** Short Spanish physical state label. */
  statusLabel: string;
  /** Optional Spanish injury risk descriptor when stamina drops below 50%. */
  injuryRiskLabel: string | null;
  /** Full accessible Spanish summary for aria-label and tooltips/popovers. */
  tooltipText: string;
  /** Whether stamina is in the critical (<30%) band. */
  isCritical: boolean;
}

/**
 * Pure centralized energy band classifier coupled directly to `ENERGY_BALANCE` thresholds:
 * - `>= freshThreshold` (70–100%): `'fresh'` (0% penalty)
 * - `>= fatigueBands.mild.minStamina` (50–69%): `'mild'` (-4% to -8% OVR)
 * - `>= fatigueBands.moderate.minStamina` (30–49%): `'moderate'` (-10% to -18% OVR + moderate injury risk)
 * - `< fatigueBands.moderate.minStamina` (<30%): `'severe'` (-22% to -32% OVR + high injury risk)
 */
export function getEnergyBandInfo(stamina?: number): EnergyBandInfo {
  const safeVal = stamina !== undefined && Number.isFinite(stamina) ? stamina : ENERGY_BALANCE.maxStamina;
  const clamped = Math.max(0, Math.min(ENERGY_BALANCE.maxStamina, safeVal));
  const clampedPct = Math.round(clamped);
  const penaltyPct = getEnergyFatiguePenaltyPct(clamped);

  if (clamped >= ENERGY_BALANCE.freshThreshold) {
    return {
      band: 'fresh',
      clampedPct,
      penaltyPct: 0,
      statusLabel: 'Rendimiento pleno',
      injuryRiskLabel: null,
      tooltipText: `Energía: ${clampedPct}% · Rendimiento pleno (sin penalización)`,
      isCritical: false,
    };
  }

  if (clamped >= ENERGY_BALANCE.fatigueBands.mild.minStamina) {
    return {
      band: 'mild',
      clampedPct,
      penaltyPct,
      statusLabel: 'Fatiga leve',
      injuryRiskLabel: null,
      tooltipText: `Energía: ${clampedPct}% · Fatiga leve (-${penaltyPct}% OVR)`,
      isCritical: false,
    };
  }

  if (clamped >= ENERGY_BALANCE.fatigueBands.moderate.minStamina) {
    const risk = 'riesgo moderado de lesión';
    return {
      band: 'moderate',
      clampedPct,
      penaltyPct,
      statusLabel: 'Fatiga alta',
      injuryRiskLabel: risk,
      tooltipText: `Energía: ${clampedPct}% · Fatiga alta (-${penaltyPct}% OVR · ${risk})`,
      isCritical: false,
    };
  }

  const risk = 'riesgo alto de lesión';
  return {
    band: 'severe',
    clampedPct,
    penaltyPct,
    statusLabel: 'Agotado',
    injuryRiskLabel: risk,
    tooltipText: `Energía: ${clampedPct}% · Agotado (-${penaltyPct}% OVR · ${risk})`,
    isCritical: true,
  };
}

/**
 * Computes proportional stamina delta after a match:
 * - minutesPlayed > 0: drains ~FULL_MATCH_ENERGY_DRAIN * (minutesPlayed / 90) (0.5% precision)
 * - minutesPlayed === 0: recovers +benchRecovery
 */
export function computeMatchStaminaDelta(minutesPlayed: number, drainMultiplier = 1): number {
  if (minutesPlayed <= 0) return ENERGY_BALANCE.benchRecovery;
  const safeMult = Math.max(0.1, Math.min(2, drainMultiplier));
  const scaled = ENERGY_BALANCE.FULL_MATCH_ENERGY_DRAIN * (minutesPlayed / 90) * safeMult;
  return -Math.max(0.25, Math.round(scaled * 4) / 4);
}

/**
 * ============================================================================
 * ARCADE MATCH PERFORMANCE PROGRESSION THRESHOLDS
 * ============================================================================
 * Balanced thresholds so positive progression is rewarding across all lines,
 * a passing 5.0 rating stays safe, and severe regressions (-2) remain ultra-rare:
 * - >= 8.5 (or MVP >= 8.0): +2 primary stat
 * - >= 7.5 (or MVP >= 7.2): +1 primary stat
 * - 5.0..7.4:               neutral (0)
 * - <= 4.9:                 -1 primary stat (< 5.0 failing grade)
 * - <= 3.5:                 -2 primary stat (very rare disaster)
 */
export const MATCH_PERFORMANCE_THRESHOLDS = {
  plusTwo: 8.5,
  plusTwoMvp: 8.0,
  plusOne: 7.5,
  plusOneMvp: 7.2,
  minusOne: 4.9,
  minusTwo: 3.5,
} as const;
