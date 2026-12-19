import type {
  DraftAutoPickStrategy,
  DraftFormat,
  DraftLotteryWeightMode,
  DraftTurnDurationHours,
  PositionLine,
  PostDraftMarketRotations,
} from '../types/game';

/**
 * ============================================================================
 * FOOTBITO — CENTRALIZED END-OF-SEASON DRAFT & POST-DRAFT MARKET BALANCE
 * ============================================================================
 * Retune budgets, lottery weights, pool guarantees, rookie contracts, or AI
 * lower-table boost parameters here without hunting through engine/UI files.
 */

export const MAX_PICKS_PER_CLUB = 3;
export const CASH_PER_UNUSED_STAR = 250_000;
export const ROOKIE_SALARY_MULTIPLIER = 0.5;
export const ROOKIE_PROTECTED_SEASONS = 1;
export const DRAFT_LOTTERY_WEIGHT_MODE: DraftLotteryWeightMode = 'equal';
export const DRAFT_PREVENT_CONSECUTIVE_FIRST_PICK = true;

export const DRAFT_PROSPECT_MIN_AGE = 17;
export const DRAFT_PROSPECT_MAX_AGE = 20;
export const DRAFT_PROSPECT_MIN_OVR = 61;
export const DRAFT_PROSPECT_MAX_OVR = 85;

/** Extra 1★ star-cushion ratio above total league stars to enable combos (5★+1★, 4★+1★+1★, etc.). */
export const DRAFT_ONE_STAR_CUSHION_RATIO = 0.22;

export const DRAFT_POSITION_LINE_WEIGHTS: Readonly<Record<PositionLine, number>> = {
  POR: 0.1,
  DEF: 0.3,
  MED: 0.35,
  DEL: 0.25,
};

export interface DraftStarCostTier {
  cost: 1 | 2 | 3 | 4 | 5;
  label: string;
  minOvr: number;
  maxOvr: number;
  shareWeight: number;
}

export const DRAFT_STAR_COST_TIERS: readonly DraftStarCostTier[] = [
  { cost: 5, label: 'Generacional', minOvr: 81, maxOvr: 85, shareWeight: 0.06 },
  { cost: 4, label: 'Perla Top', minOvr: 76, maxOvr: 80, shareWeight: 0.14 },
  { cost: 3, label: 'Promesa Sólida', minOvr: 71, maxOvr: 75, shareWeight: 0.24 },
  { cost: 2, label: 'Talento en Proyección', minOvr: 66, maxOvr: 70, shareWeight: 0.3 },
  { cost: 1, label: 'Proyecto de Cantera', minOvr: 61, maxOvr: 65, shareWeight: 0.26 },
] as const;

export const DRAFT_STAR_COST_MAP: Readonly<Record<1 | 2 | 3 | 4 | 5, DraftStarCostTier>> = {
  5: DRAFT_STAR_COST_TIERS[0],
  4: DRAFT_STAR_COST_TIERS[1],
  3: DRAFT_STAR_COST_TIERS[2],
  2: DRAFT_STAR_COST_TIERS[3],
  1: DRAFT_STAR_COST_TIERS[4],
};

/**
 * Exact default settings for newly created leagues (vs legacy migration defaults).
 */
export interface LeagueDraftSettings {
  draftEnabled: boolean;
  draftFormat: DraftFormat;
  draftTurnDurationHours: DraftTurnDurationHours;
  postDraftMarketRotations: PostDraftMarketRotations;
}

export const DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS: Readonly<LeagueDraftSettings> = {
  draftEnabled: true,
  draftFormat: 'single_turn',
  draftTurnDurationHours: 1,
  postDraftMarketRotations: 2,
};

export const LEGACY_MIGRATED_DRAFT_SETTINGS: Readonly<LeagueDraftSettings> = {
  draftEnabled: false,
  draftFormat: 'single_turn',
  draftTurnDurationHours: 1,
  postDraftMarketRotations: 0,
};

export const DRAFT_FORMAT_OPTIONS: readonly {
  value: DraftFormat;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    value: 'single_turn',
    label: 'Turno único (Carrito)',
    shortLabel: 'Turno único',
    description:
      '1 turno por club: selecciona 1–3 rookies dentro de tus estrellas y cobra al instante la caja sobrante.',
  },
  {
    value: 'snake_rounds',
    label: 'Rondas serpiente',
    shortLabel: 'Serpiente',
    description:
      '1 rookie por turno con orden alterno en cada ronda (R1 normal, R2 inverso) hasta agotar estrellas o pasar.',
  },
] as const;

export const DRAFT_TURN_DURATION_OPTIONS: readonly {
  value: DraftTurnDurationHours;
  label: string;
}[] = [
  { value: 1, label: '1 hora' },
  { value: 12, label: '12 horas' },
  { value: 24, label: '24 horas' },
] as const;

export const POST_DRAFT_MARKET_ROTATION_OPTIONS: readonly {
  value: PostDraftMarketRotations;
  label: string;
  description: string;
}[] = [
  { value: 0, label: 'Sin ventana (0)', description: 'Pasa directo a Jornada 1 tras el Draft.' },
  {
    value: 2,
    label: '2 rotaciones',
    description: '2 cierres rápidos de mercado post-Draft con Ready-Check (Recomendado).',
  },
  {
    value: 3,
    label: '3 rotaciones',
    description: '3 cierres post-Draft para reajustar plantillas con calma.',
  },
] as const;

