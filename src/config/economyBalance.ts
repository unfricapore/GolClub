import type {
  BankId,
  EconomyModuleKey,
  LeagueEconomyModules,
  MatchAppealTier,
  PlayerTier,
  SponsorDurationTier,
  SponsorMissionKind,
  TicketPriceLevel,
} from '../types/game';

/**
 * ============================================================================
 * FOOTBITO — CENTRALIZED DYNAMIC ECONOMY, TICKETING, SPONSORS, TV, MERCH & BANK
 * ============================================================================
 */

export interface EconomyModuleDefinition {
  key: EconomyModuleKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const ECONOMY_MODULE_DEFINITIONS: readonly EconomyModuleDefinition[] = [
  {
    key: 'dynamicTicketingEnabled',
    label: 'Taquilla Dinámica',
    shortLabel: 'Taquilla Din.',
    description:
      'Índice de Atractivo del Partido (0–100), elasticidad real por tarifa y regla de boicot con afición <20%.',
  },
  {
    key: 'dynamicSponsorsEnabled',
    label: 'Patrocinadores Vivos y Misiones',
    shortLabel: 'Patrocinadores',
    description:
      '18 marcas con contratos temporales, mini-misiones con prima extra, rescisión anticipada y espacio libre en J1.',
  },
  {
    key: 'extraRevenueEnabled',
    label: 'Merchandising y Partidazo TV',
    shortLabel: 'Merch + TV',
    description:
      'Venta de camisetas en cada jornada (plantilla, Insignia y Pichichi) + plus de TV en el Partidazo de la Jornada.',
  },
  {
    key: 'bankLoansEnabled',
    label: 'Banca y Créditos del Club',
    shortLabel: 'Banca',
    description:
      '4 entidades bancarias con interés variable cada 4 jornadas y 5 candados de equilibrio anti-ruina.',
  },
  {
    key: 'clubStaffEnabled',
    label: 'Cuerpo Técnico (Empleados)',
    shortLabel: 'Cuerpo Técnico',
    description:
      '6 empleados mejorables (inversión permanente sin mantenimiento) con impacto en físico, ojeo, medicina y cantera.',
  },
  {
    key: 'randomDilemmasEnabled',
    label: 'Dilemas Aleatorios del Club',
    shortLabel: 'Dilemas',
    description:
      '58 eventos de decisión "estilo Reigns" en el Correo del Club con cadencia orgánica y anti-repetición.',
  },
] as const;

export const DEFAULT_NEW_LEAGUE_ECONOMY_MODULES: Readonly<LeagueEconomyModules> = {
  dynamicTicketingEnabled: true,
  dynamicSponsorsEnabled: true,
  extraRevenueEnabled: true,
  bankLoansEnabled: true,
  clubStaffEnabled: true,
  randomDilemmasEnabled: true,
};

export const BASIC_ECONOMY_MODULES: Readonly<LeagueEconomyModules> = {
  dynamicTicketingEnabled: false,
  dynamicSponsorsEnabled: false,
  extraRevenueEnabled: false,
  bankLoansEnabled: false,
  clubStaffEnabled: false,
  randomDilemmasEnabled: false,
};

export const LEGACY_MIGRATION_ECONOMY_MODULES: Readonly<LeagueEconomyModules> = {
  ...BASIC_ECONOMY_MODULES,
};

/**
 * Slightly reduced Level 1 -> Level 2 stadium upgrade cost so unlocking the 2nd sponsor
 * slot is accessible early even with Low/Standard initial budgets (previously €1.200.000).
 */
export const STADIUM_LEVEL_2_UPGRADE_COST = 750_000;

// ============================================================================
// 1. DYNAMIC TICKETING & MATCH APPEAL (0..100) — NO ON-PITCH HOME BUFF
// ============================================================================

export const MATCH_APPEAL_CONFIG = {
  baseScore: 50,
  happinessSlope: 0.56, // (happiness - 50) * 0.56 => -28 at 0%, +28 at 100%
  rivalBonus: {
    humanTop3: 24,
    humanOther: 18,
    botTop3: 14,
    botMid: 0,
    botBottom3: -12,
  },
  ownStandingBonus: {
    top3: 10,
    mid: 0,
    bottom3: -8,
  },
  streakBonus: {
    winStep: 4,
    winMax: 12,
    lossStep: -5,
    lossMin: -15,
  },
  featuredTvBonus: 10,
  boycottHappinessThreshold: 20, // < 20% triggers -35% attendance on 'high' & 'abusive'
  boycottAttendanceMultiplier: 0.65,
} as const;

export const MATCH_APPEAL_TIERS: readonly {
  tier: MatchAppealTier;
  minScore: number;
  maxScore: number;
  label: string;
}[] = [
  { tier: 'cold', minScore: 0, maxScore: 24, label: 'Ambiente frío' },
  { tier: 'normal', minScore: 25, maxScore: 64, label: 'Ambiente normal' },
  { tier: 'big', minScore: 65, maxScore: 84, label: 'Gran cita' },
  { tier: 'club_day', minScore: 85, maxScore: 100, label: 'Día del Club' },
] as const;

export interface DynamicTicketTierConfig {
  level: TicketPriceLevel;
  label: string;
  euro: number;
  happinessMod: number;
  tacticalHint: string;
  /** Anchor points [matchAppeal, occupancyRatio] linearly interpolated across 0..100. */
  occupancyCurve: readonly (readonly [number, number])[];
  affectedByBoycott: boolean;
}

export const DYNAMIC_TICKET_TIERS: Readonly<Record<TicketPriceLevel, DynamicTicketTierConfig>> = {
  low: {
    level: 'low',
    label: 'Bajo',
    euro: 12,
    happinessMod: 4,
    tacticalHint: 'Ideal en mala racha o rival bajo: recauda más que Alto y levanta la grada.',
    occupancyCurve: [
      [0, 0.46],
      [10, 0.54],
      [50, 0.85],
      [80, 1.0],
      [95, 1.0],
      [100, 1.0],
    ],
    affectedByBoycott: false,
  },
  normal: {
    level: 'normal',
    label: 'Normal',
    euro: 22,
    happinessMod: 0,
    tacticalHint: 'Óptima en partidos estándar (Atractivo 25–65) sin desgastar felicidad.',
    occupancyCurve: [
      [0, 0.14],
      [10, 0.24],
      [50, 0.64],
      [80, 0.86],
      [95, 0.96],
      [100, 0.99],
    ],
    affectedByBoycott: false,
  },
  high: {
    level: 'high',
    label: 'Alto',
    euro: 36,
    happinessMod: -3,
    tacticalHint: 'Óptima en grandes citas (Atractivo 66–86): buena racha, rival humano o Top 3.',
    occupancyCurve: [
      [0, 0.04],
      [10, 0.08],
      [50, 0.32],
      [80, 0.65],
      [95, 0.8],
      [100, 0.85],
    ],
    affectedByBoycott: true,
  },
  abusive: {
    level: 'abusive',
    label: 'Abusivo',
    euro: 55,
    happinessMod: -7,
    tacticalHint: 'Solo rentable en Día del Club (87+): máxima taquilla a costa de enfadar a la grada.',
    occupancyCurve: [
      [0, 0.01],
      [10, 0.02],
      [50, 0.12],
      [80, 0.36],
      [95, 0.57],
      [100, 0.64],
    ],
    affectedByBoycott: true,
  },
};

export function interpolateTicketOccupancy(level: TicketPriceLevel, matchAppeal: number): number {
  const curve = DYNAMIC_TICKET_TIERS[level].occupancyCurve;
  const clamped = Math.max(0, Math.min(100, matchAppeal));
  if (clamped <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [x0, y0] = curve[i - 1];
    const [x1, y1] = curve[i];
    if (clamped <= x1) {
      const t = x1 === x0 ? 0 : (clamped - x0) / (x1 - x0);
      return y0 + t * (y1 - y0);
    }
  }
  return curve[curve.length - 1][1];
}

// ============================================================================
// 2. DYNAMIC SPONSORS CATALOG (ALL 18 BRANDS + MINI-MISSIONS)
// ============================================================================

export interface DynamicSponsorDefinition {
  id: string;
  name: string;
  sector: string;
  minStadiumLevel: number;
  durationTier: SponsorDurationTier;
  seasonPayout: number;
  missionKind: SponsorMissionKind;
  missionDescription: string;
  /** Target value for short leagues (<= 22 rounds). */
  missionTargetShort: number;
  /** Target value for long leagues (> 22 rounds). */
  missionTargetLong: number;
  /** Secondary target (e.g. clean sheets for Rakutek, min happiness for Adidax, U23 count for Cacaolux). */
  missionSecondaryTarget?: number;
  bonusPayout: number;
}

export const DYNAMIC_SPONSOR_RULES = {
  shortLeagueMaxRounds: 22,
  shortDurationShortLeague: 6,
  shortDurationLongLeague: 10,
  mediumDurationShortLeague: 9,
  mediumDurationLongLeague: 18,
  terminationPenaltyRounds: 2,
} as const;

export const DYNAMIC_SPONSOR_CATALOG: readonly DynamicSponsorDefinition[] = [
  // Nivel 1+ (4 marcas)
  {
    id: 'sponsor_bambo',
    name: 'Bambo Panadería',
    sector: 'Alimentación',
    minStadiumLevel: 1,
    durationTier: 'short',
    seasonPayout: 2_200_000,
    missionKind: 'end_happiness_min',
    missionDescription: 'Mantener la afición ≥65% al terminar el contrato',
    missionTargetShort: 65,
    missionTargetLong: 65,
    bonusPayout: 280_000,
  },
  {
    id: 'sponsor_estrella_surena',
    name: 'Estrella Sureña',
    sector: 'Cerveza 0,0',
    minStadiumLevel: 1,
    durationTier: 'short',
    seasonPayout: 2_400_000,
    missionKind: 'home_wins',
    missionDescription: 'Sumar al menos 2 victorias como local durante el contrato',
    missionTargetShort: 2,
    missionTargetLong: 2,
    bonusPayout: 320_000,
  },
  {
    id: 'sponsor_telemasa',
    name: 'Telemasa',
    sector: 'Comida rápida',
    minStadiumLevel: 1,
    durationTier: 'short',
    seasonPayout: 2_100_000,
    missionKind: 'goals_scored_stretch',
    missionDescription: 'Marcar 9+ goles (ligas cortas) / 15+ (largas) en el tramo',
    missionTargetShort: 9,
    missionTargetLong: 15,
    bonusPayout: 380_000,
  },
  {
    id: 'sponsor_cacaolux',
    name: 'Cacaolux',
    sector: 'Batidos',
    minStadiumLevel: 1,
    durationTier: 'medium',
    seasonPayout: 2_300_000,
    missionKind: 'u23_starters_ratio',
    missionDescription: 'Alinear al menos 2 titulares <23 años en el 60% de las jornadas del tramo',
    missionTargetShort: 60, // percentage of tracked rounds
    missionTargetLong: 60,
    missionSecondaryTarget: 2, // min U23 starters
    bonusPayout: 450_000,
  },

  // Nivel 2+ (4 marcas)
  {
    id: 'sponsor_pumex',
    name: 'Pumex Sport',
    sector: 'Equipación',
    minStadiumLevel: 2,
    durationTier: 'medium',
    seasonPayout: 4_200_000,
    missionKind: 'clean_sheets',
    missionDescription: 'Lograr 3 porterías a cero durante el contrato',
    missionTargetShort: 3,
    missionTargetLong: 3,
    bonusPayout: 650_000,
  },
  {
    id: 'sponsor_decatlonis',
    name: 'Decatlonis',
    sector: 'Tienda deportiva',
    minStadiumLevel: 2,
    durationTier: 'short',
    seasonPayout: 4_000_000,
    missionKind: 'zero_red_cards',
    missionDescription: 'Recibir 0 tarjetas rojas durante todo el contrato',
    missionTargetShort: 0,
    missionTargetLong: 0,
    bonusPayout: 500_000,
  },
  {
    id: 'sponsor_ubieats',
    name: 'UbiEats',
    sector: 'Delivery',
    minStadiumLevel: 2,
    durationTier: 'short',
    seasonPayout: 4_400_000,
    missionKind: 'unbeaten_streak',
    missionDescription: 'Encadenar 4 partidos seguidos sin perder',
    missionTargetShort: 4,
    missionTargetLong: 4,
    bonusPayout: 680_000,
  },
  {
    id: 'sponsor_movisat',
    name: 'MoviSat',
    sector: 'Telecomunicaciones',
    minStadiumLevel: 2,
    durationTier: 'medium',
    seasonPayout: 4_600_000,
    missionKind: 'points_vs_top3_or_human',
    missionDescription: 'Matagigantes: puntuar 2 veces contra equipos Top 3 o rivales humanos',
    missionTargetShort: 2,
    missionTargetLong: 2,
    bonusPayout: 850_000,
  },

  // Nivel 4+ (4 marcas)
  {
    id: 'sponsor_pirello',
    name: 'Pirello Motores',
    sector: 'Automoción',
    minStadiumLevel: 4,
    durationTier: 'medium',
    seasonPayout: 7_600_000,
    missionKind: 'win_streak',
    missionDescription: 'Encadenar 3 victorias consecutivas durante el contrato',
    missionTargetShort: 3,
    missionTargetLong: 3,
    bonusPayout: 1_100_000,
  },
  {
    id: 'sponsor_soundify',
    name: 'Soundify',
    sector: 'Streaming audio',
    minStadiumLevel: 4,
    durationTier: 'short',
    seasonPayout: 7_200_000,
    missionKind: 'wins_by_2plus',
    missionDescription: 'Lograr al menos 2 victorias por +2 o más goles de diferencia',
    missionTargetShort: 2,
    missionTargetLong: 2,
    bonusPayout: 950_000,
  },
  {
    id: 'sponsor_banco_cantabria',
    name: 'Banco Cantabria',
    sector: 'Banca',
    minStadiumLevel: 4,
    durationTier: 'season',
    seasonPayout: 8_200_000,
    missionKind: 'finish_top_half',
    missionDescription: 'Acabar la temporada en la mitad superior de la tabla',
    missionTargetShort: 1,
    missionTargetLong: 1,
    bonusPayout: 1_400_000,
  },
  {
    id: 'sponsor_dxl',
    name: 'DXL Express',
    sector: 'Logística',
    minStadiumLevel: 4,
    durationTier: 'medium',
    seasonPayout: 7_800_000,
    missionKind: 'away_wins',
    missionDescription: 'Ganar al menos 3 partidos como visitante',
    missionTargetShort: 3,
    missionTargetLong: 3,
    bonusPayout: 1_200_000,
  },

  // Nivel 6+ (3 marcas)
  {
    id: 'sponsor_fly_iberica',
    name: 'Fly Ibérica',
    sector: 'Aerolínea',
    minStadiumLevel: 6,
    durationTier: 'season',
    seasonPayout: 12_500_000,
    missionKind: 'finish_podium',
    missionDescription: 'Terminar la temporada en el Podio (Top 3)',
    missionTargetShort: 3,
    missionTargetLong: 3,
    bonusPayout: 2_400_000,
  },
  {
    id: 'sponsor_playzone',
    name: 'PlayZone',
    sector: 'Videojuegos',
    minStadiumLevel: 6,
    durationTier: 'medium',
    seasonPayout: 11_800_000,
    missionKind: 'wins_vs_human_or_tv',
    missionDescription: 'Ganar 2 partidos contra rivales humanos (o Partidazos TV)',
    missionTargetShort: 2,
    missionTargetLong: 2,
    bonusPayout: 1_800_000,
  },
  {
    id: 'sponsor_toro_rojo',
    name: 'Toro Rojo Energy',
    sector: 'Bebida energética',
    minStadiumLevel: 6,
    durationTier: 'short',
    seasonPayout: 12_200_000,
    missionKind: 'avg_goals_per_match',
    missionDescription: 'Anotar al menos 2,0 goles de media durante el tramo',
    missionTargetShort: 20, // tenths (2.0 goals/match)
    missionTargetLong: 20,
    bonusPayout: 1_500_000,
  },

  // Nivel 8+ (3 marcas)
  {
    id: 'sponsor_rakutek',
    name: 'Rakutek Global',
    sector: 'E-commerce',
    minStadiumLevel: 8,
    durationTier: 'medium',
    seasonPayout: 17_500_000,
    missionKind: 'wins_and_clean_sheets',
    missionDescription: 'Ganar 6 partidos manteniendo al menos 3 porterías a cero en el tramo',
    missionTargetShort: 6,
    missionTargetLong: 6,
    missionSecondaryTarget: 3,
    bonusPayout: 2_800_000,
  },
  {
    id: 'sponsor_qatir',
    name: 'Qatir Airways',
    sector: 'Aerolínea lujo',
    minStadiumLevel: 8,
    durationTier: 'season',
    seasonPayout: 18_500_000,
    missionKind: 'lead_rounds_and_top2',
    missionDescription: 'Liderar la clasificación al menos 5 jornadas y acabar campeón/subcampeón',
    missionTargetShort: 5,
    missionTargetLong: 5,
    missionSecondaryTarget: 2,
    bonusPayout: 3_800_000,
  },
  {
    id: 'sponsor_adidax',
    name: 'Adidax Prime',
    sector: 'Marca deportiva',
    minStadiumLevel: 8,
    durationTier: 'season',
    seasonPayout: 18_000_000,
    missionKind: 'podium_happiness_and_star',
    missionDescription: 'Acabar Top 3 con afición media ≥75% y al menos 1 futbolista Oro/Diamante titular',
    missionTargetShort: 3,
    missionTargetLong: 3,
    missionSecondaryTarget: 75,
    bonusPayout: 3_500_000,
  },
] as const;

export const DYNAMIC_SPONSOR_MAP: Readonly<Record<string, DynamicSponsorDefinition>> =
  Object.fromEntries(DYNAMIC_SPONSOR_CATALOG.map((sp) => [sp.id, sp]));

export const SPONSOR_DURATION_LABELS: Readonly<Record<SponsorDurationTier, string>> = {
  short: 'Corto',
  medium: 'Medio',
  season: 'Temporada',
};

// ============================================================================
// 3. MERCHANDISING & PARTIDAZO TV
// ============================================================================

export const MERCHANDISING_BALANCE = {
  perTierBase: {
    diamond: 24_000,
    gold: 11_000,
    silver: 2_500,
    bronze: 600,
  } as Readonly<Record<PlayerTier, number>>,
  franchiseExtraRatio: 0.4, // +40% over player's tier base
  pichichiBonusPerRound: 15_000,
  happinessMinMult: 0.5, // at 0% happiness
  happinessMaxMult: 1.35, // at 100% happiness
  standingMultipliers: {
    top3: 1.2,
    topHalf: 1.05,
    bottomHalf: 0.9,
  },
} as const;

export const FEATURED_TV_BALANCE = {
  basePayout: 180_000,
  maxPayout: 300_000,
  perSeasonStep: 20_000, // +€20K per season after S1
  ovrBaseline: 55,
  perOvrStep: 3_000, // +€3K per avg league OVR point above 55
} as const;

// ============================================================================
// 4. BANKING & CLUB LOANS (4 ENTITIES + 5 EQUILIBRIUM LOCKS)
// ============================================================================

export interface BankEntityDefinition {
  id: BankId;
  name: string;
  profile: string;
  minAmount: number;
  maxAmount: number;
  amountPresets: readonly number[];
  installments: number;
  minInterestPct: number;
  maxInterestPct: number;
  minStadiumLevel: number;
  allowedInFinalSprint: boolean;
}

export const BANK_CATALOG: readonly BankEntityDefinition[] = [
  {
    id: 'bank_caja_vecinal',
    name: 'Caja Vecinal',
    profile: 'Microcrédito ágil',
    minAmount: 500_000,
    maxAmount: 1_000_000,
    amountPresets: [500_000, 750_000, 1_000_000],
    installments: 6,
    minInterestPct: 8,
    maxInterestPct: 12,
    minStadiumLevel: 1,
    allowedInFinalSprint: true,
  },
  {
    id: 'bank_cantabria',
    name: 'Banco Cantabria',
    profile: 'Crédito estándar',
    minAmount: 1_500_000,
    maxAmount: 2_500_000,
    amountPresets: [1_500_000, 2_000_000, 2_500_000],
    installments: 10,
    minInterestPct: 12,
    maxInterestPct: 17,
    minStadiumLevel: 2,
    allowedInFinalSprint: false,
  },
  {
    id: 'bank_bbvia',
    name: 'BBVía Capital',
    profile: 'Expansión de club',
    minAmount: 3_000_000,
    maxAmount: 5_000_000,
    amountPresets: [3_000_000, 4_000_000, 5_000_000],
    installments: 16,
    minInterestPct: 16,
    maxInterestPct: 21,
    minStadiumLevel: 4,
    allowedInFinalSprint: false,
  },
  {
    id: 'bank_prestige',
    name: 'Prestige Bank',
    profile: 'Línea galáctica',
    minAmount: 6_000_000,
    maxAmount: 8_500_000,
    amountPresets: [6_000_000, 7_250_000, 8_500_000],
    installments: 20,
    minInterestPct: 21,
    maxInterestPct: 27,
    minStadiumLevel: 6,
    allowedInFinalSprint: false,
  },
] as const;

export const BANK_MAP: Readonly<Record<BankId, BankEntityDefinition>> = Object.fromEntries(
  BANK_CATALOG.map((b) => [b.id, b])
) as Record<BankId, BankEntityDefinition>;

export const BANK_CONSTRAINTS = {
  maxActiveLoans: 1,
  interestFluctuationRounds: 4,
  offseasonPrizeRetentionCap: 0.65, // Bank retains up to 65% of end-of-season prize to cover debt
  finalSprintRemainingRoundsLock: 4, // <= 4 rounds left => only Caja Vecinal available
  solvencyMaxInstallmentRatio: 0.55, // installment <= 55% of estimated recurring income
  earlyRepaymentInterestShare: 0.25, // pay remainingPrincipal + 25% of remainingInterest (saves 75%)
} as const;