export const DRAFT_AUTOPICK_STRATEGY_OPTIONS: readonly {
  value: DraftAutoPickStrategy;
  label: string;
  description: string;
}[] = [
  {
    value: 'highest_star',
    label: 'Estrella más alta',
    description: 'Prioriza el mejor rookie disponible (5★/4★) y completa con el resto.',
  },
  {
    value: 'spread_talent',
    label: 'Repartir en 2–3 jugadores',
    description: 'Busca combinaciones equilibradas (3★+3★, 3★+2★, 2★+2★+1★) para ampliar fondo.',
  },
  {
    value: 'weakest_position',
    label: 'Cubrir posición más débil',
    description: 'Refuerza los puestos más flojos o vacíos de tu XI ideal.',
  },
] as const;

/**
 * Organic preseason boost applied to lower-table AI Bots upon Draft completion:
 * - Strictly excludes newly drafted Rookies (`isRookie === true`).
 * - Strictly caps boosted Bot XI average below the best human XI average.
 */
export const BOT_LOWER_TABLE_BOOST = {
  /** Bottom ~45% of standings (e.g. bottom 4–5 in 10-team, bottom 8–9 in 18–20-team). */
  lowerTableFraction: 0.45,
  /** Bot XI avg must lag behind average human XI by at least this OVR delta to qualify. */
  minLagBelowHumanAvgOvr: 1.5,
  /** Strict ceiling margin below the best human XI average (never surpasses best human XI). */
  capMarginBelowBestHumanXi: 1.2,
  /** Number of eligible players per qualifying Bot receiving stat bumps. */
  minPlayersPerBot: 2,
  maxPlayersPerBot: 3,
  /** Stat gain applied to each selected player's primary/secondary attribute. */
  minStatGain: 1,
  maxStatGain: 2,
  /** Preferred young age threshold (also considers weakest starters if fewer young players exist). */
  preferredMaxAge: 25,
} as const;

/**
 * Soft-weighted lottery weights when `DRAFT_LOTTERY_WEIGHT_MODE === 'soft_weighted'`
 * (ordered from worst standing to best standing within the 6★ lottery group).
 */
export const SOFT_LOTTERY_WEIGHTS: Readonly<Record<3 | 4, readonly number[]>> = {
  3: [40, 34, 26],
  4: [33, 28, 22, 17],
};

/**
 * Returns the exact star budget (6..3) and lottery membership for a club at 1-based `finishPos`
 * in a league of `totalTeams` clubs:
 * - Podium (`1..3`): `3★`
 * - Tail / Lottery (`6★`): last `3` clubs if `N <= 12`, last `4` clubs if `N >= 13` (clamped to `N - 3` when `N < 6`)
 * - Middle band split into lower half `5★` and upper half `4★` (odd extra club goes to `5★`).
 */
export function getDraftBudgetForPosition(
  finishPos: number,
  totalTeams: number
): { stars: 3 | 4 | 5 | 6; inLottery: boolean } {
  const n = Math.max(1, Math.floor(totalTeams));
  const pos = Math.max(1, Math.min(n, Math.floor(finishPos)));

  const podiumCount = Math.min(3, n);
  if (pos <= podiumCount) {
    return { stars: 3, inLottery: false };
  }

  const rawLotteryCount = n <= 12 ? 3 : 4;
  const lotteryCount = Math.min(rawLotteryCount, Math.max(0, n - podiumCount));
  const lotteryStartPos = n - lotteryCount + 1;

  if (lotteryCount > 0 && pos >= lotteryStartPos) {
    return { stars: 6, inLottery: true };
  }

  const middleCount = Math.max(0, n - podiumCount - lotteryCount);
  const tier4Count = Math.floor(middleCount / 2);
  const tier4EndPos = podiumCount + tier4Count;

  if (pos <= tier4EndPos) {
    return { stars: 4, inLottery: false };
  }
  return { stars: 5, inLottery: false };
}

/**
 * Exact count of 5★ generational prospects (`81–85` OVR) scaled by league size `N`.
 */
export function getGenerationalFiveStarCount(totalTeams: number): number {
  if (totalTeams >= 18) return 3;
  if (totalTeams >= 14) return 2;
  return 1;
}

/**
 * Official 32-bit pixel-art Draft sprite asset paths (`public/draft/*.webp`).
 */
export const DRAFT_SPRITES = {
  headerBg: '/draft/draft-header-bg.webp',
  roomEmblem: '/draft/draft-room-emblem.webp',
  rookieCornerRibbon: '/draft/rookie-corner-ribbon.webp',
  badgeRookieSeal: '/draft/badge-rookie-seal.webp',
  badgeDraftLock: '/draft/badge-draft-lock.webp',
  badgeRookieContract: '/draft/badge-rookie-contract.webp',
  badgeDraftStar: '/draft/badge-draft-star.webp',
  badgeDraftPick: '/draft/badge-draft-pick.webp',
} as const;
